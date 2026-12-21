// Everything that stands in the world and is drawn over the terrain: the Kestrel from behind,
// the beacon rings, the runway and its approach lights, the drop zone, the distress beacon and
// the smoke and fire of a crash. All vector art at full resolution, in the same palette.
import { AIRSTRIP, MISSION, PLANE, VIEW } from './config.js';
import { TAU, clamp, cross, dot, normalize } from './math.js';
import { project } from './camera.js';

const CYAN = '#5fe7ff';
const GOLD = '#ffd166';
const AMBER = '#ffb347';

/** The plane from behind and above: fuselage, high wing, tail, fin, canopy, prop disc, gear. */
export function drawAircraft(ctx, plane) {
  const cx = VIEW.width / 2;
  const cy = VIEW.height * 0.63 + plane.pitch * 110;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.roll * 0.72);

  const hull = ctx.createLinearGradient(0, -90, 0, 80);
  hull.addColorStop(0, '#eef2f7');
  hull.addColorStop(0.45, '#c3ccd8');
  hull.addColorStop(1, '#7d8794');

  // The camera sits behind and above the tail: the nose points away, up the screen.
  // Prop disc: the blur of a turning prop, small at the far nose.
  if (plane.speed > 10 || !plane.onGround) {
    ctx.save();
    ctx.globalAlpha = 0.14 + plane.throttle * 0.14;
    ctx.fillStyle = '#dff3ff';
    ctx.beginPath();
    ctx.ellipse(0, -86, 64, 9, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // Wing: swept back from the root, tips lower on screen (nearer the camera), dihedral.
  ctx.beginPath();
  ctx.moveTo(-44, -22);
  ctx.lineTo(-174, 4);
  ctx.lineTo(-168, 24);
  ctx.lineTo(-40, 6);
  ctx.lineTo(40, 6);
  ctx.lineTo(168, 24);
  ctx.lineTo(174, 4);
  ctx.lineTo(44, -22);
  ctx.closePath();
  const wingGrad = ctx.createLinearGradient(0, -22, 0, 26);
  wingGrad.addColorStop(0, '#e4eaf1');
  wingGrad.addColorStop(1, '#8b95a2');
  ctx.fillStyle = wingGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,38,48,0.55)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Flaps, down behind the wing when extended.
  if (plane.flaps > 0.05) {
    const drop = 8 + plane.flaps * 14;
    ctx.beginPath();
    ctx.moveTo(-118, 18);
    ctx.lineTo(118, 18);
    ctx.lineTo(110, 18 + drop);
    ctx.lineTo(-110, 18 + drop);
    ctx.closePath();
    ctx.fillStyle = '#a9b3c0';
    ctx.fill();
    ctx.stroke();
  }

  // Tailplane, then the fin standing up from the tail toward the camera.
  ctx.beginPath();
  ctx.moveTo(-80, 54);
  ctx.lineTo(80, 54);
  ctx.lineTo(74, 68);
  ctx.lineTo(-74, 68);
  ctx.closePath();
  ctx.fillStyle = '#b9c2ce';
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,38,48,0.5)';
  ctx.stroke();

  // Fuselage: tapered, widest at the wing, pointed at the nose.
  ctx.beginPath();
  ctx.moveTo(0, -72);
  ctx.bezierCurveTo(12, -58, 18, -34, 19, -6);
  ctx.bezierCurveTo(21, 26, 17, 52, 11, 74);
  ctx.lineTo(-11, 74);
  ctx.bezierCurveTo(-17, 52, -21, 26, -19, -6);
  ctx.bezierCurveTo(-18, -34, -12, -58, 0, -72);
  ctx.closePath();
  ctx.fillStyle = hull;
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,38,48,0.6)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // The fin, nearest the camera, in the rescue livery's red.
  ctx.beginPath();
  ctx.moveTo(-7, 74);
  ctx.lineTo(-3, 18);
  ctx.lineTo(4, 18);
  ctx.lineTo(8, 74);
  ctx.closePath();
  const finGrad = ctx.createLinearGradient(0, 78, 0, 18);
  finGrad.addColorStop(0, '#a4322a');
  finGrad.addColorStop(1, '#e2584a');
  ctx.fillStyle = finGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,38,48,0.5)';
  ctx.stroke();
  ctx.fillStyle = '#f2f4f6';
  ctx.fillRect(-4, 44, 9, 8);

  // Canopy glass, catching the sky.
  ctx.beginPath();
  ctx.ellipse(0, -34, 11, 20, 0, 0, TAU);
  const glass = ctx.createLinearGradient(-10, -50, 10, -14);
  glass.addColorStop(0, '#9fd4e8');
  glass.addColorStop(0.5, '#2b4a63');
  glass.addColorStop(1, '#16232f');
  ctx.fillStyle = glass;
  ctx.fill();
  ctx.strokeStyle = 'rgba(230,245,255,0.7)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Engine exhaust glow with the throttle.
  if (plane.throttle > 0.2) {
    ctx.save();
    ctx.globalAlpha = 0.22 + plane.throttle * 0.3;
    ctx.fillStyle = AMBER;
    ctx.beginPath();
    ctx.ellipse(0, 2, 4, 8 + plane.throttle * 5, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // Fixed gear and wheels under the wing.
  if (plane.gear) {
    for (const side of [-1, 1]) {
      ctx.strokeStyle = '#6f7883';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(side * 46, 8);
      ctx.lineTo(side * 54, 34);
      ctx.stroke();
      ctx.fillStyle = '#23282e';
      ctx.beginPath();
      ctx.ellipse(side * 54, 38, 10, 8, 0, 0, TAU);
      ctx.fill();
    }
  }

  // Nav lights: red to port, green to starboard, and their glow.
  const lights = [
    [-172, 12, '#ff4b4b'],
    [172, 12, '#4bff8a'],
  ];
  for (const [x, y, color] of lights) {
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.shadowColor = color;
    ctx.shadowBlur = 16;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, 3.6, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

/** A beacon ring: a 3D circle projected point by point, so it is an ellipse from any angle. */
export function drawRing(ctx, camera, ring, { highlight = false, passed = false } = {}) {
  const right = normalize(cross({ x: 0, y: 1, z: 0 }, ring.normal));
  const up = normalize(cross(ring.normal, right));
  const points = [];
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * TAU;
    const c = Math.cos(a) * ring.radius;
    const s = Math.sin(a) * ring.radius;
    const p = {
      x: ring.center.x + right.x * c + up.x * s,
      y: ring.center.y + right.y * c + up.y * s,
      z: ring.center.z + right.z * c + up.z * s,
    };
    const projected = project(camera, p);
    if (!projected) return;
    points.push(projected);
  }
  const color = passed ? '#5b6b78' : highlight ? GOLD : CYAN;
  ctx.save();
  ctx.lineJoin = 'round';
  for (const [width, alpha] of [
    [12, 0.16],
    [5, 0.45],
    [2, 1],
  ]) {
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();
  const center = project(camera, ring.center);
  if (center) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.9;
    ctx.font = '600 14px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${(center.distance / 1000).toFixed(2)} km`, center.x, center.y - ring.radius * center.scale - 10);
    ctx.restore();
  }
}

/** The runway: asphalt, centreline, threshold bars, edge lights and the approach light line. */
export function drawRunway(ctx, camera, terrain) {
  const y = AIRSTRIP.elevation + 0.4;
  const corners = [
    { x: AIRSTRIP.x - AIRSTRIP.halfWidth, y, z: AIRSTRIP.z - AIRSTRIP.halfLength },
    { x: AIRSTRIP.x + AIRSTRIP.halfWidth, y, z: AIRSTRIP.z - AIRSTRIP.halfLength },
    { x: AIRSTRIP.x + AIRSTRIP.halfWidth, y, z: AIRSTRIP.z + AIRSTRIP.halfLength },
    { x: AIRSTRIP.x - AIRSTRIP.halfWidth, y, z: AIRSTRIP.z + AIRSTRIP.halfLength },
  ].map((p) => project(camera, p));
  if (corners.some((c) => !c)) return;
  ctx.save();
  ctx.beginPath();
  corners.forEach((c, i) => (i === 0 ? ctx.moveTo(c.x, c.y) : ctx.lineTo(c.x, c.y)));
  ctx.closePath();
  ctx.fillStyle = '#3a3f45';
  ctx.fill();
  ctx.strokeStyle = 'rgba(240,240,230,0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Centreline dashes, drawn as short quads along the strip.
  for (let z = -AIRSTRIP.halfLength + 30; z < AIRSTRIP.halfLength - 30; z += 60) {
    const a = project(camera, { x: AIRSTRIP.x - 1.6, y, z });
    const b = project(camera, { x: AIRSTRIP.x + 1.6, y, z });
    const c = project(camera, { x: AIRSTRIP.x + 1.6, y, z: z + 30 });
    const d = project(camera, { x: AIRSTRIP.x - 1.6, y, z: z + 30 });
    if (!a || !b || !c || !d) continue;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.lineTo(d.x, d.y);
    ctx.closePath();
    ctx.fillStyle = 'rgba(238,238,226,0.75)';
    ctx.fill();
  }

  // Threshold bars at both ends: short painted stripes, their size following the perspective.
  for (const end of [-1, 1]) {
    for (let i = -4; i <= 4; i++) {
      const x = AIRSTRIP.x + i * 5;
      const z = AIRSTRIP.z + end * (AIRSTRIP.halfLength - 18);
      const p = project(camera, { x, y, z });
      if (!p) continue;
      ctx.fillStyle = 'rgba(240,240,228,0.8)';
      const w = Math.max(1.2, 1.8 * p.scale);
      const h = Math.max(2, 26 * p.scale);
      ctx.fillRect(p.x - w / 2, p.y - h, w, h);
    }
  }

  // Approach lights leading in from the south, brighter near the threshold.
  for (let z = -AIRSTRIP.halfLength - 40; z > -AIRSTRIP.halfLength - 320; z -= 26) {
    const p = project(camera, { x: AIRSTRIP.x, y: AIRSTRIP.elevation + 1, z });
    if (!p) continue;
    const near = 1 - (-z - AIRSTRIP.halfLength - 40) / 300;
    ctx.save();
    ctx.globalAlpha = 0.35 + near * 0.6;
    ctx.fillStyle = near > 0.55 ? '#f6f2d8' : AMBER;
    ctx.shadowColor = near > 0.55 ? '#f6f2d8' : AMBER;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(p.x, p.y, clamp(2.6 * p.scale * 8, 1.5, 5), 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  void terrain;
}

/** The rescue beacon: a glowing column of light and a ring on the ground. */
export function drawBeacon(ctx, camera, beacon, locked) {
  const base = project(camera, { x: beacon.x, y: beacon.y + 1, z: beacon.z });
  const top = project(camera, { x: beacon.x, y: beacon.y + 260, z: beacon.z });
  if (!base || !top) return;
  const color = locked ? '#7dff9b' : '#ff7b5c';
  const grad = ctx.createLinearGradient(base.x, base.y, top.x, top.y);
  grad.addColorStop(0, `${color}`);
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.save();
  ctx.globalAlpha = 0.7;
  ctx.strokeStyle = grad;
  ctx.lineWidth = clamp(26 * base.scale * 10, 4, 40);
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.lineTo(top.x, top.y);
  ctx.stroke();
  ctx.globalAlpha = 0.9;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(base.x, base.y, clamp(46 * base.scale * 8, 8, 90), clamp(16 * base.scale * 8, 3, 30), 0, 0, TAU);
  ctx.stroke();
  ctx.restore();
}

/** The drop zone: a dashed circle laid on the ground, in the mission's colour. */
export function drawDropZone(ctx, camera, zone, terrain) {
  const color = zone.hit ? '#7dff9b' : '#ffd166';
  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * TAU;
    const x = zone.x + Math.cos(a) * zone.radius;
    const z = zone.z + Math.sin(a) * zone.radius;
    const p = project(camera, { x, y: terrain.surface(x, z) + 1.5, z });
    if (!p) return;
    pts.push(p);
  }
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.stroke();
  ctx.setLineDash([]);
  const center = project(camera, { x: zone.x, y: terrain.surface(zone.x, zone.z) + 2, z: zone.z });
  if (center) {
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.18;
    ctx.beginPath();
    ctx.ellipse(center.x, center.y, Math.max(4, 8 * center.scale * 8), Math.max(2, 3 * center.scale * 8), 0, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/** The windsock beside the threshold: a pole, and the sock streaming with the breeze. */
export function drawWindsock(ctx, camera) {
  const x = AIRSTRIP.x + 52;
  const z = AIRSTRIP.z - AIRSTRIP.halfLength + 34;
  const base = project(camera, { x, y: AIRSTRIP.elevation, z });
  const top = project(camera, { x, y: AIRSTRIP.elevation + 7, z });
  const tip = project(camera, { x: x + 9, y: AIRSTRIP.elevation + 6.2, z: z - 1 });
  if (!base || !top || !tip) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(220,226,232,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.lineTo(top.x, top.y);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(top.x, top.y - 3);
  ctx.lineTo(tip.x, tip.y - 5);
  ctx.lineTo(tip.x, tip.y + 3);
  ctx.lineTo(top.x, top.y + 4);
  ctx.closePath();
  ctx.fillStyle = '#ff8a3d';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

/** Smoke, fire and debris: each particle a projected disc that grows and fades. */
export function drawParticles(ctx, camera, particles) {
  for (const p of particles) {
    const s = project(camera, p.pos);
    if (!s) continue;
    const life = clamp(p.life / p.maxLife, 0, 1);
    ctx.save();
    ctx.globalAlpha = life * p.alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(s.x, s.y, Math.max(1, p.size * s.scale * 8 * (1.6 - life)), 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

/** The little heading tape's target marker and off-screen arrows are the HUD's job; this is the 3D screen-space reticle. */
export function drawTargetMarker(ctx, camera, target) {
  const p = project(camera, target);
  if (!p) return;
  ctx.save();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1.6;
  const r = 16;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - r);
  ctx.lineTo(p.x + r, p.y);
  ctx.lineTo(p.x, p.y + r);
  ctx.lineTo(p.x - r, p.y);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

export { PLANE, MISSION, dot };



