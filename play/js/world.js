import * as THREE from '../vendor/three.module.min.js';
import { C, SURFACES } from './physics.js';

function courtTexture(surfKey) {
  const S = SURFACES[surfKey], PX = 36, W = 40, H = 64;                  // 40 x 64 metres of ground
  const c = document.createElement('canvas'); c.width = W * PX / 2; c.height = H * PX / 2; const g = c.getContext('2d'), k = PX / 2;
  const hex = n => '#' + n.toString(16).padStart(6, '0');
  g.fillStyle = hex(S.out); g.fillRect(0, 0, c.width, c.height);
  const cx = c.width / 2, cy = c.height / 2, X = m => cx + m * k, Z = m => cy + m * k;
  g.fillStyle = hex(S.color); g.fillRect(X(-C.DHW - 3.6), Z(-C.L / 2 - 6.4), (C.DHW + 3.6) * 2 * k, (C.L + 12.8) * k);
  const img = g.getImageData(0, 0, c.width, c.height), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * (surfKey === 'grass' ? 26 : surfKey === 'clay' ? 20 : 8); d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(img, 0, 0);
  if (surfKey === 'grass') { for (let i = 0; i < 40; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,.04)' : 'rgba(0,0,0,.05)'; g.fillRect(0, i * c.height / 40, c.width, c.height / 40) } }
  g.strokeStyle = '#fff'; g.lineWidth = 0.06 * k * 1.5; g.lineCap = 'butt';
  const ln = (x0, z0, x1, z1) => { g.beginPath(); g.moveTo(X(x0), Z(z0)); g.lineTo(X(x1), Z(z1)); g.stroke() };
  const hl = C.L / 2;
  ln(-C.DHW, -hl, C.DHW, -hl); ln(-C.DHW, hl, C.DHW, hl); ln(-C.DHW, -hl, -C.DHW, hl); ln(C.DHW, -hl, C.DHW, hl);
  ln(-C.HW, -hl, -C.HW, hl); ln(C.HW, -hl, C.HW, hl); ln(-C.HW, -C.SERVE_Z, C.HW, -C.SERVE_Z); ln(-C.HW, C.SERVE_Z, C.HW, C.SERVE_Z);
  ln(0, -C.SERVE_Z, 0, C.SERVE_Z); ln(0, -hl, 0, -hl + 0.25); ln(0, hl, 0, hl - 0.25);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; return t;
}
function noiseTex(col, rep) { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = col; g.fillRect(0, 0, 128, 128); for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(${Math.random() * 255 | 0},${Math.random() * 255 | 0},${Math.random() * 255 | 0},.06)`; g.fillRect(Math.random() * 128, Math.random() * 128, 2, 2) } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); return t; }
function bannerTexture(txt) { const c = document.createElement('canvas'); c.width = 1024; c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#0d2a52'; g.fillRect(0, 0, 1024, 64); g.fillStyle = '#d4e34a'; g.font = '700 34px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; for (let i = 0; i < 4; i++) { g.fillText(txt, 128 + i * 256, 34) } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

export class World {
  constructor(canvas, opt = {}) {
    this.canvas = canvas;
    this.r = new THREE.WebGLRenderer({ canvas, antialias: opt.aa !== false, powerPreference: 'high-performance' });
    this.r.setPixelRatio(Math.min(window.devicePixelRatio || 1, opt.maxDpr || 2));
    this.r.shadowMap.enabled = opt.shadows !== false; this.r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.r.outputColorSpace = THREE.SRGBColorSpace; this.r.toneMapping = THREE.ACESFilmicToneMapping; this.r.toneMappingExposure = 1.0;
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(48, 1, 0.1, 400);
    this.camPos = new THREE.Vector3(0, 6, 19); this.camLook = new THREE.Vector3(0, 1, -2);
    this.clock = 0; this.shake = 0;
    this.buildLights(); this.buildGround(); this.buildNet(); this.buildStadium(); this.buildBall(); this.buildFx();
    this.setSurface('hard'); this.setTime('day'); this.setWeather('clear');
    this.resize();
  }
  buildLights() {
    this.hemi = new THREE.HemisphereLight(0xdfeaff, 0x5c7a4a, 0.9); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff2da, 2.0); this.sun.position.set(-14, 26, 10); this.sun.castShadow = true;
    const s = this.sun.shadow; s.mapSize.set(2048, 2048); const e = 18; s.camera.left = -e; s.camera.right = e; s.camera.top = e + 8; s.camera.bottom = -e - 4; s.camera.near = 1; s.camera.far = 90; s.bias = -0.0004; s.normalBias = 0.03;
    this.scene.add(this.sun); this.scene.add(this.sun.target);
    this.flood = [];
    for (const [x, z] of [[-13, -17], [13, -17], [-13, 17], [13, 17]]) { const sp = new THREE.SpotLight(0xfff6e0, 0, 80, 0.7, 0.5, 1.2); sp.position.set(x, 22, z); sp.target.position.set(0, 0, 0); this.scene.add(sp, sp.target); this.flood.push(sp); }
  }
  buildGround() {
    this.groundMat = new THREE.MeshStandardMaterial({ roughness: 0.92 });
    const g = new THREE.Mesh(new THREE.PlaneGeometry(40, 64), this.groundMat); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; this.scene.add(g); this.ground = g;
    const out = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 1 })); out.rotation.x = -Math.PI / 2; out.position.y = -0.02; out.receiveShadow = true; this.scene.add(out);
  }
  setSurface(k) {
    this.surfKey = k; this.surface = SURFACES[k];
    if (this.groundMat.map) this.groundMat.map.dispose();
    this.groundMat.map = courtTexture(k); this.groundMat.roughness = k === 'grass' ? 1 : k === 'clay' ? 0.98 : 0.7; this.groundMat.needsUpdate = true;
  }
  buildNet() {
    const g = new THREE.Group(), pm = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: .5 });
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, C.NET_H_P + 0.05, 10), pm); p.position.set(s * (C.NET_HW + 0.2), (C.NET_H_P + 0.05) / 2, 0); p.castShadow = true; g.add(p); }
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d'); x.fillStyle = 'rgba(20,20,20,.35)'; x.fillRect(0, 0, 256, 64); x.strokeStyle = 'rgba(240,240,240,.9)'; x.lineWidth = 1.5;
    for (let i = 0; i <= 256; i += 6) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 64); x.stroke() } for (let j = 0; j <= 64; j += 6) { x.beginPath(); x.moveTo(0, j); x.lineTo(256, j); x.stroke() }
    const t = new THREE.CanvasTexture(c);
    const geo = new THREE.PlaneGeometry(2 * (C.NET_HW + 0.2), C.NET_H_P, 40, 8); this.netGeo = geo; this.netBase = Float32Array.from(geo.attributes.position.array);
    const net = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: t, transparent: true, side: THREE.DoubleSide, roughness: 1, alphaTest: 0.05 }));
    net.position.y = C.NET_H_P / 2; net.castShadow = true; g.add(net);
    const tape = new THREE.Mesh(new THREE.BoxGeometry(2 * (C.NET_HW + 0.2), 0.06, 0.03), new THREE.MeshStandardMaterial({ color: 0xffffff })); tape.position.y = C.NET_H_P - 0.03; g.add(tape);
    this.net = g; this.scene.add(g); this.netWave = 0;
  }
  netHit(x) { this.netWave = 1; this.netX = x; }
  buildStadium() {
    const st = new THREE.Group(); this.scene.add(st); this.stadium = st;
    const wm = new THREE.MeshStandardMaterial({ map: bannerTexture('TENNISBYTE  ·  ULTIMATE TENNIS'), roughness: 0.8 });
    for (const [x, z, ry, len] of [[0, -17.2, 0, 44], [0, 17.2, Math.PI, 44], [-12.2, 0, Math.PI / 2, 36], [12.2, 0, -Math.PI / 2, 36]]) { const w = new THREE.Mesh(new THREE.BoxGeometry(len, 1.1, 0.25), wm); w.position.set(x, 0.55, z); w.rotation.y = ry; w.castShadow = true; w.receiveShadow = true; st.add(w); }
    const standMat = new THREE.MeshStandardMaterial({ map: noiseTex('#4a5361', 6), roughness: 0.95 });
    this.seats = []; const tiers = 9;
    const stand = (cx, cz, rotY, width) => {
      const gp = new THREE.Group(); gp.position.set(cx, 0, cz); gp.rotation.y = rotY; st.add(gp); gp.updateMatrixWorld(true);
      for (let i = 0; i < tiers; i++) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(width, 0.55, 1.0), standMat); step.position.set(0, 0.8 + i * 0.75, -i * 1.0); step.receiveShadow = true; step.castShadow = true; gp.add(step);
        for (let s = -width / 2 + 0.5; s < width / 2 - 0.4; s += 0.62) this.seats.push({ m: gp.matrixWorld.clone(), x: s, y: 1.28 + i * 0.75, z: -i * 1.0 - 0.1, base: Math.random() * 6.28 });
      }
      const back = new THREE.Mesh(new THREE.BoxGeometry(width, 8.5, 0.4), new THREE.MeshStandardMaterial({ color: 0x1a2230, roughness: 1 })); back.position.set(0, 4.2, -tiers * 1.0 - 0.4); gp.add(back);
    };
    stand(0, -18.6, 0, 46); stand(0, 18.6, Math.PI, 46); stand(-14, 0, Math.PI / 2, 38); stand(14, 0, -Math.PI / 2, 38);
    const n = this.seats.length; this.crowdN = n;
    this.crowdBody = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.17, 0.3, 3, 6), new THREE.MeshStandardMaterial({ roughness: 0.9 }), n);
    this.crowdHead = new THREE.InstancedMesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshStandardMaterial({ roughness: 0.7 }), n);
    const col = new THREE.Color(), pal = [0xd94f4f, 0x3a6fd8, 0xf2f2f2, 0xf0c33c, 0x3fae6a, 0x222222, 0x8f4fd9, 0xff8a3c, 0x6fd0e0];
    const skins = [0xf1c9a5, 0xe0ac86, 0xc68a5f, 0x8d5a3b, 0x5e3a26];
    for (let i = 0; i < n; i++) { col.setHex(pal[(Math.random() * pal.length) | 0]); this.crowdBody.setColorAt(i, col); col.setHex(skins[(Math.random() * skins.length) | 0]); this.crowdHead.setColorAt(i, col) }
    this.crowdBody.frustumCulled = false; this.crowdHead.frustumCulled = false; st.add(this.crowdBody, this.crowdHead);
    this.crowdE = 0; this.crowdT = 0; this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3(1, 1, 1); this._v = new THREE.Vector3(); this.updateCrowd(0);
    const tm = new THREE.MeshStandardMaterial({ color: 0x55606e, roughness: 0.6 }); this.lampMats = [];
    for (const [x, z] of [[-13, -17], [13, -17], [-13, 17], [13, 17]]) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.35, 22, 8), tm); m.position.set(x, 11, z); st.add(m);
      const lm = new THREE.MeshStandardMaterial({ color: 0xdddddd, emissive: 0xfff0c0, emissiveIntensity: 0 }); this.lampMats.push(lm);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(3, 1.4, 0.3), lm); lamp.position.set(x, 22.4, z); lamp.lookAt(0, 4, 0); st.add(lamp);
    }
    const ch = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.4, 0.7), new THREE.MeshStandardMaterial({ color: 0x1f3a66 })); ch.position.set(C.NET_HW + 1.6, 1.2, 0); ch.castShadow = true; st.add(ch);
    const um = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.4, 3, 8), new THREE.MeshStandardMaterial({ color: 0xffffff })); um.position.set(C.NET_HW + 1.6, 2.85, 0); st.add(um);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 12), new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true, fog: false })); this.scene.add(this.sky);
  }
  updateCrowd(dt) {
    this.crowdT += dt; this.crowdE = Math.max(0, this.crowdE - dt * 0.35);
    const m = this._m, q = this._q, s = this._s, v = this._v;
    for (let i = 0; i < this.crowdN; i++) {
      const o = this.seats[i], jump = Math.max(0, Math.sin(this.crowdT * 9 + o.base)) * 0.28 * this.crowdE;
      v.set(o.x, o.y + jump, o.z).applyMatrix4(o.m);
      m.compose(v, q, s); this.crowdBody.setMatrixAt(i, m); v.y += 0.4; m.compose(v, q, s); this.crowdHead.setMatrixAt(i, m);
    }
    this.crowdBody.instanceMatrix.needsUpdate = true; this.crowdHead.instanceMatrix.needsUpdate = true;
  }
  cheer(power = 1) { this.crowdE = Math.min(1, this.crowdE + power); }
  setTime(t) {
    this.time = t; const night = t === 'night', dusk = t === 'dusk';
    const top = night ? 0x050a1c : dusk ? 0x3a4a8a : 0x4a90d9, bot = night ? 0x16203a : dusk ? 0xf0a060 : 0xcfe6ff;
    const geo = this.sky.geometry, pos = geo.attributes.position, cols = new Float32Array(pos.count * 3), ct = new THREE.Color(top), cb = new THREE.Color(bot), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) { const h = THREE.MathUtils.clamp(pos.getY(i) / 300, 0, 1); c.copy(cb).lerp(ct, Math.pow(h, 0.6)); cols.set([c.r, c.g, c.b], i * 3) }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    this.sun.intensity = night ? 0.05 : dusk ? 1.0 : 2.1; this.sun.color.set(dusk ? 0xffb070 : 0xfff2da); if (dusk) this.sun.position.set(-20, 12, 14); else this.sun.position.set(-14, 26, 10);
    this.hemi.intensity = night ? 0.2 : dusk ? 0.6 : 0.95;
    this.flood.forEach(f => { f.intensity = night ? 130 : dusk ? 60 : 0 });
    this.lampMats.forEach(m => m.emissiveIntensity = night ? 2.5 : dusk ? 1 : 0);
    this.baseFog = new THREE.Color(night ? 0x0a1226 : dusk ? 0xc98a62 : 0xbcd6f0);
    this.r.toneMappingExposure = night ? 1.05 : 1.0; this.applyWeather();
  }
  setWeather(w) { this.weather = w; this.applyWeather(); }
  applyWeather() {
    const w = this.weather, base = this.baseFog || new THREE.Color(0xbcd6f0);
    const fog = base.clone().lerp(new THREE.Color(0x7d8794), w === 'rain' ? 0.65 : w === 'cloudy' ? 0.35 : 0);
    this.scene.fog = new THREE.Fog(fog.getHex(), w === 'rain' ? 35 : 80, w === 'rain' ? 140 : 250);
    if (this.time === 'day') { this.sun.intensity = w === 'clear' ? 2.1 : w === 'cloudy' ? 1.0 : 0.5; this.hemi.intensity = w === 'rain' ? 0.8 : 0.95 }
    if (this.rain) this.rain.visible = w === 'rain';
    this.wet = w === 'rain';
    this.groundMat.roughness = this.wet ? 0.55 : (this.surfKey === 'hard' ? 0.7 : 0.98);
    this.groundMat.color.setScalar(this.wet ? 0.72 : 1); this.groundMat.needsUpdate = true;
  }
  buildBall() {
    this.ballMesh = new THREE.Mesh(new THREE.SphereGeometry(C.R * 1.5, 16, 12), new THREE.MeshStandardMaterial({ color: 0xd9f23a, roughness: 0.9, emissive: 0x4a5a00, emissiveIntensity: 0.25 }));
    this.ballMesh.castShadow = true; this.scene.add(this.ballMesh);
    this.ballShadow = new THREE.Mesh(new THREE.CircleGeometry(0.1, 14), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.4, depthWrite: false })); this.ballShadow.rotation.x = -Math.PI / 2; this.scene.add(this.ballShadow);
    this.trailN = 22; const tg = new THREE.BufferGeometry(); this.trailPos = new Float32Array(this.trailN * 3); tg.setAttribute('position', new THREE.BufferAttribute(this.trailPos, 3));
    this.trail = new THREE.Line(tg, new THREE.LineBasicMaterial({ color: 0xf4ff9a, transparent: true, opacity: 0.3 })); this.trail.frustumCulled = false; this.scene.add(this.trail); this.trailHist = [];
  }
  buildFx() {
    this.parts = []; const g = new THREE.BufferGeometry(); this.partN = 160; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.partN * 3), 3));
    this.partPoints = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.12, transparent: true, opacity: 0.8, depthWrite: false })); this.partPoints.frustumCulled = false; this.scene.add(this.partPoints);
    const rg = new THREE.BufferGeometry(), n = 1400, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = (Math.random() - 0.5) * 50; a[i * 3 + 1] = Math.random() * 20; a[i * 3 + 2] = (Math.random() - 0.5) * 50 }
    rg.setAttribute('position', new THREE.BufferAttribute(a, 3)); this.rain = new THREE.Points(rg, new THREE.PointsMaterial({ color: 0xdfeeff, size: 0.11, transparent: true, opacity: 0.75, depthWrite: false })); this.rain.frustumCulled = false; this.rain.visible = false; this.scene.add(this.rain);
  }
  puff(x, y, z, n = 12, speed = 1.2) { const col = this.surfKey === 'clay' ? 0xe8b08a : this.surfKey === 'grass' ? 0xc8e6a8 : 0xffffff; this.partPoints.material.color.setHex(col); for (let i = 0; i < n; i++) this.parts.push({ x, y, z, vx: (Math.random() - 0.5) * speed, vy: Math.random() * speed * 0.8, vz: (Math.random() - 0.5) * speed, life: 0.6 + Math.random() * 0.4 }); if (this.parts.length > this.partN) this.parts.splice(0, this.parts.length - this.partN); }
  setStadium(name) {
    const t = { grand: ['TENNISBYTE  ·  GRAND SLAM', '#0d2a52', '#d4e34a'], classic: ['TENNISBYTE  ·  CLASSIC CLUB', '#1d4a2c', '#f2f2f2'], arena: ['TENNISBYTE  ·  NIGHT ARENA', '#2b1250', '#ff7ac8'] }[name] || null; if (!t) return;
    const c = document.createElement('canvas'); c.width = 1024; c.height = 64; const g = c.getContext('2d'); g.fillStyle = t[1]; g.fillRect(0, 0, 1024, 64); g.fillStyle = t[2]; g.font = '700 34px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; for (let i = 0; i < 4; i++) g.fillText(t[0], 128 + i * 256, 34);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; this.stadium.traverse(o => { if (o.isMesh && o.material && o.material.map && o.geometry.type === 'BoxGeometry' && o.geometry.parameters.height === 1.1) { o.material.map = tex; o.material.needsUpdate = true } });
  }
  setBall(b, dt) {
    this.ballMesh.position.set(b.p.x, b.p.y, b.p.z); this.ballShadow.position.set(b.p.x, 0.012, b.p.z);
    const hgt = Math.max(0, b.p.y); this.ballShadow.scale.setScalar(1 + hgt * 0.15); this.ballShadow.material.opacity = Math.max(0.08, 0.45 - hgt * 0.08);
    this.ballMesh.rotation.x += b.w.x * dt * 0.05; this.ballMesh.rotation.z += b.w.z * dt * 0.05;
    this.trailHist.unshift([b.p.x, b.p.y, b.p.z]); if (this.trailHist.length > this.trailN) this.trailHist.pop();
    for (let i = 0; i < this.trailN; i++) { const h = this.trailHist[Math.min(i, this.trailHist.length - 1)] || [0, -5, 0]; this.trailPos.set(h, i * 3) } this.trail.geometry.attributes.position.needsUpdate = true;
  }
  update(dt) {
    this.clock += dt;
    const pa = this.partPoints.geometry.attributes.position.array;
    for (let i = this.parts.length - 1; i >= 0; i--) { const p = this.parts[i]; p.life -= dt; if (p.life <= 0) { this.parts.splice(i, 1); continue } p.vy -= 3 * dt; p.x += p.vx * dt; p.y = Math.max(0.01, p.y + p.vy * dt); p.z += p.vz * dt }
    for (let i = 0; i < this.partN; i++) { const p = this.parts[i]; if (p) { pa[i * 3] = p.x; pa[i * 3 + 1] = p.y; pa[i * 3 + 2] = p.z } else { pa[i * 3 + 1] = -10 } }
    this.partPoints.geometry.attributes.position.needsUpdate = true;
    if (this.rain.visible) { const ra = this.rain.geometry.attributes.position.array; for (let i = 0; i < ra.length; i += 3) { ra[i + 1] -= 22 * dt; if (ra[i + 1] < 0) ra[i + 1] = 20 } this.rain.geometry.attributes.position.needsUpdate = true }
    if (this.netWave > 0) { this.netWave = Math.max(0, this.netWave - dt * 1.6); const pos = this.netGeo.attributes.position, b = this.netBase, w = this.netWave; for (let i = 0; i < pos.count; i++) { const x = b[i * 3], y = b[i * 3 + 1], d = Math.abs(x - (this.netX || 0)); pos.setZ(i, Math.sin(this.clock * 24 - d * 3) * 0.06 * w * Math.exp(-d * 0.4) * (0.4 + (y + C.NET_H_P / 2) / C.NET_H_P)) } pos.needsUpdate = true }
    this.crowdAcc = (this.crowdAcc || 0) + dt; if (this.crowdAcc > 0.05) { this.updateCrowd(this.crowdAcc); this.crowdAcc = 0 }
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 3);
  }
  applyQuality(q, shadows) {
    const dpr = Math.min(window.devicePixelRatio || 1, q === 'low' ? 1 : q === 'medium' ? 1.5 : 2); this.r.setPixelRatio(dpr);
    const on = !!shadows && q !== 'low'; this.r.shadowMap.enabled = on; this.sun.castShadow = on; this.r.shadowMap.needsUpdate = true; this.scene.traverse(o => { if (o.material) o.material.needsUpdate = true }); this.resize();
  }
  resize() {
    const w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight;
    this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = w / h < 0.8 ? 66 : w / h < 1.3 ? 56 : 46; this.cam.updateProjectionMatrix(); this.portrait = w / h < 0.9;
  }
  render() { this.r.render(this.scene, this.cam); }
}
