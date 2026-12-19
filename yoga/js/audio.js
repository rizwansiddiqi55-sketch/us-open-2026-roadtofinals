// Synthesised calming music, nature ambience and instructor voice (Web Audio + speechSynthesis). No audio files needed.
export class YogaAudio {
  constructor() { this.ctx = null; this.vol = { music: 0.5, nature: 0.5, voice: 1 }; this.voiceOn = true; this.env = null; this.nodes = []; this.timers = []; this.speaking = false; }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return; this.ctx = new C();
    this.master = this.ctx.createGain(); this.master.gain.value = 0.9; this.master.connect(this.ctx.destination);
    this.musicG = this.ctx.createGain(); this.natureG = this.ctx.createGain(); this.musicG.connect(this.master); this.natureG.connect(this.master); this.applyVol();
    const len = this.ctx.sampleRate * 2, b = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; this.noiseBuf = b;
    this.startMusic();
  }
  applyVol() { if (!this.ctx) return; this.musicG.gain.value = this.vol.music * 0.18; this.natureG.gain.value = this.vol.nature * 0.5; }
  setVol(k, v) { this.vol[k] = v; this.applyVol(); }
  noise(filterType, freq, q = 0.7) { const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; const f = this.ctx.createBiquadFilter(); f.type = filterType; f.frequency.value = freq; f.Q.value = q; s.connect(f); s.start(); this.nodes.push(s); return f; }
  lfo(target, rate, depth) { const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.frequency.value = rate; g.gain.value = depth; o.connect(g); g.connect(target); o.start(); this.nodes.push(o); }
  startMusic() { // slow evolving pad: Am7 - Fmaj7 - Cmaj7 - G
    const chords = [[220, 261.6, 329.6, 392], [174.6, 220, 261.6, 329.6], [196, 261.6, 329.6, 392], [196, 246.9, 293.7, 392]]; let i = 0;
    const play = () => { if (!this.ctx) return; const t = this.ctx.currentTime, dur = 9; for (const f of chords[i % 4]) { const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = Math.random() < 0.5 ? 'sine' : 'triangle'; o.frequency.value = f * (Math.random() < 0.3 ? 2 : 1); o.detune.value = (Math.random() - 0.5) * 9; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.2, t + 3); g.gain.linearRampToValueAtTime(0, t + dur + 2); o.connect(g); g.connect(this.musicG); o.start(t); o.stop(t + dur + 2.2); }
      if (Math.random() < 0.7) { const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = 'sine'; o.frequency.value = [659, 784, 880, 988][Math.floor(Math.random() * 4)]; g.gain.setValueAtTime(0, t + 2); g.gain.linearRampToValueAtTime(0.08, t + 2.3); g.gain.exponentialRampToValueAtTime(0.0001, t + 6); o.connect(g); g.connect(this.musicG); o.start(t + 2); o.stop(t + 6.2); }
      i++; this.timers.push(setTimeout(play, dur * 1000 - 800)); };
    play();
  }
  setEnv(kind) {
    if (!this.ctx) { this.env = kind; return; } this.env = kind;
    for (const n of this.nodes) { try { n.stop(); } catch (e) { } } this.nodes = []; if (this.ambTimer) clearInterval(this.ambTimer); this.ambG && this.ambG.disconnect();
    const g = this.ambG = this.ctx.createGain(); g.connect(this.natureG);
    const conn = f => { const x = this.ctx.createGain(); f.connect(x); x.connect(g); return x; };
    if (kind === 'waves') { const f = this.noise('lowpass', 700); const x = conn(f); x.gain.value = 0.5; this.lfo(x.gain, 0.11, 0.35); const f2 = this.noise('highpass', 2500); const y = conn(f2); y.gain.value = 0.06; this.lfo(y.gain, 0.11, 0.05); }
    else if (kind === 'wind') { const f = this.noise('bandpass', 500, 0.6); const x = conn(f); x.gain.value = 0.35; this.lfo(x.gain, 0.07, 0.25); this.lfo(f.frequency, 0.05, 250); }
    else if (kind === 'birds') { const f = this.noise('lowpass', 400); conn(f).gain.value = 0.06; this.ambTimer = setInterval(() => this.chirp(g), 1500 + Math.random() * 600); const f2 = this.noise('bandpass', 1200, 0.5); conn(f2).gain.value = 0.07; }
    else if (kind === 'city') { const f = this.noise('lowpass', 300); conn(f).gain.value = 0.25; const f2 = this.noise('bandpass', 900, 0.4); const x = conn(f2); x.gain.value = 0.05; this.lfo(x.gain, 0.2, 0.03); }
    else if (kind === 'crickets') { const f = this.noise('lowpass', 500); conn(f).gain.value = 0.05; this.ambTimer = setInterval(() => this.cricket(g), 320); }
    else { const f = this.noise('lowpass', 250); conn(f).gain.value = 0.08; }
  }
  chirp(dest) { const t = this.ctx.currentTime; if (Math.random() < 0.35) return; const n = 2 + Math.floor(Math.random() * 3), base = 2400 + Math.random() * 1800; for (let k = 0; k < n; k++) { const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = 'sine'; const s = t + k * 0.11; o.frequency.setValueAtTime(base, s); o.frequency.exponentialRampToValueAtTime(base * (1.2 + Math.random() * 0.4), s + 0.07); g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(0.07, s + 0.015); g.gain.linearRampToValueAtTime(0, s + 0.08); o.connect(g); g.connect(dest); o.start(s); o.stop(s + 0.1); } }
  cricket(dest) { const t = this.ctx.currentTime; for (let k = 0; k < 3; k++) { const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = 'square'; o.frequency.value = 4300; const s = t + k * 0.05; g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(0.012, s + 0.008); g.gain.linearRampToValueAtTime(0, s + 0.03); o.connect(g); g.connect(dest); o.start(s); o.stop(s + 0.04); } }
  bell() { if (!this.ctx) return; const t = this.ctx.currentTime; for (const [f, a] of [[528, 0.25], [1320, 0.1], [2112, 0.05]]) { const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.frequency.value = f; g.gain.setValueAtTime(a, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 4); o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 4.2); } }
  speak(text, opt = {}) {
    if (!this.voiceOn || !('speechSynthesis' in window) || !text) return; try {
      const u = new SpeechSynthesisUtterance(text); u.rate = opt.rate || 0.88; u.pitch = opt.pitch || 1; u.volume = Math.min(1, this.vol.voice);
      const vs = speechSynthesis.getVoices(); const v = vs.find(x => /en[-_](GB|US|AU|IN)/i.test(x.lang) && /female|samantha|google uk english female|zira|karen|moira/i.test(x.name)) || vs.find(x => /^en/i.test(x.lang)); if (v) u.voice = v;
      if (opt.interrupt !== false) speechSynthesis.cancel(); speechSynthesis.speak(u);
    } catch (e) { }
  }
  stopVoice() { try { speechSynthesis.cancel(); } catch (e) { } }
  setMuted(m) { if (this.master) this.master.gain.value = m ? 0 : 0.9; if (m) this.stopVoice(); }
}
