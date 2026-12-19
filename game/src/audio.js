// audio.js — procedural WebAudio: engine hum, ring chime, landing thud,
// stall and fuel alarms. Everything is synthesised; no audio files ship.

export class CourierAudio {
  constructor() {
    this.ctx = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.propOsc = null;
    this.windGain = null;
    this.muted = false;
  }

  // Browsers require a user gesture; main.js calls this on first input.
  ensureStarted() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    this.ctx = new AudioCtor();

    // Engine: two detuned saws through a lowpass, pitch follows throttle.
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 62;
    this.propOsc = this.ctx.createOscillator();
    this.propOsc.type = 'square';
    this.propOsc.frequency.value = 31;
    const propGain = this.ctx.createGain();
    propGain.gain.value = 0.5;
    this.engineOsc.connect(filter);
    this.propOsc.connect(propGain);
    propGain.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.ctx.destination);
    this.engineOsc.start();
    this.propOsc.start();

    // Wind: filtered noise, louder with airspeed.
    const noiseLength = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, noiseLength, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < noiseLength; i++) data[i] = Math.random() * 2 - 1;
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const band = this.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 900;
    band.Q.value = 0.6;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;
    noise.connect(band);
    band.connect(this.windGain);
    this.windGain.connect(this.ctx.destination);
    noise.start();
  }

  // Per-frame: engine note from throttle, wind from speed, silence when muted.
  update(plane, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const on = flying && !this.muted;
    const rpm = 58 + plane.throttle * 96 + plane.speed * 0.35;
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
    this.propOsc.frequency.setTargetAtTime(rpm / 2, t, 0.08);
    this.engineGain.gain.setTargetAtTime(on ? 0.035 + plane.throttle * 0.075 : 0, t, 0.12);
    this.windGain.gain.setTargetAtTime(on ? Math.min(0.05, plane.speed * 0.0007) : 0, t, 0.2);
  }

  tone(freq, seconds, type = 'sine', volume = 0.16, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const start = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(start);
    osc.stop(start + seconds + 0.05);
  }

  ringChime(combo) {
    const base = 740 + combo * 90;
    this.tone(base, 0.34, 'sine', 0.18);
    this.tone(base * 1.5, 0.42, 'sine', 0.13, null, 0.07);
  }

  parcelDrop() {
    this.tone(520, 0.7, 'sine', 0.12, 180);
  }

  parcelLanded(good) {
    if (good) { this.tone(880, 0.3, 'triangle', 0.16); this.tone(1174, 0.45, 'triangle', 0.14, null, 0.1); }
    else this.tone(300, 0.4, 'triangle', 0.12, 190);
  }

  touchdownThud(hard) {
    this.tone(hard ? 72 : 96, 0.32, 'sine', hard ? 0.34 : 0.2, 44);
    if (hard) this.tone(180, 0.2, 'square', 0.08, 90, 0.02);
  }

  crashBurst() {
    this.tone(58, 0.9, 'sawtooth', 0.3, 30);
    this.tone(240, 0.5, 'square', 0.12, 60, 0.03);
  }

  stallWarning() {
    this.tone(1180, 0.14, 'square', 0.07);
    this.tone(1180, 0.14, 'square', 0.07, null, 0.2);
  }

  fuelWarning() {
    this.tone(660, 0.18, 'triangle', 0.12);
    this.tone(494, 0.26, 'triangle', 0.12, null, 0.2);
  }

  missionFanfare(stars) {
    const notes = [523, 659, 784, 1046];
    notes.slice(0, 2 + stars).forEach((freq, i) => this.tone(freq, 0.5, 'triangle', 0.16, null, i * 0.13));
  }

  uiClick() {
    this.tone(840, 0.07, 'triangle', 0.08);
  }
}
