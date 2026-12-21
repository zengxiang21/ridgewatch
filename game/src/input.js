// Keyboard input: held keys become the flight axes, and one-shot presses (confirm, pause, gear,
// flaps, drop, camera) are queued as flags the loop takes exactly once, so a press between two
// frames is never lost and never counted twice.

const KEYMAP = {
  pitchUp: ['ArrowUp', 'KeyW'],
  pitchDown: ['ArrowDown', 'KeyS'],
  rollLeft: ['ArrowLeft', 'KeyA'],
  rollRight: ['ArrowRight', 'KeyD'],
  throttleUp: ['ShiftLeft', 'ShiftRight', 'PageUp'],
  throttleDown: ['ControlLeft', 'ControlRight', 'PageDown'],
  brake: ['Space'],
};

const ONESHOT = {
  confirm: ['Enter', 'NumpadEnter'],
  pause: ['KeyP', 'Escape'],
  gear: ['KeyG'],
  flaps: ['KeyF'],
  drop: ['KeyE'],
  camera: ['KeyC'],
  mute: ['KeyM'],
};

export function createInput(target) {
  const held = new Set();
  const actions = { confirm: 0, pause: 0, gear: 0, flaps: 0, drop: 0, camera: 0, mute: 0 };

  const codeOf = (event) => event.code;
  const anyHeld = (codes) => codes.some((code) => held.has(code));

  window.addEventListener('keydown', (event) => {
    const code = codeOf(event);
    if (event.code === 'Space' || code.startsWith('Arrow') || code === 'Tab') event.preventDefault();
    held.add(code);
    for (const [action, codes] of Object.entries(ONESHOT)) {
      if (codes.includes(code) && !event.repeat) actions[action] += 1;
    }
  });
  window.addEventListener('keyup', (event) => held.delete(codeOf(event)));
  window.addEventListener('blur', () => held.clear());
  target.addEventListener('pointerdown', () => {
    actions.confirm += 1;
  });

  return {
    /** The held axes of this frame, each -1, 0 or 1. */
    axes() {
      return {
        pitch: (anyHeld(KEYMAP.pitchUp) ? 1 : 0) - (anyHeld(KEYMAP.pitchDown) ? 1 : 0),
        roll: (anyHeld(KEYMAP.rollRight) ? 1 : 0) - (anyHeld(KEYMAP.rollLeft) ? 1 : 0),
        throttleUp: anyHeld(KEYMAP.throttleUp),
        throttleDown: anyHeld(KEYMAP.throttleDown),
        brake: anyHeld(KEYMAP.brake),
      };
    },
    /** Takes the one-shot presses since the last call. */
    takeActions() {
      const taken = { ...actions };
      for (const key of Object.keys(actions)) actions[key] = 0;
      return taken;
    },
  };
}
