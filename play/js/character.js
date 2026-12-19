import * as THREE from '../vendor/three.module.min.js';
// Procedural tennis player with FK legs and two-bone IK arms that follow stroke key-frames.
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0), DOWN = V(0, -1, 0);
const lerp = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t);

// stroke key-frames in the player's local frame (forward = +z, right hand side = -x). t in 0..1.
// P hand position, D racket shaft direction, R roll, Y torso yaw, L left-hand mode ('rack'=holds racket, or free target)
const K = (t, P, D, R, Y, L) => ({ t, P: V(...P), D: V(...D).normalize(), R, Y, L: L && V(...L) });
export const STROKES = {
  ready:   { dur: 1, keys: [K(0, [-0.25, 1.0, 0.38], [0, 0.55, 1], 0, 0, 'rack'), K(1, [-0.25, 1.0, 0.38], [0, 0.55, 1], 0, 0, 'rack')] },
  forehand: { dur: 0.62, contact: 0.5, keys: [
    K(0.00, [-0.25, 1.0, 0.38], [0, .55, 1], 0, 0, [0.35, 1.05, 0.4]),
    K(0.30, [-0.62, 1.08, -0.38], [-.3, .85, -.6], .3, -0.85, [0.1, 1.3, 0.3]),
    K(0.42, [-0.58, 0.82, -0.05], [-.25, .25, -.2], .2, -0.55, [0.2, 1.25, 0.3]),
    K(0.50, [-0.52, 0.95, 0.62], [-.1, .25, 1], 0, 0.1, [0.3, 1.2, 0.4]),
    K(0.72, [0.22, 1.45, 0.38], [.65, .9, .25], -.4, 0.75, [0.35, 1.2, 0.5]),
    K(1.00, [-0.15, 1.15, 0.4], [0, .6, 1], 0, 0.1, [0.35, 1.05, 0.4]) ] },
  backhand: { dur: 0.62, contact: 0.5, keys: [
    K(0.00, [-0.25, 1.0, 0.38], [0, .55, 1], 0, 0, 'rack'),
    K(0.30, [0.32, 1.1, -0.3], [.35, .85, -.5], -.3, 0.9, 'rack'),
    K(0.42, [0.38, 0.85, 0.0], [.3, .3, -.1], -.2, 0.6, 'rack'),
    K(0.50, [0.5, 0.98, 0.62], [.1, .25, 1], 0, -0.1, 'rack'),
    K(0.72, [-0.1, 1.5, 0.45], [-.5, .9, .35], .4, -0.7, 'rack'),
    K(1.00, [-0.2, 1.1, 0.4], [0, .6, 1], 0, 0, 'rack') ] },
  slice:   { dur: 0.6, contact: 0.5, keys: [
    K(0.00, [-0.25, 1.0, 0.38], [0, .55, 1], 0, 0, [0.35, 1.05, 0.4]),
    K(0.30, [-0.55, 1.55, -0.2], [-.2, 1, -.1], .6, -0.7, [0.3, 1.3, 0.2]),
    K(0.50, [-0.45, 1.05, 0.65], [-.1, .2, 1], .5, 0.05, [0.4, 1.2, 0.3]),
    K(0.75, [0.0, 0.75, 0.7], [.2, -.1, 1], .6, 0.3, [0.4, 1.2, 0.3]),
    K(1.00, [-0.2, 1.05, 0.4], [0, .6, 1], 0, 0, [0.35, 1.05, 0.4]) ] },
  volley:  { dur: 0.4, contact: 0.5, keys: [
    K(0.00, [-0.25, 1.15, 0.45], [0, .7, 1], 0, 0, 'rack'),
    K(0.30, [-0.4, 1.2, 0.15], [-.1, .8, .5], .2, -0.2, 'rack'),
    K(0.50, [-0.42, 1.12, 0.72], [-.1, .35, 1], .1, 0.1, 'rack'),
    K(1.00, [-0.25, 1.15, 0.45], [0, .7, 1], 0, 0, 'rack') ] },
  serve:   { dur: 1.35, contact: 0.62, keys: [
    K(0.00, [-0.2, 1.0, 0.35], [0, .5, 1], 0, -0.5, [0.15, 1.05, 0.45]),
    K(0.16, [-0.25, 1.05, 0.3], [0, .5, 1], 0, -0.6, [0.2, 1.7, 0.55]),
    K(0.30, [-0.33, 1.65, 0.0], [-.2, 1, -.4], .3, -0.9, [0.2, 2.2, 0.5]),
    K(0.45, [-0.2, 1.35, -0.55], [0, -.2, -1], .3, -1.0, [0.3, 1.7, 0.4]),
    K(0.62, [-0.18, 2.55, 0.3], [0, 1, .15], 0, 0.1, [0.3, 1.5, 0.35]),
    K(0.85, [0.28, 1.25, 0.55], [.4, -.4, .8], -.3, 0.7, [0.3, 1.2, 0.3]),
    K(1.00, [-0.2, 1.0, 0.35], [0, .5, 1], 0, 0, [0.15, 1.05, 0.45]) ] },
  smash:   { dur: 0.7, contact: 0.5, keys: [
    K(0.00, [-0.25, 1.0, 0.38], [0, .55, 1], 0, 0, [0.3, 1.9, 0.5]),
    K(0.25, [-0.3, 1.9, -0.15], [-.1, 1, -.5], .3, -0.8, [0.3, 2.1, 0.5]),
    K(0.50, [-0.22, 2.5, 0.3], [0, 1, .15], 0, 0.1, [0.3, 1.5, 0.3]),
    K(0.80, [0.25, 1.2, 0.5], [.4, -.3, .8], -.3, 0.7, [0.3, 1.2, 0.3]),
    K(1.00, [-0.25, 1.0, 0.38], [0, .55, 1], 0, 0, [0.3, 1.05, 0.4]) ] },
};
function sampleStroke(st, t) {
  const ks = st.keys; let i = 0; while (i < ks.length - 2 && t > ks[i + 1].t) i++;
  const a = ks[i], b = ks[i + 1], u = ease(THREE.MathUtils.clamp((t - a.t) / (b.t - a.t || 1), 0, 1));
  const L = a.L === 'rack' || b.L === 'rack' ? 'rack' : (a.L && b.L ? a.L.clone().lerp(b.L, u) : (a.L || b.L));
  return { P: a.P.clone().lerp(b.P, u), D: a.D.clone().lerp(b.D, u).normalize(), R: lerp(a.R, b.R, u), Y: lerp(a.Y, b.Y, u), L };
}

