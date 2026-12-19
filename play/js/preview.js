import * as THREE from '../vendor/three.module.min.js';
import { Character } from './character.js';
// small rotating 3D preview of the player being customised
export class Preview {
  constructor(canvas) {
    this.c = canvas; this.r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); this.r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); this.r.outputColorSpace = THREE.SRGBColorSpace;
    this.s = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(32, 0.8, 0.1, 50); this.cam.position.set(0, 1.2, 4.6); this.cam.lookAt(0, 1.0, 0);
    this.s.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.4)); const d = new THREE.DirectionalLight(0xffffff, 2.2); d.position.set(2, 4, 3); this.s.add(d);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.9, 0.05, 32), new THREE.MeshStandardMaterial({ color: 0x1c3358, roughness: 0.6 })); base.position.y = -0.03; this.s.add(base);
    this.ch = null; this.t = 0; this.dead = false; this.resize(); this.loop = this.loop.bind(this); requestAnimationFrame(this.loop);
  }
  setLook(look) { if (this.ch) this.s.remove(this.ch.root); this.ch = new Character(look); this.s.add(this.ch.root); this.ch.root.rotation.y = this.t; }
  resize() { const w = this.c.clientWidth || 260, h = this.c.clientHeight || 330; this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  loop(ts) { if (this.dead) return; requestAnimationFrame(this.loop); if (!this.ch) return; this.t += 0.012; this.ch.root.rotation.y = Math.sin(this.t * 0.7) * 0.9 + 0.2; this.ch.update(0.016, { speed: 0 }); this.r.render(this.s, this.cam); }
  dispose() { this.dead = true; this.r.dispose(); }
}
