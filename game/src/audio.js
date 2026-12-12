// Tiny WebAudio synth: soft blips for steps, a chime for embers, a little arpeggio for
// the win. No audio files, no network. The context is created on the first user gesture,
// so the game is silent until the player touches a key or the mouse, and M mutes it.

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  /** Create (or resume) the context; call from a key or pointer handler. */
  wake() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  /** One oscillator note with a quick decay envelope. */
  note(freq, delay, length, type = 'sine', gain = 0.08) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + length);
    osc.connect(amp).connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + length + 0.02);
  }

  step() {
    this.note(220, 0, 0.06, 'triangle', 0.03);
  }

  bump() {
    this.note(110, 0, 0.09, 'square', 0.04);
  }

  ember() {
    this.note(880, 0, 0.12, 'sine', 0.07);
    this.note(1318, 0.07, 0.16, 'sine', 0.06);
  }

  win() {
    [523, 659, 784, 1046].forEach((freq, i) => this.note(freq, i * 0.09, 0.22, 'triangle', 0.08));
  }

  start() {
    this.note(392, 0, 0.1, 'triangle', 0.06);
    this.note(587, 0.08, 0.14, 'triangle', 0.06);
  }
}
