// Staged scenes for the screenshots: each sets the plane's pose, the mission's state and the
// camera so the game paints one exact, repeatable moment (?shot=cover&seed=1). They use the
// same code paths the game runs, so a shot is a real render of the game, never a mock-up.
import { AIRSTRIP, MISSION } from './config.js';
import { resetAircraft } from './aircraft.js';
import { createMission, MISSION_DEFS } from './missions.js';
import { CHASE } from './camera.js';

/** Puts the plane in the air at a spot, its height above the ground there. */
function place(plane, terrain, { x, z, altitude, heading, pitch = 0, roll = 0, speed = 96, throttle = 0.62, gear = false, flaps = 0, fuel = 78 }) {
  plane.pos = { x, y: terrain.surface(x, z) + altitude, z };
  plane.heading = heading;
  plane.pitch = pitch;
  plane.roll = roll;
  plane.speed = speed;
  plane.throttle = throttle;
  plane.gear = gear;
  plane.flaps = flaps;
  plane.fuel = fuel;
  plane.onGround = false;
  plane.alive = true;
  plane.crashed = false;
  plane.agl = altitude;
  plane.verticalSpeed = Math.sin(pitch) * speed;
}

/** A ring centred on the plane's flight path `distance` metres ahead. */
function ringAhead(plane, distance, radius = MISSION.ringRadius) {
  const cp = Math.cos(plane.pitch);
  const normal = { x: Math.sin(plane.heading) * cp, y: Math.sin(plane.pitch), z: Math.cos(plane.heading) * cp };
  return {
    center: {
      x: plane.pos.x + normal.x * distance,
      y: plane.pos.y + normal.y * distance,
      z: plane.pos.z + normal.z * distance,
    },
    radius,
    normal,
    passed: false,
  };
}

/**
 * Sets the world up for a named shot. Returns the screen to show (always the flight view) after
 * filling `world.messages` with what the HUD should read.
 */
export function stageShot(name, world) {
  const { plane, terrain, camera, messages } = world;
  camera.mode = CHASE;
  resetAircraft(plane);
  plane.onGround = false;
  world.particles.length = 0;
  messages.length = 0;

  switch (name) {
    case 'ring': {
      world.mission = createMission(MISSION_DEFS[0], terrain, 1);
      place(plane, terrain, { x: -1250, z: -1620, altitude: 340, heading: 1.02, pitch: 0.04, roll: -0.4, speed: 104, throttle: 0.72 });
      world.mission.rings[3] = ringAhead(plane, 250);
      world.mission.ringIndex = 3;
      messages.push({ text: 'RING 3/8  +12s', color: '#5fe7ff', big: true, at: performance.now() });
      break;
    }
    case 'beacon': {
      world.mission = createMission(MISSION_DEFS[1], terrain, 1);
      const b = world.mission.beacon;
      const px = b.x + 90;
      const pz = b.z + 540;
      resetAircraft(plane);
      plane.onGround = false;
      plane.pos = { x: px, y: b.y + 165, z: pz };
      plane.heading = Math.atan2(b.x - px, b.z - pz);
      plane.pitch = -0.05;
      plane.roll = 0.1;
      plane.speed = 92;
      plane.throttle = 0.5;
      plane.flaps = 0.25;
      plane.gear = false;
      plane.fuel = 74;
      plane.agl = plane.pos.y - terrain.surface(px, pz);
      plane.verticalSpeed = -6;
      world.mission.locked = true;
      world.mission.lockTime = 3;
      messages.push({ text: 'BEACON LOCKED - DROP THE CRATE', color: '#7dff9b', big: true, at: performance.now() });
      break;
    }
    case 'landing': {
      world.mission = createMission(MISSION_DEFS[0], terrain, 1);
      world.mission.ringIndex = world.mission.rings.length;
      place(plane, terrain, {
        x: AIRSTRIP.x + 4,
        z: AIRSTRIP.z - 520,
        altitude: 55,
        heading: 0,
        pitch: -0.13,
        roll: 0.02,
        speed: 58,
        throttle: 0.22,
        gear: true,
        flaps: 0.7,
      });
      messages.push({ text: 'CLEARED TO LAND  RWY 18', color: '#ffd166', big: true, at: performance.now() });
      break;
    }
    case 'free': {
      // A development view: ?shot=free&x=..&z=..&alt=..&hdg=..&pitch=..&roll=.. poses the plane
      // exactly where asked, so a good spot for a screenshot can be found by looking.
      const q = new URLSearchParams(window.location.search);
      const num = (key, fallback) => {
        const v = Number.parseFloat(q.get(key) ?? '');
        return Number.isFinite(v) ? v : fallback;
      };
      world.mission = createMission(MISSION_DEFS[0], terrain, 1);
      place(plane, terrain, {
        x: num('x', 0),
        z: num('z', -1200),
        altitude: num('alt', 300),
        heading: num('hdg', 0),
        pitch: num('pitch', 0),
        roll: num('roll', 0),
        speed: num('spd', 100),
        throttle: 0.7,
      });
      break;
    }
    case 'cover':
    default: {
      world.mission = createMission(MISSION_DEFS[0], terrain, 1);
      place(plane, terrain, { x: -2050, z: -980, altitude: 300, heading: 1.08, pitch: 0.01, roll: -0.24, speed: 108, throttle: 0.78 });
      const ring = ringAhead(plane, 430);
      ring.center.y -= 20;
      world.mission.rings = [ring, ...world.mission.rings.slice(1)];
      world.mission.ringIndex = 0;
      messages.push({ text: 'RIDGEWATCH  //  SORTIE 1', color: '#eef6fa', big: false, at: performance.now() });
      break;
    }
  }
  return { screen: name === 'briefing' ? 'briefing' : name === 'title' ? 'title' : 'play' };
}





