// Ball physics: gravity, air drag, Magnus (spin) force, surface-dependent bounce with friction, net, and a shot solver.
export const C = {
  L: 23.77, HW: 4.115, DHW: 5.485, SERVE_Z: 6.4, NET_H_C: 0.914, NET_H_P: 1.07, NET_HW: 6.4,
  R: 0.0335, G: 9.81, KD: 0.0105, KM: 0.00055,
};
export const SURFACES = {
  hard:  { name: 'Hard',  e: 0.76, mu: 0.55, speed: 1.0,  color: 0x2f6fb3, out: 0x1f4f86, move: 1.0,  slide: 0.0 },
  clay:  { name: 'Clay',  e: 0.70, mu: 0.80, speed: 0.78, color: 0xc9663a, out: 0xa8532e, move: 0.92, slide: 1.0 },
  grass: { name: 'Grass', e: 0.62, mu: 0.38, speed: 1.12, color: 0x4f9a43, out: 0x3d7f36, move: 1.02, slide: 0.3 },
};
export const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });
const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });

export class Ball {
  constructor() { this.p = v3(0, 1, 0); this.v = v3(); this.w = v3(); this.t = 0; }
  set(p, v, w) { this.p = { ...p }; this.v = { ...v }; this.w = { ...(w || v3()) }; }
}
export function netHeight(x) { const ax = Math.abs(x); return ax > C.NET_HW ? C.NET_H_P : C.NET_H_C + (C.NET_H_P - C.NET_H_C) * Math.pow(ax / C.NET_HW, 2) * 0.35; }

// advance ball by dt. env: {surface, rain, wind}. returns events: [{type:'bounce',x,z,speed}|{type:'net'}]
export function stepBall(b, dt, env) {
  const ev = [], S = env.surface;
  const sp = Math.hypot(b.v.x, b.v.y, b.v.z) || 1e-6;
  const m = cross(b.w, b.v);
  const wind = env.wind || v3();
  let ax = -C.KD * sp * (b.v.x - wind.x) + C.KM * m.x * 1;
  let ay = -C.G - C.KD * sp * b.v.y + C.KM * m.y;
  let az = -C.KD * sp * (b.v.z - wind.z) + C.KM * m.z;
  const pz = b.p.z;
  b.v.x += ax * dt; b.v.y += ay * dt; b.v.z += az * dt;
  b.p.x += b.v.x * dt; b.p.y += b.v.y * dt; b.p.z += b.v.z * dt;
  b.w.x *= 1 - 0.05 * dt; b.w.y *= 1 - 0.05 * dt; b.w.z *= 1 - 0.05 * dt;
  b.t += dt;
  // net plane crossing
  if ((pz > 0 && b.p.z <= 0) || (pz < 0 && b.p.z >= 0)) {
    const f = pz / (pz - b.p.z), yAt = b.p.y - b.v.y * dt * (1 - f), xAt = b.p.x - b.v.x * dt * (1 - f);
    if (yAt - C.R < netHeight(xAt)) {
      ev.push({ type: 'net', x: xAt });
      // ball loses most energy and falls on the side it came from
      b.p.z = pz > 0 ? 0.04 : -0.04; b.v.z *= -0.12; b.v.x *= 0.3; b.v.y = Math.max(0, b.v.y) * 0.1; b.w = v3();
    }
  }
  // ground bounce
  if (b.p.y <= C.R && b.v.y < 0) {
    b.p.y = C.R;
    const e = S.e * (env.rain ? 0.96 : 1), mu = S.mu * (env.rain ? 0.7 : 1);
    const vyIn = b.v.y;
    // contact-point velocity: v_t + w x r with r = (0,-R,0)  ->  (vx + w.z*R, vz - w.x*R)
    const slipx = b.v.x + b.w.z * C.R, slipz = b.v.z - b.w.x * C.R;
    const slip = Math.hypot(slipx, slipz) || 1e-6;
    const normalImpulse = -(1 + e) * vyIn;                 // per unit mass
    const jt = Math.min(0.4 * slip, mu * normalImpulse);   // friction impulse (hollow sphere: k = 0.4)
    const dvx = -jt * slipx / slip, dvz = -jt * slipz / slip;
    b.v.x += dvx; b.v.z += dvz;
    // angular impulse dw = (r x J) / (2/3 R^2) with r=(0,-R,0), J=(dvx,0,dvz) -> (-R*dvz, 0, R*dvx)
    const k = 1 / (2 / 3 * C.R * C.R);
    b.w.x += -C.R * dvz * k; b.w.z += C.R * dvx * k;
    b.v.y = -vyIn * e;
    ev.push({ type: 'bounce', x: b.p.x, z: b.p.z, speed: Math.hypot(b.v.x, b.v.z) });
    if (b.v.y < 0.4) b.v.y = 0;
  }
  return ev;
}

// simulate (no events) from state until y<=R after bounce or maxT; returns trajectory samples
export function simulate(p, v, w, env, opt = {}) {
  const b = new Ball(); b.set(p, v, w); const dt = opt.dt || 1 / 120, out = [], maxT = opt.maxT || 4;
  let bounces = 0;
  for (let t = 0; t < maxT; t += dt) {
    const ev = stepBall(b, dt, env);
    out.push({ t: t + dt, x: b.p.x, y: b.p.y, z: b.p.z, vx: b.v.x, vy: b.v.y, vz: b.v.z });
    for (const e of ev) { if (e.type === 'net') return { path: out, net: true }; if (e.type === 'bounce') { bounces++; if (opt.stopAtBounce !== false || bounces >= 2) return { path: out, bounce: { x: e.x, z: e.z, t: t + dt }, bounces }; } }
  }
  return { path: out, bounces };
}

// Solve launch velocity from point p towards target (x,z) on the ground, with a fixed elevation angle (deg).
// Finds speed by bisection so the first bounce lands on target. spin: {top, side} rad/s along travel direction.
export function solveShot(p, tx, tz, elevDeg, spin, env, maxSpeed = 70) {
  const dx = tx - p.x, dz = tz - p.z, dist = Math.hypot(dx, dz) || 1;
  const hx = dx / dist, hz = dz / dist, el = elevDeg * Math.PI / 180;
  const up = v3(0, 1, 0), d = v3(hx, 0, hz);
  const topAxis = cross(up, d);              // topspin angular velocity direction
  const mk = (s) => ({ v: v3(hx * Math.cos(el) * s, Math.sin(el) * s, hz * Math.cos(el) * s), w: v3(topAxis.x * spin.top, topAxis.y * spin.top + (spin.side || 0), topAxis.z * spin.top) });
  let lo = 4, hi = maxSpeed, best = null;
  for (let i = 0; i < 16; i++) {
    const s = (lo + hi) / 2, { v, w } = mk(s), r = simulate(p, v, w, env, { maxT: 3 });
    let landed = r.bounce ? Math.hypot(r.bounce.x - p.x, r.bounce.z - p.z) : (r.net ? dist * 0.3 : 999);
    if (r.net) landed = Math.min(landed, dist * 0.5);
    if (landed < dist) lo = s; else hi = s;
    best = s;
  }
  const s = best, { v, w } = mk(s);
  return { v, w, speed: s };
}
// does a trajectory clear the net? returns min clearance at z=0 (metres above net) or null if never crosses
export function netClearance(p, v, w, env) {
  const r = simulate(p, v, w, env, { maxT: 3, stopAtBounce: true });
  let prev = { z: p.z, y: p.y, x: p.x };
  for (const s of r.path) { if ((prev.z > 0) !== (s.z > 0) ) { return s.y - netHeight(s.x); } prev = s; }
  return null;
}
