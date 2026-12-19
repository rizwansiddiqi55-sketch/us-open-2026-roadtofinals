import * as THREE from '../vendor/three.module.min.js';
import { C, SURFACES, Ball, stepBall, simulate, solveShot, netClearance, v3 } from './physics.js';
import { Match } from './scoring.js';
import { Character, STROKES } from './character.js';
import { AIBrain, LEVELS } from './ai.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const rnd = (s = 1) => (Math.random() * 2 - 1) * s;
export const ATTRS = ['power', 'accuracy', 'speed', 'spin', 'stamina'];

// shot definitions: base elevation range [slow, fast] (deg), spin (rad/s), cap factor, target depth bias
const SHOT = {
  topspin: { el: [15, 6],  top: 230, cap: 1.0,  net: 0.35 },
  flat:    { el: [9, 2.5], top: 20,  cap: 1.25, net: 0.18 },
  slice:   { el: [10, 5],  top: -170, cap: 0.85, net: 0.22 },
  lob:     { el: [58, 46], top: 90,  cap: 0.8,  net: 1.2 },
  drop:    { el: [26, 16], top: -230, cap: 0.5, net: 0.3 },
  volley:  { el: [14, 5],  top: -60, cap: 0.9,  net: 0.2 },
  smash:   { el: [-4, -12], top: 10, cap: 1.5,  net: 0.1 },
  serve_flat:  { el: [3, -4], top: 40, cap: 1.5, net: 0.12 },
  serve_slice: { el: [5, -1], top: -80, side: 130, cap: 1.3, net: 0.14 },
  serve_kick:  { el: [14, 6], top: 400, cap: 1.1, net: 0.3 },
};

class Player {
  constructor(id, cfg) {
    this.id = id; this.cfg = cfg; this.attrs = Object.assign({ power: 6, accuracy: 6, speed: 6, spin: 6, stamina: 6 }, cfg.attrs || {});
    this.ch = new Character(cfg.look || {}); this.x = 0; this.z = 0; this.vx = 0; this.vz = 0; this.face = 0; this.stamina = 1; this.cmd = { x: 0, z: 0, sprint: false };
    this.intent = null; this.swing = null; this.air = 0; this.name = cfg.name || 'Player'; this.slideT = 0; this.touched = false;
  }
  get runSpeed() { return 5.0 + this.attrs.speed * 0.28; }
}

