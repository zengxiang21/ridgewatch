// The Kestrel's flight model: an arcade-honest single-engine plane. Throttle sets the thrust,
// bank turns the heading, pitch trades speed for height, fuel burns, the ground is unforgiving
// unless a landing is flown. The model is stepped at a fixed rate, so it always behaves the same.
import { AIRSTRIP, PLANE, WORLD } from './config.js';
import { clamp, approach, v3 } from './math.js';
import { planeBasis } from './camera.js';

export const EVENT_NONE = 0;
export const EVENT_TOUCHDOWN = 1;
export const EVENT_CRASH = 2;
export const EVENT_LIFTOFF = 4;
export const EVENT_STALL = 8;

export function createAircraft() {
  return {
    pos: v3(0, AIRSTRIP.elevation + 2, -AIRSTRIP.halfLength),
    heading: 0,
    pitch: 0,
    roll: 0,
    speed: 0,
    throttle: 0,
    fuel: PLANE.fuelCapacity,
    damage: 0,
    gear: true,
    flaps: 0,
    onGround: true,
    alive: true,
    crashed: false,
    verticalSpeed: 0,
    agl: 0,
    stall: false,
    bank: 0,
    distanceToStrip: 0,
    overRunway: false,
    bestLanding: null,
  };
}

/** Puts the plane back on the runway, engine idling, ready for a new sortie. */
export function resetAircraft(plane, start = {}) {
  plane.pos = start.pos ?? v3(AIRSTRIP.x, AIRSTRIP.elevation + PLANE.groundClearance, AIRSTRIP.z - AIRSTRIP.halfLength + 40);
  plane.heading = start.heading ?? 0;
  plane.pitch = start.pitch ?? 0;
  plane.roll = start.roll ?? 0;
  plane.speed = start.speed ?? 0;
  plane.throttle = start.throttle ?? 0;
  plane.fuel = start.fuel ?? PLANE.fuelCapacity;
  plane.damage = start.damage ?? 0;
  plane.gear = start.gear ?? true;
  plane.flaps = start.flaps ?? 0;
  plane.onGround = start.onGround ?? true;
  plane.alive = true;
  plane.crashed = false;
  plane.verticalSpeed = 0;
  plane.stall = false;
  plane.bank = 0;
  return plane;
}

/** True when (x, z) is over the strip's pavement. */
export function overRunway(x, z) {
  return Math.abs(x - AIRSTRIP.x) <= AIRSTRIP.halfWidth + 10 && Math.abs(z - AIRSTRIP.z) <= AIRSTRIP.halfLength + 20;
}

/**
 * One fixed step of the flight model. `input` is { pitch, roll, throttleUp, throttleDown, brake };
 * returns the EVENT_* flags of what happened in it.
 */
