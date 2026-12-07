// Original procedural WebAudio stadium sound engine (100% offline, zero external files).

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.crowdGain = null;
    this.crowdFilter = null;
    this.noiseBuffer = null;
    this.crowdExcitement = 0.15;
  }

  unlock() {
    if (this.muted) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.noiseBuffer = this._createNoiseBuffer(2.0);
      this._initAmbientCrowd();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.crowdGain && this.ctx) {
      this.crowdGain.gain.setTargetAtTime(this.muted ? 0 : 0.035, this.ctx.currentTime, 0.08);
    }
    return this.muted;
  }

  _createNoiseBuffer(seconds) {
    const length = Math.floor(this.ctx.sampleRate * seconds);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // Warm pink-tinted stadium noise
      last = (last + 0.08 * white) / 1.08;
      data[i] = Math.max(-1, Math.min(1, last * 3.1));
    }
    return buffer;
  }

  _initAmbientCrowd() {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 540;
    filter.Q.value = 0.85;

    const gain = this.ctx.createGain();
    gain.gain.value = this.muted ? 0 : 0.032;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();

    this.crowdFilter = filter;
    this.crowdGain = gain;
  }

  setCrowdIntensity(level) {
    this.crowdExcitement = Math.max(0.1, Math.min(1, level));
    if (!this.ctx || !this.crowdGain || !this.crowdFilter || this.muted) return;
    const now = this.ctx.currentTime;
    this.crowdGain.gain.setTargetAtTime(0.025 + this.crowdExcitement * 0.085, now, 0.18);
    this.crowdFilter.frequency.setTargetAtTime(480 + this.crowdExcitement * 640, now, 0.18);
  }

  playKick(power = 0.5) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const p = Math.max(0.2, Math.min(1, power));

    // Deep leather thump
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145 + p * 75, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
    gain.gain.setValueAtTime(0.18 + p * 0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);

    // Crisp boot slap transient
    this._playNoiseBurst(0.045, 1100 + p * 900, 0.07 + p * 0.09);
  }

  playTackle() {
    if (this.muted || !this.ctx) return;
    this._playNoiseBurst(0.14, 420, 0.16);
  }

  playSave() {
    if (this.muted || !this.ctx) return;
    this._playNoiseBurst(0.08, 760, 0.18);
  }

  playPostClang() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    for (const freq of [620, 945, 1480]) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.38);
    }
  }

  playWhistle(kind = 'kickoff') {
    if (this.muted || !this.ctx) return;
    const patterns = {
      kickoff: [[0, 0.24]],
      halftime: [[0, 0.18], [0.24, 0.36]],
      fulltime: [[0, 0.15], [0.20, 0.15], [0.42, 0.48]],
    };
    const notes = patterns[kind] ?? patterns.kickoff;
    const base = this.ctx.currentTime;

    for (const [offset, dur] of notes) {
      const t0 = base + offset;
      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      const gain = this.ctx.createGain();

      osc1.type = 'sine';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(2860, t0);
      osc2.frequency.setValueAtTime(2985, t0);

      // Referee pea-whistle flutter
      lfo.frequency.value = 34;
      lfoGain.gain.value = 75;
      lfo.connect(lfoGain);
      lfoGain.connect(osc1.frequency);

      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.12, t0 + 0.02);
      gain.gain.setValueAtTime(0.11, t0 + dur - 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(this.ctx.destination);

      lfo.start(t0);
      osc1.start(t0);
      osc2.start(t0);
      lfo.stop(t0 + dur + 0.02);
      osc1.stop(t0 + dur + 0.02);
      osc2.stop(t0 + dur + 0.02);
    }
  }

  playGoalFanfare() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;

    // Net swish
    this._playNoiseBurst(0.22, 1600, 0.14);

    // Crowd roar burst
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(750, now);
      filter.frequency.linearRampToValueAtTime(1250, now + 0.5);
      filter.frequency.linearRampToValueAtTime(680, now + 2.2);
      filter.Q.value = 0.65;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.28, now + 0.18);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 2.3);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(now);
      src.stop(now + 2.35);
    }

    // Uplifting stadium brass/synth goal chord progression
    const riff = [
      [392.0, 0.04, 0.16],
      [523.25, 0.18, 0.16],
      [659.25, 0.32, 0.22],
      [783.99, 0.50, 0.55],
    ];
    for (const [freq, off, dur] of riff) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1800;

      osc.frequency.setValueAtTime(freq, now + off);
      gain.gain.setValueAtTime(0.001, now + off);
      gain.gain.linearRampToValueAtTime(0.085, now + off + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, now + off + dur);

      osc.connect(lp);
      lp.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + off);
      osc.stop(now + off + dur + 0.02);
    }
  }

  playUiClick() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.045);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  _playNoiseBurst(duration, freq, volume) {
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 1.1;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }
}
