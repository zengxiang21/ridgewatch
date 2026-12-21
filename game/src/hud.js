// The instrument panel: the compass tape, the airspeed and altitude tapes, the horizon and
// pitch ladder, the engine panel, the mission card and the warnings. Everything is laid out in
// the logical 1280x720 space and drawn in the same style, so the panel reads as one cockpit.
import { PLANE, VIEW } from './config.js';
import { clamp, headingDegrees } from './math.js';

const FONT = '"Segoe UI", system-ui, sans-serif';
const MONO = 'Consolas, "Cascadia Mono", monospace';
const GREEN = 'rgba(140, 235, 190, 0.92)';
const AMBER = 'rgba(255, 190, 90, 0.95)';
const RED = 'rgba(255, 110, 100, 0.95)';
const WHITE = 'rgba(238, 246, 250, 0.94)';
const DIM = 'rgba(190, 220, 230, 0.55)';
const PANEL = 'rgba(9, 18, 26, 0.55)';
const EDGE = 'rgba(150, 220, 235, 0.32)';

function panel(ctx, x, y, w, h, radius = 8) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = EDGE;
  ctx.lineWidth = 1;
  ctx.stroke();
}

function label(ctx, text, x, y, { size = 11, color = DIM, align = 'left', font = FONT, weight = '600' } = {}) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
}

const KNOTS = 1.94384;
const FEET = 3.28084;

/** The compass ribbon: a window of +/-60 degrees around the heading, with cardinal letters. */
function drawCompass(ctx, heading) {
  const w = 560;
  const h = 38;
  const x = VIEW.width / 2 - w / 2;
  const y = 22;
  panel(ctx, x, y, w, h);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  const pxPerDeg = w / 120;
  for (let d = Math.floor((heading - 62) / 5) * 5; d <= heading + 62; d += 5) {
    const px = VIEW.width / 2 + (d - heading) * pxPerDeg;
    const norm = ((d % 360) + 360) % 360;
    const major = norm % 30 === 0;
    ctx.strokeStyle = major ? WHITE : DIM;
    ctx.lineWidth = major ? 1.6 : 1;
    ctx.beginPath();
    ctx.moveTo(px, y + h - (major ? 16 : 10));
    ctx.lineTo(px, y + h);
    ctx.stroke();
    if (major) {
      const name = norm === 0 ? 'N' : norm === 90 ? 'E' : norm === 180 ? 'S' : norm === 270 ? 'W' : String(norm / 10).padStart(2, '0');
      label(ctx, name, px, y + 18, { size: norm % 90 === 0 ? 14 : 12, color: norm % 90 === 0 ? WHITE : DIM, align: 'center', font: MONO });
    }
  }
  ctx.restore();
  // The caret and the heading readout.
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(VIEW.width / 2, y + h + 8);
  ctx.lineTo(VIEW.width / 2 - 5, y + h + 1);
  ctx.lineTo(VIEW.width / 2 + 5, y + h + 1);
  ctx.closePath();
  ctx.fill();
  label(ctx, `HDG ${String(Math.round(heading)).padStart(3, '0')}`, VIEW.width / 2, y + h + 22, { size: 12, color: WHITE, align: 'center', font: MONO });
}

/** One vertical tape: tick marks around the current value, a boxed readout, and a unit label. */
function drawTape(ctx, x, y, h, value, { step, major, unit, color = WHITE, span }) {
  panel(ctx, x, y, 74, h, 6);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, 74, h);
  ctx.clip();
  const pxPerUnit = h / span;
  const first = Math.ceil((value - span / 2) / step) * step;
  for (let v = first; v <= value + span / 2; v += step) {
    if (v < 0) continue;
    const py = y + h / 2 - (v - value) * pxPerUnit;
    const isMajor = v % major === 0;
    ctx.strokeStyle = isMajor ? WHITE : DIM;
    ctx.lineWidth = isMajor ? 1.4 : 1;
    ctx.beginPath();
    ctx.moveTo(x + 74 - (isMajor ? 16 : 9), py);
    ctx.lineTo(x + 74, py);
    ctx.stroke();
    if (isMajor) label(ctx, String(v), x + 50, py + 4, { size: 11, color: DIM, align: 'right', font: MONO });
  }
  ctx.restore();
  // The boxed current value.
  ctx.beginPath();
  ctx.roundRect(x - 8, y + h / 2 - 15, 92, 30, 4);
  ctx.fillStyle = 'rgba(6, 14, 20, 0.85)';
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  label(ctx, String(Math.round(value)), x + 40, y + h / 2 + 6, { size: 18, color, align: 'center', font: MONO, weight: '700' });
  label(ctx, unit, x + 38, y + h + 16, { size: 10, color: DIM, align: 'center' });
}

