// Original synthesized audio. No external recordings or licensed samples are
// required; every layer is generated with the Web Audio API.
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.supported = !!(window.AudioContext || window.webkitAudioContext);
  }

  async init() {
    if (!this.supported) return;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.58;
      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -18; compressor.ratio.value = 4;
      this.master.connect(compressor).connect(this.ctx.destination);

      const noise = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = noise;

      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass'; this.engineFilter.frequency.value = 500;
      this.engineGain = this.ctx.createGain(); this.engineGain.gain.value = 0.0001;
      this.engineFilter.connect(this.engineGain).connect(this.master);
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth'; this.engineOsc.frequency.value = 70;
      this.engineOsc.connect(this.engineFilter); this.engineOsc.start();
      this.engineOsc2 = this.ctx.createOscillator();
      this.engineOsc2.type = 'triangle'; this.engineOsc2.frequency.value = 140;
      const harmonicGain = this.ctx.createGain(); harmonicGain.gain.value = 0.32;
      this.engineOsc2.connect(harmonicGain).connect(this.engineFilter); this.engineOsc2.start();
      this.engineOsc3 = this.ctx.createOscillator();
      this.engineOsc3.type = 'sine'; this.engineOsc3.frequency.value = 35;
      const subGain = this.ctx.createGain(); subGain.gain.value = 0.42;
      this.engineOsc3.connect(subGain).connect(this.engineFilter); this.engineOsc3.start();

      this.engineNoise = this.ctx.createBufferSource(); this.engineNoise.buffer = noise; this.engineNoise.loop = true;
      this.engineNoiseFilter = this.ctx.createBiquadFilter(); this.engineNoiseFilter.type = 'bandpass'; this.engineNoiseFilter.frequency.value = 420; this.engineNoiseFilter.Q.value = 0.7;
      this.engineNoiseGain = this.ctx.createGain(); this.engineNoiseGain.gain.value = 0.0001;
      this.engineNoise.connect(this.engineNoiseFilter).connect(this.engineNoiseGain).connect(this.master); this.engineNoise.start();

      this.afterburnerNoise = this.ctx.createBufferSource(); this.afterburnerNoise.buffer = noise; this.afterburnerNoise.loop = true;
      this.afterburnerFilter = this.ctx.createBiquadFilter(); this.afterburnerFilter.type = 'lowpass'; this.afterburnerFilter.frequency.value = 700;
      this.afterburnerGain = this.ctx.createGain(); this.afterburnerGain.gain.value = 0.0001;
      this.afterburnerNoise.connect(this.afterburnerFilter).connect(this.afterburnerGain).connect(this.master); this.afterburnerNoise.start();

      this.wind = this.ctx.createBufferSource(); this.wind.buffer = noise; this.wind.loop = true;
      this.windFilter = this.ctx.createBiquadFilter(); this.windFilter.type = 'bandpass'; this.windFilter.frequency.value = 900; this.windFilter.Q.value = 0.5;
      this.windGain = this.ctx.createGain(); this.windGain.gain.value = 0.0001;
      this.wind.connect(this.windFilter).connect(this.windGain).connect(this.master); this.wind.start();

      this.buffet = this.ctx.createBufferSource(); this.buffet.buffer = noise; this.buffet.loop = true;
      this.buffetFilter = this.ctx.createBiquadFilter(); this.buffetFilter.type = 'bandpass'; this.buffetFilter.frequency.value = 180; this.buffetFilter.Q.value = 1.2;
      this.buffetGain = this.ctx.createGain(); this.buffetGain.gain.value = 0.0001;
      this.buffet.connect(this.buffetFilter).connect(this.buffetGain).connect(this.master); this.buffet.start();
    }
    if (this.ctx.state === 'suspended') await this.ctx.resume();
  }

  _target(param, value, time = 0.08) {
    if (param && this.ctx) param.setTargetAtTime(value, this.ctx.currentTime, time);
  }

  update(speed, throttle, afterburner, active = true, telemetry = {}) {
    if (!this.ctx) return;
    const mach = Number.isFinite(telemetry.mach) ? telemetry.mach : speed / 340.3;
    const stall = Math.max(0, Math.min(1, telemetry.stall || 0));
    const rpm = Math.max(0, Math.min(1.4, throttle + (afterburner ? 0.35 : 0)));
    this._target(this.engineOsc.frequency, 48 + rpm * 112 + speed * 0.035);
    this._target(this.engineOsc2.frequency, 96 + rpm * 224 + speed * 0.07);
    this._target(this.engineOsc3.frequency, 28 + rpm * 42);
    this._target(this.engineFilter.frequency, 300 + rpm * 1700 + mach * 240, 0.1);
    this._target(this.engineGain.gain, active ? 0.028 + rpm * 0.065 : 0.0001, 0.12);
    this._target(this.engineNoiseFilter.frequency, 260 + rpm * 900 + speed * 0.4, 0.1);
    this._target(this.engineNoiseGain.gain, active ? 0.008 + rpm * 0.018 : 0.0001, 0.12);
    this._target(this.afterburnerFilter.frequency, 500 + rpm * 1100, 0.08);
    this._target(this.afterburnerGain.gain, active && afterburner ? 0.035 + rpm * 0.025 : 0.0001, 0.1);
    this._target(this.windGain.gain, active ? Math.min(0.14, speed / 850 * 0.14) : 0.0001, 0.15);
    this._target(this.windFilter.frequency, 450 + speed * 2.4 + mach * 300, 0.15);
    this._target(this.buffetGain.gain, active ? stall * (0.012 + Math.min(0.025, speed / 30000)) : 0.0001, 0.06);
    this._target(this.buffetFilter.frequency, 130 + stall * 260 + speed * 0.25, 0.08);
  }

  _noise(duration, volume, frequency = 800, type = 'lowpass') {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource(); src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter(); filter.type = type; filter.frequency.value = frequency;
    const gain = this.ctx.createGain();
    const t = this.ctx.currentTime;
    gain.gain.setValueAtTime(Math.max(0.0001, volume), t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t); src.stop(t + duration + 0.02);
  }

  shot() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator(); osc.type = 'square'; osc.frequency.setValueAtTime(190, t); osc.frequency.exponentialRampToValueAtTime(65, t + 0.07);
    const gain = this.ctx.createGain(); gain.gain.setValueAtTime(0.05, t); gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    osc.connect(gain).connect(this.master); osc.start(t); osc.stop(t + 0.09);
    this._noise(0.06, 0.035, 1800);
  }

  explosion(big = false) {
    this._noise(big ? 1.4 : 0.55, big ? 0.32 : 0.16, big ? 500 : 900);
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator(); osc.type = 'sine'; osc.frequency.setValueAtTime(big ? 75 : 110, t); osc.frequency.exponentialRampToValueAtTime(28, t + (big ? 1.1 : 0.4));
    const gain = this.ctx.createGain(); gain.gain.setValueAtTime(big ? 0.22 : 0.1, t); gain.gain.exponentialRampToValueAtTime(0.0001, t + (big ? 1.2 : 0.45));
    osc.connect(gain).connect(this.master); osc.start(t); osc.stop(t + 1.3);
  }

  hit() { this._noise(0.12, 0.09, 2400); }
  flyby() {
    this._noise(0.75, 0.13, 650);
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator(); osc.type = 'sine';
    osc.frequency.setValueAtTime(145, t); osc.frequency.exponentialRampToValueAtTime(48, t + 0.7);
    const gain = this.ctx.createGain(); gain.gain.setValueAtTime(0.07, t); gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.75);
    osc.connect(gain).connect(this.master); osc.start(t); osc.stop(t + 0.78);
  }

  sonicBoom() {
    if (!this.ctx) return;
    this._noise(0.42, 0.22, 240);
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator(); osc.type = 'sine';
    osc.frequency.setValueAtTime(92, t); osc.frequency.exponentialRampToValueAtTime(24, t + 0.38);
    const gain = this.ctx.createGain(); gain.gain.setValueAtTime(0.16, t); gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    osc.connect(gain).connect(this.master); osc.start(t); osc.stop(t + 0.44);
  }

  toggle() {
    this.muted = !this.muted;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.58, this.ctx.currentTime, 0.03);
    return this.muted;
  }
}
