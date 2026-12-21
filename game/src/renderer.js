// The 3D view: a voxel-space renderer over the baked heightfield, drawn into an ImageData a
// column at a time, then scaled to the canvas. Each column marches a ray across the terrain,
// stacking the ridges it meets (shaded, fogged) and leaving the sky above them: mountains,
// coastline and haze read as one landscape in the same palette.
import { PALETTE, RENDER_SCALE, VIEW, WORLD } from './config.js';
import { clamp, dot, normalize, smoothstep } from './math.js';
import { SUN_DIR } from './terrain.js';

const pack = (r, g, b, a = 255) => ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;

const FOG = PALETTE.fog;
const SKY_TOP = PALETTE.skyTop;
const SKY_HORIZON = PALETTE.skyHorizon;
const SUN = PALETTE.sun;
const WATER_DEEP = PALETTE.waterDeep;
const WATER_SHALLOW = PALETTE.waterShallow;
const WATER_FOAM = PALETTE.waterFoam;

const mixBytes = (a, b, t) => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const internal = document.createElement('canvas');
  internal.width = Math.round(VIEW.width * RENDER_SCALE);
  internal.height = Math.round(VIEW.height * RENDER_SCALE);
  const ictx = internal.getContext('2d');
  const image = ictx.createImageData(internal.width, internal.height);
  const pixels = new Uint32Array(image.data.buffer);
  const W = internal.width;
  const H = internal.height;
  const rowColor = new Uint32Array(H);
  const sunDir = normalize(SUN_DIR);

  // The water's colours by depth, and the fog's, mixed once into small tables.
  const waterTable = new Array(32);
  for (let i = 0; i < 32; i++) {
    const t = i / 31;
    waterTable[i] = pack(...mixBytes(WATER_SHALLOW, WATER_DEEP, t).map(Math.round));
  }
  const fogTable = new Array(64);
  for (let i = 0; i < 64; i++) {
    const t = i / 63;
    fogTable[i] = t;
  }

  function fogMix(color, t) {
    const f = clamp(t, 0, 1) * 0.92;
    const r = color & 255;
    const g = (color >> 8) & 255;
    const b = (color >> 16) & 255;
    return pack(
      Math.round(r + (FOG[0] - r) * f),
      Math.round(g + (FOG[1] - g) * f),
      Math.round(b + (FOG[2] - b) * f),
    );
  }

  /** The sky's colour for a row, from its elevation above the horizon to the zenith. */
  function fillSkyRows(pitch) {
    const focal = (VIEW.width / 2) / Math.tan((VIEW.fovDegrees * Math.PI) / 360) * RENDER_SCALE;
    for (let y = 0; y < H; y++) {
      const angle = Math.atan2(H / 2 - y, focal) + pitch;
      const t = clamp(angle / 0.95, 0, 1);
      const c = mixBytes(SKY_HORIZON, SKY_TOP, Math.pow(t, 0.72));
      rowColor[y] = pack(Math.round(c[0]), Math.round(c[1]), Math.round(c[2]));
    }
  }

  /** Renders the terrain and sky for one camera pose into the pixel buffer. */
  function renderTerrain(camera, terrain) {
    const focal = camera.focal * RENDER_SCALE;
    const cx = W / 2;
    const cy = H / 2;
    const F = camera.forward;
    const R = camera.right;
    const U = camera.up;
    const P = camera.position;
    const pitch = Math.asin(clamp(F.y, -1, 1));
    fillSkyRows(pitch);

    // The sun, if it is in front of the camera, for the glow that is painted into the sky.
    let sunX = -1e9;
    let sunY = -1e9;
    const sunZ = dot(sunDir, F);
    if (sunZ > 0.05) {
      const sx = dot(sunDir, R) / sunZ;
      const sy = dot(sunDir, U) / sunZ;
      sunX = cx + focal * sx;
      sunY = cy - focal * sy;
    }
    const sunR = 220;
    const sunR2 = sunR * sunR;
    const discR = 30;

    const maxTerrain = 1100;
    const tStart = 2;
    const tEnd = WORLD.farClip;

    for (let x = 0; x < W; x++) {
      const offset = (x - cx) / focal;
      let dx = F.x + R.x * offset;
      let dy = F.y + R.y * offset;
      let dz = F.z + R.z * offset;
      const inv = 1 / Math.hypot(dx, dy, dz);
      dx *= inv;
      dy *= inv;
      dz *= inv;

      // How far the ray can go before it is above everything there is: the rest is sky.
      let far = tEnd;
      if (dy > 0.0001) far = Math.min(far, Math.max(0, (maxTerrain + 200 - P.y) / dy));

      let lastY = H;
      let t = tStart;
      let dt = 1.6;
      while (t < far && lastY > 0) {
        const px = P.x + dx * t;
        const pz = P.z + dz * t;
        const h = terrain.height(px, pz);
        const surfaceY = h < WORLD.seaLevel ? WORLD.seaLevel : h;
        const relx = px - P.x;
        const rely = surfaceY - P.y;
        const relz = pz - P.z;
        const zc = relx * F.x + rely * F.y + relz * F.z;
        if (zc > 0.8) {
          const yc = relx * U.x + rely * U.y + relz * U.z;
          const sy = cy - (focal * yc) / zc;
          if (sy < lastY) {
            const top = sy < 0 ? 0 : sy | 0;
            const bottom = lastY > H ? H : lastY | 0;
            let color;
            if (h < WORLD.seaLevel) {
              const depth = clamp(-h / 260, 0, 1);
              color = fogMix(waterTable[(depth * 31) | 0], t / 5200);
            } else {
              color = fogMix(terrain.colorSmooth(px, pz), t / 5200);
            }
            for (let y = top; y < bottom; y++) pixels[y * W + x] = color;
            lastY = top;
          }
        }
        t += dt;
        dt = dt * 1.028 + 0.35;
      }

      // Sky above whatever the march left standing, with the sun's disc and glow in it.
      const top = lastY > H ? H : lastY | 0;
      const inSun = x > sunX - sunR && x < sunX + sunR;
      for (let y = 0; y < top; y++) {
        let c = rowColor[y];
        if (inSun) {
          const ddx = x - sunX;
          const ddy = y - sunY;
          const d2 = ddx * ddx + ddy * ddy;
          if (d2 < sunR2) {
            const d = Math.sqrt(d2);
            const glow = Math.pow(1 - d / sunR, 2.0) * 1.0;
            const disc = d < discR ? 1 : 0;
            const a = Math.max(glow, disc);
            const r = c & 255;
            const g = (c >> 8) & 255;
            const b = (c >> 16) & 255;
            c = pack(
              Math.round(r + (SUN[0] - r) * a),
              Math.round(g + (SUN[1] - g) * a),
              Math.round(b + (SUN[2] - b) * a),
            );
          }
        }
        pixels[y * W + x] = c;
      }
    }
    ictx.putImageData(image, 0, 0);
  }

  return {
    ctx,
    internal,
    width: W,
    height: H,
    renderTerrain,
    /** Paints the terrain buffer onto the visible canvas, scaled to its logical size. */
    present() {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(internal, 0, 0, VIEW.width, VIEW.height);
    },
  };
}

export { smoothstep };



