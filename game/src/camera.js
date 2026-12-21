// The camera: a chase view that settles behind the plane and follows its roll only part of the
// way (so the horizon tilts with the turn but never spins), and a cockpit view for the panel.
import { CAMERA, VIEW } from './config.js';
import { clamp, cross, lerp, mix3, normalize, scale, add, dot } from './math.js';

export const CHASE = 'chase';
export const COCKPIT = 'cockpit';

export function createCamera() {
  return {
    mode: CHASE,
    position: { x: 0, y: 200, z: -40 },
    forward: { x: 0, y: 0, z: 1 },
    right: { x: 1, y: 0, z: 0 },
    up: { x: 0, y: 1, z: 0 },
    focal: (VIEW.width / 2) / Math.tan((VIEW.fovDegrees * Math.PI) / 360),
    settled: false,
  };
}

/** The plane's own basis from its heading, pitch and roll. */
export function planeBasis(plane) {
  const ch = Math.cos(plane.heading);
  const sh = Math.sin(plane.heading);
  const cp = Math.cos(plane.pitch);
  const sp = Math.sin(plane.pitch);
  const forward = { x: sh * cp, y: sp, z: ch * cp };
  const flatRight = { x: ch, y: 0, z: -sh };
  const flatUp = cross(forward, flatRight);
  const cr = Math.cos(plane.roll);
  const sr = Math.sin(plane.roll);
  const right = add(scale(flatRight, cr), scale(flatUp, sr));
  const up = add(scale(flatUp, cr), scale(flatRight, -sr));
  return { forward, right, up };
}

/**
 * Places the camera for this frame. With `snap`, it goes straight to the target pose (a staged
 * screenshot); otherwise it eases there, faster at higher frame rates.
 */
export function updateCamera(camera, plane, dt, snap = false) {
  const basis = planeBasis(plane);
  let targetPos;
  let lookAt;
  let targetUp;
  if (camera.mode === COCKPIT) {
    targetPos = add(add(plane.pos, scale(basis.forward, CAMERA.cockpitForward)), scale(basis.up, CAMERA.cockpitUp));
    lookAt = add(targetPos, scale(basis.forward, 40));
    targetUp = basis.up;
  } else {
    targetPos = add(add(plane.pos, scale(basis.forward, -CAMERA.chaseBack)), { x: 0, y: CAMERA.chaseUp, z: 0 });
    lookAt = add(add(plane.pos, scale(basis.forward, CAMERA.lookAhead)), { x: 0, y: CAMERA.lookUp, z: 0 });
    targetUp = normalize(mix3({ x: 0, y: 1, z: 0 }, basis.up, CAMERA.rollFollow));
  }

  const k = snap ? 1 : 1 - Math.exp(-CAMERA.smoothing * dt);
  camera.position = mix3(camera.position, targetPos, k);
  const forward = normalize({ x: lookAt.x - camera.position.x, y: lookAt.y - camera.position.y, z: lookAt.z - camera.position.z });
  camera.forward = snap ? forward : normalize(mix3(camera.forward, forward, k));
  camera.up = snap ? targetUp : normalize(mix3(camera.up, targetUp, k * 0.8));
  camera.right = normalize(cross(camera.up, camera.forward));
  camera.up = normalize(cross(camera.forward, camera.right));
  camera.settled = true;
}

/** Projects a world point to logical screen coordinates. Returns null behind the camera. */
export function project(camera, point) {
  const rel = { x: point.x - camera.position.x, y: point.y - camera.position.y, z: point.z - camera.position.z };
  const zc = dot(rel, camera.forward);
  if (zc < CAMERA.near) return null;
  const xc = dot(rel, camera.right);
  const yc = dot(rel, camera.up);
  const distance = Math.hypot(rel.x, rel.y, rel.z);
  return {
    x: VIEW.width / 2 + (camera.focal * xc) / zc,
    y: VIEW.height / 2 - (camera.focal * yc) / zc,
    depth: zc,
    distance,
    scale: camera.focal / zc,
  };
}

/** The pitch of the view in radians, for the sky and the horizon. */
export function cameraPitch(camera) {
  return Math.asin(clamp(camera.forward.y, -1, 1));
}

export { lerp };
