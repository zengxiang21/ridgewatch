// Every tuning number the simulation, the renderer and the HUD share in one place.
// World units are metres, seconds and radians; the HUD converts to knots and feet for display.

/** The logical picture the HUD and the vector art are laid out for; the canvas scales it to the window. */
export const VIEW = { width: 1280, height: 720, fovDegrees: 72 };

/** The world render runs at this smaller size into an ImageData, then is scaled up: the terrain is voxel space. */
export const RENDER_SCALE = 0.75;

/** The simulation's fixed step, in seconds: 120 updates a second, independent of the display's rate. */
export const STEP = 1 / 120;

/** A frame longer than this (a hidden tab, a stall) is dropped rather than replayed. */
export const MAX_FRAME = 0.25;

/** The heightfield: cells of this many metres, a square that many cells on a side. */
export const WORLD = {
  cells: 1024,
  cellSize: 8,
  seaLevel: 0,
  farClip: 3400,
  gridOrigin: -4096,
};

/** The Kestrel: a light single-engine rescue plane. Speeds in m/s, rates in rad/s. */
export const PLANE = {
  cruiseSpeed: 78,
  maxSpeed: 132,
  minFlyingSpeed: 44,
  stallSpeed: 33,
  throttleRate: 0.7,
  idleThrust: 34,
  maxThrust: 126,
  drag: 0.019,
  pitchRate: 0.95,
  rollRate: 2.5,
  yawRate: 0.6,
  pitchReturn: 0.22,
  rollReturn: 1.5,
  liftTurn: 1.05,
  gravity: 9.81,
  fuelCapacity: 100,
  fuelIdle: 0.16,
  fuelFull: 1.35,
  hull: 100,
  groundClearance: 2.2,
  gearDrag: 0.012,
  flapLift: 0.35,
  flapDrag: 0.02,
  brakeDrag: 0.9,
};

/** The chase camera: how far behind and above, and how quickly it settles behind the plane. */
export const CAMERA = {
  chaseBack: 23,
  chaseUp: 6.4,
  lookAhead: 26,
  lookUp: 2.2,
  rollFollow: 0.42,
  pitchFollow: 0.85,
  smoothing: 5.5,
  cockpitUp: 1.05,
  cockpitForward: 1.4,
  near: 1.2,
};

/** Runway: a strip on a plateau by the coast, its length along z. */
export const AIRSTRIP = {
  x: 0,
  z: 0,
  elevation: 148,
  halfLength: 330,
  halfWidth: 24,
  heading: 0,
};

/** Mission limits: fuel and time make each sortie a decision. */
export const MISSION = {
  ringRadius: 46,
  ringPassRadius: 34,
  ringTimeBonus: 12,
  dropRadius: 120,
  beaconLockSeconds: 2.5,
  beaconLockAltitude: 220,
};

/** How the world is coloured: one palette, so terrain, water and sky read as one style. */
export const PALETTE = {
  skyTop: [26, 52, 96],
  skyHorizon: [158, 190, 214],
  skyHaze: [196, 214, 226],
  sun: [255, 240, 206],
  fog: [176, 198, 214],
  waterDeep: [20, 58, 88],
  waterShallow: [64, 134, 142],
  waterFoam: [206, 224, 226],
  sand: [196, 178, 136],
  grass: [104, 130, 66],
  forest: [50, 86, 48],
  rock: [118, 108, 96],
  snow: [236, 238, 240],
};

