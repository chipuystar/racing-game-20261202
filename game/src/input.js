// NEON CIRCUIT — keyboard and pointer input. Held keys steer and drive; one
// shot presses (start, restart, pause) are queued as flags and taken once by
// the loop, so a press between two frames is never lost or counted twice.
export const ACTION_CONFIRM = 1;
export const ACTION_RESTART = 2;
export const ACTION_PAUSE = 4;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const BRAKE = new Set(['Space']);
const CONFIRM = new Set(['Enter']);
const RESTART = new Set(['KeyR']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(target) {
  const held = new Set();
  let actions = 0;

  function codeOf(event) {
    return event.code;
  }

  window.addEventListener('keydown', (event) => {
    const code = codeOf(event);
    if (UP.has(code) || DOWN.has(code) || LEFT.has(code) || RIGHT.has(code) || BRAKE.has(code)) {
      held.add(code);
      event.preventDefault();
    } else if (CONFIRM.has(code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
      event.preventDefault();
    } else if (RESTART.has(code)) {
      if (!event.repeat) actions |= ACTION_RESTART;
      event.preventDefault();
    } else if (PAUSE.has(code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    held.delete(codeOf(event));
  });
  // A key released while the tab is hidden never sends keyup: let go on blur.
  window.addEventListener('blur', () => held.clear());
  target.addEventListener('pointerdown', () => {
    actions |= ACTION_CONFIRM;
  });

  const any = (set) => {
    for (const code of set) if (held.has(code)) return true;
    return false;
  };

  return {
    /** -1 left, 1 right, 0 neither or both. */
    steer() {
      return (any(RIGHT) ? 1 : 0) - (any(LEFT) ? 1 : 0);
    },
    throttle() {
      return any(UP) ? 1 : 0;
    },
    brake() {
      return any(DOWN) || any(BRAKE) ? 1 : 0;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
