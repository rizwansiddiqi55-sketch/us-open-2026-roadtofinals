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
const V2 = THREE.Vector2;
// smooth lathe limb: radii at t=0 (joint) .. 1 (far end), muscle belly at `mid`
function limbGeo(len, rTop, rMid, rBot, mid = 0.35, seg = 18) {
  const ss = x => x * x * (3 - 2 * x), r = t => t < mid ? rTop + (rMid - rTop) * ss(t / mid) : rMid + (rBot - rMid) * ss((t - mid) / (1 - mid)), pts = [];
  const capB = rBot, capT = rTop;
  for (let k = 0; k <= 5; k++) { const a = k / 5 * Math.PI / 2; pts.push(new V2(Math.sin(a) * capB * 0.98, -len - Math.cos(a) * capB * 0.9 + capB * 0.0)); }
  for (let i = 12; i >= 0; i--) { const t = i / 12; pts.push(new V2(r(t), -len * t)); }
  for (let k = 5; k >= 0; k--) { const a = k / 5 * Math.PI / 2; pts.push(new V2(Math.sin(a) * capT * 0.98, Math.cos(a) * capT * 0.9)); }
  return new THREE.LatheGeometry(pts, seg);
}
function profGeo(prof, seg = 24) { return new THREE.LatheGeometry(prof.map(p => new V2(p[0], p[1])), seg); }
export class Rig {
  constructor(cfg) {
    this.cfg = cfg; const B = BUILDS[cfg.build || 'athletic']; this.root = new THREE.Group(); const F = !!cfg.female, r = B.r;
    const skinC = new THREE.Color(cfg.skin);
    const skin = new THREE.MeshPhysicalMaterial({ color: skinC, roughness: 0.58, sheen: 0.4, sheenColor: skinC.clone().offsetHSL(0, 0.1, 0.1), emissive: skinC.clone().multiplyScalar(0.22), emissiveIntensity: 0.28, clearcoat: 0.04 });
    const top = new THREE.MeshStandardMaterial({ color: cfg.top, roughness: 0.72 });
    const bot = new THREE.MeshStandardMaterial({ color: cfg.bottom, roughness: 0.68 });
    const band = new THREE.MeshStandardMaterial({ color: new THREE.Color(cfg.bottom).offsetHSL(0, 0, 0.12), roughness: 0.7 });
    const hairM = new THREE.MeshStandardMaterial({ color: cfg.hair, roughness: 0.55 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1a110c, roughness: 0.4 });
    const white = new THREE.MeshStandardMaterial({ color: 0xf6f3ee, roughness: 0.3 });
    const iris = new THREE.MeshStandardMaterial({ color: cfg.eye || 0x4a3020, roughness: 0.25 });
    const lipM = new THREE.MeshStandardMaterial({ color: F ? 0xb5646a : 0x9a5a50, roughness: 0.4 });
    const add = (par, geo, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; par.add(m); return m; };
    const J = (par, x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); par.add(o); return o; };
    this.j = {};
    const pel = this.pelvis = this.j.rot = J(this.root, 0, 0.96, 0);
    // pelvis + hips
    const hw = 0.145 * B.hip * (F ? 1.04 : 0.96);
    add(pel, profGeo([[0, -0.11], [hw * 0.8, -0.1], [hw, -0.05], [hw * 1.02, 0.02], [hw * 0.9, 0.08], [hw * 0.78, 0.11], [0, 0.12]]), skin, 0, 0, 0, 1, 1, 0.74);
    add(pel, profGeo([[0, -0.115], [hw * 0.84, -0.105], [hw * 1.04, -0.05], [hw * 1.06, 0.02], [hw * 0.94, 0.075], [hw * 0.92, 0.086], [0, 0.086]]), bot, 0, 0, 0, 1, 1, 0.755);
    const wb = add(pel, new THREE.TorusGeometry(hw * 0.93, 0.011, 8, 28), band, 0, 0.084, 0, 1, 1, 0.755); wb.rotation.x = Math.PI / 2;
    // abdomen
    const sp = this.j.sp = J(pel, 0, 0.06, 0);
    const waist = 0.098 * r * (F ? 0.92 : 1.0);
    add(sp, profGeo([[0, -0.02], [waist * 0.95, -0.02], [waist, 0.06], [waist * 1.06, 0.15], [waist * 1.12, 0.24], [0, 0.25]]), skin, 0, 0, 0, 1.12, 1, 0.78);
    if (!F) add(sp, profGeo([[0, -0.01], [waist * 1.0, -0.01], [waist * 1.03, 0.06], [waist * 1.09, 0.15], [waist * 1.15, 0.24], [0, 0.25]]), top, 0, 0, 0, 1.13, 1, 0.79);
    // chest group (breathing animates this)
    const ch = this.j.ch = J(sp, 0, 0.24, 0); const cg = this.chestMesh = new THREE.Group(); ch.add(cg);
    const sw = 0.158 * r * B.sh;
    const chestProf = [[0, 0], [sw * 0.72, 0], [sw * 0.84, 0.05], [sw * 0.92, 0.12], [sw * 1.0, 0.2], [sw * 0.98, 0.26], [sw * 0.74, 0.3], [sw * 0.38, 0.325], [0, 0.33]];
    add(cg, profGeo(chestProf), skin, 0, 0, 0, 1.05, 1, 0.72);
    const shell = chestProf.map(([x, y]) => [x * 1.045 + 0.003, y]).filter(q => q[1] >= (F ? 0.03 : 0)); shell.splice(0, 0, [0, shell[0][1]]);
    shell[shell.length - 2][0] *= 0.62; shell[shell.length - 1] = [0, shell[shell.length - 2][1] + 0.002];
    add(cg, profGeo(shell), top, 0, 0, 0, 1.05, 1, 0.735);
    if (F) { for (const sx of [1, -1]) { add(cg, new THREE.SphereGeometry(0.05 * r, 14, 10), top, sx * 0.055, 0.13, 0.062, 1, 0.9, 0.85); } add(cg, new THREE.TorusGeometry(0.095, 0.007, 6, 24, Math.PI), band, 0, 0.044, 0.02, 1.1, 1, 0.8).rotation.set(Math.PI / 2, 0, Math.PI); } else {  }
    // neck + head
    const nk = this.j.nk = J(ch, 0, 0.31, 0);
    add(nk, limbGeo(0.12, 0.05 * r, 0.046 * r, 0.052 * r, 0.5, 14), skin, 0, 0.06, 0.004, 1, 1, 0.95);
    const head = this.head = J(nk, 0, 0.1, 0);
    { const hg = new THREE.SphereGeometry(1, 36, 28), pa = hg.attributes.position; for (let i = 0; i < pa.count; i++) { let x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i); const t = Math.max(0, -y); x *= 0.092 * (1 - 0.34 * t * t); z *= 0.1 * (1 - 0.16 * t - (z > 0 ? 0.05 * t * t : 0)); y = y > 0 ? y * 0.108 : y * 0.1 * (1 - 0.06 * t); pa.setXYZ(i, x, y + 0.1, z); } hg.computeVertexNormals(); add(head, hg, skin); }
    for (const sx of [1, -1]) add(head, new THREE.SphereGeometry(0.019, 10, 8), skin, sx * 0.09, 0.09, -0.006, 0.45, 1, 0.8);
    add(head, new THREE.CapsuleGeometry(0.0065, 0.026, 4, 8), skin, 0, 0.088, 0.096);
    add(head, new THREE.SphereGeometry(0.0115, 10, 8), skin, 0, 0.069, 0.103, 1.25, 0.85, 0.95);
    for (const sx of [1, -1]) add(head, new THREE.SphereGeometry(0.0045, 6, 5), dark, sx * 0.007, 0.065, 0.11);
    const lip = add(head, new THREE.CapsuleGeometry(0.0055, 0.03, 4, 8), lipM, 0, 0.035, 0.087, 1, 1, 1); lip.rotation.z = Math.PI / 2; lip.scale.set(1, 1, 0.8);
    const lip2 = add(head, new THREE.CapsuleGeometry(0.0065, 0.026, 4, 8), lipM, 0, 0.0305, 0.0865); lip2.scale.set(0.8, 1, 0.8); lip2.rotation.z = Math.PI / 2;
    this.eyes = []; this.lids = [];
    for (const sx of [1, -1]) {
      add(head, new THREE.SphereGeometry(0.0125, 12, 10), white, sx * 0.037, 0.098, 0.083, 1, 0.85, 0.6); add(head, new THREE.CircleGeometry(0.0072, 14), iris, sx * 0.037, 0.098, 0.0905);
      add(head, new THREE.CircleGeometry(0.0033, 10), dark, sx * 0.037, 0.098, 0.0908);
      const lid = add(head, new THREE.SphereGeometry(0.0145, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), skin, sx * 0.037, 0.0985, 0.0835, 1, 0.9, 0.72); lid.visible = false; lid.rotation.x = Math.PI * 0.5 - 0.1; this.lids.push(lid);
      const lash = add(head, new THREE.BoxGeometry(0.03, 0.0025, 0.002), dark, sx * 0.037, 0.0955, 0.0985); lash.visible = false; this.lids.push(lash);
      const brow = add(head, new THREE.BoxGeometry(0.034, 0.0065, 0.008), hairM, sx * 0.039, 0.121, 0.088); brow.rotation.z = -sx * 0.1; brow.rotation.y = sx * 0.2;
    }
    const hs = cfg.hairStyle || 'pony';
    if (hs !== 'bald') {
      const cp = new THREE.Mesh(new THREE.SphereGeometry(0.1065, 28, 18, 0, Math.PI * 2, 0, Math.PI * (hs === 'short' || hs === 'beard' ? 0.5 : 0.56)), hairM); cp.position.set(0, 0.1, -0.008); cp.rotation.x = -0.24; cp.scale.set(0.935, 1.1, 1.04); cp.castShadow = true; head.add(cp);
      for (const sx of [1, -1]) add(head, new THREE.CapsuleGeometry(0.014, 0.05, 4, 8), hairM, sx * 0.083, 0.095, 0.025);
      if (hs === 'pony') { const t = add(head, limbGeo(0.24, 0.026, 0.034, 0.008, 0.3, 10), hairM, 0, 0.12, -0.11); t.rotation.x = 0.55; add(head, new THREE.TorusGeometry(0.026, 0.006, 6, 12), band, 0, 0.125, -0.108).rotation.x = 0.4; }
      if (hs === 'bun') { add(head, new THREE.SphereGeometry(0.055, 16, 12), hairM, 0, 0.205, -0.07); add(head, new THREE.TorusGeometry(0.04, 0.007, 6, 16), band, 0, 0.19, -0.065).rotation.x = 0.5; }
      if (hs === 'long') add(head, limbGeo(0.3, 0.085, 0.085, 0.05, 0.4, 14), hairM, 0, 0.12, -0.07, 1.2, 1, 0.55);
      if (hs === 'beard') { const bd = add(head, new THREE.SphereGeometry(0.078, 16, 12, 0, Math.PI * 2, Math.PI * 0.42, Math.PI * 0.55), hairM, 0, 0.056, 0.032, 1, 0.92, 1); add(head, new THREE.CapsuleGeometry(0.006, 0.05, 4, 8), hairM, 0, 0.056, 0.098).rotation.z = Math.PI / 2; }
    }
    // arms
    const arm = (s, key) => {
      const sh = this.j['s' + key] = J(ch, s * 0.19 * B.sh, 0.285, 0);
      add(sh, new THREE.SphereGeometry(0.05 * r, 14, 10), skin, 0, -0.008, 0, 1, 1.05, 1);
      add(sh, limbGeo(0.3, 0.052 * r, 0.05 * r, 0.036 * r, 0.3, 14), skin);
      const el = this.j['e' + key] = J(sh, 0, -0.3, 0); add(el, new THREE.SphereGeometry(0.037 * r, 10, 8), skin);
      add(el, limbGeo(0.27, 0.037 * r, 0.039 * r, 0.025 * r, 0.25, 14), skin);
      const wr = J(el, 0, -0.27, 0); this['wrist' + key] = wr;
      add(wr, new THREE.SphereGeometry(0.021, 8, 6), skin);
      add(wr, new THREE.CapsuleGeometry(0.019, 0.05, 4, 8), skin, 0, -0.045, 0, 1.45, 1, 0.55);
      for (let f = 0; f < 4; f++) { const fx = (f - 1.5) * 0.0165, fl = 0.062 - Math.abs(f - 1.5) * 0.008; const fg = add(wr, new THREE.CapsuleGeometry(0.0075, fl, 3, 6), skin, fx, -0.085 - fl / 2 + 0.02, 0.004); fg.rotation.x = 0.12; }
      const th = add(wr, new THREE.CapsuleGeometry(0.0095, 0.04, 3, 6), skin, -s * 0.001, -0.055, 0.022); th.rotation.set(-0.5, 0, s * 0.35);
    };
    arm(1, 'L'); arm(-1, 'R');
    const leg = (s, key) => {
      const hp = this.j['h' + key] = J(pel, s * 0.095 * B.hip, -0.025, 0);
      add(hp, new THREE.SphereGeometry(0.075 * r, 12, 10), bot);
      add(hp, limbGeo(0.43, 0.076 * r, 0.07 * r, 0.052 * r, 0.25, 16), skin);
      const shortsEnd = cfg.shorts ? 0.62 : 1.0;
      add(hp, limbGeo(0.43 * shortsEnd, 0.079 * r, 0.073 * r, 0.058 * r - (cfg.shorts ? 0 : 0), 0.25 / shortsEnd, 16), bot);
      const kn = this.j['k' + key] = J(hp, 0, -0.43, 0); add(kn, new THREE.SphereGeometry(0.05 * r, 10, 8), cfg.shorts ? skin : bot);
      add(kn, limbGeo(0.42, 0.05 * r, 0.052 * r, 0.036 * r, 0.22, 16), skin);
      if (!cfg.shorts) add(kn, limbGeo(0.36, 0.054 * r, 0.056 * r, 0.04 * r, 0.22, 16), bot);
      const an = this.j['f' + key] = J(kn, 0, -0.42, 0); add(an, new THREE.SphereGeometry(0.034, 10, 8), skin);
      const foot = add(an, new THREE.CapsuleGeometry(0.036, 0.15, 5, 10), skin, 0, -0.05, 0.075, 1, 0.62, 1); foot.rotation.x = Math.PI / 2;
      add(an, new THREE.SphereGeometry(0.036, 10, 8), skin, 0, -0.052, -0.035, 1, 0.9, 1);
      for (let t = 0; t < 5; t++) { const tl = t === 0 ? 0.034 : 0.024 - t * 0.002; add(an, new THREE.CapsuleGeometry(0.0075, tl, 3, 6), skin, (t - 2) * -s * 0.0135 + 0.0, -0.068, 0.178 + (t === 0 ? 0.01 : 0) - Math.abs(t - 0.6) * 0.003).rotation.x = Math.PI / 2; }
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
  setEyes(o) { const closed = o < 0.5; for (const l of this.lids) l.visible = closed; }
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
  { id: 'maya', name: 'Maya', title: 'Hatha & Vinyasa', female: true, build: 'athletic', skin: 0xdba67f, hair: 0x2a1a12, hairStyle: 'pony', top: 0x7fa88a, bottom: 0x3f5a4a, eye: 0x4a3020 },
  { id: 'arjun', name: 'Arjun', title: 'Power & Ashtanga', female: false, build: 'strong', skin: 0x9c6a45, hair: 0x15100c, hairStyle: 'beard', top: 0xe9e2d2, bottom: 0x3a4f63, shorts: true },
  { id: 'elena', name: 'Elena', title: 'Yin & Restorative', female: true, build: 'curvy', skin: 0xf0cdb0, hair: 0x8a5a2e, hairStyle: 'bun', top: 0xd9c8a8, bottom: 0x6b5b7a },
  { id: 'kai', name: 'Kai', title: 'Mobility & Flow', female: false, build: 'slim', skin: 0xc58b62, hair: 0x241910, hairStyle: 'short', top: 0x4f7f6c, bottom: 0x23303a, shorts: true },
];
