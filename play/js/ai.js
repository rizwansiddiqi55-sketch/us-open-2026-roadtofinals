import { C, simulate } from './physics.js';
// AI opponent: predicts the ball, moves to the contact point, chooses shots tactically and adapts to the score.
export const LEVELS = [
  { name: 'Beginner',     speed: 4.6, react: 0.55, err: 1.9, pow: 0.55, risk: 0.10, net: 0.05, vary: 0.2,  serve: 0.45, anticip: 2.4 },
  { name: 'Intermediate', speed: 5.4, react: 0.36, err: 1.1, pow: 0.68, risk: 0.30, net: 0.15, vary: 0.35, serve: 0.62, anticip: 1.5 },
  { name: 'Advanced',     speed: 6.2, react: 0.22, err: 0.62, pow: 0.8, risk: 0.5,  net: 0.28, vary: 0.5,  serve: 0.78, anticip: 0.8 },
  { name: 'Professional', speed: 7.0, react: 0.12, err: 0.32, pow: 0.9, risk: 0.65, net: 0.4,  vary: 0.7,  serve: 0.9,  anticip: 0.35 },
];
export class AIBrain {
  constructor(eng, p, levelIdx) { this.e = eng; this.p = p; this.setLevel(levelIdx); this.ballId = -1; this.react = 0; this.noise = { x: 0, z: 0 }; this.mode = 'base'; this.fired = false; }
  setLevel(i) { this.lv = LEVELS[Math.max(0, Math.min(3, i))]; }
  // pressure-based adaptation: behind -> riskier, ahead -> steadier
  risk() { const m = this.e.match; if (!m) return this.lv.risk; const me = this.p, g = m.games[me] - m.games[1 - me], s = m.setsWon[me] - m.setsWon[1 - me]; const d = Math.max(-2, Math.min(2, g * 0.3 + s)); return Math.max(0.05, Math.min(0.95, this.lv.risk - d * 0.12)); }
  home() { const e = this.e, sgn = e.end[this.p], opp = e.pl[1 - this.p]; const bx = opp.x * 0.35; return { x: bx, z: sgn * (this.mode === 'net' ? 3.3 : C.L / 2 - 1.0) }; }
  // choose the point where the AI will meet the ball
  contact() {
    const e = this.e, p = this.p, sgn = e.end[p], pl = e.pl[p], path = e.pred.path, bi = e.pred.bounceIdx;
    const speed = this.lv.speed * 1.12; let best = null;
    const atNet = Math.abs(pl.z) < 7;
    for (let i = 0; i < path.length; i++) {
      const s = path[i]; if (s.z * sgn < 0.8) continue;           // not on my side yet
      const bn = e.ball.bn > 0; if (bn && bi >= 0 && i >= bi) break;   // second bounce = too late
      const afterBounce = bn || (bi >= 0 && i > bi);
      const okH = s.y > (afterBounce ? 0.45 : 0.7) && s.y < (afterBounce ? 1.5 : 2.2);
      if (!afterBounce && !(atNet || this.mode === 'net') ) continue;
      if (!okH) continue;
      const d = Math.hypot(s.x - pl.x, s.z - pl.z), tReach = Math.max(0, d - 0.7) / speed + 0.04;
      if (tReach <= s.t + 0.1) { best = s; break; }
      if (!best) best = s;
    }
    if (!best) { for (let i = path.length - 1; i >= 0; i--) if (path[i].z * sgn > 0.8) { best = path[i]; break; } }
    return best;
  }
  update(dt) {
    const e = this.e, p = this.p, pl = e.pl[p], sgn = e.end[p], b = e.ball;
    if (e.phase !== 'rally') {
      this.fired = false; this.ballId = -1;
      // receiving: lean towards the likely serve target once the toss is up
      if (e.phase === 'serve' && e.serverId !== p && e.srv && e.srv.released) { const bx = e.boxFor(e.serverId), mx = (bx.x0 + bx.x1) / 2, h = this.home(); this.moveTo(dt, { x: h.x * 0.3 + mx * 0.45 + (this.guess = this.guess ?? (Math.random() - 0.5) * 2 * (this.lv.anticip * 0.5)), z: sgn * (C.L / 2 + 0.4), soft: true }); return; }
      this.guess = undefined; this.homeMove(dt); return;
    }
    const incoming = e.lastHitter !== p && b.v.z * sgn > 0 && b.p.z * sgn > -0.5;
    pl.aiTarget = null;
    if (incoming) {
      if (this.ballId !== e.hitId) { this.ballId = e.hitId; this.react = this.lv.react * (0.7 + Math.random() * 0.6); this.fired = false; const k = this.lv.err * 0.3; this.noise = { x: (Math.random() * 2 - 1) * k * 1.6, z: (Math.random() * 2 - 1) * k * 2 }; }
      this.react -= dt;
      if (this.react <= 0 && e.pred) {
        const c = this.contact();
        if (c) {
          const f = Math.max(0.12, Math.min(1, c.t / (0.9 + this.lv.anticip * 0.2)));
          const side = (c.x - pl.x) * sgn > -0.5 ? 1 : -1; // forehand side preferred
          const tx = c.x + this.noise.x * f - sgn * 0.72 * side, tz = c.z + sgn * 0.45 + this.noise.z * f;
          pl.aiTarget = { x: tx, z: tz, t: c.t, c };
          const dist = Math.hypot(c.x - pl.x, c.z - pl.z);
          if (!this.fired && pl.swing == null && c.t <= 0.34 && dist < 2.6) { this.fired = true; e.queueIntent(p, this.chooseShot(c), this.aimFor(c), true); }
        }
      }
      this.moveTo(dt, pl.aiTarget);
    } else {
      // ball is on the other side: recover and read the opponent
      this.fired = false;
      if (e.lastHitter === p && e.phase === 'rally') { const approach = this.mode === 'net'; const h = this.home(); this.moveTo(dt, { x: h.x, z: h.z, recover: true }); }
      else this.moveTo(dt, null);
    }
  }
  homeMove(dt) { const h = this.home(); this.moveTo(dt, { x: h.x, z: h.z, recover: true, soft: true }); }
  moveTo(dt, t) {
    const e = this.e, pl = e.pl[this.p]; if (!t) { pl.cmd = { x: 0, z: 0, sprint: false }; return; }
    const dx = t.x - pl.x, dz = t.z - pl.z, d = Math.hypot(dx, dz);
    if (d < 0.12) { pl.cmd = { x: 0, z: 0, sprint: false }; return; }
    const need = t.t != null ? d / Math.max(0.1, t.t) : 0; const v = Math.min(1, (t.soft ? 0.5 : 1) * Math.max(0.35, d / 1.2));
    pl.cmd = { x: dx / d * v, z: dz / d * v, sprint: true, world: true, cap: this.lv.speed };
  }
  chooseShot(c) {
    const e = this.e, p = this.p, sgn = e.end[p], opp = e.pl[1 - p], lv = this.lv, rk = this.risk(), r = Math.random();
    const bounced = e.ball.bn > 0, high = c.y > 2.0 && !bounced;
    if (high) return 'smash';
    const oppNet = Math.abs(opp.z) < 6.2, oppBack = Math.abs(opp.z) > C.L / 2 - 2.2, short = Math.abs(c.z) < 6.5;
    this.mode = 'base';
    if (oppNet) return r < 0.4 * (0.4 + lv.vary) ? 'lob' : (r < 0.8 ? 'flat' : 'topspin');
    if (short && r < lv.net + 0.1) { this.mode = 'net'; return 'flat'; }
    if (short && oppBack && r < lv.vary * 0.45) return 'drop';
    if (!bounced && Math.abs(c.z) < 7.5) { this.mode = 'net'; return 'volley'; }
    if (r < 0.1 * lv.vary + 0.04) return 'lob';
    if (r < 0.2 + 0.25 * lv.vary) return 'slice';
    if (r > 0.9 - rk * 0.2) return 'flat';
    return 'topspin';
  }
  aimFor(c) {
    const e = this.e, p = this.p, sgn = e.end[p], opp = e.pl[1 - p], rk = this.risk();
    // aim away from the opponent, nearer the lines when taking risks. aim.x is in the hitter's right-hand frame
    const awayWorld = opp.x > 0.4 ? -1 : opp.x < -0.4 ? 1 : (Math.random() < 0.5 ? -1 : 1);
    const width = 0.35 + rk * 0.55 + Math.random() * 0.1;
    const ax = awayWorld * width * sgn; // convert world -> player's right frame (right = +x * sgn)
    const depth = 0.58 + rk * 0.3 + Math.random() * 0.08;
    return { x: Math.max(-1, Math.min(1, ax)), y: Math.min(1, depth), power: this.lv.pow * (0.85 + rk * 0.2) };
  }
}