export function stepAircraft(plane, input, terrain, dt) {
  if (!plane.alive) return EVENT_NONE;
  let events = EVENT_NONE;

  const ground = terrain.surface(plane.pos.x, plane.pos.z);
  const agl = plane.pos.y - ground;
  plane.agl = agl;
  plane.overRunway = overRunway(plane.pos.x, plane.pos.z);
  plane.distanceToStrip = Math.hypot(plane.pos.x - AIRSTRIP.x, plane.pos.z - AIRSTRIP.z);

  // Throttle and fuel: the tank is the mission's clock.
  const throttleTarget = clamp(plane.throttle + ((input.throttleUp ? 1 : 0) - (input.throttleDown ? 1 : 0)) * PLANE.throttleRate * dt, 0, 1);
  plane.throttle = throttleTarget;
  const burning = plane.fuel > 0;
  if (burning) {
    plane.fuel = Math.max(0, plane.fuel - (PLANE.fuelIdle + plane.throttle * (PLANE.fuelFull - PLANE.fuelIdle)) * dt);
  }

  // Control authority falls off as the plane slows: a slow plane answers lazily.
  const authority = clamp(plane.speed / 62, 0.32, 1.15);
  plane.stall = !plane.onGround && plane.speed < PLANE.stallSpeed;

  if (plane.onGround) {
    // On the ground: the nose stays level, the wings level, and speed follows the throttle and brakes.
    plane.pitch = approach(plane.pitch, 0, 1.4 * dt);
    plane.roll = approach(plane.roll, 0, 2.4 * dt);
    plane.heading += input.roll * 0.35 * clamp(plane.speed / 30, 0, 1) * dt;
    const thrust = burning ? PLANE.idleThrust + plane.throttle * (PLANE.maxThrust - PLANE.idleThrust) : 0;
    const decel = input.brake ? PLANE.brakeDrag * 42 : 0.9;
    plane.speed = clamp(plane.speed + (thrust * 0.55 - decel - plane.speed * 0.02) * dt, 0, PLANE.maxSpeed);
    plane.pos.y = ground + PLANE.groundClearance;
    plane.verticalSpeed = 0;
    if (plane.speed > 46 && input.pitch > 0.35 && agl >= PLANE.groundClearance - 0.4) {
      plane.onGround = false;
      plane.pitch = 0.14;
      plane.pos.y = ground + PLANE.groundClearance + 1.5;
      events |= EVENT_LIFTOFF;
    }
  } else {
    // In the air: bank, pitch and thrust, then the ground's verdict on where that put us.
    const bankTarget = input.roll * 1.15;
    plane.roll = approach(plane.roll, bankTarget, PLANE.rollRate * authority * dt);
    if (input.roll === 0) plane.roll = approach(plane.roll, 0, PLANE.rollReturn * dt * 0.35);

    const pitchInput = plane.stall ? input.pitch * 0.4 : input.pitch;
    plane.pitch += pitchInput * PLANE.pitchRate * authority * dt;
    // Hands off, the nose eases back to level; holding the key keeps the attitude you set.
    if (pitchInput === 0) plane.pitch = approach(plane.pitch, 0, PLANE.pitchReturn * dt);
    plane.pitch = clamp(plane.pitch, -1.0, 1.0);

    const thrust = burning ? PLANE.idleThrust + plane.throttle * (PLANE.maxThrust - PLANE.idleThrust) : 0;
    const drag = PLANE.drag + (plane.gear ? PLANE.gearDrag : 0) + plane.flaps * PLANE.flapDrag;
    const accel = thrust - drag * plane.speed * plane.speed - PLANE.gravity * Math.sin(plane.pitch) * 1.6;
    plane.speed = clamp(plane.speed + accel * dt, 0, PLANE.maxSpeed);

    // Banked flight turns the heading; the slower the plane, the wider the turn.
    const turn = Math.sin(plane.roll) * PLANE.liftTurn * clamp(plane.speed / 70, 0.35, 1.15);
    plane.heading += turn * dt;
    // A stalled wing drops the nose.
    if (plane.stall) plane.pitch -= 0.9 * dt;

    const basis = planeBasis(plane);
    const lift = Math.cos(plane.roll) * Math.cos(plane.pitch);
    plane.pos.x += basis.forward.x * plane.speed * dt;
    plane.pos.z += basis.forward.z * plane.speed * dt;
    plane.pos.y += (basis.forward.y * plane.speed + (1 - lift) * -14) * dt;
    plane.verticalSpeed = basis.forward.y * plane.speed;
  }

  // Ground contact: a landing only counts on the pavement, slow, flat and with the gear down.
  const groundNow = terrain.surface(plane.pos.x, plane.pos.z);
  const aglNow = plane.pos.y - groundNow;
  if (!plane.onGround && aglNow <= PLANE.groundClearance && plane.verticalSpeed <= 0.5) {
    const soft = plane.verticalSpeed > -6.5 && plane.speed < 92 && Math.abs(plane.roll) < 0.3 && Math.abs(plane.pitch) < 0.22;
    if (plane.gear && plane.overRunway && soft) {
      plane.onGround = true;
      plane.pos.y = groundNow + PLANE.groundClearance;
      plane.pitch = 0;
      plane.roll = 0;
      plane.damage = clamp(plane.damage + (plane.verticalSpeed < -4 ? 12 : plane.verticalSpeed < -2 ? 5 : 0), 0, 100);
      events |= EVENT_TOUCHDOWN;
    } else {
      plane.alive = false;
      plane.crashed = true;
      plane.damage = 100;
      events |= EVENT_CRASH;
    }
  }
  if (aglNow < 0.5 && plane.alive) {
    plane.pos.y = groundNow + 0.5;
  }

  if (plane.damage >= 100 && !plane.crashed) {
    plane.alive = false;
    plane.crashed = true;
    events |= EVENT_CRASH;
  }
  return events;
}

