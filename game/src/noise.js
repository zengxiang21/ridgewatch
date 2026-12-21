// Seeded randomness and the value-noise field the terrain is made from. Everything here is
// deterministic for a seed, so a screenshot staged with ?seed=1 is the same ridge every time.

/** mulberry32: a small, fast, well-mixed 32-bit generator. */
export function createRandom(seed) {
  let a = seed >>> 0;
  return function random() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One integer hash: the lattice values of the noise, stable across runs and machines. */
function hash2(ix, iy, seed) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth value noise on the integer lattice, in [-1, 1]. */
export function valueNoise(x, y, seed = 0) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(x0, y0, seed);
  const b = hash2(x0 + 1, y0, seed);
  const c = hash2(x0, y0 + 1, seed);
  const d = hash2(x0 + 1, y0 + 1, seed);
  const top = a + (b - a) * ux;
  const bottom = c + (d - c) * ux;
  return (top + (bottom - top) * uy) * 2 - 1;
}

/** Fractal sum of value noise: `octaves` layers, each half as tall and twice as fine. */
export function fbm(x, y, octaves, seed = 0, gain = 0.5) {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  let fx = x;
  let fy = y;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise(fx, fy, seed + i * 101) * amp;
    norm += amp;
    amp *= gain;
    fx *= 2.03;
    fy *= 1.97;
  }
  return sum / norm;
}

/** Ridged noise: sharp crests where the field crosses zero, the shape of eroded mountain ranges. */
export function ridged(x, y, octaves, seed = 0) {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  let fx = x;
  let fy = y;
  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(valueNoise(fx, fy, seed + i * 71));
    sum += n * n * amp;
    norm += amp;
    amp *= 0.52;
    fx *= 2.11;
    fy *= 2.07;
  }
  return sum / norm;
}
