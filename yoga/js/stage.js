// 3D stage: renderer, environments, instructor, camera director and pose animation.
import * as THREE from '/yoga/vendor/three.module.min.js';
import { Rig, INSTRUCTORS, toQuats, JOINTS } from './rig.js';
import { ENVS } from './envs.js';
const ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
const VIEWS = { front: 0, three: 38, side: 90, back: 180 };
export function mirrorPose(p) {
  const m = a => [a[0], -a[1], -a[2]], o = {};
  for (const k of ['rot', 'sp', 'ch', 'nk']) o[k] = m(p[k] || [0, 0, 0]);
  for (const k of ['s', 'e', 'h', 'k', 'f']) { o[k + 'L'] = m(p[k + 'R'] || [0, 0, 0]); o[k + 'R'] = m(p[k + 'L'] || [0, 0, 0]); }
  return o;
}
export class Stage {
  constructor(canvas) {
    this.canvas = canvas; this.ok = true;
    try { this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch (e) { this.ok = false; return; }
    const mobile = matchMedia('(max-width:800px)').matches; this.mobile = mobile;
    this.r.setPixelRatio(Math.min(devicePixelRatio || 1, mobile ? 1.5 : 2)); this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFSoftShadowMap; this.r.toneMapping = THREE.ACESFilmicToneMapping; this.r.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(36, 1, 0.1, 400);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 0.8); this.sun = new THREE.DirectionalLight(0xffffff, 1.5); this.sun.castShadow = true; const sc = this.sun.shadow.camera; sc.left = sc.bottom = -4; sc.right = sc.top = 4; sc.near = 0.5; sc.far = 30; this.sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.02;
    this.fill = new THREE.DirectionalLight(0xfff4e6, 0.55); this.fill.position.set(1.5, 2.2, 5);
    this.scene.add(this.hemi, this.sun, this.sun.target, this.fill);
    this.mat = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.012, 1.9), new THREE.MeshStandardMaterial({ color: 0x6f9a7b, roughness: 0.8 })); this.mat.position.y = 0.006; this.mat.receiveShadow = true; this.scene.add(this.mat);
    this.yaw = 0; this.yawT = 0; this.pitch = 0.16; this.pitchT = 0.16; this.dist = 4.2; this.distT = 4.2; this.tgt = new THREE.Vector3(0, 0.8, 0); this.tgtT = new THREE.Vector3(0, 0.8, 0);
    this.autoOrbit = false; this.speed = 1; this.repeat = false; this.time = 0; this.tAnim = 1; this.animDur = 2.5; this.hold = 0; this.paused = false; this.breathOverride = null; this.pose = null; this.offset = { x: 0, y: 0 };
    this.view = 'three'; this.yawT = VIEWS.three * Math.PI / 180; this.yaw = this.yawT;
    this.bindInput(); this.resize(); new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
    this.setInstructor('maya'); this.setEnv('studio');
    this.last = performance.now(); const loop = n => { const dt = Math.min(0.05, (n - this.last) / 1000); this.last = n; if (!document.hidden) this.frame(dt); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  }
  setLights(o) { this.hemi.color.set(o.hemi[0]); this.hemi.groundColor.set(o.hemi[1]); this.hemi.intensity = o.hemi[2]; this.sun.color.set(o.sun[0]); this.sun.intensity = o.sun[1]; this.sun.position.set(...o.sun[2]); this.scene.background = new THREE.Color(o.bg); this.scene.fog = new THREE.Fog(o.fog[0], o.fog[1], o.fog[2]); this.r.toneMappingExposure = o.exposure; this.fill.intensity = o.fill ?? 0.55; }
  setEnv(id) { if (this.env) { this.scene.remove(this.env.group); this.env.group.traverse(o => { o.geometry && o.geometry.dispose(); }); } this.envId = id; this.env = ENVS[id].build(this); this.scene.add(this.env.group); this.matColor(); }
  matColor() { const c = { studio: 0x6f9a7b, beach: 0xd9885a, mountain: 0x7a6aa0, forest: 0xc9b58a, rooftop: 0x4f7f8c, sunset: 0xb06a78 }[this.envId]; this.mat.material.color.set(c); }
  setInstructor(id) {
    const cfg = INSTRUCTORS.find(i => i.id === id) || INSTRUCTORS[0]; if (this.rig) this.scene.remove(this.rig.root);
    this.instr = cfg; this.rig = new Rig(cfg); this.rig.root.traverse(o => { if (o.isMesh) o.castShadow = true; }); this.scene.add(this.rig.root);
    this.baseChest = this.rig.chestMesh.scale.clone(); this.cur = toQuats({}); this.from = toQuats({}); this.to = toQuats({});
    if (this.pose) this.setPose(this.pose, { instant: true, mirror: this.mirror }); else { this.rig.apply(this.cur); }
  }
  setPose(pose, o = {}) {
    this.pose = pose; this.mirror = !!o.mirror; const base = o.mirror ? mirrorPose(pose.pose) : pose.pose; this.alt = pose.alt ? toQuats(o.mirror ? mirrorPose(pose.alt) : pose.alt) : null;
    this.from = JOINTS.reduce((q, j) => (q[j] = this.cur[j].clone(), q), {}); this.to = toQuats(base);
    // framing from final pose
    this.rig.apply(this.to); this.frameTo(this.rig); this.rig.apply(this.cur);
    this.animDur = o.instant ? 0.01 : (o.dur || 2.6); this.tAnim = 0; this.hold = 0; this.mat.rotation.y = (pose.matRot || 0) * Math.PI / 180; this.rig.setEyes(pose.eyes ?? 1);
    if (this.alt) { this.altCycle = pose.cycle || 6; }
  }
  frameTo(rig) { this.fi = { top: rig.top, w: rig.bounds.w, d: rig.bounds.d }; this.refit(); }
  refit() { const { top, w, d } = this.fi || { top: 1.7, w: 1, d: 0.5 }, size = Math.max(top, w, d), asp = (this.W || 16) / (this.H || 9); this.tgtT.set(0, Math.min(1.0, Math.max(0.35, top * 0.52)), 0); let dist = Math.max(2.9, size * 2.3, top * 2.6); const needW = Math.max(w, d, 1.0) * 1.35 + 0.5; dist = Math.max(dist, needW / (0.65 * asp)); this.distT = Math.min(9.5, dist); }
  setView(v) { this.view = v; if (v === 'auto') { this.autoOrbit = true; return; } this.autoOrbit = false; const t = VIEWS[v] * Math.PI / 180; let d = t - (this.yaw % (Math.PI * 2)); d = Math.atan2(Math.sin(d), Math.cos(d)); this.yawT = this.yaw + d; }
  bindInput() {
    const c = this.canvas; let down = null, pinch = null; c.style.touchAction = 'none';
    c.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, yaw: this.yawT, pitch: this.pitchT, id: e.pointerId, pts: new Map() }; c.setPointerCapture(e.pointerId); this.autoOrbit = false; this.pts = this.pts || new Map(); this.pts.set(e.pointerId, [e.clientX, e.clientY]); });
    c.addEventListener('pointermove', e => { if (this.pts && this.pts.has(e.pointerId)) this.pts.set(e.pointerId, [e.clientX, e.clientY]); if (this.pts && this.pts.size === 2) { const [a, b] = [...this.pts.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) this.distT = Math.min(11, Math.max(2, this.distT * (pinch / d))); pinch = d; return; } pinch = null; if (!down) return; this.yawT = down.yaw - (e.clientX - down.x) * 0.008; this.pitchT = Math.min(1.2, Math.max(-0.05, down.pitch + (e.clientY - down.y) * 0.005)); this.view = 'free'; this.onView && this.onView('free'); });
    const up = e => { down = null; pinch = null; this.pts && this.pts.delete(e.pointerId); }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', e => { e.preventDefault(); this.distT = Math.min(11, Math.max(2, this.distT * (1 + e.deltaY * 0.0012))); }, { passive: false });
  }
  setOffset(x, y) { this.offset = { x, y }; this.resize(); }
  resize() { if (!this.ok) return; const p = this.canvas.parentElement, w = p.clientWidth, h = p.clientHeight; this.r.setSize(w, h, false); this.cam.aspect = w / h; this.W = w; this.H = h; if (this.offset.x || this.offset.y) this.cam.setViewOffset(w, h, -this.offset.x, -this.offset.y, w, h); else this.cam.clearViewOffset(); this.cam.updateProjectionMatrix(); this.refit && this.fi && this.refit(); }
  frame(dt) {
    this.time += dt; const sdt = this.paused ? 0 : dt * this.speed;
    if (this.tAnim < 1) { this.tAnim = Math.min(1, this.tAnim + sdt / this.animDur); this.rig.blend(this.from, this.to, ease(this.tAnim), this.cur); if (this.tAnim >= 1) this.hold = 0; }
    else { this.hold += sdt; if (this.alt) { const k = 0.5 - 0.5 * Math.cos(this.hold * Math.PI * 2 / this.altCycle); this.rig.blend(this.to, this.alt, k, this.cur); } else for (const j of JOINTS) this.cur[j].copy(this.to[j]);
      if (this.repeat && this.pose && this.hold > (this.pose.holdDemo || 4) && !this.returning) { this.returning = true; this.pendingPose = this.pose; const m = this.mirror; this.setPose({ ...this.pose, alt: null }, { dur: 2.2 }); this.to = toQuats({}); this.tAnim = 0; this.from = JOINTS.reduce((q, j) => (q[j] = this.cur[j].clone(), q), {}); this.after = () => { this.returning = false; const p = this.pendingPose; this.setPose(p, { dur: 2.6, mirror: m }); }; } }
    if (this.tAnim >= 1 && this.after) { const a = this.after; this.after = null; a(); }
    // breathing overlay
    let b = this.breathOverride; if (b == null) b = 0.5 + 0.5 * Math.sin(this.time * 2 * Math.PI / ((this.pose && this.pose.breath) ? 5.5 : 4.2)); const amp = this.pose && this.pose.breath ? 0.05 : 0.026;
    this.rig.chestMesh.scale.set(this.baseChest.x * (1 + amp * b), this.baseChest.y * (1 + amp * 0.6 * b), this.baseChest.z * (1 + amp * 1.4 * b));
    this.rig.apply(this.cur);
    if (this.autoOrbit) this.yawT += dt * 0.35;
    const k = 1 - Math.pow(0.002, dt); this.yaw += (this.yawT - this.yaw) * k; this.pitch += (this.pitchT - this.pitch) * k; this.dist += (this.distT - this.dist) * k; this.tgt.lerp(this.tgtT, k);
    const cp = Math.cos(this.pitch); this.cam.position.set(this.tgt.x + Math.sin(this.yaw) * cp * this.dist, this.tgt.y + Math.sin(this.pitch) * this.dist, this.tgt.z + Math.cos(this.yaw) * cp * this.dist); this.cam.lookAt(this.tgt);
    this.sun.target.position.set(0, 0.5, 0); this.sun.position.set(...(this.sunPos || this.sun.position.toArray())); this.fill.position.set(Math.sin(this.yaw) * 3, 2.4, Math.cos(this.yaw) * 4);
    this.env.update && this.env.update(this.time); this.r.render(this.scene, this.cam);
  }
}
