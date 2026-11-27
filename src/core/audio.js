// Procedural WebAudio: synthesized SFX, ocean/wind ambience, and an original
// generative sea-shanty style music system (concertina, fiddle, bass, bodhrán).
export class Audio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.muted = false;
    this.vol = { master: 0.8, music: 0.45, sfx: 0.9, amb: 0.7 };
    this.listener = { x: 0, y: 0, z: 0, yaw: 0 };
    this.mood = 'explore';
    this.nextNote = 0;
    this.step = 0;
  }
  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { this.enabled = false; return; }
    const c = this.ctx = new AC();
    this.master = c.createGain(); this.master.connect(c.destination);
    this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.ratio.value = 4;
    this.comp.connect(this.master);
    this.sfx = c.createGain(); this.sfx.connect(this.comp);
    this.music = c.createGain(); this.music.connect(this.comp);
    this.amb = c.createGain(); this.amb.connect(this.comp);
    this.reverb = c.createConvolver(); this.reverb.buffer = this._impulse(2.4, 2.2);
    this.revSend = c.createGain(); this.revSend.gain.value = 0.25; this.revSend.connect(this.reverb); this.reverb.connect(this.comp);
    this.noise = this._noiseBuf(2);
    this._applyVol();
    this._startAmbience();
  }
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }
  setMuted(m) { this.muted = m; this._applyVol(); }
  _applyVol() {
    if (!this.ctx) return;
    const m = this.muted ? 0 : this.vol.master;
    this.master.gain.setTargetAtTime(m, this.ctx.currentTime, 0.05);
    this.music.gain.value = this.vol.music;
    this.sfx.gain.value = this.vol.sfx;
    this.amb.gain.value = this.vol.amb;
  }
  _noiseBuf(sec) {
    const b = this.ctx.createBuffer(1, this.ctx.sampleRate * sec, this.ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  _impulse(sec, decay) {
    const c = this.ctx, len = c.sampleRate * sec, b = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
    return b;
  }
  // ------------------------------------------------ ambience
  _loopNoise(filterType, freq, q, gain) {
    const c = this.ctx;
    const src = c.createBufferSource(); src.buffer = this.noise; src.loop = true;
    const f = c.createBiquadFilter(); f.type = filterType; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.value = gain;
    src.connect(f); f.connect(g); g.connect(this.amb);
    src.start();
    return { src, f, g };
  }
  _startAmbience() {
    this.ocean = this._loopNoise('lowpass', 520, 0.6, 0.0);
    this.oceanHi = this._loopNoise('bandpass', 1800, 0.5, 0.0);
    this.wind = this._loopNoise('bandpass', 700, 1.2, 0.0);
    this.rain = this._loopNoise('highpass', 3000, 0.4, 0.0);
    this.surf = this._loopNoise('lowpass', 900, 0.7, 0.0);
  }
  updateAmbience(p) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const sw = 0.5 + 0.5 * Math.sin(t * 0.55) * Math.sin(t * 0.23 + 1);
    this.ocean.g.gain.setTargetAtTime((0.22 + sw * 0.18) * (p.underwater ? 0.4 : 1) * (1 + p.storm), t, 0.3);
    this.ocean.f.frequency.setTargetAtTime(p.underwater ? 260 : 420 + sw * 260, t, 0.3);
    this.oceanHi.g.gain.setTargetAtTime(p.underwater ? 0 : (0.03 + sw * 0.04) * (1 + p.speed * 0.08), t, 0.3);
    this.wind.g.gain.setTargetAtTime((0.02 + p.wind * 0.05 + p.speed * 0.008 + p.storm * 0.15) * (p.underwater ? 0.1 : 1), t, 0.5);
    this.wind.f.frequency.setTargetAtTime(500 + p.speed * 40 + Math.sin(t * 0.7) * 150 + p.storm * 300, t, 0.5);
    this.rain.g.gain.setTargetAtTime(p.storm * 0.12, t, 0.8);
    this.surf.g.gain.setTargetAtTime(p.shore * 0.25 * (0.5 + 0.5 * Math.sin(t * 0.9)), t, 0.4);
    // occasional creaks when aboard
    if (p.aboard && Math.random() < 0.004 + p.storm * 0.01) this.play('creak');
    if (p.aboard && p.sailLuff > 0.3 && Math.random() < 0.02) this.play('flap');
    if (!p.aboard && p.land && Math.random() < 0.003 && !p.night) this.play('gull');
    if (p.night && p.land && Math.random() < 0.004) this.play('cricket');
  }
  setListener(x, y, z, yaw) { this.listener.x = x; this.listener.y = y; this.listener.z = z; this.listener.yaw = yaw; }
  // ------------------------------------------------ helpers
  _out(pos, vol = 1, reverb = 0.2) {
    const c = this.ctx;
    const g = c.createGain();
    let v = vol;
    let pan = null;
    if (pos) {
      const dx = pos.x - this.listener.x, dy = pos.y - this.listener.y, dz = pos.z - this.listener.z;
      const d = Math.hypot(dx, dy, dz);
      v *= 1 / (1 + d * d * 0.0025);
      if (v < 0.005) return null;
      if (c.createStereoPanner) {
        pan = c.createStereoPanner();
        const a = Math.atan2(dx, dz) - this.listener.yaw;
        pan.pan.value = Math.max(-1, Math.min(1, -Math.sin(a) * Math.min(1, d / 6)));
      }
    }
    g.gain.value = v;
    if (pan) { g.connect(pan); pan.connect(this.sfx); if (reverb) { const s = c.createGain(); s.gain.value = reverb; pan.connect(s); s.connect(this.revSend); } }
    else { g.connect(this.sfx); if (reverb) { const s = c.createGain(); s.gain.value = reverb; g.connect(s); s.connect(this.revSend); } }
    return g;
  }
  _noise(out, t, dur, type, f0, f1, q, a = 0.005, gain = 1) {
    const c = this.ctx;
    const s = c.createBufferSource(); s.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + a); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(f); f.connect(g); g.connect(out);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  _tone(out, t, dur, type, f0, f1, gain = 1, a = 0.005) {
    const c = this.ctx;
    const o = c.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + a); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
  }
  play(name, pos = null, vol = 1) {
    if (!this.ctx || !this.enabled) return;
    const c = this.ctx, t = c.currentTime;
    const r = Math.random;
    let o;
    switch (name) {
      case 'cannon': o = this._out(pos, 1.4 * vol, 0.45); if (!o) return;
        this._tone(o, t, 0.6, 'sine', 90, 30, 1.2); this._noise(o, t, 1.2, 'lowpass', 1800, 120, 0.6, 0.002, 1.2); this._noise(o, t + 0.02, 0.25, 'bandpass', 3000, 800, 0.8, 0.001, 0.6); break;
      case 'explode': o = this._out(pos, 1.3 * vol, 0.5); if (!o) return;
        this._tone(o, t, 0.8, 'sine', 70, 25, 1.2); this._noise(o, t, 1.6, 'lowpass', 2500, 100, 0.5, 0.002, 1.3); break;
      case 'pistol': o = this._out(pos, 0.9 * vol, 0.35); if (!o) return;
        this._noise(o, t, 0.35, 'bandpass', 2200, 400, 0.8, 0.001, 1.2); this._tone(o, t, 0.15, 'square', 180, 60, 0.3); break;
      case 'swing': o = this._out(pos, 0.5 * vol, 0.05); if (!o) return; this._noise(o, t, 0.22, 'bandpass', 700 + r() * 300, 2400, 2.5, 0.06, 0.7); break;
      case 'hit': o = this._out(pos, 0.8 * vol, 0.1); if (!o) return; this._noise(o, t, 0.15, 'lowpass', 1400, 200, 1, 0.002, 1); this._tone(o, t, 0.12, 'sine', 160, 70, 0.6); break;
      case 'bonehit': o = this._out(pos, 0.8 * vol, 0.15); if (!o) return; for (let i = 0; i < 4; i++) this._tone(o, t + i * 0.03 + r() * 0.02, 0.08, 'square', 900 + r() * 900, 400, 0.18); this._noise(o, t, 0.12, 'bandpass', 2500, 1200, 2, 0.001, 0.5); break;
      case 'clang': o = this._out(pos, 0.7 * vol, 0.4); if (!o) return; for (const f of [1250, 1870, 2730]) this._tone(o, t, 0.5, 'sine', f * (0.97 + r() * 0.06), null, 0.25, 0.001); this._noise(o, t, 0.08, 'highpass', 3000, 3000, 0.5, 0.001, 0.6); break;
      case 'splash': o = this._out(pos, 1.0 * vol, 0.2); if (!o) return; this._noise(o, t, 0.9, 'lowpass', 2500, 300, 0.7, 0.01, 1); this._noise(o, t + 0.05, 0.5, 'bandpass', 900, 400, 1, 0.02, 0.5); break;
      case 'smallsplash': o = this._out(pos, 0.6 * vol, 0.1); if (!o) return; this._noise(o, t, 0.35, 'bandpass', 1600, 500, 1.2, 0.005, 0.8); break;
      case 'wood': o = this._out(pos, 1 * vol, 0.25); if (!o) return; this._noise(o, t, 0.4, 'bandpass', 900, 250, 1.5, 0.002, 1.1); this._tone(o, t, 0.25, 'triangle', 140, 60, 0.6); for (let i = 0; i < 5; i++) this._noise(o, t + 0.05 + r() * 0.3, 0.06, 'bandpass', 2000 + r() * 2000, 1500, 3, 0.001, 0.3); break;
      case 'crash': o = this._out(pos, 1.2 * vol, 0.3); if (!o) return; this._noise(o, t, 1.0, 'lowpass', 800, 100, 0.8, 0.005, 1.2); this._tone(o, t, 0.9, 'sawtooth', 70, 35, 0.4); break;
      case 'dig': o = this._out(pos, 0.7 * vol, 0.05); if (!o) return; this._noise(o, t, 0.25, 'bandpass', 600 + r() * 300, 300, 1, 0.01, 1); break;
      case 'coins': o = this._out(pos, 0.7 * vol, 0.2); if (!o) return; for (let i = 0; i < 10; i++) this._tone(o, t + i * 0.045 + r() * 0.03, 0.18, 'sine', 2400 + r() * 1800, null, 0.15, 0.001); break;
      case 'chest': o = this._out(pos, 0.8 * vol, 0.25); if (!o) return; this._tone(o, t, 0.5, 'sawtooth', 120, 260, 0.08); this._noise(o, t + 0.35, 0.2, 'lowpass', 600, 200, 1, 0.002, 0.8); break;
      case 'pickup': o = this._out(pos, 0.5 * vol, 0.1); if (!o) return; this._noise(o, t, 0.15, 'lowpass', 900, 300, 1, 0.005, 0.8); this._tone(o, t, 0.1, 'sine', 300, 500, 0.2); break;
      case 'step': o = this._out(pos, 0.25 * vol, 0.02); if (!o) return; this._noise(o, t, 0.1, vol > 1.5 ? 'bandpass' : 'lowpass', vol > 1.5 ? 500 : 1100, 250, 1, 0.003, 0.8); break;
      case 'stepwood': o = this._out(pos, 0.35 * vol, 0.05); if (!o) return; this._tone(o, t, 0.09, 'triangle', 180 + r() * 40, 90, 0.4); this._noise(o, t, 0.05, 'bandpass', 1200, 800, 2, 0.001, 0.3); break;
      case 'jump': o = this._out(pos, 0.3 * vol, 0.02); if (!o) return; this._noise(o, t, 0.12, 'lowpass', 800, 300, 1, 0.003, 0.5); break;
      case 'hurt': o = this._out(null, 0.6 * vol, 0.05); this._tone(o, t, 0.25, 'sawtooth', 220, 110, 0.25); this._noise(o, t, 0.15, 'lowpass', 900, 300, 1, 0.002, 0.6); break;
      case 'rattle': o = this._out(pos, 0.6 * vol, 0.25); if (!o) return; for (let i = 0; i < 8; i++) this._tone(o, t + i * 0.04 + r() * 0.02, 0.05, 'square', 700 + r() * 1200, 300, 0.08); break;
      case 'groan': o = this._out(pos, 0.7 * vol, 0.4); if (!o) return; this._tone(o, t, 1.1, 'sawtooth', 110 + r() * 30, 70, 0.12, 0.2); break;
      case 'creak': o = this._out(null, 0.18 * vol, 0.3); { const f = 90 + r() * 120; const osc = c.createOscillator(); osc.type = 'sawtooth'; osc.frequency.setValueAtTime(f, t); osc.frequency.linearRampToValueAtTime(f * (0.7 + r() * 0.8), t + 0.7); const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 600 + r() * 600; bp.Q.value = 8; const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.5, t + 0.2); g.gain.linearRampToValueAtTime(0, t + 0.75); osc.connect(bp); bp.connect(g); g.connect(o); osc.start(t); osc.stop(t + 0.8); } break;
      case 'flap': o = this._out(null, 0.2 * vol, 0.1); for (let i = 0; i < 3; i++) this._noise(o, t + i * 0.09, 0.08, 'bandpass', 400, 200, 1, 0.003, 0.6); break;
      case 'gull': o = this._out(null, 0.08 * vol, 0.4); for (let i = 0; i < 3; i++) this._tone(o, t + i * 0.22, 0.2, 'triangle', 1800 + r() * 300, 1200, 0.4, 0.03); break;
      case 'cricket': o = this._out(null, 0.04 * vol, 0.2); for (let i = 0; i < 6; i++) this._tone(o, t + i * 0.06, 0.04, 'sine', 4200, null, 0.4, 0.002); break;
      case 'anchor': o = this._out(pos, 0.7 * vol, 0.3); if (!o) return; for (let i = 0; i < 14; i++) this._tone(o, t + i * 0.07, 0.06, 'square', 300 + r() * 500, 200, 0.12); this._noise(o, t + 1, 0.8, 'lowpass', 1500, 200, 0.7, 0.01, 0.7); break;
      case 'bucket': o = this._out(pos, 0.6 * vol, 0.1); if (!o) return; this._noise(o, t, 0.5, 'bandpass', 700, 1500, 0.8, 0.05, 0.8); break;
      case 'hammer': o = this._out(pos, 0.7 * vol, 0.2); if (!o) return; this._tone(o, t, 0.08, 'square', 600, 200, 0.4); this._noise(o, t, 0.08, 'bandpass', 1800, 900, 2, 0.001, 0.7); break;
      case 'drink': o = this._out(null, 0.5 * vol, 0.05); for (let i = 0; i < 5; i++) this._tone(o, t + i * 0.18, 0.12, 'sine', 300 + r() * 100, 180, 0.3, 0.02); break;
      case 'eat': o = this._out(null, 0.5 * vol, 0.05); for (let i = 0; i < 3; i++) this._noise(o, t + i * 0.2, 0.1, 'bandpass', 1500, 900, 2, 0.002, 0.7); break;
      case 'hiccup': o = this._out(null, 0.5 * vol, 0.1); this._tone(o, t, 0.12, 'triangle', 500, 900, 0.4); break;
      case 'thunder': o = this._out(null, 1.2 * vol, 0.7); this._noise(o, t, 3.5, 'lowpass', 400, 40, 0.5, 0.05, 1.3); this._noise(o, t + 0.1, 1.5, 'lowpass', 1500, 100, 0.5, 0.01, 0.6); break;
      case 'click': o = this._out(null, 0.25 * vol, 0); this._tone(o, t, 0.05, 'square', 1200, 700, 0.15); break;
      case 'error': o = this._out(null, 0.3 * vol, 0); this._tone(o, t, 0.2, 'square', 200, 150, 0.2); break;
      case 'bell': o = this._out(pos, 0.6 * vol, 0.5); if (!o && pos) return; o = o || this._out(null, 0.6 * vol, 0.5); for (const f of [880, 1320, 2200]) this._tone(o, t, 1.6, 'sine', f, null, 0.2, 0.002); break;
      case 'levelup': o = this._out(null, 0.6 * vol, 0.4); [523, 659, 784, 1047, 1319].forEach((f, i) => { this._tone(o, t + i * 0.09, 0.5, 'triangle', f, null, 0.3); this._tone(o, t + i * 0.09, 0.5, 'sine', f * 2, null, 0.08); }); break;
      case 'quest': o = this._out(null, 0.6 * vol, 0.4); [392, 523, 659, 784].forEach((f, i) => this._tone(o, t + i * 0.12, 0.6, 'triangle', f, null, 0.28)); this._tone(o, t + 0.5, 1.2, 'sine', 1047, null, 0.15); break;
      case 'discover': o = this._out(null, 0.5 * vol, 0.5); [440, 554, 659, 880].forEach((f, i) => this._tone(o, t + i * 0.15, 0.9, 'sine', f, null, 0.2)); break;
      case 'hornet': o = this._out(pos, 0.6 * vol, 0.4); if (!o) return; this._tone(o, t, 1.8, 'sawtooth', 110, 112, 0.25, 0.3); this._tone(o, t, 1.8, 'sawtooth', 165, 166, 0.15, 0.3); break;
      case 'whoosh': o = this._out(pos, 0.6 * vol, 0.1); if (!o) return; this._noise(o, t, 0.6, 'bandpass', 300, 1800, 1.5, 0.2, 0.8); break;
      case 'reload': o = this._out(pos, 0.5 * vol, 0.1); if (!o) return; this._noise(o, t, 0.1, 'bandpass', 2000, 1000, 3, 0.001, 0.6); this._noise(o, t + 0.25, 0.1, 'bandpass', 1500, 900, 3, 0.001, 0.6); break;
      case 'ghost': o = this._out(pos, 0.5 * vol, 0.8); if (!o) return; this._tone(o, t, 2, 'sine', 300, 180, 0.2, 0.5); this._tone(o, t, 2, 'sine', 303, 182, 0.2, 0.5); break;
    }
  }
  // ------------------------------------------------ music
  setMood(m) { this.mood = m; }
  updateMusic() {
    if (!this.ctx || this.vol.music <= 0) return;
    const c = this.ctx;
    const tempo = this.mood === 'combat' ? 150 : this.mood === 'tavern' ? 136 : this.mood === 'night' ? 84 : 104;
    const eighth = 60 / tempo / 2;
    if (this.nextNote < c.currentTime) this.nextNote = c.currentTime + 0.1;
    while (this.nextNote < c.currentTime + 0.25) {
      this._musicStep(this.nextNote, eighth);
      this.nextNote += eighth;
      this.step++;
    }
  }
  _musicStep(t, e) {
    // 6/8 bars, 8-bar phrases. D dorian / A minor flavour; original generative tune.
    const step = this.step % 48; // 8 bars of 6 eighths
    const bar = Math.floor(step / 6), pos = step % 6;
    const phrase = Math.floor(this.step / 48);
    const mood = this.mood;
    if (mood === 'silent') return;
    const prog = mood === 'tavern' ? [0, 3, 4, 0, 0, 3, 4, 4] : [0, -2, -4, -5, 0, -2, -5, 0];
    const rootSemi = prog[bar];
    const base = mood === 'tavern' ? 62 : 62; // D4
    const scale = mood === 'tavern' ? [0, 2, 4, 5, 7, 9, 11] : [0, 2, 3, 5, 7, 9, 10];
    const mtf = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const out = this.music;
    const quiet = mood === 'explore' || mood === 'night';
    // bass on beats
    if (pos === 0 || pos === 3) {
      const n = base - 24 + rootSemi + (pos === 3 ? 7 : 0);
      this._inst(out, t, e * 2.6, 'triangle', mtf(n), quiet ? 0.13 : 0.2, 0.01);
    }
    // drum
    if (mood !== 'night') {
      if (pos === 0) this._drum(t, 0.5); else if (pos === 3) this._drum(t, 0.35);
      if (mood === 'combat' && (pos === 2 || pos === 5)) this._drum(t, 0.2, true);
      if (mood === 'tavern' && pos === 5) this._drum(t, 0.18, true);
    }
    // chord pad (concertina) on bar start
    if (pos === 0) {
      const tri = [0, 3, 7].map((iv) => base - 12 + rootSemi + (mood === 'tavern' ? [0, 4, 7][[0, 3, 7].indexOf(iv)] : iv));
      for (const n of tri) this._concertina(out, t, e * 5.6, mtf(n), quiet ? 0.035 : 0.05);
    }
    // melody (seeded by phrase so it repeats AABA)
    const sect = [0, 0, 1, 0][phrase % 4];
    const seed = (sect * 97 + bar * 13 + pos * 7 + (mood === 'tavern' ? 500 : mood === 'combat' ? 900 : 0)) % 1000;
    const rnd = (k) => { const x = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
    const play = quiet ? rnd(1) < (pos === 0 ? 0.9 : pos === 3 ? 0.7 : 0.3) : rnd(1) < (pos % 3 === 0 ? 0.95 : 0.6);
    if (play && !(mood === 'night' && rnd(5) < 0.4)) {
      const degree = Math.floor(rnd(2) * 7) + (pos === 0 ? 0 : 0);
      const chordTone = [0, 2, 4][Math.floor(rnd(3) * 3)];
      const deg = pos === 0 || pos === 3 ? chordTone : degree;
      const rootDeg = scale.indexOf(((rootSemi % 12) + 12) % 12);
      const d = (deg + (rootDeg >= 0 ? rootDeg : 0)) % 7;
      const oct = rnd(4) < 0.2 ? 12 : 0;
      const n = base + scale[d] + oct;
      const len = (rnd(6) < 0.4 ? 2 : 1) * e * 0.95;
      if (mood === 'tavern' || mood === 'combat') this._fiddle(out, t, len, mtf(n), 0.07);
      else this._concertina(out, t, len * 1.2, mtf(n + 12), 0.05);
    }
  }
  _inst(out, t, dur, type, f, gain, a) {
    const c = this.ctx;
    const o = c.createOscillator(); o.type = type; o.frequency.value = f;
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + a); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
  }
  _concertina(out, t, dur, f, gain) {
    const c = this.ctx;
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.05); g.gain.setValueAtTime(gain, t + dur * 0.7); g.gain.linearRampToValueAtTime(0, t + dur);
    const bp = c.createBiquadFilter(); bp.type = 'lowpass'; bp.frequency.value = 2200; bp.Q.value = 1.5;
    for (const det of [-4, 5]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det; o.connect(bp); o.start(t); o.stop(t + dur + 0.05); }
    const sq = c.createOscillator(); sq.type = 'square'; sq.frequency.value = f; const sg = c.createGain(); sg.gain.value = 0.4; sq.connect(sg); sg.connect(bp); sq.start(t); sq.stop(t + dur + 0.05);
    bp.connect(g); g.connect(out);
    const s = c.createGain(); s.gain.value = 0.3; g.connect(s); s.connect(this.revSend);
  }
  _fiddle(out, t, dur, f, gain) {
    const c = this.ctx;
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
    const lfo = c.createOscillator(); lfo.frequency.value = 5.5; const lg = c.createGain(); lg.gain.value = f * 0.008; lfo.connect(lg); lg.connect(o.frequency); lfo.start(t); lfo.stop(t + dur + 0.05);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.03); g.gain.setValueAtTime(gain, t + dur * 0.8); g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(lp); lp.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
    const s = c.createGain(); s.gain.value = 0.25; g.connect(s); s.connect(this.revSend);
  }
  _drum(t, gain, rim = false) {
    const c = this.ctx;
    if (rim) { this._noise(this.music, t, 0.08, 'bandpass', 2500, 1800, 3, 0.001, gain); return; }
    this._tone(this.music, t, 0.3, 'sine', 120, 50, gain);
    this._noise(this.music, t, 0.06, 'lowpass', 600, 200, 1, 0.001, gain * 0.5);
  }
}
