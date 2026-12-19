// Synthesised stadium audio (no asset files): racket hits, bounces, net, crowd ambience, applause, voice calls.
export class GameAudio {
  constructor() { this.ctx = null; this.vol = { master: 0.8, sfx: 1, crowd: 0.7, voice: 1 }; this.voiceOn = true; }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    this.ctx = new AC(); this.master = this.ctx.createGain(); this.master.gain.value = this.vol.master; this.master.connect(this.ctx.destination);
    this.sfx = this.ctx.createGain(); this.sfx.connect(this.master);
    this.crowdG = this.ctx.createGain(); this.crowdG.gain.value = 0; this.crowdG.connect(this.master);
    this.noiseBuf = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate); const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // ambience: band-passed noise, gently modulated
    const src = this.ctx.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true; const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 650; bp.Q.value = 0.6;
    const lfo = this.ctx.createOscillator(); lfo.frequency.value = 0.18; const lg = this.ctx.createGain(); lg.gain.value = 120; lfo.connect(lg); lg.connect(bp.frequency); lfo.start();
    src.connect(bp); bp.connect(this.crowdG); src.start(); this.amb = this.crowdG; this.setCrowd(this.vol.crowd);
  }
  setMaster(v) { this.vol.master = v; if (this.master) this.master.gain.value = v; }
  setCrowd(v) { this.vol.crowd = v; if (this.amb) this.amb.gain.setTargetAtTime(0.07 * v, this.ctx.currentTime, 0.3); }
  noise(dur, f0, f1, g, type = 'bandpass', q = 1) {
    if (!this.ctx) return; const t = this.ctx.currentTime, s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur); f.Q.value = q;
    const gn = this.ctx.createGain(); gn.gain.setValueAtTime(g * this.vol.sfx, t); gn.gain.exponentialRampToValueAtTime(0.0008, t + dur); s.connect(f); f.connect(gn); gn.connect(this.sfx); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  tone(freq, dur, g, type = 'sine', slide = 0) {
    if (!this.ctx) return; const t = this.ctx.currentTime, o = this.ctx.createOscillator(), gn = this.ctx.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
    gn.gain.setValueAtTime(g * this.vol.sfx, t); gn.gain.exponentialRampToValueAtTime(0.0008, t + dur); o.connect(gn); gn.connect(this.sfx); o.start(t); o.stop(t + dur + 0.02);
  }
  hit(power = 0.5) { this.noise(0.09, 2600, 900, 0.5 + power * 0.5, 'bandpass', 2); this.tone(180 + power * 120, 0.08, 0.45, 'triangle', 0.5); }
  serve() { this.noise(0.14, 3200, 700, 0.8, 'bandpass', 2.5); this.tone(130, 0.12, 0.6, 'triangle', 0.5); }
  bounce(surf = 'hard', sp = 10) { const g = Math.min(0.6, 0.1 + sp * 0.025); if (surf === 'clay') this.noise(0.1, 700, 250, g, 'lowpass'); else if (surf === 'grass') this.noise(0.08, 500, 200, g * 0.7, 'lowpass'); else { this.noise(0.05, 1800, 700, g, 'bandpass', 1.5); this.tone(260, 0.05, g * 0.5, 'sine', 0.6) } }
  net() { this.noise(0.18, 900, 300, 0.5, 'bandpass', 0.8); this.tone(90, 0.14, 0.3, 'sine', 0.7); }
  line() { this.tone(1200, 0.22, 0.25, 'square'); this.tone(900, 0.3, 0.2, 'square'); }
  footstep(v = 0.1) { this.noise(0.04, 500, 200, v, 'lowpass'); }
  cheer(n = 1) { if (!this.ctx) return; const t = this.ctx.currentTime; this.amb.gain.cancelScheduledValues(t); this.amb.gain.setValueAtTime(this.amb.gain.value, t); this.amb.gain.linearRampToValueAtTime((0.07 + 0.2 * n) * this.vol.crowd, t + 0.25); this.amb.gain.linearRampToValueAtTime(0.07 * this.vol.crowd, t + 2.4 + n * 1.5); this.noise(1.4 + n, 1800, 900, 0.35 * n * this.vol.crowd, 'bandpass', 0.4) }
  groan() { this.noise(1.1, 500, 250, 0.2 * this.vol.crowd, 'lowpass') }
  speak(text) { if (!this.voiceOn || !window.speechSynthesis || !this.ctx) return; try { const u = new SpeechSynthesisUtterance(text); u.rate = 0.95; u.pitch = 0.9; u.volume = Math.min(1, this.vol.voice * this.vol.master); speechSynthesis.cancel(); speechSynthesis.speak(u) } catch (e) { } }
  fanfare() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.tone(f, 0.35, 0.3, 'triangle'), i * 140)) }
}
