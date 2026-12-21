// The sorties: three different jobs with their own goals, routes and clocks. A mission owns its
// beacon rings, drop zone, beacon and objective state, and reads the plane to decide what has
// happened; the HUD asks it for its lines and the renderer for what to draw.
import { AIRSTRIP, MISSION, PLANE } from './config.js';
import { TAU, clamp } from './math.js';

/** The three sorties, each with a different goal. */
export const MISSION_DEFS = [
  {
    id: 'ridge-run',
    title: 'Ridge Run',
    brief: 'Fly the eight beacon rings strung through the valley, then bring her home.',
    kind: 'rings',
    rings: 8,
    fuel: 100,
    time: 260,
  },
  {
    id: 'beacon-drop',
    title: 'Beacon Drop',
    brief: 'A hiker is down in the eastern gully. Find the beacon, get low, drop the crate.',
    kind: 'rescue',
    rings: 0,
    fuel: 100,
    time: 300,
  },
  {
    id: 'last-light',
    title: 'Last Light',
    brief: 'You are airborne with a nearly dry tank. There is one strip. Land it before the light goes.',
    kind: 'return',
    rings: 0,
    fuel: 26,
    time: 200,
  },
];

function routeOf(terrain, count, seed) {
  // A curving valley route: each ring sits a fixed distance on, turned a little, high enough
  // over the ridge below to be flyable, and never so high the next one is out of the sky.
  const rings = [];
  let x = AIRSTRIP.x + 40;
  let z = AIRSTRIP.z - 760;
  let heading = Math.PI; // south
  let turn = (seed % 2 === 0 ? 1 : -1) * 0.24;
  for (let i = 0; i < count; i++) {
    heading += turn;
    if (i === 3) turn *= -1.3;
    x += Math.sin(heading) * 520;
    z += Math.cos(heading) * 520;
    const ground = terrain.surface(x, z);
    const y = Math.max(ground + 150, AIRSTRIP.elevation + 180);
    const normal = { x: Math.sin(heading), y: 0, z: Math.cos(heading) };
    rings.push({ center: { x, y, z }, radius: MISSION.ringRadius, normal, passed: false });
  }
  return rings;
}

export function createMission(def, terrain, seed) {
  const mission = {
    def,
    title: def.title,
    kind: def.kind,
    timeLeft: def.time,
    rings: def.rings > 0 ? routeOf(terrain, def.rings, seed) : [],
    ringIndex: 0,
    beacon: null,
    dropZone: null,
    locked: false,
    lockTime: 0,
    dropped: false,
    landed: false,
    outcome: null, // 'success' | 'failed'
    failReason: '',
    events: [],
    message(text, color, big = false) {
      this.events.push({ text, color, big });
    },
    lines() {
      const ringLine = {
        text: `Beacon rings ${Math.min(this.ringIndex, this.rings.length)}/${this.rings.length}`,
        done: this.rings.length > 0 && this.ringIndex >= this.rings.length,
        active: this.kind === 'rings' && this.ringIndex < this.rings.length,
      };
      if (this.kind === 'rings') {
        return [ringLine, { text: 'Land at the Ridgewatch strip', done: this.landed, active: !ringLine.active }];
      }
      if (this.kind === 'rescue') {
        return [
          { text: 'Find the distress beacon', done: this.locked || this.dropped, active: !this.locked && !this.dropped },
          { text: this.dropped ? 'Supply crate delivered' : 'Lock on, then drop the crate', done: this.dropped, active: this.locked && !this.dropped },
          { text: 'Land at the Ridgewatch strip', done: this.landed, active: this.dropped },
        ];
      }
      return [
        { text: 'Reach the Ridgewatch strip', done: this.landed, active: true },
        { text: 'Land before the tank runs dry', done: this.landed, active: true },
      ];
    },
  };

  if (def.kind === 'rescue') {
    // The beacon is in a gully to the east; the drop zone circles it.
    const bx = AIRSTRIP.x + 1500;
    const bz = AIRSTRIP.z - 1100;
    const y = terrain.surface(bx, bz);
    mission.beacon = { x: bx, y, z: bz };
    mission.dropZone = { x: bx, z: bz, radius: MISSION.dropRadius, hit: false };
  }
  return mission;
}

/**
 * Advances the mission one step and returns the messages it produced. `input` carries the
 * one-shot DROP press; the plane's position decides the rings, the beacon lock and the landing.
 */
