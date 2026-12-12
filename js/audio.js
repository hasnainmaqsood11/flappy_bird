/**
 * audio.js
 * Every sound is synthesized with the Web Audio API, so there are no audio
 * files to download and the game sounds identical offline.
 */

const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);

// 8-bar arcade loop in A minor (Am – F – C – G), one step = one eighth note.
const _ = null;
const MELODY = [
  69, _, 72, _, 76, 74, 72, _,
  69, _, 72, _, 77, 76, 72, _,
  67, _, 72, _, 76, _, 79, 77,
  76, _, 74, _, 71, _, 74, _,
  81, _, 79, 76, _, 72, 74, 76,
  77, _, 76, 72, _, 69, 72, _,
  72, _, 76, 79, 84, _, 79, _,
  83, _, 79, _, 74, _, 71, _,
];
const BASS_ROOTS = [45, 41, 48, 43, 45, 41, 48, 43];
const TEMPO = 132;
const STEP_TIME = 60 / TEMPO / 2;
const LOOKAHEAD = 0.12;
const SCHEDULER_MS = 25;

export class AudioManager {
  constructor({ muted = false, music = true } = {}) {
    this.ctx = null;
    this.muted = muted;
    this.musicEnabled = music;
    this.musicPlaying = false;
    this.ducked = false;
    this.step = 0;
    this.nextNoteTime = 0;
    this.schedulerId = null;
    this.noiseBuffer = null;
  }

  get supported() {
    return Boolean(window.AudioContext || window.webkitAudioContext);
  }

  /** Must be called from a user gesture (browsers block autoplay). */
  unlock() {
    if (!this.supported) return;
    if (!this.ctx) this.createGraph();
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    if (this.musicEnabled && !this.musicPlaying) this.startMusic();
  }

  createGraph() {
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC({ latencyHint: 'interactive' });
    const ctx = this.ctx;

    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -14;
    this.compressor.ratio.value = 4;
    this.compressor.connect(ctx.destination);

    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(this.compressor);

    this.sfx = ctx.createGain();
    this.sfx.gain.value = 0.8;
    this.sfx.connect(this.master);

    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.musicEnabled ? 0.55 : 0;
    this.musicBus.connect(this.master);

    const len = Math.floor(ctx.sampleRate * 1);
    this.noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  }

  ready() {
    return this.ctx && this.ctx.state === 'running';
  }

  setMuted(muted) {
    this.muted = muted;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(muted ? 0 : 0.9, t, 0.03);
  }

  setMusic(enabled) {
    this.musicEnabled = enabled;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.musicBus.gain.cancelScheduledValues(t);
    this.musicBus.gain.setTargetAtTime(enabled ? this.musicLevel() : 0, t, 0.08);
    if (enabled && !this.musicPlaying) this.startMusic();
    if (!enabled) this.stopMusic();
  }

  musicLevel() {
    return this.ducked ? 0.18 : 0.55;
  }

  /** Lowers the music while paused or on the game-over screen. */
  duck(on) {
    this.ducked = on;
    if (!this.ctx || !this.musicEnabled) return;
    const t = this.ctx.currentTime;
    this.musicBus.gain.cancelScheduledValues(t);
    this.musicBus.gain.setTargetAtTime(this.musicLevel(), t, 0.15);
  }

  suspend() {
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  /* ---------------------------------------------------------------- music */

  startMusic() {
    if (!this.ctx || this.musicPlaying) return;
    this.musicPlaying = true;
    this.step = 0;
    this.nextNoteTime = this.ctx.currentTime + 0.08;
    this.schedulerId = window.setInterval(() => this.scheduleMusic(), SCHEDULER_MS);
  }

  stopMusic() {
    this.musicPlaying = false;
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
  }

  scheduleMusic() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    // If the timer was throttled, skip ahead instead of firing a burst of notes.
    if (this.nextNoteTime < ctx.currentTime - 0.05) this.nextNoteTime = ctx.currentTime + 0.05;
    while (this.nextNoteTime < ctx.currentTime + LOOKAHEAD) {
      this.playStep(this.step, this.nextNoteTime);
      this.nextNoteTime += STEP_TIME;
      this.step = (this.step + 1) % MELODY.length;
    }
  }

