// Six procedural yoga environments (no external assets): studio, beach, mountain, forest, rooftop, sunset.
import * as THREE from '/yoga/vendor/three.module.min.js';
const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, ...o });
function sky(top, hor, bot, sunDir, sunCol, sunSize = 0.012) {
  const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(top) }, hor: { value: new THREE.Color(hor) }, bot: { value: new THREE.Color(bot) }, sun: { value: sunDir.clone().normalize() }, sunCol: { value: new THREE.Color(sunCol) }, sz: { value: sunSize } },
    vertexShader: 'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec3 v;uniform vec3 top,hor,bot,sun,sunCol;uniform float sz;void main(){float h=v.y;vec3 c=h>0.?mix(hor,top,pow(clamp(h,0.,1.),.55)):mix(hor,bot,pow(clamp(-h,0.,1.),.5));float d=max(dot(v,sun),0.);c+=sunCol*(pow(d,900.)*1.5+pow(d,40.)*.35+pow(d,6.)*.12);gl_FragColor=vec4(c,1.);}' });
  const m = new THREE.Mesh(new THREE.SphereGeometry(180, 24, 16), mat); m.renderOrder = -1; return m;
}
function canvasTex(w, h, draw, rep = [1, 1]) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
function trees(group, n, rMin, rMax, kind) {
  const trunkG = new THREE.CylinderGeometry(0.18, 0.28, 3, 6), coneG = new THREE.ConeGeometry(1.6, 4.2, 7), palmG = new THREE.SphereGeometry(1, 8, 6);
  const tr = new THREE.InstancedMesh(trunkG, M(0x5a3f2a), n), fol = new THREE.InstancedMesh(kind === 'palm' ? palmG : coneG, M(kind === 'palm' ? 0x3f7a4a : kind === 'pine' ? 0x24503a : 0x2f6b3c), n * (kind === 'palm' ? 1 : 2));
  const d = new THREE.Object3D(); let k = 0;
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2, r = rMin + rnd() * (rMax - rMin), s = 0.8 + rnd() * 1.1, x = Math.cos(a) * r, z = Math.sin(a) * r;
    d.position.set(x, 1.5 * s, z); d.rotation.set(kind === 'palm' ? (rnd() - 0.5) * 0.25 : 0, 0, kind === 'palm' ? (rnd() - 0.5) * 0.25 : 0); d.scale.set(s, kind === 'palm' ? s * 2.2 : s, s); d.updateMatrix(); tr.setMatrixAt(i, d.matrix);
    if (kind === 'palm') { d.position.set(x, 6.6 * s, z); d.scale.set(1.6 * s, 0.4 * s, 1.6 * s); d.updateMatrix(); fol.setMatrixAt(k++, d.matrix); }
    else for (let j = 0; j < 2; j++) { d.position.set(x, (3.6 + j * 1.7) * s, z); d.scale.set(s * (1.1 - j * 0.3), s, s * (1.1 - j * 0.3)); d.updateMatrix(); fol.setMatrixAt(k++, d.matrix); }
  }
  tr.castShadow = fol.castShadow = false; group.add(tr, fol);
}
function mountains(group, n, rMin, rMax, cols, snow = true) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd() * 0.3, r = rMin + rnd() * (rMax - rMin), h = 22 + rnd() * 34, w = 14 + rnd() * 18;
    const m = new THREE.Mesh(new THREE.ConeGeometry(w, h, 6 + Math.floor(rnd() * 3)), M(cols[i % cols.length])); m.position.set(Math.cos(a) * r, h / 2 - 3, Math.sin(a) * r); group.add(m);
    if (snow && h > 34) { const c = new THREE.Mesh(new THREE.ConeGeometry(w * 0.34, h * 0.3, 8), M(0xf3f6fa)); c.position.set(m.position.x, h - h * 0.15 - 3, m.position.z); group.add(c); }
  }
}
function particles(group, n, spread, col, size, up = 0.05) {
  const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { p[i * 3] = (rnd() - 0.5) * spread; p[i * 3 + 1] = rnd() * 4; p[i * 3 + 2] = (rnd() - 0.5) * spread; }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: col, size, transparent: true, opacity: 0.8, depthWrite: false, sizeAttenuation: true }));
  group.add(pts); return t => { const a = g.attributes.position; for (let i = 0; i < n; i++) { a.array[i * 3 + 1] += up * 0.016 + Math.sin(t + i) * 0.0008; a.array[i * 3] += Math.sin(t * 0.3 + i * 3) * 0.002; if (a.array[i * 3 + 1] > 4.5) a.array[i * 3 + 1] = 0; } a.needsUpdate = true; };
}
function clouds(group, n, y, col, op) {
  const cs = []; for (let i = 0; i < n; i++) { const g = new THREE.Group(); for (let j = 0; j < 5; j++) { const s = new THREE.Mesh(new THREE.SphereGeometry(3 + rnd() * 3, 8, 6), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, fog: false })); s.position.set(j * 4 - 8, rnd() * 1.5, rnd() * 3); s.scale.y = 0.45; g.add(s); } g.position.set((rnd() - 0.5) * 160, y + rnd() * 14, -30 - rnd() * 80); group.add(g); cs.push(g); }
  return t => { for (const c of cs) { c.position.x += 0.01; if (c.position.x > 90) c.position.x = -90; } };
}
const woodTex = () => canvasTex(512, 512, (c, w, h) => { for (let i = 0; i < 8; i++) { const v = 150 + rnd() * 30; c.fillStyle = `rgb(${v + 40},${v},${v - 50})`; c.fillRect(0, i * h / 8, w, h / 8 - 2); c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(0, i * h / 8 - 1, w, 2); for (let k = 0; k < 14; k++) { c.fillStyle = 'rgba(80,50,20,.06)'; c.fillRect(rnd() * w, i * h / 8 + rnd() * h / 8, 60 + rnd() * 120, 1); } } }, [3, 3]);
const sandTex = () => canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#e8d3a3'; c.fillRect(0, 0, w, h); for (let i = 0; i < 2500; i++) { c.fillStyle = `rgba(${150 + rnd() * 80},${120 + rnd() * 60},70,.18)`; c.fillRect(rnd() * w, rnd() * h, 2, 2); } }, [14, 14]);
const grassTex = () => canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#4c7a45'; c.fillRect(0, 0, w, h); for (let i = 0; i < 3500; i++) { c.fillStyle = `rgba(${40 + rnd() * 60},${90 + rnd() * 70},${40 + rnd() * 30},.35)`; c.fillRect(rnd() * w, rnd() * h, 1, 4); } }, [20, 20]);
const floor = (tex, size = 400, col = 0xffffff) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshStandardMaterial({ map: tex, color: col, roughness: 0.95 })); m.rotation.x = -Math.PI / 2; m.receiveShadow = true; return m; };

