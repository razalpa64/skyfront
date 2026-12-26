// Original synthesized prototype audio; no external sound assets required.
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
      this.master.gain.value = this.muted ? 0 : 0.65;
      this.master.connect(this.ctx.destination);

      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 500;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0.0001;
      this.engineFilter.connect(this.engineGain).connect(this.master);
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 70;
      this.engineOsc.connect(this.engineFilter);
      this.engineOsc.start();
      this.engineOsc2 = this.ctx.createOscillator();
      this.engineOsc2.type = 'triangle';
      this.engineOsc2.frequency.value = 140;
      const g2 = this.ctx.createGain(); g2.gain.value = 0.35;
      this.engineOsc2.connect(g2).connect(this.engineFilter);
      this.engineOsc2.start();

      const noise = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = noise;
      this.wind = this.ctx.createBufferSource();
      this.wind.buffer = noise; this.wind.loop = true;
      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass'; this.windFilter.frequency.value = 900; this.windFilter.Q.value = 0.5;
      this.windGain = this.ctx.createGain(); this.windGain.gain.value = 0.0001;
      this.wind.connect(this.windFilter).connect(this.windGain).connect(this.master);
      this.wind.start();
    }
    if (this.ctx.state === 'suspended') await this.ctx.resume();
  }

  update(speed, throttle, afterburner, active = true) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = Math.max(0, Math.min(1.4, throttle + (afterburner ? 0.35 : 0)));
    this.engineOsc.frequency.setTargetAtTime(55 + rpm * 105 + speed * 0.035, t, 0.08);
    this.engineOsc2.frequency.setTargetAtTime(110 + rpm * 210 + speed * 0.07, t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(350 + rpm * 1500, t, 0.1);
    this.engineGain.gain.setTargetAtTime(active ? 0.035 + rpm * 0.075 : 0.0001, t, 0.12);
    this.windGain.gain.setTargetAtTime(active ? Math.min(0.12, speed / 900 * 0.12) : 0.0001, t, 0.15);
    this.windFilter.frequency.setTargetAtTime(500 + speed * 2.2, t, 0.15);
  }

  _noise(duration, volume, frequency = 800) {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource(); src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = frequency;
    const gain = this.ctx.createGain();
    const t = this.ctx.currentTime;
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t); src.stop(t + duration + 0.02);
  }

  shot() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator(); osc.type = 'square'; osc.frequency.setValueAtTime(190, t); osc.frequency.exponentialRampToValueAtTime(65, t + 0.07);
    const gain = this.ctx.createGain(); gain.gain.setValueAtTime(0.055, t); gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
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
  toggle() {
    this.muted = !this.muted;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.65, this.ctx.currentTime, 0.03);
    return this.muted;
  }
}