export function makeRacket(color = 0xd23b2e) {
  const g = new THREE.Group();
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.02, 0.2, 10), new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.9 }));
  grip.position.y = 0.1; g.add(grip);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.1, 8), new THREE.MeshStandardMaterial({ color, roughness: 0.4 }));
  shaft.position.y = 0.25; g.add(shaft);
  const frameMat = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.2 });
  const head = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.011, 8, 36), frameMat); head.scale.set(0.82, 1, 1); head.position.y = 0.46; g.add(head);
  for (const s of [-1, 1]) { const th = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.17, 6), frameMat); th.position.set(s * 0.03, 0.31, 0); th.rotation.z = -s * 0.28; g.add(th); }
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 1.2;
  for (let i = 8; i < 128; i += 8) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 128); x.stroke(); x.beginPath(); x.moveTo(0, i); x.lineTo(128, i); x.stroke(); }
  const tex = new THREE.CanvasTexture(c);
  const strings = new THREE.Mesh(new THREE.CircleGeometry(0.15, 28), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
  strings.scale.set(0.82, 1, 1); strings.position.y = 0.46; g.add(strings);
  g.userData.frameMat = frameMat; g.userData.shaftMat = shaft.material;
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}

export class Character {
  constructor(opt = {}) {
    this.opt = Object.assign({ female: false, skin: 0xe0ac86, hair: 0x3a2a1c, shirt: 0xf2f2f2, shorts: 0x1c2f5a, racket: 0xd23b2e, shoes: 0xffffff, hairStyle: 0, scale: 1 }, opt);
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body);
    this.phase = 0; this.stroke = null; this.strokeT = 0; this.air = 0; this.lean = 0; this.slide = 0;
    this.build();
  }
  mat(c, r = 0.7) { return new THREE.MeshStandardMaterial({ color: c, roughness: r }); }
  build() {
    const o = this.opt, f = o.female, s = o.scale * (f ? 0.96 : 1);
    this.body.scale.setScalar(s);
    const skin = this.mat(o.skin, 0.6), shirt = this.mat(o.shirt, 0.8), shorts = this.mat(o.shorts, 0.8), hair = this.mat(o.hair, 0.6), shoe = this.mat(o.shoes, 0.6);
    this.mats = { skin, shirt, shorts, hair, shoe };
    const add = (parent, geo, m, x = 0, y = 0, z = 0) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.castShadow = true; parent.add(me); return me; };
    // legs
    this.legs = [];
    for (const side of [-1, 1]) {
      const hip = new THREE.Group(); hip.position.set(side * (f ? 0.095 : 0.105), 0.92, 0); this.body.add(hip);
      add(hip, new THREE.CapsuleGeometry(0.068, 0.34, 4, 10), skin, 0, -0.22, 0);
      if (!f) add(hip, new THREE.CylinderGeometry(0.088, 0.098, 0.3, 12), shorts, 0, -0.15, 0);
      const knee = new THREE.Group(); knee.position.set(0, -0.44, 0); hip.add(knee);
      add(knee, new THREE.CapsuleGeometry(0.055, 0.34, 4, 10), skin, 0, -0.22, 0);
      add(knee, new THREE.CylinderGeometry(0.056, 0.056, 0.09, 10), this.mat(0xffffff), 0, -0.5, 0);
      const foot = add(knee, new THREE.BoxGeometry(0.1, 0.07, 0.25), shoe, 0, -0.62, 0.05);
      this.legs.push({ hip, knee, foot, side });
    }
    // upper body group (torso yaw / lean)
    this.torso = new THREE.Group(); this.torso.position.y = 0.95; this.body.add(this.torso);
    add(this.torso, new THREE.CylinderGeometry(f ? 0.115 : 0.135, f ? 0.1 : 0.115, 0.18, 12), shorts, 0, 0.0, 0);
    if (f) { const sk = add(this.torso, new THREE.CylinderGeometry(0.12, 0.23, 0.24, 14, 1, true), shorts, 0, -0.1, 0); sk.material.side = THREE.DoubleSide; }
    add(this.torso, new THREE.CylinderGeometry(f ? 0.145 : 0.185, f ? 0.105 : 0.125, 0.5, 14), shirt, 0, 0.3, 0);
    add(this.torso, new THREE.SphereGeometry(f ? 0.145 : 0.185, 14, 10, 0, 6.3, 0, 1.6), shirt, 0, 0.55, 0).scale.y = 0.45;
    add(this.torso, new THREE.CylinderGeometry(0.05, 0.06, 0.12, 8), skin, 0, 0.64, 0);
    this.head = new THREE.Group(); this.head.position.y = 0.78; this.torso.add(this.head);
    add(this.head, new THREE.SphereGeometry(0.105, 18, 14), skin, 0, 0, 0).scale.set(0.92, 1.08, 1);
    // face features
    const eyeM = this.mat(0x111111); for (const e of [-1, 1]) add(this.head, new THREE.SphereGeometry(0.012, 6, 6), eyeM, e * 0.04, 0.015, 0.093);
    add(this.head, new THREE.BoxGeometry(0.03, 0.006, 0.006), this.mat(0x8a3a2e), 0, -0.05, 0.096);
    const cap = add(this.head, new THREE.SphereGeometry(0.113, 18, 12, 0, 6.3, 0, f ? 1.7 : 1.45), hair, 0, 0.012, -0.008); cap.scale.set(0.96, 1.05, 1.03);
    if (f || o.hairStyle === 2) { const pt = add(this.head, new THREE.CapsuleGeometry(0.03, 0.22, 4, 8), hair, 0, -0.05, -0.14); pt.rotation.x = 0.35; this.ponytail = pt }
    if (o.hairStyle === 1) { const band = add(this.head, new THREE.CylinderGeometry(0.114, 0.114, 0.03, 18), this.mat(0xffffff), 0, 0.035, 0); }
    // arms drawn as separate segments driven by IK
    this.segs = {};
    for (const side of ['r', 'l']) {
      const up = add(this.body, new THREE.CapsuleGeometry(0.046, 0.22, 4, 8), side === 'r' || !o.sleeveless ? shirt : skin, 0, 0, 0);
      const fo = add(this.body, new THREE.CapsuleGeometry(0.04, 0.2, 4, 8), skin, 0, 0, 0);
      const hand = add(this.body, new THREE.SphereGeometry(0.04, 8, 8), skin, 0, 0, 0);
      this.segs[side] = { up, fo, hand };
    }
    this.racket = makeRacket(o.racket); this.body.add(this.racket);
    this.root.traverse(m => { if (m.isMesh) m.castShadow = true; });
    this.shadowBlob = null;
  }
  setColors({ shirt, shorts, racket, skin, hair }) {
    if (shirt != null) this.mats.shirt.color.set(shirt); if (shorts != null) this.mats.shorts.color.set(shorts);
    if (skin != null) this.mats.skin.color.set(skin); if (hair != null) this.mats.hair.color.set(hair);
    if (racket != null) { this.racket.userData.frameMat.color.set(racket); this.racket.userData.shaftMat.color.set(racket); }
  }
  startStroke(name) { this.stroke = STROKES[name]; this.strokeName = name; this.strokeT = 0; }
  get strokeProgress() { return this.stroke ? this.strokeT / this.stroke.dur : 0; }
  // frame update. st: {speed, vx, vz (world), facing (yaw), mirror (-1 if playing from far end), air}
  update(dt, st) {
    const speed = st.speed || 0;
    if (this.stroke) { this.strokeT += dt; if (this.strokeT >= this.stroke.dur) { this.stroke = null; } }
    this.phase += dt * (speed > 0.3 ? 4 + speed * 1.5 : 0);
    const run = THREE.MathUtils.clamp(speed / 6, 0, 1.3), ph = this.phase, idle = performance.now() / 1000;
    this.lean = lerp(this.lean, run * 0.28, Math.min(1, dt * 8));
    const slide = st.slide || 0; this.slide = lerp(this.slide, slide, Math.min(1, dt * 10));
    this.body.rotation.x = 0; this.torso.rotation.set(this.lean * (1 - this.slide * 0.3), 0, 0);
    // legs
    for (const L of this.legs) {
      const s = L.side, sw = Math.sin(ph + (s > 0 ? 0 : Math.PI));
      const ready = 0.28 + Math.sin(idle * 2) * 0.01;
      L.hip.rotation.set(-(ready * (1 - run) + sw * 0.95 * run) - this.slide * 0.3, 0, s * (0.07 + this.slide * 0.5));
      L.knee.rotation.x = ready * 1.1 * (1 - run) + (Math.max(0, -Math.cos(ph + (s > 0 ? 0 : Math.PI))) * 1.2 + 0.15) * run + this.slide * 0.3;
    }
    this.body.position.y = (st.air || 0) + Math.abs(Math.sin(ph)) * 0.035 * run - (1 - run) * 0.045 - this.slide * 0.06;
    // arms + racket
    let pose = null;
    if (this.stroke) pose = sampleStroke(this.stroke, this.strokeT / this.stroke.dur);
    else pose = sampleStroke(STROKES.ready, 0);
    const bob = Math.sin(ph * 2) * 0.03 * run;
    this.torso.rotation.y = pose.Y;
    if (!this.stroke) { this.torso.rotation.y = Math.sin(ph) * 0.18 * run; }
    this.body.updateMatrixWorld(true);
    const P = pose.P.clone(); P.y += bob + (!this.stroke ? -0.05 * run : 0);
    const handW = this.body.localToWorld(P.clone());
    const handT = this.torso.worldToLocal(handW.clone());
    const sh = { r: V(-0.2, 0.56, 0), l: V(0.2, 0.56, 0) };
    if (this.opt.female) { sh.r.x = -0.165; sh.l.x = 0.165; }
    // racket orientation
    const D = pose.D.clone().normalize(), q = new THREE.Quaternion().setFromUnitVectors(UP, D);
    q.multiply(new THREE.Quaternion().setFromAxisAngle(UP, pose.R));
    this.racket.position.copy(P); this.racket.quaternion.copy(q);
    this.ik('r', sh.r, handT, 0.27, 0.25, V(-0.6, -1, -0.3));
    let lt;
    if (pose.L === 'rack') { lt = this.torso.worldToLocal(this.body.localToWorld(P.clone().addScaledVector(D, 0.14))); }
    else if (pose.L) { lt = this.torso.worldToLocal(this.body.localToWorld(pose.L.clone())); }
    else lt = V(0.3, 0.1, 0.1);
    if (!this.stroke) { lt = V(0.27 + Math.sin(ph) * 0.05 * run, 0.12, 0.28); }
    this.ik('l', sh.l, lt, 0.27, 0.25, V(0.6, -1, -0.3));
    if (this.ponytail) this.ponytail.rotation.x = 0.35 + Math.sin(ph * 2) * 0.15 * run;
  }
  ik(side, S, T, L1, L2, pole) {
    const seg = this.segs[side], torso = this.torso;
    const d = T.clone().sub(S), dist = THREE.MathUtils.clamp(d.length(), 0.08, L1 + L2 - 0.002), dir = d.normalize();
    const a = (L1 * L1 - L2 * L2 + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
    const pp = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
    const E = S.clone().addScaledVector(dir, a).addScaledVector(pp, h), H = S.clone().addScaledVector(dir, dist);
    const place = (mesh, A, B) => { const mid = A.clone().add(B).multiplyScalar(0.5); mesh.position.copy(torso.localToWorld(mid.clone())); this.body.worldToLocal(mesh.position);
      const dd = B.clone().sub(A).normalize(); const qq = new THREE.Quaternion().setFromUnitVectors(UP, dd.clone().negate().negate());
      // convert direction from torso space into body space
      const wq = new THREE.Quaternion(); torso.getWorldQuaternion(wq); const bq = new THREE.Quaternion(); this.body.getWorldQuaternion(bq);
      mesh.quaternion.copy(bq.invert().multiply(wq).multiply(qq)); };
    place(seg.up, S, E); place(seg.fo, E, H);
    seg.hand.position.copy(torso.localToWorld(H.clone())); this.body.worldToLocal(seg.hand.position);
    seg.up.scale.y = L1 / 0.312; seg.fo.scale.y = L2 / 0.28;
  }
}