export function updateMission(mission, plane, input, dt) {
  mission.events = [];
  mission.timeLeft = Math.max(0, mission.timeLeft - dt);

  if (mission.outcome) return mission.events;

  if (plane.crashed) {
    mission.outcome = 'failed';
    mission.failReason = 'The Kestrel went down';
    mission.message('THE KESTREL WENT DOWN', '#ff6e64', true);
    return mission.events;
  }
  if (mission.timeLeft <= 0) {
    mission.outcome = 'failed';
    mission.failReason = 'Out of time';
    mission.message('OUT OF TIME', '#ff6e64', true);
    return mission.events;
  }
  if (plane.fuel <= 0 && plane.onGround === false && plane.speed < PLANE.stallSpeed * 0.8 && plane.agl < 40) {
    // A dead-stick arrival on the ground is a landing; in the mountains it is the crash above.
  }

  // Rings, in order: a pass is inside the ring's disc, crossing its plane.
  if (mission.rings.length > 0 && mission.ringIndex < mission.rings.length) {
    const ring = mission.rings[mission.ringIndex];
    const dx = plane.pos.x - ring.center.x;
    const dy = plane.pos.y - ring.center.y;
    const dz = plane.pos.z - ring.center.z;
    const along = dx * ring.normal.x + dz * ring.normal.z;
    const radial = Math.hypot(dx - ring.normal.x * along, dy, dz - ring.normal.z * along);
    if (Math.abs(along) < 26 && radial < MISSION.ringPassRadius) {
      ring.passed = true;
      mission.ringIndex += 1;
      mission.timeLeft += MISSION.ringTimeBonus;
      mission.message(`RING ${mission.ringIndex}/${mission.rings.length}  +${MISSION.ringTimeBonus}s`, '#5fe7ff', true);
      if (mission.ringIndex >= mission.rings.length) mission.message('ALL RINGS CLEARED - BRING HER HOME', '#7dff9b');
    }
  }

  // The rescue beacon: low and close locks it, then the crate goes out over the zone.
  if (mission.beacon) {
    const d = Math.hypot(plane.pos.x - mission.beacon.x, plane.pos.z - mission.beacon.z);
    const near = d < 320 && plane.agl < MISSION.beaconLockAltitude;
    if (near && !mission.locked) {
      mission.lockTime += dt;
      if (mission.lockTime >= MISSION.beaconLockSeconds) {
        mission.locked = true;
        mission.message('BEACON LOCKED - DROP THE CRATE', '#7dff9b', true);
      }
    } else if (!near && !mission.locked) {
      mission.lockTime = Math.max(0, mission.lockTime - dt * 0.6);
    }
    if ((input.drop ?? false) && mission.locked && !mission.dropped) {
      const inZone = d < mission.dropZone.radius * 1.6;
      mission.dropped = true;
      if (inZone) {
        mission.dropZone.hit = true;
        mission.message('CRATE ON THE MARK', '#7dff9b', true);
      } else {
        mission.message('CRATE MISSED THE ZONE - IT IS LOST', '#ffb347');
      }
    }
  }

  // The landing that ends the sortie.
  if (plane.onGround && plane.overRunway && plane.speed < 30 && !mission.landed) {
    const goalsMet =
      mission.kind === 'rings'
        ? mission.ringIndex >= mission.rings.length
        : mission.kind === 'rescue'
          ? mission.dropped
          : true;
    if (goalsMet) {
      mission.landed = true;
      mission.outcome = 'success';
      mission.message('MISSION COMPLETE', '#7dff9b', true);
    }
  }

  if (mission.kind === 'return' && plane.fuel <= 0 && !plane.onGround) {
    // Glide only: no power, so the clock is the descent.
    if (plane.agl < 6 && !plane.overRunway) {
      mission.outcome = 'failed';
      mission.failReason = 'Out of fuel short of the strip';
      mission.message('OUT OF FUEL SHORT OF THE STRIP', '#ff6e64', true);
    }
  }
  return mission.events;
}

/** What the HUD's target arrow should point at, in world space, for this mission. */
export function missionTarget(mission) {
  if (mission.rings.length > 0 && mission.ringIndex < mission.rings.length) return mission.rings[mission.ringIndex].center;
  if (mission.beacon && !mission.dropped) return { x: mission.beacon.x, y: mission.beacon.y + 60, z: mission.beacon.z };
  return { x: AIRSTRIP.x, y: AIRSTRIP.elevation + 10, z: AIRSTRIP.z };
}

export { TAU, clamp };
