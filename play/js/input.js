// Unified input: keyboard (2 players), mouse, touch (virtual stick + buttons) and gamepads.
export const SHOTS = ['topspin', 'flat', 'slice', 'lob', 'drop'];
export class Input {
  constructor(canvasEl) {
    this.el = canvasEl; this.keys = {}; this.q = [[], []]; this.move = [{ x: 0, z: 0 }, { x: 0, z: 0 }]; this.sprint = [false, false];
    this.aim = [{ x: 0, y: 0.5 }, { x: 0, y: 0.5 }]; this.touchStick = { x: 0, z: 0, id: null }; this.touchOn = false; this.padPrev = [{}, {}]; this.enabled = true; this.p2 = false; this.mouseAim = null;
    // key maps
    this.map1 = { move: { KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, -1], KeyS: [0, 1] }, shots: { Space: 'topspin', KeyJ: 'topspin', KeyI: 'flat', KeyK: 'slice', KeyL: 'lob', KeyU: 'drop' }, sprint: ['ShiftLeft'] };
    this.map2 = { move: { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }, shots: { Comma: 'topspin', Period: 'slice', Slash: 'lob', Semicolon: 'drop', KeyM: 'flat', Enter: 'topspin' }, sprint: ['ShiftRight', 'Quote'] };
    this.bind();
  }
  bind() {
    const kd = e => { if (!this.enabled) return; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Slash', 'Quote'].includes(e.code)) e.preventDefault(); if (e.repeat) return; this.keys[e.code] = true; this.onKey(e.code); };
    const ku = e => { this.keys[e.code] = false; };
    addEventListener('keydown', kd); addEventListener('keyup', ku); addEventListener('blur', () => this.keys = {});
    // mouse: click = topspin, right click = slice, wheel click = lob, shift+click = drop; cursor sets aim
    const rect = () => this.el.getBoundingClientRect();
    this.el.addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; const r = rect(); this.aim[0] = { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: 1 - (e.clientY - r.top) / r.height }; this.mouseAim = true; });
    this.el.addEventListener('pointerdown', e => { if (!this.enabled || e.pointerType === 'touch') return; const t = e.button === 2 ? 'slice' : e.button === 1 ? 'lob' : e.shiftKey ? 'drop' : 'topspin'; this.push(0, t, true); });
    this.el.addEventListener('contextmenu', e => e.preventDefault());
    this.el.addEventListener('wheel', e => { if (e.deltaY < 0) this.push(0, 'flat', true) }, { passive: true });
  }
  onKey(code) { const s1 = this.map1.shots[code]; if (s1) this.push(0, s1); if (this.p2) { const s2 = this.map2.shots[code]; if (s2) this.push(1, s2); } }
  push(p, type, mouse) { this.q[p].push({ type, t: performance.now(), aim: mouse && this.mouseAim ? { ...this.aim[0], mouse: true } : null }); if (this.q[p].length > 4) this.q[p].shift(); }
  // touch UI
  mountTouch(root) {
    if (this.touchEl) { this.touchEl.style.display = 'block'; return; }
    const d = document.createElement('div'); d.className = 'ut-touch'; d.innerHTML = '<div class="stick"><i></i></div><div class="btns"><button data-s="topspin" class="b1">DRIVE</button><button data-s="slice" class="b2">SLICE</button><button data-s="lob" class="b3">LOB</button><button data-s="drop" class="b4">DROP</button><button data-s="flat" class="b5">POWER</button><button data-sprint class="b6">RUN</button></div>';
    root.appendChild(d); this.touchEl = d; const st = d.querySelector('.stick'), knob = st.querySelector('i');
    const upd = (e) => { const r = st.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let dx = (e.clientX - cx) / (r.width / 2), dy = (e.clientY - cy) / (r.height / 2); const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l } this.touchStick.x = Math.abs(dx) < 0.12 ? 0 : dx; this.touchStick.z = Math.abs(dy) < 0.12 ? 0 : dy; knob.style.transform = `translate(${dx * 30}px,${dy * 30}px)`; };
    st.addEventListener('pointerdown', e => { st.setPointerCapture(e.pointerId); this.touchStick.id = e.pointerId; this.touchOn = true; upd(e); e.preventDefault(); });
    st.addEventListener('pointermove', e => { if (this.touchStick.id === e.pointerId) upd(e) });
    const end = e => { if (this.touchStick.id === e.pointerId) { this.touchStick = { x: 0, z: 0, id: null }; knob.style.transform = '' } };
    st.addEventListener('pointerup', end); st.addEventListener('pointercancel', end);
    d.querySelectorAll('button').forEach(b => {
      b.addEventListener('pointerdown', e => { e.preventDefault(); this.touchOn = true; if (b.dataset.sprint !== undefined) { this.touchSprint = true; b.classList.add('on'); } else { this.push(0, b.dataset.s); b.classList.add('on'); } });
      const up = () => { b.classList.remove('on'); if (b.dataset.sprint !== undefined) this.touchSprint = false };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
    });
  }
  unmountTouch() { if (this.touchEl) this.touchEl.style.display = 'none'; }
  pads() { return (navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : []); }
  // returns {move:{x,z}, sprint, actions:[...], aim}
  poll(p) {
    const map = p === 0 ? this.map1 : this.map2; let x = 0, z = 0;
    if (p === 0 || this.p2) for (const k in map.move) if (this.keys[k]) { x += map.move[k][0]; z += map.move[k][1]; }
    let sprint = map.sprint.some(k => this.keys[k]);
    if (p === 0 && this.touchOn) { x += this.touchStick.x; z += this.touchStick.z; sprint = sprint || !!this.touchSprint; }
    const pad = this.pads()[p];
    if (pad) {
      const dz = v => Math.abs(v) < 0.18 ? 0 : v; x += dz(pad.axes[0] || 0); z += dz(pad.axes[1] || 0); sprint = sprint || (pad.buttons[7] && pad.buttons[7].pressed) || (pad.buttons[5] && pad.buttons[5].pressed);
      const prev = this.padPrev[p], names = ['topspin', 'slice', 'flat', 'drop'], idx = [0, 1, 2, 3];
      idx.forEach((bi, i) => { const on = pad.buttons[bi] && pad.buttons[bi].pressed; if (on && !prev[bi]) this.push(p, bi === 0 ? 'topspin' : bi === 1 ? 'slice' : bi === 2 ? 'lob' : 'drop'); prev[bi] = on });
      const rb = pad.buttons[4] && pad.buttons[4].pressed; if (rb && !prev[4]) this.push(p, 'flat'); prev[4] = rb;
    }
    const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l }
    const acts = this.q[p]; this.q[p] = [];
    // aim used when a shot is played: keyboard direction keys / stick, or mouse cursor
    return { move: { x, z }, sprint, actions: acts, aim: this.mouseAim && p === 0 ? this.aim[0] : null };
  }
}