/** The horizon and pitch ladder: lines every 5 degrees, the horizon longer, the roll pointer above. */
function drawPitchLadder(ctx, plane) {
  const cx = VIEW.width / 2;
  const cy = VIEW.height / 2 + 40;
  const span = 300;
  const pxPerRad = 520;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.roll * 0.55);
  ctx.strokeStyle = 'rgba(200, 240, 250, 0.55)';
  ctx.lineWidth = 1.4;
  for (let deg = -30; deg <= 30; deg += 5) {
    if (deg === 0) continue;
    const y = (deg - (plane.pitch * 180) / Math.PI) * (pxPerRad / 57.3) * -1;
    if (Math.abs(y) > 190) continue;
    const w = deg % 10 === 0 ? span * 0.5 : span * 0.28;
    const gap = 60;
    ctx.globalAlpha = clamp(1 - Math.abs(y) / 240, 0.1, 0.42);
    ctx.beginPath();
    ctx.moveTo(-w - gap / 2, y);
    ctx.lineTo(-gap / 2, y);
    ctx.moveTo(gap / 2, y);
    ctx.lineTo(w + gap / 2, y);
    ctx.stroke();
    if (deg % 10 === 0) {
      label(ctx, String(Math.abs(deg)), -w - gap / 2 - 6, y + 4, { size: 10, color: DIM, align: 'right', font: MONO });
      label(ctx, String(Math.abs(deg)), w + gap / 2 + 6, y + 4, { size: 10, color: DIM, align: 'left', font: MONO });
    }
  }
  // The horizon itself, when in view.
  const hy = plane.pitch * (pxPerRad / 57.3);
  if (Math.abs(hy) < 220) {
    ctx.globalAlpha = 0.8;
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-span, hy);
    ctx.lineTo(-80, hy);
    ctx.moveTo(80, hy);
    ctx.lineTo(span, hy);
    ctx.stroke();
  }
  ctx.restore();

  // The bank scale above the ladder and its pointer.
  const by = VIEW.height / 2 - 120;
  ctx.save();
  ctx.translate(cx, by);
  ctx.strokeStyle = DIM;
  ctx.lineWidth = 1.2;
  for (const deg of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) {
    const a = (deg * Math.PI) / 180 - Math.PI / 2;
    const r0 = 92;
    const r1 = deg % 30 === 0 ? 104 : 98;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
    ctx.stroke();
  }
  ctx.rotate(plane.roll);
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(0, -96);
  ctx.lineTo(-5, -86);
  ctx.lineTo(5, -86);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** The engine panel: throttle, fuel and hull, each a bar with a label and a live number. */
function drawEnginePanel(ctx, plane) {
  const x = 40;
  const y = VIEW.height - 156;
  const w = 286;
  panel(ctx, x, y, w, 140);
  label(ctx, 'KESTREL  RESCUE  L-4', x + 14, y + 22, { size: 12, color: WHITE });
  const bars = [
    { name: 'THR', value: plane.throttle * 100, max: 100, color: GREEN, text: `${Math.round(plane.throttle * 100)}%` },
    { name: 'FUEL', value: plane.fuel, max: PLANE.fuelCapacity, color: plane.fuel < 20 ? RED : plane.fuel < 40 ? AMBER : GREEN, text: `${Math.round(plane.fuel)}%` },
    { name: 'HULL', value: 100 - plane.damage, max: 100, color: plane.damage > 60 ? RED : plane.damage > 30 ? AMBER : GREEN, text: `${Math.round(100 - plane.damage)}%` },
  ];
  bars.forEach((bar, i) => {
    const by = y + 48 + i * 26;
    label(ctx, bar.name, x + 14, by + 10, { size: 11, color: DIM, font: MONO });
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(x + 52, by, 168, 12);
    ctx.fillStyle = bar.color;
    ctx.fillRect(x + 52, by, 168 * clamp(bar.value / bar.max, 0, 1), 12);
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.strokeRect(x + 52, by, 168, 12);
    label(ctx, bar.text, x + 268, by + 11, { size: 12, color: WHITE, align: 'right', font: MONO });
  });
  // Gear and flaps flags.
  const flagY = y + 126;
  label(ctx, 'GEAR', x + 14, flagY, { size: 10, color: DIM, font: MONO });
  label(ctx, plane.gear ? 'DOWN' : 'UP', x + 52, flagY, { size: 10, color: plane.gear ? AMBER : DIM, font: MONO });
  label(ctx, 'FLAPS', x + 110, flagY, { size: 10, color: DIM, font: MONO });
  label(ctx, String(Math.round(plane.flaps * 100)) + '%', x + 154, flagY, { size: 10, color: plane.flaps > 0 ? AMBER : DIM, font: MONO });
  label(ctx, 'SPD', x + 210, flagY, { size: 10, color: DIM, font: MONO });
  label(ctx, `${Math.round(plane.speed * KNOTS)}`, x + 268, flagY, { size: 10, color: WHITE, align: 'right', font: MONO });
}

