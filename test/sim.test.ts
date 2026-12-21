// A headless check of the parts that need no browser: the terrain is sane, the Kestrel takes
// off, flies, lands and crashes, and a mission counts its rings. Run it with
//   node --experimental-strip-types test/sim.test.ts
// It exits non-zero on the first failed expectation.
import assert from 'node:assert/strict';
import { buildTerrain } from '../game/src/terrain.js';
import { AIRSTRIP, MISSION, PLANE, STEP } from '../game/src/config.js';
import {
  createAircraft,
  resetAircraft,
  stepAircraft,
  EVENT_CRASH,
  EVENT_TOUCHDOWN,
  overRunway,
} from '../game/src/aircraft.js';
import { createMission, updateMission, MISSION_DEFS } from '../game/src/missions.js';

const terrain = buildTerrain(1);
const noInput = { pitch: 0, roll: 0, throttleUp: false, throttleDown: false, brake: false };

/** Runs the flight model for `seconds` with one input, returning the events it saw. */
function fly(plane, seconds, input) {
  let events = 0;
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) events |= stepAircraft(plane, input, terrain, STEP);
  return events;
}

// The terrain: mountains exist, the strip is flat, the sea is below the datum.
let min = Infinity;
let max = -Infinity;
for (const h of terrain.heights) {
  min = Math.min(min, h);
  max = Math.max(max, h);
}
assert.ok(max > 500, `a mountain should rise over 500 m, the highest is ${max}`);
assert.ok(min < 0, `the sea floor should lie below the datum, the lowest is ${min}`);
assert.ok(Math.abs(terrain.surface(AIRSTRIP.x, AIRSTRIP.z) - AIRSTRIP.elevation) < 2, 'the airstrip is flat at its elevation');
assert.ok(overRunway(AIRSTRIP.x, AIRSTRIP.z - 200), 'the runway covers its threshold');
assert.ok(!overRunway(AIRSTRIP.x + 400, AIRSTRIP.z), 'nothing beyond the runway edge counts as pavement');
console.log(`terrain ok: ${min.toFixed(0)}..${max.toFixed(0)} m`);

// Take-off: full throttle, rotate once there is speed, then climb.
{
  const plane = createAircraft();
  resetAircraft(plane, { pos: { x: 0, y: AIRSTRIP.elevation + PLANE.groundClearance, z: -AIRSTRIP.halfLength + 60 } });
  plane.throttle = 1;
  let events = fly(plane, 6, { ...noInput, throttleUp: true });
  events |= fly(plane, 4, { ...noInput, pitch: 1, throttleUp: true });
  assert.ok(!plane.onGround, 'the plane should be airborne after rotating');
  assert.ok(plane.pos.y > AIRSTRIP.elevation + 8, `it should have climbed, it is at ${plane.pos.y.toFixed(1)} m`);
  assert.ok(Number.isFinite(plane.speed) && plane.speed > 40, `airspeed should be alive, it is ${plane.speed}`);
  console.log(`take-off ok: ${plane.speed.toFixed(1)} m/s at ${plane.pos.y.toFixed(0)} m`);
}

// A ring on the flight path counts once, and the mission notes it.
{
  const plane = createAircraft();
  resetAircraft(plane, { pos: { x: 0, y: terrain.surface(0, -600) + 200, z: -600 } });
  plane.onGround = false;
  plane.speed = 80;
  plane.heading = 0;
  const mission = createMission(MISSION_DEFS[0], terrain, 1);
  mission.rings = [{ center: { x: 0, y: terrain.surface(0, -600) + 200, z: -500 }, radius: MISSION.ringRadius, normal: { x: 0, y: 0, z: 1 }, passed: false }];
  mission.ringIndex = 0;
  let passed = 0;
  for (let i = 0; i < 500; i++) {
    stepAircraft(plane, { ...noInput, throttleUp: true }, terrain, STEP);
    const events = updateMission(mission, plane, {}, STEP);
    passed += events.filter((e) => e.text.startsWith('RING')).length;
  }
  assert.equal(passed, 1, 'the ring should be counted exactly once');
  assert.equal(mission.ringIndex, 1);
  console.log('ring ok');
}

// Landing: a slow, shallow approach onto the pavement touches down and completes the sortie.
{
  const plane = createAircraft();
  resetAircraft(plane, {
    pos: { x: AIRSTRIP.x, y: AIRSTRIP.elevation + 8, z: AIRSTRIP.z - 300 },
    pitch: -0.02,
    speed: 50,
    throttle: 0,
    gear: true,
  });
  plane.onGround = false;
  const mission = createMission(MISSION_DEFS[2], terrain, 1);
  const events = fly(plane, 14, { ...noInput, pitch: -0.05, brake: true });
  assert.ok(events & EVENT_TOUCHDOWN, 'a shallow approach onto the runway should touch down');
  assert.ok(!(events & EVENT_CRASH), 'and should not crash');
  for (let i = 0; i < 600; i++) updateMission(mission, plane, {}, STEP);
  assert.equal(mission.outcome, 'success', 'the return mission is complete once the plane is down');
  console.log('landing ok');
}

// A crash: dives into the ridge wall.
{
  const plane = createAircraft();
  resetAircraft(plane, { pos: { x: 0, y: 900, z: -1500 }, heading: 1.0, pitch: -1.0, speed: 120 });
  plane.onGround = false;
  const events = fly(plane, 20, { ...noInput, pitch: -1 });
  assert.ok(events & EVENT_CRASH, 'flying into the ground should crash');
  assert.ok(plane.crashed && !plane.alive, 'the plane is marked crashed');
  console.log('crash ok');
}

console.log('all flight checks passed');





