// The world under the wings: a heightfield of mountain ridges, a forested shore and the sea,
// sampled once into a grid the renderer and the flight model both read. One style from the
// palette in config.js, so snow, rock, forest and water read as the same landscape.
import { AIRSTRIP, PALETTE, WORLD } from './config.js';
import { clamp, lerp, smoothstep } from './math.js';
import { fbm, ridged } from './noise.js';

/** The grid the analytic field is baked into: 1024 x 1024 cells of 8 m, covering the world square. */
const N = 1024;
const CELL = 8;
const ORIGIN = -4096;

/** Where the sun is, for the baked shading: low over the southern ridges, a late-afternoon light. */
export const SUN_DIR = { x: -0.42, y: 0.36, z: -0.83 };

/** The analytic terrain: ridges, a coast to the west, a river valley and the airstrip plateau. */
export function heightAt(x, z, seed) {
  const nx = x / 1500;
  const nz = z / 1500;
  const base = fbm(nx, nz, 4, seed) * 250;
  const ridge = Math.pow(ridged(nx * 1.55 + 3.1, nz * 1.55 - 7.7, 4, seed + 17), 1.35) * 760;
  let h = 170 + base + ridge;

  // A river cuts a valley down from the northern ridges to the coast.
  const riverZ = 620 + Math.sin(x / 900) * 640;
  const river = 1 - smoothstep(0, 260, Math.abs(z - riverZ));
  h = lerp(h, Math.min(h, 40) - 18, river * 0.85);

  // The sea lies to the west; the shore falls away over a long, gentle shelf.
  const coast = smoothstep(-250, -2100, x + z * 0.22);
  h = lerp(h, h * 0.1 - 190, coast);

  // A flat shelf for the airstrip, blended into the mountain foot around it.
  const dx = Math.max(Math.abs(x - AIRSTRIP.x) - 130, 0);
  const dz = Math.max(Math.abs(z - AIRSTRIP.z) - 380, 0);
  const plateau = 1 - smoothstep(0, 340, Math.hypot(dx, dz));
  h = lerp(h, AIRSTRIP.elevation, plateau);

  return h;
}

const pack = (r, g, b, a = 255) => ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;

function mixColor(a, b, t) {
  return [
    Math.round(lerp(a[0], b[0], t)),
    Math.round(lerp(a[1], b[1], t)),
    Math.round(lerp(a[2], b[2], t)),
  ];
}

/** The ground colour at a height and slope: sand at the water, grass, forest, rock, snow. */
function groundColor(h, slope, light) {
  let c;
  if (h < 6) c = PALETTE.sand;
  else if (h < 120) c = mixColor(PALETTE.sand, PALETTE.grass, smoothstep(6, 120, h));
  else if (h < 330) c = mixColor(PALETTE.grass, PALETTE.forest, smoothstep(120, 330, h));
  else if (h < 600) c = mixColor(PALETTE.forest, PALETTE.rock, smoothstep(330, 600, h));
  else c = mixColor(PALETTE.rock, PALETTE.snow, smoothstep(600, 820, h));
  // Steep faces show bare rock whatever their height.
  c = mixColor(c, PALETTE.rock, clamp(slope * 1.7 - 0.35, 0, 0.75));
  // Baked sunlight: the slope's normal against the sun, plus a little sky for the shaded side.
  const shade = 0.52 + 0.48 * clamp(light, 0, 1);
  return pack(
    clamp(Math.round(c[0] * shade), 0, 255),
    clamp(Math.round(c[1] * shade), 0, 255),
    clamp(Math.round(c[2] * shade), 0, 255),
  );
}

/**
 * Bakes the heightfield and its shaded colours into typed arrays once, and answers height and
 * colour queries by bilinear and nearest lookup: the renderer asks for hundreds of thousands of
 * samples a frame, so this is the hot path and stays a pair of arrays.
 */
export function buildTerrain(seed) {
  const heights = new Float32Array(N * N);
  for (let gz = 0; gz < N; gz++) {
    const z = ORIGIN + (gz + 0.5) * CELL;
    for (let gx = 0; gx < N; gx++) {
      heights[gz * N + gx] = heightAt(ORIGIN + (gx + 0.5) * CELL, z, seed);
    }
  }

  const colors = new Uint32Array(N * N);
  const sun = Math.hypot(SUN_DIR.x, SUN_DIR.y, SUN_DIR.z);
  for (let gz = 0; gz < N; gz++) {
    for (let gx = 0; gx < N; gx++) {
      const i = gz * N + gx;
      const h = heights[i];
      const hx = heights[gz * N + Math.min(gx + 1, N - 1)] - heights[gz * N + Math.max(gx - 1, 0)];
      const hz = heights[Math.min(gz + 1, N - 1) * N + gx] - heights[Math.max(gz - 1, 0) * N + gx];
      const nx = -hx;
      const ny = 2 * CELL;
      const nz = -hz;
      const nl = Math.hypot(nx, ny, nz) || 1;
      const light = (nx * SUN_DIR.x + ny * SUN_DIR.y + nz * SUN_DIR.z) / (nl * sun);
      const slope = 1 - ny / nl;
      colors[i] = groundColor(h, slope, light);
    }
  }

  /** Bilinear height at world (x, z); outside the baked square it clamps to the edge. */
  function height(x, z) {
    const fx = clamp((x - ORIGIN) / CELL - 0.5, 0, N - 1.001);
    const fz = clamp((z - ORIGIN) / CELL - 0.5, 0, N - 1.001);
    const ix = fx | 0;
    const iz = fz | 0;
    const tx = fx - ix;
    const tz = fz - iz;
    const i = iz * N + ix;
    const a = heights[i] * (1 - tx) + heights[i + 1] * tx;
    const b = heights[i + N] * (1 - tx) + heights[i + N + 1] * tx;
    return a * (1 - tz) + b * tz;
  }

  /** The baked ground colour nearest to world (x, z). */
  function color(x, z) {
    const gx = clamp(Math.round((x - ORIGIN) / CELL - 0.5), 0, N - 1);
    const gz = clamp(Math.round((z - ORIGIN) / CELL - 0.5), 0, N - 1);
    return colors[gz * N + gx];
  }

  /** The ground colour blended between the four nearest cells: smooth faces, no banding. */
  function colorSmooth(x, z) {
    const fx = clamp((x - ORIGIN) / CELL - 0.5, 0, N - 1.001);
    const fz = clamp((z - ORIGIN) / CELL - 0.5, 0, N - 1.001);
    const ix = fx | 0;
    const iz = fz | 0;
    const tx = fx - ix;
    const tz = fz - iz;
    const i = iz * N + ix;
    const c00 = colors[i];
    const c10 = colors[i + 1];
    const c01 = colors[i + N];
    const c11 = colors[i + N + 1];
    let result = 0;
    for (let shift = 0; shift < 24; shift += 8) {
      const a = (c00 >> shift) & 255;
      const b = (c10 >> shift) & 255;
      const c = (c01 >> shift) & 255;
      const d = (c11 >> shift) & 255;
      const top = a + (b - a) * tx;
      const bottom = c + (d - c) * tx;
      result |= Math.round(top + (bottom - top) * tz) << shift;
    }
    return result >>> 0;
  }

  /** How high the ground is at a spot, never below the sea: what a plane flies over. */
  function surface(x, z) {
    return Math.max(height(x, z), WORLD.seaLevel);
  }

  return { heights, colors, height, color, colorSmooth, surface, resolution: N, cellSize: CELL };
}