export const ENVS = {
  studio: { name: 'Luxury Studio', icon: '🏛️', sound: 'room', build(S) {
    const g = new THREE.Group(), anim = [];
    g.add(floor(woodTex(), 12));
    const wallM = M(0xefe7d8), room = 5.6;
    for (let i = 0; i < 4; i++) { const w = new THREE.Mesh(new THREE.PlaneGeometry(room * 2, 4.4), wallM); const a = i * Math.PI / 2; w.position.set(Math.sin(a) * room, 2.2, -Math.cos(a) * room); w.rotation.y = -a; w.receiveShadow = true; g.add(w);
      for (let k = -1; k <= 1; k += 2) { const win = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 3), new THREE.MeshBasicMaterial({ color: 0xfff3d6 })); win.position.set(Math.sin(a) * (room - 0.02) + Math.cos(a) * k * 2.6, 2.3, -Math.cos(a) * (room - 0.02) + Math.sin(a) * k * 2.6); win.rotation.y = -a; g.add(win); } }
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(room * 2, room * 2), M(0xf6f1e6)); ceil.rotation.x = Math.PI / 2; ceil.position.y = 4.4; g.add(ceil);
    for (let i = -2; i <= 2; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.2, room * 2), M(0x8a6a48)); b.position.set(i * 2.2, 4.3, 0); g.add(b); }
    for (const [x, z] of [[-4.4, -4.2], [4.3, -4.4], [-4.5, 4.2], [4.4, 4.0]]) { const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.2, 0.5, 12), M(0xb8a58a)); pot.position.set(x, 0.25, z); g.add(pot); for (let k = 0; k < 7; k++) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), M(0x3f7a4a)); l.scale.set(0.5, 1.8, 0.3); l.position.set(x + (rnd() - 0.5) * 0.3, 0.9 + rnd() * 0.3, z + (rnd() - 0.5) * 0.3); l.rotation.set((rnd() - 0.5), rnd() * 6, (rnd() - 0.5) * 0.6); g.add(l); } }
    for (const [x, z] of [[-1.6, -3], [1.8, -3.3], [3, 2]]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.16, 10), M(0xf5ead0)); c.position.set(x, 0.08, z); g.add(c); const f = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffc766 })); f.position.set(x, 0.19, z); g.add(f); anim.push(t => f.scale.y = 1.4 + Math.sin(t * 9 + x) * 0.3); }
    S.setLights({ hemi: [0xfff1dc, 0xb59a7d, 0.75], sun: [0xffe7c4, 1.6, [3, 5, 2]], bg: 0xefe7d8, fog: [0xefe7d8, 8, 22], exposure: 1.0 });
    const dust = particles(g, 60, 8, 0xffe9bf, 0.03, 0.03); anim.push(dust);
    return { group: g, update: t => anim.forEach(f => f(t)) };
  } },
  beach: { name: 'Beach', icon: '🏖️', sound: 'waves', build(S) {
    const g = new THREE.Group(), anim = [];
    g.add(floor(sandTex(), 400));
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(400, 200, 60, 30), new THREE.MeshStandardMaterial({ color: 0x2fa7c4, roughness: 0.25, metalness: 0.1, transparent: true, opacity: 0.92 })); sea.rotation.x = -Math.PI / 2; sea.position.set(0, 0.04, -112); g.add(sea);
    const pos = sea.geometry.attributes.position, base = pos.array.slice(); anim.push(t => { for (let i = 0; i < pos.count; i++) { const x = base[i * 3], y = base[i * 3 + 1]; pos.array[i * 3 + 2] = Math.sin(x * 0.08 + t * 1.2) * 0.25 + Math.cos(y * 0.2 + t * 0.9) * 0.2; } pos.needsUpdate = true; sea.geometry.computeVertexNormals(); });
    const foam = new THREE.Mesh(new THREE.PlaneGeometry(400, 3), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 })); foam.rotation.x = -Math.PI / 2; foam.position.set(0, 0.06, -13); g.add(foam); anim.push(t => { foam.position.z = -13 + Math.sin(t * 0.6) * 1.5; foam.material.opacity = 0.35 + Math.sin(t * 0.6 + 1) * 0.2; });
    trees(g, 14, 9, 24, 'palm'); g.add(sky(0x4aa3e0, 0xcfeaf5, 0xe8d8b0, new THREE.Vector3(-0.35, 0.45, -0.8), 0xfff0c0, 0.01)); anim.push(clouds(g, 8, 40, 0xffffff, 0.85));
    S.setLights({ hemi: [0xdff1ff, 0xe8d3a3, 0.85], sun: [0xfff0d0, 2.3, [-4, 6, 3]], bg: 0xcfeaf5, fog: [0xcfeaf5, 40, 160], exposure: 1.05 });
    return { group: g, update: t => anim.forEach(f => f(t)) };
  } },
  mountain: { name: 'Mountain Retreat', icon: '🏔️', sound: 'wind', build(S) {
    const g = new THREE.Group(), anim = [];
    const rock = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 7.4, 1.2, 20), new THREE.MeshStandardMaterial({ color: 0x8c8780, roughness: 1 })); rock.position.y = -0.6; rock.receiveShadow = true; g.add(rock);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(6.4, 6.5, 0.02, 24), M(0xa39a8a)); top.position.y = 0.005; top.receiveShadow = true; g.add(top);
    const gnd = new THREE.Mesh(new THREE.CircleGeometry(300, 24), M(0x6d8a5a)); gnd.rotation.x = -Math.PI / 2; gnd.position.y = -26; g.add(gnd);
    mountains(g, 22, 70, 130, [0x6f7f95, 0x7d8da3, 0x5f6f86]); trees(g, 40, 10, 40, 'pine'); g.add(sky(0x3d8be0, 0xcfe4f7, 0xdfeaf2, new THREE.Vector3(0.4, 0.5, -0.7), 0xffffff, 0.01)); anim.push(clouds(g, 12, 38, 0xffffff, 0.9));
    S.setLights({ hemi: [0xdbeaff, 0x9aa58a, 0.8], sun: [0xfff6e0, 2.2, [4, 7, 2]], bg: 0xcfe4f7, fog: [0xcfe4f7, 50, 200], exposure: 1.05 });
    return { group: g, update: t => anim.forEach(f => f(t)) };
  } },
  forest: { name: 'Forest', icon: '🌲', sound: 'birds', build(S) {
    const g = new THREE.Group(), anim = [];
    g.add(floor(grassTex(), 300)); const path = new THREE.Mesh(new THREE.CircleGeometry(3.6, 32), M(0xbfae8b)); path.rotation.x = -Math.PI / 2; path.position.y = 0.01; path.receiveShadow = true; g.add(path);
    trees(g, 90, 6, 45, 'pine'); trees(g, 40, 7, 30, 'oak');
    const beams = []; for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 1.1, 14, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff2c0, transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide })); b.position.set(-8 + i * 3.4, 6, -8 - rnd() * 4); b.rotation.z = 0.35; g.add(b); beams.push(b); }
    anim.push(t => beams.forEach((b, i) => b.material.opacity = 0.07 + Math.sin(t * 0.6 + i) * 0.03));
    g.add(sky(0x6fb5e8, 0xdcefd8, 0xb8d6a0, new THREE.Vector3(0.2, 0.7, -0.5), 0xfff7c9, 0.006)); anim.push(particles(g, 80, 16, 0xe5ff9a, 0.05, 0.02));
    S.setLights({ hemi: [0xd8f0d0, 0x5a7a4a, 0.7], sun: [0xfff2c8, 1.9, [3, 8, 3]], bg: 0xcfe5c8, fog: [0xc7e0c0, 14, 75], exposure: 1.0 });
    return { group: g, update: t => anim.forEach(f => f(t)) };
  } },
  rooftop: { name: 'Rooftop', icon: '🌆', sound: 'city', build(S) {
    const g = new THREE.Group(), anim = [];
    const deck = floor(canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#8b8378'; c.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { c.fillStyle = `rgb(${120 + rnd() * 25},${112 + rnd() * 22},${100 + rnd() * 20})`; c.fillRect(i * 64 + 2, j * 64 + 2, 60, 60); } }, [7, 7]), 14); g.add(deck);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, r = new THREE.Mesh(new THREE.BoxGeometry(14, 1.0, 0.1), new THREE.MeshStandardMaterial({ color: 0xaab8c0, transparent: true, opacity: 0.55, roughness: 0.1 })); r.position.set(Math.sin(a) * 7, 0.5, -Math.cos(a) * 7); r.rotation.y = -a; g.add(r); const top = new THREE.Mesh(new THREE.BoxGeometry(14, 0.08, 0.14), M(0x555d63)); top.position.set(Math.sin(a) * 7, 1.02, -Math.cos(a) * 7); top.rotation.y = -a; g.add(top); }
    const win = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.8, 1.0), new THREE.MeshBasicMaterial({ color: 0xffd98a }), 900); const d = new THREE.Object3D(); let k = 0;
    for (let i = 0; i < 46; i++) { const a = rnd() * Math.PI * 2, r = 26 + rnd() * 70, w = 6 + rnd() * 9, h = 14 + rnd() * 54; const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), M(0x2b3140)); b.position.set(Math.cos(a) * r, h / 2 - 8, Math.sin(a) * r); g.add(b);
      for (let y = 0; y < Math.min(14, h / 2); y++) for (let s = 0; s < 3 && k < 900; s++) if (rnd() < 0.55) { const dir = new THREE.Vector3(-Math.cos(a), 0, -Math.sin(a)); d.position.set(b.position.x + dir.x * (w / 2 + 0.05) + (s - 1) * w * 0.28 * -dir.z, -8 + 2 + y * 2.2, b.position.z + dir.z * (w / 2 + 0.05) + (s - 1) * w * 0.28 * dir.x); d.rotation.set(0, Math.atan2(dir.x, dir.z), 0); d.updateMatrix(); win.setMatrixAt(k++, d.matrix); } }
    win.count = k; g.add(win); g.add(sky(0x2a2f6e, 0xff9a6b, 0x3a2a4a, new THREE.Vector3(-0.6, 0.06, -0.8), 0xffb070, 0.02));
    for (let i = 0; i < 12; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffe2a0 })); b.position.set(-5.5 + i, 2.6 + Math.sin(i * 1.1) * 0.12, -6.8); g.add(b); }
    S.setLights({ hemi: [0xffc9a0, 0x403a5a, 0.55], sun: [0xffb98a, 1.4, [-5, 3, -3]], bg: 0xff9a6b, fog: [0x8a6a8a, 30, 150], exposure: 1.0 });
    anim.push(particles(g, 40, 12, 0xffd9a0, 0.035, 0.03));
    return { group: g, update: t => anim.forEach(f => f(t)) };
  } },
  sunset: { name: 'Sunset Meditation', icon: '🌅', sound: 'crickets', build(S) {
    const g = new THREE.Group(), anim = [];
    const deck = new THREE.Mesh(new THREE.BoxGeometry(9, 0.3, 9), new THREE.MeshStandardMaterial({ map: woodTex(), roughness: 0.9 })); deck.position.y = -0.15; deck.receiveShadow = true; g.add(deck);
    const lake = new THREE.Mesh(new THREE.PlaneGeometry(500, 500, 1, 1), new THREE.MeshStandardMaterial({ color: 0xf2874f, roughness: 0.08, metalness: 0.6, emissive: 0x6a2a18, emissiveIntensity: 0.6 })); lake.rotation.x = -Math.PI / 2; lake.position.y = -0.5; g.add(lake);
    mountains(g, 16, 120, 170, [0x2a2540, 0x35294a, 0x241f38], false);
    g.add(sky(0x2b2160, 0xff8a4a, 0xff6a3a, new THREE.Vector3(0, 0.07, -1), 0xffd49a, 0.05));
    const sun = new THREE.Mesh(new THREE.CircleGeometry(9, 32), new THREE.MeshBasicMaterial({ color: 0xffd9a0, fog: false })); sun.position.set(0, 14, -150); g.add(sun);
    const lants = []; for (let i = 0; i < 16; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffd27a })); l.position.set((rnd() - 0.5) * 16, 0.4 + rnd() * 2.2, -3 - rnd() * 8); l.userData.p = rnd() * 6; g.add(l); lants.push(l); }
    anim.push(t => lants.forEach(l => { l.position.y += Math.sin(t * 0.8 + l.userData.p) * 0.0016; l.position.x += Math.cos(t * 0.3 + l.userData.p) * 0.002; }));
    for (const x of [-3.6, 3.6]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.22, 8), M(0xf5ead0)); c.position.set(x, 0.11, -3); g.add(c); const f = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffb040 })); f.position.set(x, 0.26, -3); g.add(f); anim.push(t => f.scale.y = 1.4 + Math.sin(t * 8 + x) * 0.35); }
    S.setLights({ hemi: [0xffb98a, 0x4a3560, 0.65], sun: [0xff9a5a, 2.0, [0, 3, -10]], bg: 0xff8a4a, fog: [0xd0765a, 40, 220], exposure: 1.0 });
    return { group: g, update: t => anim.forEach(f => f(t)) };
  } },
};