  playStep(step, time) {
    const note = MELODY[step];
    if (note !== null) this.tone(midiToFreq(note), time, STEP_TIME * 1.6, 'square', 0.05, this.musicBus, 2600);

    const bar = Math.floor(step / 8);
    const beat = step % 8;
    if (beat % 2 === 0) {
      const root = BASS_ROOTS[bar];
      const bassNote = beat === 4 ? root + 12 : root;
      this.tone(midiToFreq(bassNote), time, STEP_TIME * 1.8, 'triangle', 0.16, this.musicBus, 900);
    }
    if (beat % 2 === 1) this.noise(time, 0.03, 0.025, 'highpass', 7000, this.musicBus);
    if (beat === 0 || beat === 4) this.kick(time);
  }

  kick(time) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.setValueAtTime(140, time);
    osc.frequency.exponentialRampToValueAtTime(45, time + 0.12);
    gain.gain.setValueAtTime(0.22, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.16);
    osc.connect(gain).connect(this.musicBus);
    osc.start(time);
    osc.stop(time + 0.18);
  }

  /* -------------------------------------------------------------- helpers */

  tone(freq, time, duration, type, volume, dest, cutoff = 8000, freqEnd = null) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);
    if (freqEnd) osc.frequency.exponentialRampToValueAtTime(freqEnd, time + duration);
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(volume, time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    osc.connect(filter).connect(gain).connect(dest);
    osc.start(time);
    osc.stop(time + duration + 0.02);
  }

  noise(time, duration, volume, filterType, freq, dest, q = 0.8) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    src.connect(filter).connect(gain).connect(dest);
    src.start(time, Math.random() * 0.5);
    src.stop(time + duration + 0.02);
  }

  /* ------------------------------------------------------------------ sfx */

  flap() {
    if (!this.ready()) return;
    const t = this.ctx.currentTime;
    this.tone(420, t, 0.09, 'triangle', 0.22, this.sfx, 4000, 760);
    this.noise(t, 0.08, 0.12, 'bandpass', 1800, this.sfx, 1.2);
  }

  score() {
    if (!this.ready()) return;
    const t = this.ctx.currentTime;
    this.tone(987.77, t, 0.09, 'square', 0.09, this.sfx, 5000);
    this.tone(1318.51, t + 0.075, 0.16, 'square', 0.09, this.sfx, 5000);
  }

  levelUp() {
    if (!this.ready()) return;
    const t = this.ctx.currentTime;
    [72, 76, 79, 84].forEach((n, i) => this.tone(midiToFreq(n), t + i * 0.07, 0.16, 'square', 0.08, this.sfx, 5000));
  }

  hit() {
    if (!this.ready()) return;
    const t = this.ctx.currentTime;
    this.noise(t, 0.28, 0.5, 'lowpass', 1400, this.sfx);
    this.tone(180, t, 0.25, 'sine', 0.5, this.sfx, 2000, 50);
  }

  gameOver() {
    if (!this.ready()) return;
    const t = this.ctx.currentTime;
    [67, 64, 60, 55].forEach((n, i) => this.tone(midiToFreq(n), t + i * 0.13, 0.22, 'triangle', 0.18, this.sfx, 3000));
  }

  newBest() {
    if (!this.ready()) return;
    const t = this.ctx.currentTime + 0.1;
    [72, 76, 79, 84, 88].forEach((n, i) => this.tone(midiToFreq(n), t + i * 0.08, 0.22, 'square', 0.07, this.sfx, 6000));
  }

  click() {
    if (!this.ready()) return;
    const t = this.ctx.currentTime;
    this.tone(880, t, 0.05, 'sine', 0.15, this.sfx, 6000, 1320);
  }

  countdown(final = false) {
    if (!this.ready()) return;
    const t = this.ctx.currentTime;
    this.tone(final ? 1046.5 : 659.25, t, final ? 0.22 : 0.12, 'square', 0.08, this.sfx, 5000);
  }
}
