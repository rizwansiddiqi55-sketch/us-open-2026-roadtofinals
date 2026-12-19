// Articulated yoga instructor: joint hierarchy, procedural skin/clothing, quaternion pose blending, automatic ground contact.
import * as THREE from '/yoga/vendor/three.module.min.js';
const D = Math.PI / 180;
export const JOINTS = ['rot', 'sp', 'ch', 'nk', 'sL', 'sR', 'eL', 'eR', 'hL', 'hR', 'kL', 'kR', 'fL', 'fR'];
const ORDER = { rot: 'YXZ' };
const mir = a => [a[0], -a[1], -a[2]];
// Expand compact pose description into per-joint Euler degrees.
export function expand(o) {
  const p = {}; const E = (a) => Array.isArray(a) ? a : [a || 0, 0, 0];
  p.rot = E(o.r); p.sp = E(o.sp); p.ch = E(o.ch); p.nk = E(o.nk);
  const pair = (k, base, conv) => {
    const L = o[base + 'L'] ?? o[base], R = o[base + 'R'] ?? (o[base] !== undefined ? (Array.isArray(o[base]) ? mir(o[base]) : o[base]) : undefined);
    p[k + 'L'] = conv(L); p[k + 'R'] = conv(R);
  };
  const A3 = a => a === undefined ? [0, 0, 0] : Array.isArray(a) ? a : [a, 0, 0];
  pair('s', 's', A3); pair('h', 'h', A3);
  pair('e', 'e', a => [-(a || 0), 0, 0]);
  pair('k', 'k', a => [(a || 0), 0, 0]);
  pair('f', 'f', a => [(a || 0), 0, 0]);
  return p;
}
const _e = new THREE.Euler(), _q = new THREE.Quaternion();
export function toQuats(p) { const q = {}; for (const j of JOINTS) { const a = p[j] || [0, 0, 0]; q[j] = new THREE.Quaternion().setFromEuler(_e.set(a[0] * D, a[1] * D, a[2] * D, ORDER[j] || 'XZY')); } return q; }