/** The mission card: the sortie's name, its objectives with their state, and the clock. */
function drawMissionPanel(ctx, mission) {
  const w = 330;
  const x = VIEW.width - w - 40;
  const y = VIEW.height - 156;
  panel(ctx, x, y, w, 140);
  label(ctx, mission.title.toUpperCase(), x + 14, y + 22, { size: 13, color: WHITE });
  const lines = mission.lines();
  lines.slice(0, 4).forEach((line, i) => {
    label(ctx, `${line.done ? '\u2713' : '\u25CB'}  ${line.text}`, x + 14, y + 46 + i * 19, {
      size: 12,
      color: line.done ? GREEN : line.active ? AMBER : DIM,
    });
  });
  const clock = Math.max(0, mission.timeLeft);
  const mm = Math.floor(clock / 60);
  const ss = Math.floor(clock % 60);
  label(ctx, `T+ ${mm}:${String(ss).padStart(2, '0')}`, x + w - 14, y + 22, { size: 15, color: clock < 20 ? RED : WHITE, align: 'right', font: MONO });
}

/** Warnings, the message queue and the off-screen target arrow. */
function drawWarnings(ctx, plane, mission, messages, target) {
  const list = [];
  if (plane.stall) list.push({ text: 'STALL', color: RED });
  if (!plane.onGround && plane.agl < 45 && plane.verticalSpeed < -11) list.push({ text: 'PULL UP', color: RED });
  if (plane.fuel < 20) list.push({ text: 'LOW FUEL', color: AMBER });
  if (plane.damage > 60) list.push({ text: 'HULL DAMAGE', color: RED });
  if (plane.gear && !plane.onGround && plane.speed > 60) list.push({ text: 'GEAR DRAG', color: AMBER });
  const blink = Math.floor(performance.now() / 320) % 2 === 0;
  list.slice(0, 3).forEach((w, i) => {
    if (blink || w.color === AMBER) {
      label(ctx, w.text, VIEW.width / 2 + 150, 120 + i * 22, { size: 16, color: w.color, font: MONO, weight: '700' });
    }
  });

  // Messages: the newest at the top, fading with age.
  messages.slice(-3).forEach((m, i) => {
    const age = (performance.now() - m.at) / 1000;
    const alpha = clamp(1.6 - age / 2.2, 0, 1);
    if (alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    label(ctx, m.text, VIEW.width / 2, VIEW.height * 0.3 + i * 30, { size: m.big ? 26 : 18, color: m.color ?? WHITE, align: 'center', weight: '700' });
    ctx.restore();
  });

  // An arrow at the screen edge pointing at the target when it is off screen.
  if (target && target.offscreen) {
    const a = Math.atan2(target.dy, target.dx);
    const cx = VIEW.width / 2;
    const cy = VIEW.height / 2;
    const rx = 470;
    const ry = 270;
    const px = cx + Math.cos(a) * rx;
    const py = cy + Math.sin(a) * ry;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(a);
    ctx.fillStyle = GOLD_;
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(-8, -9);
    ctx.lineTo(-8, 9);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    label(ctx, `${(target.distance / 1000).toFixed(2)} KM`, px, py + 26, { size: 12, color: GOLD_, align: 'center', font: MONO });
  }
}

const GOLD_ = '#ffd166';

export function drawHud(ctx, { plane, mission, messages, target }) {
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  drawCompass(ctx, headingDegrees({ x: Math.sin(plane.heading), y: 0, z: Math.cos(plane.heading) }));
  drawPitchLadder(ctx, plane);
  drawTape(ctx, 34, 250, 260, plane.speed * KNOTS, { step: 5, major: 20, unit: 'KNOTS', span: 120 });
  drawTape(ctx, VIEW.width - 108, 250, 260, plane.pos.y * FEET, { step: 100, major: 500, unit: 'FEET MSL', span: 2000 });
  // AGL and vertical speed beside the altitude tape.
  const aglFt = Math.max(0, plane.agl) * FEET;
  label(ctx, `AGL ${Math.round(aglFt)}`, VIEW.width - 112, 540, { size: 12, color: aglFt < 500 ? RED : WHITE, align: 'right', font: MONO });
  label(ctx, `VS ${plane.verticalSpeed >= 0 ? '+' : ''}${Math.round(plane.verticalSpeed * FEET * 60)}`, VIEW.width - 112, 558, { size: 12, color: DIM, align: 'right', font: MONO });
  drawEnginePanel(ctx, plane);
  drawMissionPanel(ctx, mission);
  drawWarnings(ctx, plane, mission, messages, target);
  ctx.restore();
}

