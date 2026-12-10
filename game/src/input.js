// Keyboard input for a turn-based roguelike: every key press is one queued action, taken
// once by the loop, so a press between two frames is never lost and never counted twice.
// Movement is arrows or vi keys (h j k l, with y u b n on the diagonals). f then a
// direction fires the bow; q uses a herb; . waits a turn; ? toggles help.

export const ACTION_CONFIRM = 1;
export const ACTION_HELP = 2;
export const ACTION_RESTART = 4;
export const ACTION_NEW_SEED = 8;

const MOVE = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
  KeyH: [-1, 0], KeyL: [1, 0], KeyK: [0, -1], KeyJ: [0, 1],
  KeyY: [-1, -1], KeyU: [1, -1], KeyB: [-1, 1], KeyN: [1, 1],
};
const CONFIRM = new Set(['Space', 'Enter']);
const WAIT = new Set(['Period', 'NumpadDecimal']);
const USE = new Set(['KeyQ']);
const FIRE = new Set(['KeyF']);
const HELP = new Set(['Slash']);
const RESTART = new Set(['KeyR']);
const NEW_SEED = new Set(['KeyM']);

export function createInput(target) {
  const queue = [];
  let flags = 0;
  let firing = false;

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (CONFIRM.has(event.code)) {
      flags |= ACTION_CONFIRM;
      event.preventDefault();
      return;
    }
    if (HELP.has(event.code)) {
      flags |= ACTION_HELP;
      event.preventDefault();
      return;
    }
    if (RESTART.has(event.code)) {
      flags |= ACTION_RESTART;
      return;
    }
    if (NEW_SEED.has(event.code)) {
      flags |= ACTION_NEW_SEED;
      return;
    }
    if (FIRE.has(event.code)) {
      firing = true;
      event.preventDefault();
      return;
    }
    if (USE.has(event.code)) {
      queue.push({ type: 'use' });
      event.preventDefault();
      return;
    }
    if (WAIT.has(event.code)) {
      queue.push({ type: 'wait' });
      event.preventDefault();
      return;
    }
    const dir = MOVE[event.code];
    if (dir) {
      if (firing) {
        firing = false;
        queue.push({ type: 'fire', dx: dir[0], dy: dir[1] });
      } else {
        queue.push({ type: 'move', dx: dir[0], dy: dir[1] });
      }
      event.preventDefault();
    }
  });
  // A key released while the tab is hidden never sends keyup: let go of aim on blur.
  window.addEventListener('blur', () => { firing = false; });
  target.addEventListener('pointerdown', () => {
    flags |= ACTION_CONFIRM;
  });

  return {
    /** The next queued action, or null. */
    takeAction() {
      return queue.shift() ?? null;
    },
    /** Drop every queued action: a fresh run starts with no stale keys. */
    clearQueue() {
      queue.length = 0;
      firing = false;
    },
    /** One-shot flags since the last call (ACTION_*). */
    takeFlags() {
      const taken = flags;
      flags = 0;
      return taken;
    },
    /** True while the player has pressed f and is choosing a direction to shoot. */
    isFiring() {
      return firing;
    },
    cancelFire() {
      firing = false;
    },
  };
}