const BUILDS = { slim: { r: 0.9, sh: 0.94, hip: 0.95 }, athletic: { r: 1.0, sh: 1.08, hip: 1.0 }, curvy: { r: 1.08, sh: 0.96, hip: 1.2 }, strong: { r: 1.12, sh: 1.18, hip: 1.05 } };
export class Rig {
  constructor(cfg) {
    this.cfg = cfg; const B = BUILDS[cfg.build || 'athletic']; this.root = new THREE.Group();
    const skin = new THREE.MeshStandardMaterial({ color: cfg.skin, roughness: 0.62 });
    const top = new THREE.MeshStandardMaterial({ color: cfg.top, roughness: 0.85 });
    const bot = new THREE.MeshStandardMaterial({ color: cfg.bottom, roughness: 0.85 });
    const hairM = new THREE.MeshStandardMaterial({ color: cfg.hair, roughness: 0.8 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x20150f, roughness: 0.5 });
    const add = (par, geo, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; par.add(m); return m; };
    const cap = (par, len, r, mat, ox = 0) => add(par, new THREE.CapsuleGeometry(r, Math.max(0.001, len - 2 * r), 6, 12), mat, ox, -len / 2, 0);
    const J = (par, x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); par.add(o); return o; };
    const r = B.r; this.j = {};
    const pel = this.pelvis = this.j.rot = J(this.root, 0, 0.96, 0);
    add(pel, new THREE.SphereGeometry(0.15, 16, 12), bot, 0, 0.0, 0, 1.15 * B.hip, 0.62, 0.85);
    const sp = this.j.sp = J(pel, 0, 0.06, 0);
    add(sp, new THREE.CapsuleGeometry(0.105 * r, 0.12, 6, 12), top, 0, 0.12, 0, 1.15 + (cfg.female ? 0 : 0.1), 1, 0.85);
    const ch = this.j.ch = J(sp, 0, 0.24, 0);
    this.chestMesh = add(ch, new THREE.CapsuleGeometry(0.115 * r, 0.14, 6, 14), top, 0, 0.12, 0, 1.28 * B.sh, 1, 0.88);
    if (cfg.female) { add(ch, new THREE.SphereGeometry(0.062, 10, 8), top, 0.062, 0.1, 0.095); add(ch, new THREE.SphereGeometry(0.062, 10, 8), top, -0.062, 0.1, 0.095); }
    const nk = this.j.nk = J(ch, 0, 0.30, 0);
    add(nk, new THREE.CylinderGeometry(0.045, 0.05, 0.1, 10), skin, 0, 0.04, 0);
    const head = this.head = J(nk, 0, 0.1, 0);
    add(head, new THREE.SphereGeometry(0.105, 20, 16), skin, 0, 0.085, 0.005, 0.92, 1.12, 1);
    add(head, new THREE.ConeGeometry(0.014, 0.03, 6), skin, 0, 0.075, 0.105).rotation.x = Math.PI / 2;
    this.eyes = [add(head, new THREE.SphereGeometry(0.011, 8, 6), dark, 0.037, 0.105, 0.088, 1, 1, 0.6), add(head, new THREE.SphereGeometry(0.011, 8, 6), dark, -0.037, 0.105, 0.088, 1, 1, 0.6)];
    const hs = cfg.hairStyle || 'pony';
    if (hs !== 'bald') {
      const cp = new THREE.Mesh(new THREE.SphereGeometry(0.112, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.58), hairM); cp.position.set(0, 0.105, -0.012); cp.rotation.x = -0.28; cp.scale.set(0.96, 1.1, 1.05); cp.castShadow = true; head.add(cp);
      if (hs === 'pony') { const t = add(head, new THREE.CapsuleGeometry(0.03, 0.2, 5, 8), hairM, 0, 0.0, -0.15); t.rotation.x = 0.35; add(head, new THREE.SphereGeometry(0.035, 8, 6), hairM, 0, 0.12, -0.11); }
      if (hs === 'bun') add(head, new THREE.SphereGeometry(0.055, 12, 10), hairM, 0, 0.2, -0.07);
      if (hs === 'long') { const t = add(head, new THREE.CapsuleGeometry(0.075, 0.2, 6, 10), hairM, 0, 0.0, -0.075, 1.2, 1, 0.7); }
      if (hs === 'beard') add(head, new THREE.SphereGeometry(0.075, 12, 10, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.5), hairM, 0, 0.055, 0.035, 1, 0.9, 1);
    }
    // arms
    const arm = (s, key) => {
      const sh = this.j['s' + key] = J(ch, s * 0.19 * B.sh, 0.27, 0);
      add(sh, new THREE.SphereGeometry(0.058 * r, 10, 8), top);
      cap(sh, 0.3, 0.046 * r, top);
      const el = this.j['e' + key] = J(sh, 0, -0.3, 0); add(el, new THREE.SphereGeometry(0.04 * r, 8, 6), skin);
      cap(el, 0.27, 0.037 * r, skin);
      const wr = J(el, 0, -0.27, 0); add(wr, new THREE.BoxGeometry(0.075, 0.1, 0.03), skin, 0, -0.05, 0, 1, 1, 1);
      this['wrist' + key] = wr;
    };
    arm(1, 'L'); arm(-1, 'R');
    const leg = (s, key) => {
      const hp = this.j['h' + key] = J(pel, s * 0.095 * B.hip, -0.025, 0);
      add(hp, new THREE.SphereGeometry(0.072 * r, 10, 8), cfg.shorts ? bot : bot);
      const lm = cfg.shorts ? bot : bot; cap(hp, 0.43, 0.068 * r, lm);
      const kn = this.j['k' + key] = J(hp, 0, -0.43, 0); add(kn, new THREE.SphereGeometry(0.052 * r, 8, 6), cfg.shorts ? skin : bot);
      cap(kn, 0.42, 0.05 * r, cfg.shorts ? skin : bot);
      const an = this.j['f' + key] = J(kn, 0, -0.42, 0); add(an, new THREE.SphereGeometry(0.036, 8, 6), skin);
      add(an, new THREE.BoxGeometry(0.085, 0.055, 0.23), skin, 0, -0.045, 0.06);
      this['ankle' + key] = an;
    };
    leg(1, 'L'); leg(-1, 'R');
    this.root.traverse(o => { if (o.isMesh) o.receiveShadow = false; });
    // contact points: [joint, local xyz, radius]
    const P = (o, x, y, z, rad) => [o, new THREE.Vector3(x, y, z), rad];
    this.pts = [P(pel, 0, -0.04, -0.05, 0.12), P(ch, 0, 0.12, -0.06, 0.1), P(head, 0, 0.1, 0, 0.1), P(head, 0, 0.19, 0, 0.0), P(head, 0, 0.1, 0.09, 0.02), P(head, 0, 0.1, -0.1, 0.02),
      P(this.j.sL, 0, 0, 0, 0.06), P(this.j.sR, 0, 0, 0, 0.06), P(this.j.eL, 0, 0, 0, 0.045), P(this.j.eR, 0, 0, 0, 0.045), P(this.wristL, 0, -0.1, 0.015, 0.035), P(this.wristR, 0, -0.1, 0.015, 0.035), P(this.wristL, 0, -0.01, 0.0, 0.035), P(this.wristR, 0, -0.01, 0.0, 0.035),
      P(this.j.hL, 0, 0, -0.05, 0.08), P(this.j.hR, 0, 0, -0.05, 0.08), P(this.j.kL, 0, 0, 0, 0.055), P(this.j.kR, 0, 0, 0, 0.055),
      P(this.ankleL, 0, -0.072, 0.17, 0.0), P(this.ankleR, 0, -0.072, 0.17, 0.0), P(this.ankleL, 0, -0.072, -0.05, 0.0), P(this.ankleR, 0, -0.072, -0.05, 0.0), P(this.ankleL, 0, 0, 0, 0.04), P(this.ankleR, 0, 0, 0, 0.04)];
    this.cur = toQuats(expand({})); this.apply(this.cur);
  }
  setEyes(o) { for (const e of this.eyes) e.scale.y = Math.max(0.12, o); }
  apply(q) { for (const j of JOINTS) this.j[j].quaternion.copy(q[j]); this.ground(); }
  blend(a, b, t, out) { for (const j of JOINTS) out[j].copy(a[j]).slerp(b[j], t); return out; }
  ground() {
    this.root.position.set(0, 0, 0); this.root.updateMatrixWorld(true);
    let min = 1e9, max = -1e9, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; const v = new THREE.Vector3();
    for (const [o, l, rad] of this.pts) { v.copy(l); o.localToWorld(v); min = Math.min(min, v.y - rad); max = Math.max(max, v.y + rad); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z); }
    this.root.position.set(-(x0 + x1) / 2, -min + 0.004, -(z0 + z1) / 2); this.root.updateMatrixWorld(true);
    this.top = max - min + 0.004; this.bounds = { x0, x1, z0, z1, w: x1 - x0, d: z1 - z0 };
  }
}
export const INSTRUCTORS = [
  { id: 'maya', name: 'Maya', title: 'Hatha & Vinyasa', female: true, build: 'athletic', skin: 0xd9a47a, hair: 0x2a1a12, hairStyle: 'pony', top: 0x7fa88a, bottom: 0x3f5a4a },
  { id: 'arjun', name: 'Arjun', title: 'Power & Ashtanga', female: false, build: 'strong', skin: 0x9c6a45, hair: 0x15100c, hairStyle: 'beard', top: 0xe9e2d2, bottom: 0x3a4f63, shorts: true },
  { id: 'elena', name: 'Elena', title: 'Yin & Restorative', female: true, build: 'curvy', skin: 0xf0cdb0, hair: 0x8a5a2e, hairStyle: 'bun', top: 0xd9c8a8, bottom: 0x6b5b7a },
  { id: 'kai', name: 'Kai', title: 'Mobility & Flow', female: false, build: 'slim', skin: 0xc58b62, hair: 0x241910, hairStyle: 'short', top: 0x4f7f6c, bottom: 0x23303a, shorts: true },
];
