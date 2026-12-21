// Small vector and scalar helpers shared by the flight model, the camera and the renderer.
// Vectors are plain {x, y, z} objects: the game makes few enough of them per frame that
// allocation is not the cost, and readable code matters more.

export const TAU = Math.PI * 2;

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (edge0, edge1, v) => {
  const t = clamp((v - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Wraps an angle to (-PI, PI]. */
export function wrapAngle(a) {
  a = (a + Math.PI) % TAU;
  if (a < 0) a += TAU;
  return a - Math.PI;
}

/** Moves `a` toward `b` by at most `maxStep`, taking the short way round. */
export function approachAngle(a, b, maxStep) {
  const d = wrapAngle(b - a);
  if (Math.abs(d) <= maxStep) return b;
  return a + Math.sign(d) * maxStep;
}

/** Moves a number toward a target by at most `maxStep`. */
export const approach = (a, b, maxStep) => (Math.abs(b - a) <= maxStep ? b : a + Math.sign(b - a) * maxStep);

export const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });
export const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
export const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const scale = (a, s) => ({ x: a.x * s, y: a.y * s, z: a.z * s });
export const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
export const cross = (a, b) => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
export const length = (a) => Math.hypot(a.x, a.y, a.z);
export function normalize(a) {
  const l = length(a);
  return l === 0 ? v3(0, 0, 0) : scale(a, 1 / l);
}
export const mix3 = (a, b, t) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t) });

/** Rotates vector `v` around unit axis `axis` by `angle` radians (Rodrigues). */
export function rotateAround(v, axis, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const d = dot(axis, v);
  const cr = cross(axis, v);
  return {
    x: v.x * c + cr.x * s + axis.x * d * (1 - c),
    y: v.y * c + cr.y * s + axis.y * d * (1 - c),
    z: v.z * c + cr.z * s + axis.z * d * (1 - c),
  };
}

/** Heading in degrees, 0 = north (+z), increasing clockwise (east is +90). */
export const headingDegrees = (forward) => {
  let deg = (Math.atan2(forward.x, forward.z) * 180) / Math.PI;
  if (deg < 0) deg += 360;
  return deg;
};

export const degrees = (rad) => (rad * 180) / Math.PI;
export const radians = (deg) => (deg * Math.PI) / 180;
export const formatInt = (n) => Math.round(n).toLocaleString('en-US');