export class Engine {
  constructor(world, input, audio) {
    this.w = world; this.input = input; this.audio = audio; this.ball = new Ball(); this.ball.bn = 0; this.cb = {};
    this.phase = 'idle'; this.pl = []; this.end = [1, -1]; this.camMode = 'broadcast'; this.timeScale = 1; this.acc = 0;
    this.pred = { path: [], bounceIdx: -1 }; this.hud = {}; this.env = { surface: SURFACES.hard, rain: false, wind: v3() };
    this.hitId = 0; this.running = false; this.shake = 0; this.camSign = 1; this.camPos = new THREE.Vector3(0, 6, 20); this.camLook = new THREE.Vector3();
  }
  emit(k, ...a) { if (this.cb[k]) this.cb[k](...a); }
  // ---------- setup ----------
  start(cfg) {
    this.cfg = cfg; this.mode = cfg.mode || 'quick'; this.practice = this.mode === 'practice';
    this.w.setSurface(cfg.surface || 'hard'); this.w.setTime(cfg.time || 'day'); this.w.setWeather(cfg.weather || 'clear');
    this.env = { surface: SURFACES[cfg.surface || 'hard'], rain: cfg.weather === 'rain', wind: cfg.weather === 'windy' ? v3(rnd(2.5), 0, rnd(2.5)) : v3() };
    for (const p of this.pl) this.w.scene.remove(p.ch.root);
    this.pl = [new Player(0, cfg.p0 || {}), new Player(1, cfg.p1 || {})];
    this.pl.forEach((p, i) => { this.w.scene.add(p.ch.root); p.ch.setColors({}); });
    this.ctl = [cfg.auto ? 'ai' : 'human', cfg.twoPlayer ? 'p2' : 'ai'];
    this.level = cfg.level ?? 1; this.ai = [new AIBrain(this, 0, this.level), new AIBrain(this, 1, this.level)];
    this.match = new Match({ bestOf: cfg.bestOf || 3, setGames: cfg.setGames || 6, names: [this.pl[0].name, this.pl[1].name], firstServer: cfg.firstServer ?? (Math.random() < 0.5 ? 0 : 1) });
    this.end = [1, -1]; this.camSign = 1; this.rallyLen = 0; this.bestRally = 0; this.serveNum = 1; this.pointCount = 0; this.timeScale = cfg.timeScale || 1;
    this.stats = [0, 1].map(() => ({ shots: 0, winners: 0, errors: 0, firstIn: 0, firstTot: 0, aces: 0, df: 0, fast: 0, net: 0, dist: 0 }));
    this.over = false; this.running = true; this.paused = false; this.simT = 0; this.hudPrompted = false; this.aiServeStarted = false;
    this.beginPoint();
  }
  stop() { this.running = false; for (const p of this.pl) this.w.scene.remove(p.ch.root); }
  setLevel(i) { this.level = i; this.ai.forEach(a => a.setLevel(i)); }
  // ---------- point flow ----------
  server() { return this.practice ? (this.cfg.drill === 'serve' ? 0 : 1) : this.match.currentServer(); }
  beginPoint() {
    const m = this.match, s = this.server(), r = 1 - s, deuce = this.practice ? this.pointCount % 2 === 0 : m.serveFromDeuce();
    const bz = C.L / 2 + 0.9, sSgn = this.end[s], rSgn = this.end[r];
    const ps = this.pl[s], pr = this.pl[r];
    // server stands right of centre (deuce) or left (ad) in his own frame; right = +x * sgn
    const sx = (deuce ? 1 : -1) * sSgn * 1.4;
    ps.x = sx; ps.z = sSgn * bz; pr.x = -sx * 0.9; pr.z = rSgn * (C.L / 2 + 0.6);
    for (const p of this.pl) { p.vx = p.vz = 0; p.swing = null; p.intent = null; p.ch.stroke = null; p.touched = false; p.cmd = { x: 0, z: 0 }; p.face = p.id === 0 ? 0 : 0 }
    this.serverId = s; this.deuce = deuce; this.phase = 'prep'; this.prepT = 0.9; this.lastHitter = -1; this.rallyLen = 0; this.srv = null; this.let = false; this.hitId++;
    this.ball.set({ x: ps.x, y: 1.0, z: ps.z }, v3(), v3()); this.ball.bn = 0; this.w.trailHist.length = 0; this.pointInfo = {}; this.firstBounce = null;
    this.ai.forEach(a => { a.mode = 'base'; });
    this.emit('serveInfo', { server: s, num: this.serveNum, deuce });
    this.emit('score'); this.updateHud();
  }
  boxFor(server) { // service box (diagonal) the serve must land in. x range & z range (world)
    const rSgn = this.end[1 - server], sSgn = this.end[server], sx = this.pl[server].x;
    const xs = sx * sSgn >= 0 ? -1 : 1; // lands on the opposite side of the centre line (in world x)
    const signX = Math.sign(sx) || sSgn;
    const x0 = signX > 0 ? -C.HW : 0, x1 = signX > 0 ? 0 : C.HW;
    return { x0, x1, z0: rSgn > 0 ? 0 : -C.SERVE_Z, z1: rSgn > 0 ? C.SERVE_Z : 0, rSgn };
  }
  startServe(server, type, aim) {
    const p = this.pl[server]; if (this.phase !== 'prep' && this.phase !== 'serveReady') return;
    this.phase = 'serve'; const dur = STROKES.serve.dur, tc = dur * STROKES.serve.contact, tr = 0.22;
    this.srv = { t: 0, type, aim: aim || { x: 0, y: 0.6 }, pressT: null, tc, tr, tossed: false, server, quality: 0.35, aimLive: { x: 0, y: 0.5 } };
    p.ch.startStroke('serve'); p.swing = { name: 'serve', t: 0, done: false };
    this.audio.serve && null;
  }
  // human/AI first press = toss, second press = hit timing
  serveInput(server, type) {
    if (this.phase === 'prep') { if (this.prepT > 0) return; this.startServe(server, type); this.emit('meter', { on: true, tc: this.srv.tc, tr: this.srv.tr }); return; }
    if (this.phase === 'serve' && this.srv && this.srv.pressT == null && this.srv.server === server) { this.srv.pressT = this.srv.t; this.srv.quality = this.timingQuality(this.srv.pressT, this.srv.tc); }
  }
  timingQuality(t, tc) { const ideal = tc - 0.1; return clamp(1 - Math.abs(t - ideal) / 0.3, 0.12, 1); }
  // ---------- shot generation ----------
  aimToTarget(p, aim, type, srvBox) {
    const sgn = this.end[p], fwd = -sgn;
    let tx, tz;
    if (srvBox) {
      const b = srvBox, t = clamp((aim.x + 1) / 2, 0, 1), mid = (b.x0 + b.x1) / 2, wide = Math.abs(b.x1 - b.x0) / 2 - 0.35;
      // aim.x in server's right frame: world x = aim.x*sgn. choose position within box
      const wx = clamp(aim.x * sgn, -1, 1); tx = mid + wx * wide * 0.95;
      const dep = type === 'serve_kick' ? 0.75 : type === 'serve_slice' ? 0.5 : 0.4; tz = fwd * (C.SERVE_Z - dep - (1 - clamp(aim.y, 0, 1)) * 1.8);
    } else {
      const depth = lerp(2.2, C.L / 2 - 0.45, clamp(aim.y, 0, 1)); tx = clamp(aim.x, -1, 1) * sgn * (C.HW - 0.35); tz = fwd * depth;
      if (type === 'drop') tz = fwd * lerp(1.8, 4.2, clamp(aim.y, 0, 1)); if (type === 'lob') tz = fwd * lerp(6.5, C.L / 2 - 0.6, clamp(aim.y, 0.2, 1));
      if (type === 'volley') tz = fwd * lerp(3.5, 9.5, clamp(aim.y, 0, 1)); if (type === 'smash') tz = fwd * lerp(3, 8, clamp(aim.y, 0, 1));
    }
    return { tx, tz };
  }
  makeShot(p, type, q, aim, opt = {}) {
    const pl = this.pl[p], b = this.ball, sgn = this.end[p], defs = SHOT[type] || SHOT.topspin;
    const accAttr = pl.attrs.accuracy, pwAttr = pl.attrs.power, spAttr = pl.attrs.spin;
    let { tx, tz } = this.aimToTarget(p, aim, type, opt.box);
    const isAI = this.ctl[p] === 'ai';
    const lvErr = isAI ? this.ai[p].lv.err : (1.25 - accAttr * 0.085);
    const stress = clamp(Math.hypot(pl.vx, pl.vz) / 7, 0, 1) * 0.35 + (opt.stretch || 0) * 0.4;
    let sigma = lvErr * (1.25 - q) * (1 + stress) * (opt.serve ? 0.7 : 1);
    if (opt.serve) sigma += (this.serveNum === 1 ? 0.62 : 0.3) * (1.25 - q);
    tx += rnd(sigma) * 1.1; tz += rnd(sigma) * 0.9 * -sgn * -1;
    let power = clamp(aim.power != null ? aim.power : 0.55 + (type === 'flat' ? 0.3 : 0) + (type === 'smash' ? 0.35 : 0), 0.1, 1) * (0.62 + 0.38 * q);
    const cap = (15 + pwAttr * 1.7) * defs.cap * (opt.serve ? 1.45 : 1) * (isAI ? 0.85 + this.ai[p].lv.pow * 0.25 : 1);
    const spinK = (0.7 + spAttr * 0.06) * (1 - (1 - q) * 0.3);
    const spin = { top: defs.top * spinK * (defs.top < 0 ? 1 : 1), side: (defs.side || 0) * (opt.sideSign || 1) };
    const pos = { x: b.p.x, y: b.p.y, z: b.p.z };
    let el = lerp(defs.el[0], defs.el[1], power), best = null;
    for (let k = 0; k < 28; k++) {
      const s = solveShot(pos, tx, tz, el, spin, this.env, cap * 1.6), clr = netClearance(pos, s.v, s.w, this.env);
      const ok = (clr == null || clr >= defs.net) && s.speed <= cap;
      best = s; best.el = el; if (ok) break; el += 1.6;
    }
    return { ...best, tx, tz, q, type };
  }
  applyShot(p, shot, kind) {
    const b = this.ball; b.v = { ...shot.v }; b.w = { ...shot.w }; b.bn = 0; b.hitBy = p; b.t = 0;
    this.lastHitter = p; this.hitId++; this.rallyLen++; this.pl[p].touched = true; this.stats[p].shots++;
    const spd = Math.hypot(shot.v.x, shot.v.y, shot.v.z); const kmh = spd * 3.6; if (kmh > this.stats[p].fast && kind === 'serve') this.stats[p].fast = Math.round(kmh);
    this.match && (this.match.stats[p].maxServe = Math.max(this.match.stats[p].maxServe, kind === 'serve' ? Math.round(kmh) : 0));
    this.audio.hit(clamp(spd / 40, 0.2, 1)); if (kind === 'serve') this.audio.serve();
    this.w.puff(b.p.x, b.p.y, b.p.z, 5, 0.6); this.pl[p].intent = null;
    this.emit('hit', { p, kmh, kind, type: shot.type });
  }
  // ---------- strokes ----------
  queueIntent(p, type, aim, force) { this.pl[p].intent = { type, aim: aim || { x: 0, y: 0.6 }, t: this.simT, force: !!force }; }
  contactPoint(pl, side) { const sgn = this.end[pl.id]; return { x: pl.x + sgn * 0.78 * side, z: pl.z - sgn * 0.3 }; }
  tryStartStroke(pl) {
    const p = pl.id, it = pl.intent; if (!it || pl.swing) return;
    if (this.simT - it.t > 0.65) { pl.intent = null; return; }
    const b = this.ball, sgn = this.end[p];
    if (this.phase !== 'rally') return;
    if (this.lastHitter === p || b.v.z * sgn <= 0 || b.p.z * sgn < -0.3) return; // ball not coming to me
    const tcDelay = 0.3, pp = this.predAt(tcDelay); if (!pp) return;
    if (pp.z * sgn < 0) return;
    // pick forehand / backhand from the predicted ball position
    const rel = (pp.x - pl.x) * sgn, side = rel > -0.1 ? 1 : -1, cp = this.contactPoint(pl, side);
    const d = Math.hypot(pp.x - cp.x, pp.z - cp.z);
    const passing = this.predAt(tcDelay + 0.12); const leaving = !passing || passing.z * sgn < 0 || ((pp.z - pl.z) * sgn > 0.9);
    if (d < 1.35 || leaving || it.force) {
      let type = it.type; const bounced = b.bn > 0;
      if (!bounced && b.p.y > 2.1 && pp.y > 1.9) type = 'smash'; else if (!bounced && Math.abs(pl.z) < 7.2 && (type === 'topspin' || type === 'flat' || type === 'slice')) type = 'volley';
      const stroke = type === 'smash' ? 'smash' : type === 'volley' ? 'volley' : type === 'slice' || type === 'drop' ? 'slice' : (side > 0 ? 'forehand' : 'backhand');
      pl.swing = { name: stroke, shot: type, side, t: 0, hit: false, aim: it.aim, p };
      pl.ch.startStroke(stroke); pl.ch.strokeSide = side;
    }
  }
  predAt(t) { const path = this.pred.path; if (!path.length) return null; const i = Math.min(path.length - 1, Math.round(t * 60)); return path[i]; }
  doContact(pl) {
    const sw = pl.swing, p = pl.id, b = this.ball, sgn = this.end[p];
    sw.hit = true; const cp = this.contactPoint(pl, sw.side);
    const dh = Math.hypot(b.p.x - cp.x, b.p.z - cp.z), dy = b.p.y - (sw.shot === 'smash' ? 2.55 : sw.shot === 'volley' ? 1.15 : 0.95);
    const d3 = Math.hypot(dh, dy * 0.6);
    const reach = 2.2;
    if (b.v.z * sgn <= 0 && this.lastHitter === p) return;
    if (d3 > reach || b.p.y > 3.4 || b.p.y < 0.04) { this.emit('miss', p); if (this.ctl[p] !== 'ai') this.audio.noise(0.12, 800, 300, 0.2, 'bandpass'); return; }
    const q = clamp(1 - d3 / reach, 0.12, 1) * (pl.stamina < 0.2 ? 0.8 : 1);
    let aim = sw.aim; if (!aim) aim = { x: 0, y: 0.6 };
    const shot = this.makeShot(p, sw.shot, q, aim, { stretch: clamp((d3 - 0.9) / 1.0, 0, 1) });
    this.applyShot(p, shot, 'rally'); this.pointInfo.lastShot = sw.shot; this.pointInfo.touch = p;
    if (b.p.y < 0.2) b.p.y = 0.2;
    this.w.shake = sw.shot === 'smash' ? 0.5 : 0; this.pl[p].stamina = Math.max(0, pl.stamina - 0.01);
  }
  // ---------- movement ----------
  moveControl(pl, dt) {
    const p = pl.id, ctl = this.ctl[p]; let cmd = pl.cmd || { x: 0, z: 0 };
    if (ctl !== 'ai') {
      const inp = this.input.poll(p === 0 ? 0 : 1); const cs = this.camSign;
      pl.cmd = { x: inp.move.x * cs, z: inp.move.z * cs, sprint: inp.sprint, world: true };
      pl.screenMove = inp.move; pl.mouseAim = inp.aim;
      for (const a of inp.actions) {
        if (this.phase === 'prep' || this.phase === 'serve') { if (this.serverId === p) this.serveInput(p, a.type); }
        else this.queueIntent(p, a.type, this.humanAim(p, inp, a));
      }
      cmd = pl.cmd; pl.humanAim = this.humanAim(p, inp, null);
    } else cmd = pl.cmd || { x: 0, z: 0 };
    return cmd;
  }
  humanAim(p, inp, act) {
    const pl = this.pl[p], sgn = this.end[p], cs = this.camSign, fwd = -sgn;
    if (act && act.aim && act.aim.mouse) { const ax = act.aim.x * cs * sgn; return { x: clamp(ax, -1, 1), y: clamp(0.15 + act.aim.y * 0.9, 0, 1) }; }
    const wx = inp.move.x * cs; // world x
    const ax = wx * sgn; // player's right frame
    const flightUp = (fwd === -cs); const dz = (flightUp ? -inp.move.z : inp.move.z);
    return { x: clamp(ax * 1.0, -1, 1), y: clamp(0.62 + dz * 0.38, 0.1, 1) };
  }
  integrate(pl, dt) {
    const p = pl.id, cmd = this.moveControl(pl, dt) || { x: 0, z: 0 }, S = this.env.surface, sgn = this.end[p];
    let maxV = pl.runSpeed * S.move; const sp = !!cmd.sprint && pl.stamina > 0.03;
    if (cmd.cap) maxV = cmd.cap * S.move; else if (sp) maxV *= 1.32;
    if (pl.swing && !pl.swing.hit) maxV *= 0.35; else if (pl.swing) maxV *= 0.6;
    if (this.phase === 'serve' && this.serverId === p && this.srv) maxV = 0;
    let tx = cmd.x * maxV, tz = cmd.z * maxV;
    const noInput = Math.hypot(cmd.x, cmd.z) < 0.05;
    const acc = noInput ? (S.slide > 0.5 ? 4.5 : S.slide > 0.2 ? 9 : 22) : 24 * (S.slide > 0.5 ? 0.75 : 1);
    const dvx = tx - pl.vx, dvz = tz - pl.vz, dl = Math.hypot(dvx, dvz) || 1, step = Math.min(dl, acc * dt);
    pl.vx += dvx / dl * step; pl.vz += dvz / dl * step;
    pl.x += pl.vx * dt; pl.z += pl.vz * dt;
    // stay on own side (and behind the net), within the stadium runoff
    pl.x = clamp(pl.x, -8.3, 8.3); const zs = pl.z * sgn; pl.z = sgn * clamp(zs, 0.9, C.L / 2 + 3.6);
    if (this.phase === 'serve' && this.serverId === p && this.srv && !this.srv.released) { /* stays put while serving */ }
    const speed = Math.hypot(pl.vx, pl.vz); pl.speed = speed;
    if (sp && speed > 3) pl.stamina = Math.max(0, pl.stamina - dt * (0.05 - pl.attrs.stamina * 0.003)); else pl.stamina = Math.min(1, pl.stamina + dt * 0.03 * (0.6 + pl.attrs.stamina * 0.08));
    this.stats[p].dist += speed * dt;
    pl.slideOn = S.slide > 0.5 && noInput && speed > 2.8;
  }
  // ---------- main update ----------
  update(rdt) {
    if (!this.running) return;
    if (this.paused) { this.render(rdt); return; }
    this.acc += Math.min(rdt, 0.05) * this.timeScale; const h = 1 / 120; let n = 0;
    this.simT = this.simT || 0;
    while (this.acc >= h && n < 40) { this.acc -= h; this.step(h); n++; }
    this.render(rdt);
  }
  step(dt) {
    this.simT += dt;
    // predictions for AI / swing triggers (refreshed at ~60 Hz)
    this.predT = (this.predT || 0) - dt; if (this.phase === 'rally' && this.predT <= 0) { this.predT = 1 / 60; this.computePred(); }
    for (const p of [0, 1]) { if (this.ctl[p] === 'ai') this.ai[p].update(dt); }
    for (const pl of this.pl) { this.integrate(pl, dt); this.tryStartStroke(pl); this.advanceSwing(pl, dt); }
    if (this.phase === 'prep') {
      this.prepT -= dt; const s = this.serverId; this.holdBall();
      if (this.ctl[s] === 'ai' && this.prepT <= -0.4 - Math.random() * 0.01 && !this.aiServeStarted) { this.aiServeStarted = true; const sv = this.aiServePlan(); this.aiServe = sv; this.startServe(s, sv.type, sv.aim); }
      else if (this.ctl[s] !== 'ai' && this.prepT <= 0 && !this.hudPrompted) { this.hudPrompted = true; this.emit('prompt', 'serve'); }
      if (this.practice && this.cfg.drill !== 'serve' && this.ctl[s] === 'ai') { }
    }
    if (this.phase === 'serve') this.updateServe(dt);
    if (this.phase === 'rally') this.updateBall(dt);
    if (this.phase === 'let') { this.letT -= dt; this.updateBall(dt, true); if (this.letT <= 0) { this.hudPrompted = false; this.aiServeStarted = false; this.beginPoint(); } }
    if (this.phase === 'end') { this.endT -= dt; this.updateBall(dt, true); if (this.endT <= 0) this.afterPoint(); }
    if (this.phase === 'rally' || this.phase === 'serve') this.checkTimeout(dt);
  }
  holdBall() { const s = this.pl[this.serverId], b = this.ball, sgn = this.end[s.id]; b.p = { x: s.x + sgn * 0.25, y: 1.0, z: s.z - sgn * 0.3 }; b.v = v3(); b.w = v3(); }
  computePred() {
    const b = this.ball; const r = simulate(b.p, b.v, b.w, this.env, { stopAtBounce: false, maxT: 2.6, dt: 1 / 60 });
    let bi = -1; for (let i = 1; i < r.path.length; i++) if (r.path[i - 1].vy < 0 && r.path[i].vy > 0) { bi = i; break; }
    this.pred = { path: r.path, bounceIdx: bi };
  }
  advanceSwing(pl, dt) {
    const sw = pl.swing; if (!sw) return; sw.t += dt;
    const st = STROKES[sw.name], dur = st.dur, tc = dur * st.contact;
    if (sw.name !== 'serve') { if (!sw.hit && sw.t >= tc) this.doContact(pl); }
    if (sw.t >= dur) { pl.swing = null; }
  }
  aiServePlan() {
    const s = this.serverId, lv = this.ai[s].lv, second = this.serveNum === 2;
    const type = second ? (Math.random() < 0.5 ? 'serve_kick' : 'serve_slice') : (Math.random() < 0.55 ? 'serve_flat' : 'serve_slice');
    const wide = Math.random() < 0.5 ? -1 : 1;
    return { type, aim: { x: wide * (0.35 + Math.random() * 0.55), y: 0.5 + Math.random() * 0.3, power: second ? 0.5 : lv.serve }, q: clamp(lv.serve * 0.85 + rnd(0.2) - (second ? 0.05 : 0), 0.2, 1) };
  }
  updateServe(dt) {
    const sv = this.srv, s = this.pl[sv.server], b = this.ball, sgn = this.end[sv.server]; if (!sv) return;
    sv.t += dt; const human = this.ctl[sv.server] !== 'ai';
    if (!sv.released) {
      // ball follows the tossing hand until release
      const u = clamp(sv.t / sv.tr, 0, 1); b.p = { x: s.x + sgn * 0.2, y: lerp(1.0, 1.95, u), z: s.z - sgn * 0.35 }; b.v = v3(); b.w = v3();
      if (sv.t >= sv.tr) { sv.released = true; const t = sv.tc - sv.tr, vy = (2.78 - b.p.y + 4.905 * t * t) / t; b.v = { x: 0, y: vy, z: 0 }; this.audio.tone && this.audio.tone(520, 0.05, 0.08, 'sine'); }
    } else {
      b.v.y -= C.G * dt; b.p.y += b.v.y * dt;
    }
    if (human) { sv.aimLive = this.pl[sv.server].humanAim || sv.aimLive; }
    if (this.ctl[sv.server] === 'ai') { if (sv.pressT == null && sv.t >= sv.tc - 0.1) { sv.pressT = sv.t; sv.quality = this.aiServe.q; } }
    this.emit('meter', { on: true, t: sv.t, tc: sv.tc, press: sv.pressT });
    if (sv.t >= sv.tc && !sv.hit) {
      sv.hit = true; this.emit('meter', { on: false });
      const aim = this.ctl[sv.server] === 'ai' ? this.aiServe.aim : { ...sv.aimLive, power: 0.8 };
      const type = sv.type === 'topspin' || sv.type === 'flat' ? 'serve_flat' : sv.type === 'slice' ? 'serve_slice' : sv.type === 'lob' || sv.type === 'kick' ? 'serve_kick' : sv.type === 'drop' ? 'serve_slice' : sv.type;
      const q = sv.pressT == null ? 0.3 : sv.quality;
      const box = this.boxFor(sv.server);
      // ball hit at contact height
      b.p.y = clamp(b.p.y, 2.2, 3.1);
      if (this.serveNum === 2) aim.power = Math.min(aim.power ?? 0.6, 0.65);
      const shot = this.makeShot(sv.server, type, q, { x: aim.x, y: aim.y, power: aim.power ?? 0.85 }, { serve: true, box, sideSign: aim.x >= 0 ? 1 : -1 });
      this.stats[sv.server].firstTot += this.serveNum === 1 ? 1 : 0;
      this.phase = 'rally'; this.serveFrom = sv.server; this.srvBox = box; this.inServeFlight = true; this.touchedBySrvr = false;
      this.applyShot(sv.server, shot, 'serve'); this.lastHitter = sv.server; this.hitId++;
      this.computePred();
    }
  }
  updateBall(dt, dead) {
    const b = this.ball, evs = stepBall(b, dt, this.env);
    this.w.setBall(b, dt);
    for (const e of evs) {
      if (e.type === 'net') { this.audio.net(); this.w.netHit(e.x); if (!dead) this.onNet(e); }
      else if (e.type === 'bounce') { this.audio.bounce(this.cfg.surface, e.speed); this.w.puff(e.x, 0.03, e.z, this.cfg.surface === 'clay' ? 10 : 4, 1.0); b.bn++; if (!dead) this.onBounce(e); }
    }
    // a ball that passes the player's reach after the return opportunity
    if (!dead && Math.abs(b.p.z) > 30 || Math.abs(b.p.x) > 40 || b.p.y > 40) { if (!dead) this.resolveDead(); }
  }
  inCourt(x, z, tol = C.R) { return Math.abs(x) <= C.HW + tol && Math.abs(z) <= C.L / 2 + tol; }
  onNet(e) {
    if (this.inServeFlight && this.lastHitter === this.serverId && this.rallyLen === 1) { // service let
      this.let = true; this.phase = 'let'; this.letT = 0.5; this.emit('banner', 'LET', 'Net cord on serve'); return;
    }
    this.pointInfo.net = true; this.endPoint(1 - this.lastHitter, { error: true, reason: 'Net' });
  }
  onBounce(e) {
    const b = this.ball, hitter = this.lastHitter, rsgn = this.end[1 - hitter], x = e.x, z = e.z;
    this.firstBounce = this.firstBounce || { x, z };
    if (b.bn === 1) { // first bounce since last hit
      const serve = this.inServeFlight && this.rallyLen === 1;
      if (serve) {
        const bx = this.srvBox, t = C.R; const inBox = x >= bx.x0 - t && x <= bx.x1 + t && z >= Math.min(bx.z0, bx.z1) - t && z <= Math.max(bx.z0, bx.z1) + t;
        if (!inBox) { return this.serveFault(); }
        this.inServeFlight = false; if (this.serveNum === 1) this.stats[hitter].firstIn++; this.audio.cheer && null; return;
      }
      this.inServeFlight = false;
      const inside = this.inCourt(x, z) && z * rsgn > -0.05;
      if (!inside) { this.audio.line(); const wasSide = Math.abs(x) > C.HW; this.endPoint(1 - hitter, { error: true, reason: 'Out', out: true }); return; }
      this.pointInfo.landed = { x, z };
    } else if (b.bn >= 2) { // second bounce: receiver failed to return
      const side = z > 0 ? 0 : 1; // court side of the bounce (0 = z>0 end)
      const winnerP = hitter, rec = 1 - hitter;
      const ace = this.rallyLen === 1 && !this.pl[rec].touched;
      this.endPoint(winnerP, { winner: true, ace, reason: ace ? 'Ace' : 'Winner' });
    }
  }
  serveFault() {
    const s = this.serverId; this.audio.line(); this.emit('call', 'Fault');
    if (this.serveNum === 1) { this.serveNum = 2; this.phase = 'let'; this.letT = 0.9; this.faultFlag = true; this.emit('banner', 'FAULT', 'Second serve'); this.inServeFlight = false; this.lastHitter = -1; return; }
    this.endPoint(1 - s, { df: true, reason: 'Double fault' });
  }
  resolveDead() { // ball left play without a second bounce
    if (this.phase !== 'rally') return; const h = this.lastHitter; this.endPoint(h, { winner: true, reason: 'Winner' });
  }
  checkTimeout(dt) { this.ptT = (this.ptT || 0) + dt; if (this.phase === 'rally' && this.ball.bn >= 1 && Math.hypot(this.ball.v.x, this.ball.v.z) < 0.6) { this.endPoint(this.lastHitter, { winner: true, reason: 'Winner' }); } if (this.ptT > 25 && this.phase === 'rally') this.endPoint(this.lastHitter, { reason: 'Timeout' }); }
  endPoint(winner, info) {
    if (this.phase === 'end') return;
    this.phase = 'end'; this.endT = 1.9; this.inServeFlight = false; this.ptT = 0;
    const s = this.serverId, rally = this.rallyLen;
    const ace = !!info.ace, df = !!info.df;
    if (info.winner && !ace && rally <= 2) { /* serve + one return; keep as winner */ }
    this.stats[winner].winners += info.winner ? 1 : 0; this.stats[1 - winner].errors += info.error ? 1 : 0; if (ace) this.stats[s].aces++; if (df) this.stats[s].df++;
    this.bestRally = Math.max(this.bestRally, rally);
    this.lastInfo = { winner, ...info, rally };
    if (!this.practice) {
      const br = this.match.isBreakPoint(winner); this.match.pointWon(winner, { ace, df, winner: info.winner && !ace, error: info.error, rally });
      this.events = this.match.events.slice();
    } else this.events = [];
    this.serveNum = 1; this.pointCount++;
    const human = winner === 0 || this.cfg.twoPlayer;
    if (winner === 0 && this.ctl[0] !== 'ai' || this.cfg.twoPlayer) { this.audio.cheer(info.winner ? 1 : 0.5); this.w.cheer(1) } else { this.audio.cheer(0.5); this.w.cheer(0.5) }
    if (this.events.includes('game') || this.events.includes('set')) { this.audio.cheer(1); this.w.cheer(1) }
    const call = this.practice ? '' : (this.events.includes('match') ? '' : this.match.callout());
    this.emit('point', { winner, info: this.lastInfo, call, events: this.events });
    this.emit('score'); this.updateHud();
    if (!this.practice && !this.events.includes('game')) this.audio.speak(call);
    this.hudPrompted = false; this.aiServeStarted = false;
  }
  afterPoint() {
    if (!this.practice && this.match.winner !== null) { this.phase = 'over'; this.running = true; this.over = true; this.emit('over', this.result()); return; }
    if (!this.practice && this.events.includes('changeEnds')) { this.end = [-this.end[0], -this.end[1]]; this.camSign = this.end[0]; this.emit('banner', 'CHANGE OF ENDS', ''); }
    this.hudPrompted = false; this.aiServeStarted = false; this.beginPoint();
  }
  result() {
    const m = this.match; return { winner: m.winner, sets: m.sets, setsWon: m.setsWon, stats: m.stats.map((s, i) => ({ ...s, ...this.stats[i] })), names: [this.pl[0].name, this.pl[1].name], longest: Math.max(this.bestRally, m.longestRally), dist: this.stats.map(s => Math.round(s.dist)), mode: this.mode };
  }
  // ---------- render / camera / HUD ----------
  render(dt) {
    const w = this.w, b = this.ball;
    // characters
    for (const pl of this.pl) {
      const sgn = this.end[pl.id], fwd = -sgn; let yaw = fwd > 0 ? 0 : Math.PI;
      const turn = clamp(pl.vx * sgn * -1 * 0.04, -0.5, 0.5) * 0; pl.ch.root.position.set(pl.x, 0, pl.z); pl.ch.root.rotation.y = yaw;
      if (pl.swing && pl.swing.name === 'serve' && this.srv) pl.swing.t = this.srv.t;
      let air = 0; if (pl.swing && (pl.swing.name === 'serve' || pl.swing.name === 'smash')) { const pr = pl.swing.t / STROKES[pl.swing.name].dur; air = Math.max(0, Math.sin((pr - 0.45) * Math.PI / 0.4)) * 0.12 * (pr > 0.45 && pr < 0.85 ? 1 : 0); }
      pl.ch.stroke && pl.swing && pl.swing.name === 'serve' && this.srv && (pl.ch.strokeT = this.srv.t);
      pl.ch.update(dt, { speed: pl.speed || 0, air, slide: pl.slideOn ? 1 : 0 });
      if (pl.swing && pl.swing.name !== 'serve' && pl.swing.side < 0 && (pl.ch.strokeName === 'forehand')) { }
    }
    w.setBall(b, 0.016); w.update(dt);
    this.camera(dt); w.render();
    this.hudT = (this.hudT || 0) + dt; if (this.hudT > 0.1) { this.hudT = 0; this.updateHud(); }
  }
  camera(dt) {
    const w = this.w, cs = this.camSign, me = this.pl[0], b = this.ball; if (!me) return;
    let tx, ty, tz, lx, ly, lz;
    const bx = clamp(b.p.x, -8, 8), px = me.x, portrait = w.portrait;
    const mode = this.camMode;
    if (mode === 'low') { tx = px * 0.75; ty = 3.0; tz = me.z + cs * 7.5; lx = lerp(px, bx, 0.5); ly = 1.2; lz = -cs * 3 + 0; }
    else if (mode === 'side') { tx = -cs * 20; ty = 6.5; tz = -cs * -2 * 0; lx = 0; ly = 0.8; lz = b.p.z * 0.35; tz = lz + 8 * cs * 0; tx = -22; tz = lz * 0.4; }
    else if (mode === 'top') { tx = 0; ty = 28; tz = cs * 9; lx = 0; ly = 0; lz = 0; }
    else { // broadcast, behind the camera player, slightly following the ball
      tx = px * 0.4 + bx * 0.1; ty = portrait ? 10.5 : 6.6 + (Math.abs(me.z) - 12) * 0.05; tz = cs * (portrait ? 24 : 20.2); lx = bx * 0.22 + px * 0.1; ly = portrait ? 0.1 : 0.5; lz = (portrait ? cs * 3.2 : -cs * 1.2) + b.p.z * 0.1;
    }
    const k = 1 - Math.pow(0.0015, dt); this.camPos.x = lerp(this.camPos.x, tx, k); this.camPos.y = lerp(this.camPos.y, ty, k); this.camPos.z = lerp(this.camPos.z, tz, k);
    this.camLook.x = lerp(this.camLook.x, lx, k * 1.4); this.camLook.y = lerp(this.camLook.y, ly, k); this.camLook.z = lerp(this.camLook.z, lz, k * 1.4);
    const sh = w.shake * 0.12; w.cam.position.set(this.camPos.x + rnd(sh), this.camPos.y + rnd(sh), this.camPos.z); w.cam.lookAt(this.camLook);
  }
  updateHud() {
    if (!this.match) return; const m = this.match, pts = m.pointText(), s = this.practice ? 0 : m.currentServer();
    this.hud = { names: [this.pl[0].name, this.pl[1].name], sets: m.sets, games: m.games, points: pts, server: this.practice ? this.serverId : s, tiebreak: m.tiebreak, setsWon: m.setsWon, serveNum: this.serveNum, phase: this.phase, rally: this.rallyLen, stamina: this.pl[0].stamina, speed: Math.round(Math.hypot(this.ball.v.x, this.ball.v.y, this.ball.v.z) * 3.6), practice: this.practice, bestRally: this.bestRally, mode: this.mode };
    this.emit('hud', this.hud);
  }
}
