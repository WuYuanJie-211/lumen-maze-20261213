// Input: keyboard (arrows and WASD, held keys keep walking), mouse click-to-move, and
// the screen keys (Enter to start/continue, R restart, P pause, M mute, 1-5 pick a level
// on the title screen). Input only records intents; the main loop applies them per step,
// which keeps the simulation identical whether a human or the screenshot autopilot drives.

const KEY_DIRS = new Map([
  ['ArrowUp', 'north'],
  ['KeyW', 'north'],
  ['ArrowRight', 'east'],
  ['KeyD', 'east'],
  ['ArrowDown', 'south'],
  ['KeyS', 'south'],
  ['ArrowLeft', 'west'],
  ['KeyA', 'west'],
]);

export class Input {
  constructor(canvas, hooks) {
    this.hooks = hooks;
    this.held = []; // direction names currently held, most recent last
    this.queue = []; // one-shot actions: 'confirm' | 'restart' | 'pause' | 'mute' | 'level1'..
    this.click = null; // last click in logical canvas coordinates

    window.addEventListener('keydown', (event) => {
      const dir = KEY_DIRS.get(event.code);
      if (dir) {
        event.preventDefault();
        if (!this.held.includes(dir)) this.held.push(dir);
        this.hooks.onGesture?.();
        return;
      }
      if (event.code === 'Enter' || event.code === 'Space') {
        event.preventDefault();
        this.queue.push('confirm');
      } else if (event.code === 'KeyR') this.queue.push('restart');
      else if (event.code === 'KeyP' || event.code === 'Escape') this.queue.push('pause');
      else if (event.code === 'KeyM') this.queue.push('mute');
      else if (/^Digit[1-5]$/.test(event.code)) this.queue.push(`level${event.code.slice(5)}`);
      this.hooks.onGesture?.();
    });
    window.addEventListener('keyup', (event) => {
      const dir = KEY_DIRS.get(event.code);
      if (dir) this.held = this.held.filter((d) => d !== dir);
    });
    window.addEventListener('blur', () => {
      this.held = [];
    });
    canvas.addEventListener('pointerdown', (event) => {
      const rect = canvas.getBoundingClientRect();
      this.click = {
        x: ((event.clientX - rect.left) / rect.width) * canvas.width,
        y: ((event.clientY - rect.top) / rect.height) * canvas.height,
      };
      this.hooks.onGesture?.();
    });
  }

  /** The direction to walk this step: the most recently pressed held key, or null. */
  get direction() {
    return this.held.length > 0 ? this.held[this.held.length - 1] : null;
  }

  takeActions() {
    const out = this.queue;
    this.queue = [];
    return out;
  }

  takeClick() {
    const out = this.click;
    this.click = null;
    return out;
  }
}
