// Boot and the one loop: the title, the briefing, the sortie and its result, all painted from
// the same scene. Input is read every frame, the world advances in fixed steps (several in a
// slow frame, none in a fast one), and the renderer, the world art and the HUD paint what is
// there. ?shot=<name> stages one repeatable scene for the screenshots instead of running.
import { MAX_FRAME, STEP, VIEW } from './config.js';
import { buildTerrain } from './terrain.js';
import {
  createAircraft,
  resetAircraft,
  stepAircraft,
  EVENT_CRASH,
  EVENT_LIFTOFF,
  EVENT_TOUCHDOWN,
} from './aircraft.js';
import { createCamera, updateCamera, project, CHASE, COCKPIT } from './camera.js';
import { createRenderer } from './renderer.js';
import { drawHud } from './hud.js';
import { drawAircraft, drawRing, drawRunway, drawBeacon, drawDropZone, drawParticles, drawWindsock } from './worldArt.js';
import { MISSION_DEFS, createMission, updateMission, missionTarget } from './missions.js';
import { AIRSTRIP } from './config.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';
import { dot } from './math.js';

const params = new URLSearchParams(window.location.search);
const seed = Number.parseInt(params.get('seed') ?? '7', 10) || 7;
const shot = params.get('shot');

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');

/** Fits the 16:9 logical picture inside the window, letterboxed, without stretching it. */
function fitCanvas() {
  const ratio = VIEW.width / VIEW.height;
  let w = window.innerWidth;
  let h = window.innerHeight;
  if (w / h > ratio) w = h * ratio;
  else h = w / ratio;
  canvas.style.width = `${Math.round(w)}px`;
  canvas.style.height = `${Math.round(h)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

const terrain = buildTerrain(seed);
const plane = createAircraft();
const camera = createCamera();
const renderer = createRenderer(canvas);
const audio = createAudio();
const input = createInput(canvas);
const world = {
  terrain,
  plane,
  camera,
  particles: [],
  messages: [],
  mission: createMission(MISSION_DEFS[0], terrain, seed),
};

let screen = 'title';
let selected = 0;
let result = null;
let accumulator = 0;
let lastTime = performance.now();
let blink = 0;

function message(text, color, big = false) {
  world.messages.push({ text, color, big, at: performance.now() });
  if (world.messages.length > 6) world.messages.shift();
}

function startMission(index) {
  selected = index;
  const def = MISSION_DEFS[index];
  world.mission = createMission(def, terrain, seed);
  resetAircraft(plane, { pos: { x: 0, y: AIRSTRIP.elevation + 3, z: AIRSTRIP.z + 280 } });
  plane.fuel = def.fuel;
  // Each sortie starts where its brief says: on the runway, or already airborne with the tank low.
  if (def.kind === 'return') {
    const start = { x: AIRSTRIP.x - 1500, z: AIRSTRIP.z - 900 };
    resetAircraft(plane, {
      pos: { x: start.x, y: terrain.surface(start.x, start.z) + 380, z: start.z },
      speed: 88,
      throttle: 0.5,
      fuel: def.fuel,
      gear: false,
    });
    plane.onGround = false;
  } else {
    plane.throttle = 0.25;
    plane.speed = 12;
  }
  // Point the nose at the first ring, so the route reads from the first frame.
  const first = world.mission.rings[0];
  if (first) plane.heading = Math.atan2(first.center.x - plane.pos.x, first.center.z - plane.pos.z);
  world.particles.length = 0;
  world.messages.length = 0;
  result = null;
  screen = 'play';
  updateCamera(camera, plane, 0, true);
  message(MISSION_DEFS[index].title.toUpperCase(), '#eef6fa', true);
  message('THROTTLE UP WITH SHIFT - PULL UP WITH W', '#bedee6');
}

function finish(outcome) {
  result = {
    outcome,
    title: world.mission.title,
    reason: world.mission.failReason,
    time: world.mission.def.time - world.mission.timeLeft,
    rings: world.mission.ringIndex,
    ringsTotal: world.mission.rings.length,
    fuel: plane.fuel,
    hull: 100 - plane.damage,
  };
  screen = 'result';
  if (outcome === 'success') audio.complete();
  else audio.fail();
}

/** Spawns smoke and fire where a plane hits the ground. */
function spawnCrashParticles() {
  for (let i = 0; i < 46; i++) {
    const a = Math.random() * Math.PI * 2;
    const speed = 4 + Math.random() * 22;
    world.particles.push({
      pos: { x: plane.pos.x, y: plane.pos.y, z: plane.pos.z },
      vel: { x: Math.cos(a) * speed, y: 6 + Math.random() * 18, z: Math.sin(a) * speed },
      life: 1.6 + Math.random() * 2.4,
      maxLife: 4,
      size: 0.6 + Math.random() * 1.8,
      alpha: 0.55 + Math.random() * 0.35,
      color: i % 3 === 0 ? '#ffb347' : i % 3 === 1 ? '#ff6a3d' : '#3c3f44',
    });
  }
}

function updateParticles(dt) {
  for (const p of world.particles) {
    p.life -= dt;
    p.pos.x += p.vel.x * dt;
    p.pos.y += p.vel.y * dt;
    p.pos.z += p.vel.z * dt;
    p.vel.y -= 9.8 * dt * 0.35;
    p.vel.x *= 1 - dt * 0.4;
    p.vel.z *= 1 - dt * 0.4;
  }
  for (let i = world.particles.length - 1; i >= 0; i--) {
    if (world.particles[i].life <= 0) world.particles.splice(i, 1);
  }
}

function stepPlay(dt) {
  const axes = input.axes();
  const actions = input.takeActions();
  if (actions.pause) {
    screen = 'paused';
    return;
  }
  if (actions.gear) plane.gear = !plane.gear;
  if (actions.flaps) plane.flaps = plane.flaps > 0.5 ? 0 : plane.flaps > 0.05 ? 1 : 0.5;
  if (actions.camera) camera.mode = camera.mode === CHASE ? COCKPIT : CHASE;

  const events = stepAircraft(plane, { ...axes, drop: actions.drop > 0 }, terrain, dt);
  if (events & EVENT_TOUCHDOWN) {
    audio.touchdown();
    message('TOUCHDOWN', '#7dff9b');
  }
  if (events & EVENT_LIFTOFF) message('AIRBORNE', '#ffd166');
  if (events & EVENT_CRASH) {
    spawnCrashParticles();
    audio.crash();
    updateMission(world.mission, plane, {}, dt);
    updateParticles(dt);
    setTimeout(() => finish('failed'), 1400);
    return 'crashed';
  }

  const missionEvents = updateMission(world.mission, plane, { drop: actions.drop > 0 }, dt);
  for (const e of missionEvents) {
    message(e.text, e.color, e.big);
    if (e.text.startsWith('RING')) audio.ring();
    if (e.text.startsWith('BEACON LOCKED')) audio.lock();
    if (e.text === 'MISSION COMPLETE') setTimeout(() => finish('success'), 900);
  }
  if (world.mission.outcome === 'failed') setTimeout(() => finish('failed'), 900);
  updateParticles(dt);
  audio.update(plane);
}

function frame(now) {
  requestAnimationFrame(frame);
  const elapsed = Math.min((now - lastTime) / 1000, MAX_FRAME);
  lastTime = now;

  if (screen === 'play') {
    accumulator += elapsed;
    let guard = 0;
    while (accumulator >= STEP && guard < 60) {
      stepPlay(STEP);
      accumulator -= STEP;
      guard += 1;
      if (screen !== 'play') break;
    }
  } else {
    accumulator = 0;
  }

  if (screen !== 'play' && screen !== 'paused') {
    const actions = input.takeActions();
    if (actions.mute) audio.mute();
    if (screen === 'title') {
      if (actions.confirm) screen = 'briefing';
    } else if (screen === 'briefing') {
      if (actions.confirm) startMission(selected);
      else if (actions.pause) screen = 'title';
      else {
        const axes = input.axes();
        if (axes.roll !== 0 && blink === 0) {
          selected = (selected + axes.roll + MISSION_DEFS.length) % MISSION_DEFS.length;
          blink = 1;
        }
      }
    } else if (screen === 'result') {
      if (actions.confirm) startMission(selected);
      else if (actions.pause) screen = 'briefing';
    }
  } else {
    const actions = input.takeActions();
    if (actions.mute) audio.mute();
    if (screen === 'paused' && (actions.pause || actions.confirm)) screen = 'play';
  }
  blink = 0;

  draw();

  if (screen === 'play' && plane.alive && !world.mission.outcome) {
    updateCamera(camera, plane, elapsed);
  }
}

/** One complete frame: the world through the camera, the things in it, then the panel. */
function draw() {
  renderer.renderTerrain(camera, terrain);
  renderer.present();

  drawRunway(ctx, camera, terrain);
  drawWindsock(ctx, camera);
  // Only the next two rings are drawn, and only while they are near: the route ahead, not a
  // constellation of gates over the horizon.
  for (let i = world.mission.ringIndex; i < Math.min(world.mission.rings.length, world.mission.ringIndex + 2); i++) {
    const ring = world.mission.rings[i];
    const at = project(camera, ring.center);
    if (!at || at.distance > 2600) continue;
    drawRing(ctx, camera, ring, { highlight: i === world.mission.ringIndex, passed: ring.passed });
  }
  if (world.mission.beacon) drawBeacon(ctx, camera, world.mission.beacon, world.mission.locked);
  if (world.mission.dropZone) drawDropZone(ctx, camera, world.mission.dropZone, terrain);
  drawParticles(ctx, camera, world.particles);
  if (camera.mode === CHASE && plane.alive) drawAircraft(ctx, plane);

  if (screen === 'play' || screen === 'paused') {
    drawHud(ctx, {
      plane,
      mission: world.mission,
      messages: world.messages,
      target: targetInfo(),
    });
  }

  if (screen === 'title') drawTitle();
  else if (screen === 'briefing') drawBriefing();
  else if (screen === 'paused') drawOverlay('PAUSED', 'P or ENTER to resume', '#eef6fa');
  else if (screen === 'result') drawResult();
}

/** Where the mission's target is on screen, or which way to point an arrow at it. */
function targetInfo() {
  const target = missionTarget(world.mission);
  const p = project(camera, target);
  if (p && p.x > 20 && p.x < VIEW.width - 20 && p.y > 20 && p.y < VIEW.height - 20) {
    return { offscreen: false, distance: p.distance };
  }
  const rel = { x: target.x - camera.position.x, y: target.y - camera.position.y, z: target.z - camera.position.z };
  const xc = dot(rel, camera.right);
  const yc = dot(rel, camera.up);
  const zc = dot(rel, camera.forward);
  const distance = Math.hypot(rel.x, rel.y, rel.z);
  const angle = zc > 0 ? Math.atan2(-yc, xc) : Math.atan2(yc, -xc);
  return { offscreen: true, dx: Math.cos(angle), dy: Math.sin(angle), distance };
}

function drawOverlay(title, subtitle, color) {
  ctx.save();
  ctx.fillStyle = 'rgba(6, 12, 18, 0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = color;
  ctx.font = '700 54px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(title, VIEW.width / 2, VIEW.height / 2 - 10);
  ctx.font = '400 20px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = 'rgba(220, 235, 242, 0.8)';
  ctx.fillText(subtitle, VIEW.width / 2, VIEW.height / 2 + 40);
  ctx.restore();
}

function drawTitle() {
  ctx.save();
  const grad = ctx.createLinearGradient(0, 120, 0, 380);
  grad.addColorStop(0, 'rgba(6, 14, 22, 0.5)');
  grad.addColorStop(1, 'rgba(6, 14, 22, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, 460);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#eef6fa';
  ctx.font = '800 92px "Segoe UI", system-ui, sans-serif';
  ctx.letterSpacing = '14px';
  ctx.fillText('RIDGEWATCH', 64, 190);
  ctx.letterSpacing = '0px';
  ctx.fillStyle = '#8cebbe';
  ctx.font = '600 22px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('MOUNTAIN RESCUE FLIGHT  ·  THE KESTREL L-4', 68, 232);

  ctx.fillStyle = 'rgba(220, 236, 244, 0.82)';
  ctx.font = '400 17px "Segoe UI", system-ui, sans-serif';
  ctx.beginPath();
  ctx.roundRect(56, 486, 330, 150, 10);
  ctx.fillStyle = 'rgba(6, 14, 22, 0.45)';
  ctx.fill();
  const controls = [
    'W / S  or  UP / DOWN     pitch',
    'A / D  or  LEFT / RIGHT   bank',
    'SHIFT / CTRL             throttle',
    'G  gear     F  flaps     E  drop     C  camera',
    'SPACE  brakes      P  pause      M  mute',
  ];
  controls.forEach((line, i) => ctx.fillText(line, 68, 520 + i * 26));

  ctx.textAlign = 'center';
  ctx.fillStyle = Math.floor(performance.now() / 500) % 2 === 0 ? '#ffd166' : 'rgba(255,209,102,0.45)';
  ctx.font = '700 24px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('PRESS ENTER TO FLY', VIEW.width / 2, 664);
  ctx.restore();
}

function drawBriefing() {
  ctx.save();
  ctx.fillStyle = 'rgba(6, 12, 18, 0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#eef6fa';
  ctx.font = '700 34px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('CHOOSE YOUR SORTIE', VIEW.width / 2, 96);

  const cardW = 340;
  const gap = 34;
  const total = MISSION_DEFS.length * cardW + (MISSION_DEFS.length - 1) * gap;
  const startX = (VIEW.width - total) / 2;
  MISSION_DEFS.forEach((def, i) => {
    const x = startX + i * (cardW + gap);
    const y = 170;
    const active = i === selected;
    ctx.beginPath();
    ctx.roundRect(x, y, cardW, 300, 12);
    ctx.fillStyle = active ? 'rgba(20, 44, 56, 0.92)' : 'rgba(10, 20, 28, 0.8)';
    ctx.fill();
    ctx.strokeStyle = active ? '#5fe7ff' : 'rgba(150, 220, 235, 0.25)';
    ctx.lineWidth = active ? 2 : 1;
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = active ? '#5fe7ff' : '#bedee6';
    ctx.font = '700 24px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(def.title, x + 24, y + 46);
    ctx.fillStyle = 'rgba(226, 240, 246, 0.85)';
    ctx.font = '400 16px "Segoe UI", system-ui, sans-serif';
    wrapText(def.brief, x + 24, y + 84, cardW - 48, 24);
    ctx.fillStyle = 'rgba(190, 222, 232, 0.7)';
    ctx.font = '600 14px Consolas, monospace';
    ctx.fillText(`FUEL ${def.fuel}%    CLOCK ${Math.floor(def.time / 60)}:${String(def.time % 60).padStart(2, '0')}`, x + 24, y + 250);
    if (active) {
      ctx.fillStyle = '#ffd166';
      ctx.font = '700 15px "Segoe UI", system-ui, sans-serif';
      ctx.fillText('ENTER TO FLY', x + 24, y + 278);
    }
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(220, 236, 244, 0.7)';
  ctx.font = '400 16px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('LEFT / RIGHT to choose   ·   ENTER to fly   ·   ESC back', VIEW.width / 2, 540);
  ctx.restore();
}

function wrapText(text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  let row = 0;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y + row * lineHeight);
      line = word;
      row += 1;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, y + row * lineHeight);
}

function drawResult() {
  ctx.save();
  ctx.fillStyle = 'rgba(6, 12, 18, 0.6)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  const success = result.outcome === 'success';
  ctx.fillStyle = success ? '#7dff9b' : '#ff6e64';
  ctx.font = '800 64px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(success ? 'MISSION COMPLETE' : 'MISSION FAILED', VIEW.width / 2, 240);
  ctx.fillStyle = '#eef6fa';
  ctx.font = '600 24px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(result.title, VIEW.width / 2, 284);
  if (!success && result.reason) {
    ctx.fillStyle = 'rgba(255, 180, 170, 0.9)';
    ctx.font = '400 20px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(result.reason, VIEW.width / 2, 318);
  }
  ctx.fillStyle = 'rgba(226, 240, 246, 0.85)';
  ctx.font = '400 19px Consolas, monospace';
  const lines = [
    `flight time   ${Math.floor(result.time / 60)}:${String(Math.floor(result.time % 60)).padStart(2, '0')}`,
    `rings         ${result.rings}/${result.ringsTotal}`,
    `fuel left     ${Math.round(result.fuel)}%`,
    `hull          ${Math.round(result.hull)}%`,
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 380 + i * 32));
  ctx.fillStyle = '#ffd166';
  ctx.font = '700 20px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('ENTER to fly it again   ·   ESC for the board', VIEW.width / 2, 560);
  ctx.restore();
}

function paintShot() {
  // Two paints: the first fills the terrain buffer, the second proves it is stable, then the
  // page signals it is ready for the screenshot.
  let painted = 0;
  function paint() {
    draw();
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

if (shot) {
  const staged = stageShot(shot, world);
  screen = staged.screen;
  updateCamera(camera, plane, 0, true);
  paintShot();
} else {
  stageShot('cover', world);
  updateCamera(camera, plane, 0, true);
  requestAnimationFrame(frame);
}

// A developer handle for the kit's check and for poking at the game from the console.
window.ridgewatch = { world, startMission, get screen() { return screen; } };










