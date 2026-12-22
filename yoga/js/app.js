import * as THREE from '/yoga/vendor/three.module.min.js';
import { Stage } from './stage.js';
import { INSTRUCTORS, Rig, toQuats } from './rig.js';
import { ENVS } from './envs.js';
import { POSES, POSE_BY_ID, LEVELS } from './poses.js';
import { CATS, CAT_BY_ID, DURATIONS, buildClass, cueFor } from './classes.js';
import { YogaAudio } from './audio.js';
import { reply, plan as makePlan, findPose } from './coach.js';

const $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KEY = 'tennisbyte-yoga-v1', DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
// ---------- storage ----------
let mem = null;
const store = (() => {
  const def = () => ({ sessions: [], favPoses: [], favClasses: [], schedule: {}, profile: { level: 'Beginner', goal: '', days: 3, instructor: 'maya', env: 'studio' }, envs: [] });
  let d; try { d = JSON.parse(localStorage.getItem(KEY)) } catch (e) { } d = Object.assign(def(), d || {}); d.profile = Object.assign(def().profile, d.profile || {}); mem = d;
  return { get d() { return d }, save() { try { localStorage.setItem(KEY, JSON.stringify(d)) } catch (e) { } } };
})();
const D = () => store.d;
// ---------- stage ----------
const stage = new Stage($('#stage'));
if (!stage.ok) {
  document.body.classList.add('no3d');
  Object.assign(stage, { setPose() { }, setView() { }, setEnv() { }, setInstructor() { }, setOffset() { }, setLights() { }, frame() { } });
}
const audio = new YogaAudio(); let muted = false;
const startAudio = () => { audio.init(); audio.setEnv(ENVS[stage.envId || 'studio'].sound); window.removeEventListener('pointerdown', startAudio); window.removeEventListener('keydown', startAudio); };
window.addEventListener('pointerdown', startAudio); window.addEventListener('keydown', startAudio);
function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2600); }
// ---------- stats ----------
const dayKey = t => { const d = new Date(t); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
function stats() {
  const S = D().sessions, minutes = S.reduce((a, s) => a + s.min, 0), days = new Set(S.map(s => dayKey(s.t)));
  let streak = 0, d = new Date(); if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1); while (days.has(dayKey(d))) { streak++; d.setDate(d.getDate() - 1); }
  const week = [...Array(7)].map((_, i) => { const x = new Date(); x.setDate(x.getDate() - (6 - i)); return { label: DAYS[(x.getDay() + 6) % 7], min: S.filter(s => dayKey(s.t) === dayKey(x)).reduce((a, s) => a + s.min, 0) }; });
  const month = [...Array(4)].map((_, i) => { const end = Date.now() - (3 - i) * 7 * 864e5, start = end - 7 * 864e5; return { label: 'W' + (i + 1), min: S.filter(s => s.t > start && s.t <= end).reduce((a, s) => a + s.min, 0) }; });
  const counts = {}; S.forEach(s => (s.poses || []).forEach(p => counts[p] = (counts[p] || 0) + 1)); D().favPoses.forEach(p => counts[p] = (counts[p] || 0) + 3);
  const fav = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 6).map(x => x[0]);
  const level = minutes < 120 ? 'Beginner' : minutes < 600 ? 'Intermediate' : 'Advanced', weekMinutes = week.reduce((a, b) => a + b.min, 0);
  return { sessions: S.length, minutes, streak, week, month, fav, level, weekMinutes };
}
const BADGES = [['🌱', 'First practice', s => s.sessions >= 1], ['🔥', '3-day streak', s => s.streak >= 3], ['🏅', '7-day streak', s => s.streak >= 7], ['⏱️', '100 minutes', s => s.minutes >= 100], ['🏆', '500 minutes', s => s.minutes >= 500], ['🧘', '10 sessions', s => s.sessions >= 10], ['🌍', 'Explorer: 3 scenes', s => D().envs.length >= 3], ['⭐', '5 favourite poses', s => D().favPoses.length >= 5]];
// ---------- navigation ----------
const TABS = [['home', 'Yoga Home'], ['studio', '3D Studio'], ['library', 'Library'], ['classes', 'Classes'], ['coach', 'AI Coach'], ['posture', 'Live Posture'], ['meditation', 'Meditation'], ['progress', 'My Progress'], ['schedule', 'My Schedule']];
let tab = 'home', player = null, demoId = 'tadasana', dockTab = 'pose', selCat = 'beginner', selDur = 15, libLevel = 'all', libQ = '';
$('#nav').innerHTML = TABS.map(([k, n]) => `<button data-t="${k}">${n}</button>`).join('');
$('#nav').addEventListener('click', e => { const b = e.target.closest('button'); if (b) go(b.dataset.t); });
function go(t) { if (player && t !== 'play') exitClass(true); stopBreath(); stopCam(); tab = t; location.hash = t === 'play' ? location.hash : t; render(); }
window.addEventListener('hashchange', () => { const t = location.hash.slice(1); if (TABS.some(x => x[0] === t) && t !== tab) go(t); });
function render() {
  const app = $('#app'); app.className = (stage.ok ? '' : 'no3d ') + 'tab-' + tab; [...$('#nav').children].forEach(b => b.classList.toggle('on', b.dataset.t === tab));
  const panel = $('#panel'); panel.innerHTML = ''; panel.scrollTop = 0;
  ({ home: rHome, studio: rStudio, library: rLibrary, classes: rClasses, coach: rCoach, posture: rPosture, meditation: rMeditation, progress: rProgress, schedule: rSchedule, play: () => { } })[tab]();
  layoutStage();
}
function layoutStage() {
  const w = innerWidth, mobile = w <= 800, hide = tab === 'studio' || tab === 'play';
  if (tab === 'play') stage.setOffset(0, mobile ? -70 : 0); else if (tab === 'studio') stage.setOffset(0, mobile ? -Math.min(140, innerHeight * 0.2) : -50);
  else if (mobile) stage.setOffset(0, -Math.min(innerHeight * 0.25, 190)); else { const pw = Math.min(w <= 800 ? 0 : (['library', 'classes', 'progress', 'schedule'].includes(tab) ? 980 : 560), w - 28); stage.setOffset(['library', 'classes', 'progress', 'schedule'].includes(tab) ? w * 0.25 : pw / 2 + 10, 0); }
  stage.autoOrbit = tab === 'home' || tab === 'coach'; if (stage.autoOrbit) stage.view = 'auto';
}
addEventListener('resize', layoutStage);
// ---------- stage helpers ----------
function demo(id, o = {}) { const p = POSE_BY_ID[id]; if (!p) return; demoId = id; stage.mirrorFlag = !!o.mirror; stage.breathOverride = null; stage.setPose(p, { dur: o.dur || 2.6, mirror: !!o.mirror, instant: o.instant }); }
function setEnv(id) { stage.setEnv(id); D().profile.env = id; if (!D().envs.includes(id)) D().envs.push(id); store.save(); audio.setEnv(ENVS[id].sound); }
function setInstr(id) { stage.setInstructor(id); D().profile.instructor = id; store.save(); }
function thumb(id) { return thumbs[id] ? `<img src="${thumbs[id]}" alt="${esc(POSE_BY_ID[id].name)} pose">` : `<span>🧘</span>`; }
const lvTag = p => `<span class="lv ${p.level}">${LEVELS[p.level]}</span>`;
// ---------- HOME ----------
function rHome() {
  const s = stats(), hr = new Date().getHours(), greet = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
  const rec = hr < 11 ? 'morning' : hr >= 18 ? 'evening' : D().profile.level === 'Advanced' ? 'vinyasa' : D().profile.level === 'Intermediate' ? 'hatha' : 'beginner', rc = CAT_BY_ID[rec], rm = D().profile.level === 'Beginner' ? 10 : 20;
  $('#panel').innerHTML = `<div class="hero"><p class="mut">${greet} · ${new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p><h1>Your 3D Yoga Studio</h1><p>Practise with an animated 3D instructor, follow guided classes from 5 to 60 minutes, and unwind with breathing and meditation. Ideal recovery and mobility work for tennis players.</p>
  <div class="row" style="margin-top:12px"><button class="btn" data-a="rec">${rc.icon} Start ${rc.name} · ${rm} min</button><button class="btn alt" data-a="studio">Explore the 3D studio</button></div></div>
  <div class="tiles"><div class="tile"><b>${s.sessions}</b><span>sessions completed</span></div><div class="tile"><b>${s.minutes}</b><span>yoga minutes</span></div><div class="tile"><b>${s.streak}</b><span>day streak</span></div><div class="tile"><b>${s.level}</b><span>current level</span></div></div>
  <h3>Quick start</h3><div class="grid">${[['stress', 10], ['back', 15], ['flex', 20], ['meditation', 10]].map(([c, m]) => `<button class="card catcard" data-c="${c}" data-m="${m}"><span class="ic">${CAT_BY_ID[c].icon}</span><span><b>${CAT_BY_ID[c].name}</b><br><small>${m} min · ${CAT_BY_ID[c].level}</small></span></button>`).join('')}</div>
  <h3 style="margin-top:16px">Why yoga for tennis?</h3><p>Hip, shoulder and thoracic mobility improve your serve and groundstrokes; balance and core stability protect the knees and back; breathing practice sharpens focus between points. A short session on rest days speeds recovery.</p>
  <div class="warn">Yoga is gentle but not risk-free. Move within a comfortable range and stop if anything hurts. This studio isn't medical advice; check with a doctor if you're pregnant, injured or have a medical condition.</div>`;
  const P = $('#panel'); P.querySelector('[data-a=rec]').onclick = () => startClass(rec, rm); P.querySelector('[data-a=studio]').onclick = () => go('studio');
  P.querySelectorAll('[data-c]').forEach(b => b.onclick = () => startClass(b.dataset.c, +b.dataset.m));
  stage.view = 'auto'; demo('easypose'); stage.repeat = false;
}
// ---------- STUDIO ----------
function rStudio() {
  demo(demoId); stage.setView(stage.view === 'auto' ? 'three' : (stage.view === 'free' ? 'three' : stage.view));
  drawDock();
}
function drawDock() {
  const p = POSE_BY_ID[demoId], sub = [['pose', 'Pose & camera'], ['scene', 'Scene & instructor'], ['info', 'Pose guide']];
  let body = '';
  if (dockTab === 'pose') body = `<div class="dock-row"><label>Pose</label><select id="selPose">${['B', 'I', 'A', 'M', 'F'].map(l => `<optgroup label="${LEVELS[l]}">${POSES.filter(x => x.level === l).map(x => `<option value="${x.id}" ${x.id === demoId ? 'selected' : ''}>${x.name} — ${x.sk}</option>`).join('')}</optgroup>`).join('')}</select><button class="btn sm alt" data-d="prev">‹</button><button class="btn sm alt" data-d="next">›</button><button class="btn sm alt" data-d="fav">${D().favPoses.includes(demoId) ? '★' : '☆'} Favourite</button><button class="btn sm alt" data-d="mirror">⇋ Other side</button></div>
    <div class="dock-row"><label>Camera</label>${[['three', '3/4'], ['front', 'Front'], ['side', 'Side'], ['back', 'Back'], ['auto', 'Orbit']].map(([k, n]) => `<button class="chip ${stage.view === k ? 'on' : ''}" data-v="${k}">${n}</button>`).join('')}<label style="margin-left:8px">Speed</label>${[[1, '1×'], [0.5, '½×'], [0.25, '¼× slow-mo']].map(([k, n]) => `<button class="chip ${stage.speed === k ? 'on' : ''}" data-s="${k}">${n}</button>`).join('')}<button class="chip ${stage.repeat ? 'on' : ''}" data-d="repeat">↻ Repeat</button><button class="chip ${stage.paused ? 'on' : ''}" data-d="pause">${stage.paused ? '▶ Play' : '⏸ Pause'}</button></div>`;
  else if (dockTab === 'scene') body = `<div class="dock-row"><label>Scene</label>${Object.entries(ENVS).map(([k, e]) => `<button class="chip ${stage.envId === k ? 'on' : ''}" data-e="${k}">${e.icon} ${e.name}</button>`).join('')}</div><div class="dock-row"><label>Instructor</label>${INSTRUCTORS.map(i => `<button class="chip ${stage.instr.id === i.id ? 'on' : ''}" data-i="${i.id}">${i.name} · ${i.title}</button>`).join('')}</div><div class="dock-row vol"><label>Music</label><input type="range" min="0" max="1" step=".05" value="${audio.vol.music}" data-vol="music"><label>Nature</label><input type="range" min="0" max="1" step=".05" value="${audio.vol.nature}" data-vol="nature"></div>`;
  else body = `<div class="poseinfo"><h3>${esc(p.name)} <small class="mut">${esc(p.sk)}</small></h3><p>${lvTag(p)} ${esc(p.desc)} Recommended hold: <b>${p.dur}s</b>.</p><div><b>Instructions</b><ol>${p.inst.map(i => `<li>${esc(i)}</li>`).join('')}</ol></div><div><b>Benefits</b><ul>${p.benefits.map(i => `<li>${esc(i)}</li>`).join('')}</ul><b>Breathing</b><p style="margin:2px 0">${esc(p.breath)}</p></div><div><b>Safety</b><ul>${p.safety.map(i => `<li>${esc(i)}</li>`).join('')}</ul></div><div><b>Common mistakes</b><ul>${p.mistakes.map(i => `<li>${esc(i)}</li>`).join('')}</ul></div></div>`;
  $('#dock').innerHTML = `<div class="dock-row">${sub.map(([k, n]) => `<button class="chip ${dockTab === k ? 'on' : ''}" data-dt="${k}">${n}</button>`).join('')}<span style="flex:1"></span><button class="chip" data-d="class">▶ Start a class</button></div>${body}`;
  const dk = $('#dock'); dk.onchange = e => { if (e.target.id === 'selPose') { demo(e.target.value); drawDock(); } };
  dk.oninput = e => { if (e.target.dataset.vol) audio.setVol(e.target.dataset.vol, +e.target.value); };
  dk.onclick = e => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.dt) { dockTab = d.dt; drawDock(); layoutStage(); } else if (d.v) { stage.setView(d.v); stage.view = d.v; drawDock(); } else if (d.s) { stage.speed = +d.s; drawDock(); } else if (d.e) { setEnv(d.e); drawDock(); } else if (d.i) { setInstr(d.i); drawDock(); }
    else if (d.d === 'prev' || d.d === 'next') { const ids = POSES.map(x => x.id), i = ids.indexOf(demoId); demo(ids[(i + (d.d === 'next' ? 1 : -1) + ids.length) % ids.length]); drawDock(); }
    else if (d.d === 'fav') { const f = D().favPoses, i = f.indexOf(demoId); i >= 0 ? f.splice(i, 1) : f.push(demoId); store.save(); drawDock(); toast(i >= 0 ? 'Removed from favourites' : 'Added to favourites'); }
    else if (d.d === 'mirror') { demo(demoId, { mirror: !stage.mirror }); }
    else if (d.d === 'repeat') { stage.repeat = !stage.repeat; drawDock(); } else if (d.d === 'pause') { stage.paused = !stage.paused; drawDock(); } else if (d.d === 'class') go('classes'); };
}
// ---------- LIBRARY ----------
const thumbs = {};
function rLibrary() {
  const list = POSES.filter(p => (libLevel === 'all' || p.level === libLevel) && (!libQ || (p.name + ' ' + p.sk + ' ' + p.cat).toLowerCase().includes(libQ)));
  $('#panel').innerHTML = `<h2>Yoga Library</h2><p>${POSES.length} poses with 3D demonstrations, instructions, benefits, breathing and safety guidance.</p>
  <div class="row"><input id="libq" placeholder="Search poses (e.g. warrior, hips)" value="${esc(libQ)}" style="flex:1;min-width:180px;border-radius:999px;border:1px solid var(--line);padding:9px 15px;font:inherit"></div>
  <div class="chips">${[['all', 'All'], ['B', 'Beginner'], ['I', 'Intermediate'], ['A', 'Advanced'], ['M', 'Meditation'], ['F', 'Foundation']].map(([k, n]) => `<button class="chip ${libLevel === k ? 'on' : ''}" data-l="${k}">${n}</button>`).join('')}</div>
  <div class="grid">${list.map(p => `<button class="card" data-p="${p.id}"><div class="th" data-th="${p.id}">${thumb(p.id)}</div>${PHOTOS && PHOTOS[p.id] ? '<span class="ph-tag">📷 Real photo</span>' : ''}<h4>${esc(p.name)}</h4><small>${esc(p.sk)}</small><div>${lvTag(p)}<small>${p.cat} · ${p.dur}s</small></div></button>`).join('') || '<p>No poses match.</p>'}</div>`;
  const P = $('#panel'); P.querySelectorAll('[data-l]').forEach(b => b.onclick = () => { libLevel = b.dataset.l; rLibrary(); });
  P.querySelectorAll('[data-p]').forEach(b => b.onclick = () => openPose(b.dataset.p));
  $('#libq').oninput = e => { libQ = e.target.value.toLowerCase(); const pos = e.target.selectionStart; rLibrary(); const q = $('#libq'); q.focus(); q.setSelectionRange(pos, pos); };
  demo('tadasana'); stage.view = 'three';
}
let PHOTOS = null;
fetch('/yoga/data/photos.json').then(r => r.ok ? r.json() : {}).then(j => { PHOTOS = j; if (tab === 'library') rLibrary(); }).catch(() => { PHOTOS = {}; });
function photoHTML(id) {
  const L = (PHOTOS && PHOTOS[id]) || [];
  if (!L.length) return `<div class="ph-box"><h4>Real photos</h4><p class="ph-none">No openly licensed photo is available for this pose yet. Use the 3D demonstration.</p></div>`;
  return `<div class="ph-box"><h4>Real photos</h4><div class="ph-row">${L.map(x => `<figure><a href="${esc(x.page)}" target="_blank" rel="noopener"><img loading="lazy" src="${esc(x.thumb)}" alt="${esc(x.alt || '')}" width="${x.w}" height="${x.h}"></a><figcaption>${esc(x.artist)} · <a href="${esc(x.licenseUrl || x.page)}" target="_blank" rel="noopener">${esc(x.license)}</a> · <a href="${esc(x.page)}" target="_blank" rel="noopener">Wikimedia Commons</a> (resized)</figcaption></figure>`).join('')}</div></div>`;
}
function openPose(id) {
  const p = POSE_BY_ID[id], r = p.regress && POSE_BY_ID[p.regress]; demo(id);
  const m = $('#modal'); m.className = 'on'; m.innerHTML = `<div class="mbox glass"><button class="x" aria-label="Close">×</button><div class="row" style="align-items:flex-start;gap:16px"><div class="card" style="width:170px;flex:none"><div class="th">${thumb(id)}</div></div><div style="flex:1;min-width:220px"><h2>${esc(p.name)}</h2><p><i>${esc(p.sk)}</i></p><p>${lvTag(p)} ${esc(p.desc)}</p><p><b>Recommended duration:</b> ${p.dur} seconds</p><div class="row"><button class="btn" data-m="demo">▶ Demonstrate in 3D</button><button class="btn alt" data-m="fav">${D().favPoses.includes(id) ? '★ Favourited' : '☆ Favourite'}</button>${r ? `<button class="btn alt" data-m="easy">Easier: ${esc(r.name)}</button>` : ''}</div></div></div>
  ${photoHTML(id)}<div class="mgrid"><div><h4>Instructions</h4><ol>${p.inst.map(i => `<li>${esc(i)}</li>`).join('')}</ol></div><div><h4>Benefits</h4><ul>${p.benefits.map(i => `<li>${esc(i)}</li>`).join('')}</ul><h4>Breathing</h4><p>${esc(p.breath)}</p></div><div><h4>Safety precautions</h4><ul>${p.safety.map(i => `<li>${esc(i)}</li>`).join('')}</ul></div><div><h4>Common mistakes</h4><ul>${p.mistakes.map(i => `<li>${esc(i)}</li>`).join('')}</ul></div></div></div>`;
  const close = () => { m.className = ''; m.innerHTML = ''; }; m.querySelector('.x').onclick = close; m.onclick = e => { if (e.target === m) close(); };
  m.querySelector('[data-m=demo]').onclick = () => { close(); dockTab = 'pose'; demoId = id; go('studio'); };
  m.querySelector('[data-m=fav]').onclick = e => { const f = D().favPoses, i = f.indexOf(id); i >= 0 ? f.splice(i, 1) : f.push(id); store.save(); e.target.textContent = i >= 0 ? '☆ Favourite' : '★ Favourited'; };
  const eb = m.querySelector('[data-m=easy]'); if (eb) eb.onclick = () => openPose(p.regress);
}
// ---------- CLASSES ----------
function rClasses() {
  const c = CAT_BY_ID[selCat], steps = buildClass(selCat, selDur), fav = D().favClasses.includes(selCat);
  $('#panel').innerHTML = `<h2>Guided Classes</h2><p>Every class is built from your chosen style and length: warm-up, a sequence with timed holds and both sides, then final relaxation. The instructor speaks each cue and guides your breathing.</p>
  <div class="card" style="margin:10px 0"><div class="catcard"><span class="ic">${c.icon}</span><div style="flex:1"><h3 style="margin:0">${c.name}</h3><small>${c.level} · ${steps.filter(s => s.pose !== 'easypose' && s.pose !== 'savasana').length} poses · ${selDur} min</small></div><button class="chip ${fav ? 'on' : ''}" data-f>${fav ? '★' : '☆'} Favourite</button></div><p>${c.blurb}</p>
  <div class="chips">${DURATIONS.map(d => `<button class="chip ${selDur === d ? 'on' : ''}" data-d="${d}">${d} min</button>`).join('')}</div>
  <ul class="seq">${steps.map((s, i) => `<li><span>${i + 1}. ${esc(POSE_BY_ID[s.pose].name)}${s.side ? ' · ' + s.side : ''}</span><span>${Math.floor(s.dur / 60)}:${String(s.dur % 60).padStart(2, '0')}</span></li>`).join('')}</ul>
  <div class="row"><button class="btn" data-s>▶ Start class</button><button class="btn alt" data-sc>🗓 Add to schedule</button></div></div>
  <h3>Choose a style</h3><div class="grid">${CATS.map(k => `<button class="card catcard ${k.id === selCat ? 'sel' : ''}" data-c="${k.id}" style="${k.id === selCat ? 'outline:2px solid var(--leaf)' : ''}"><span class="ic">${k.icon}</span><span><b>${k.name}</b>${D().favClasses.includes(k.id) ? ' <span class="stars">★</span>' : ''}<br><small>${k.level}</small></span></button>`).join('')}</div>`;
  const P = $('#panel'); P.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { selCat = b.dataset.c; rClasses(); P.scrollTop = 0; });
  P.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { selDur = +b.dataset.d; rClasses(); });
  P.querySelector('[data-s]').onclick = () => startClass(selCat, selDur);
  P.querySelector('[data-f]').onclick = () => { const f = D().favClasses, i = f.indexOf(selCat); i >= 0 ? f.splice(i, 1) : f.push(selCat); store.save(); rClasses(); };
  P.querySelector('[data-sc]').onclick = () => { const d = DAYS[(new Date().getDay() + 6) % 7]; (D().schedule[d] = D().schedule[d] || []).push({ id: Date.now(), cat: selCat, min: selDur }); store.save(); toast(`Added to ${d} in My Schedule`); };
  demo('warrior2'); stage.view = 'three';
}
// ---------- CLASS PLAYER ----------
function startClass(catId, minutes) {
  audio.init(); audio.setEnv(ENVS[stage.envId].sound); const steps = buildClass(catId, minutes), total = steps.reduce((a, s) => a + s.dur, 0), c = CAT_BY_ID[catId];
  player = { cat: catId, name: c.name, minutes, steps, total, i: -1, t: 0, elapsed: 0, active: 0, paused: false, poses: new Set(), cued: {}, last: performance.now() };
  stage.repeat = false; stage.speed = 1; stage.paused = false; tab = 'play'; render(); drawHud(); audio.bell(); audio.speak(`Welcome to ${c.name}. Let's begin. Find a comfortable position and take a deep breath in.`, {});
  clearInterval(player.iv); player.iv = setInterval(tick, 100); stage.setView('three'); nextStep(0);
}
function nextStep(i) {
  const pl = player; if (!pl) return; if (i >= pl.steps.length) return finishClass(); if (i < 0) i = 0; pl.i = i; pl.t = 0; pl.cued = {}; const s = pl.steps[i], P = POSE_BY_ID[s.pose]; pl.poses.add(s.pose);
  stage.breathOverride = 0.5; stage.setPose(P, { dur: 3.4, mirror: !!s.mirror }); stage.speed = 1; stage.paused = false;
  pl.elapsed = pl.steps.slice(0, i).reduce((a, x) => a + x.dur, 0); drawHud(); audio.speak(i === 0 ? `${P.inst[0]}` : cueFor(s, i, pl.steps), { rate: 0.9 }); pl.cued.start = 1;
}
function breathFx(P, t) { const slow = P.breath, ins = slow ? 5 : 4, exh = slow ? 6 : 5, cyc = ins + exh, ph = t % cyc; const inh = ph < ins; const k = inh ? ph / ins : 1 - (ph - ins) / exh; return { inh, v: 0.5 - 0.5 * Math.cos(Math.PI * k) }; }
function tick() {
  const pl = player; if (!pl) return; const now = performance.now(), dt = Math.min(0.5, (now - pl.last) / 1000); pl.last = now; if (pl.paused) return;
  pl.t += dt; pl.active += dt; const s = pl.steps[pl.i], P = POSE_BY_ID[s.pose], left = s.dur - pl.t;
  const bf = breathFx(P, pl.t); stage.breathOverride = bf.v; const hb = $('.hud-breath'); if (hb) { hb.style.transform = `translateY(-50%) scale(${0.72 + bf.v * 0.5})`; hb.textContent = bf.inh ? 'Inhale' : 'Exhale'; }
  if (!pl.cued.mid && pl.t > s.dur / 2 && s.dur >= 30) { pl.cued.mid = 1; audio.speak(P.breath, { rate: 0.88 }); }
  if (!pl.cued.step2 && pl.t > 12 && s.dur >= 25 && P.inst[1]) { pl.cued.step2 = 1; audio.speak(P.inst[1], { rate: 0.9 }); }
  if (!pl.cued.ten && left <= 10 && s.dur >= 30) { pl.cued.ten = 1; audio.speak('Ten more seconds. Keep breathing.', {}); }
  if (!pl.cued.nxt && left <= 4 && pl.steps[pl.i + 1]) { pl.cued.nxt = 1; audio.speak(`Slowly release. Next, ${POSE_BY_ID[pl.steps[pl.i + 1].pose].name}.`, {}); }
  hudTime(left); if (left <= 0) { if (pl.i + 1 >= pl.steps.length) finishClass(); else nextStep(pl.i + 1); }
}
const mmss = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
function hudTime(left) { const pl = player; if (!pl) return; const tEl = $('#hudT'); if (!tEl) return; tEl.textContent = mmss(left); const done = pl.elapsed + pl.t; $('#hudP').style.width = Math.min(100, done / pl.total * 100) + '%'; $('#hudR').textContent = mmss(pl.total - done) + ' left'; }
function drawHud() {
  const pl = player; if (!pl) return; const s = pl.steps[pl.i] || pl.steps[0], P = POSE_BY_ID[s.pose], nx = pl.steps[pl.i + 1], np = nx && POSE_BY_ID[nx.pose];
  $('#hud').innerHTML = `<div class="hud-top"><div class="glass hud-card" style="min-width:min(380px,60vw)"><div class="sk">${esc(pl.name)} · ${pl.minutes} min · step ${pl.i + 1}/${pl.steps.length}</div><h2>${esc(P.name)}${s.side ? ' <small style="font-size:.9rem">· ' + s.side + ' side</small>' : ''}</h2><div class="sk">${esc(P.sk)}</div><div class="prog"><i id="hudP"></i></div><div class="sk" id="hudR" style="margin-top:4px"></div></div><div class="glass hud-card"><div class="timer" id="hudT">${mmss(s.dur)}</div><div class="next">${np ? 'Next: <b>' + esc(np.name) + (nx.side ? ' · ' + nx.side : '') + '</b>' : 'Final pose'}</div></div></div>
  <div class="hud-breath">Inhale</div>
  <div class="hud-bot glass"><div class="hud-cue">${esc(P.breath)}</div><div class="ctrls"><button class="btn alt sm" data-h="prev">⏮ Previous</button><button class="btn" data-h="pause">${pl.paused ? '▶ Resume' : '⏸ Pause'}</button><button class="btn alt sm" data-h="next">Next ⏭</button><button class="btn alt sm" data-h="restart">↺ Restart</button><button class="btn alt sm" data-h="exit">✕ Exit class</button></div>
  <div class="vol"><span>Camera</span>${[['three', '3/4'], ['front', 'Front'], ['side', 'Side'], ['back', 'Back']].map(([k, n]) => `<button class="chip" data-v="${k}">${n}</button>`).join('')}<span>Music</span><input type="range" min="0" max="1" step=".05" value="${audio.vol.music}" data-vol="music"><span>Nature</span><input type="range" min="0" max="1" step=".05" value="${audio.vol.nature}" data-vol="nature"><span>Voice</span><input type="range" min="0" max="1" step=".05" value="${audio.vol.voice}" data-vol="voice"><button class="chip ${audio.voiceOn ? 'on' : ''}" data-h="voice">🗣 ${audio.voiceOn ? 'On' : 'Off'}</button></div></div>`;
  hudTime(s.dur - pl.t);
  const H = $('#hud'); H.oninput = e => { if (e.target.dataset.vol) { audio.setVol(e.target.dataset.vol, +e.target.value); } };
  H.onclick = e => { const b = e.target.closest('button'); if (!b) return; const h = b.dataset.h; if (b.dataset.v) { stage.setView(b.dataset.v); return; }
    if (h === 'pause') { pl.paused = !pl.paused; stage.paused = pl.paused; pl.paused ? audio.stopVoice() : 0; b.textContent = pl.paused ? '▶ Resume' : '⏸ Pause'; pl.last = performance.now(); }
    else if (h === 'next') nextStep(pl.i + 1); else if (h === 'prev') nextStep(pl.t > 5 ? pl.i : pl.i - 1); else if (h === 'restart') { audio.stopVoice(); pl.i = -1; nextStep(0); }
    else if (h === 'voice') { audio.voiceOn = !audio.voiceOn; if (!audio.voiceOn) audio.stopVoice(); b.className = 'chip ' + (audio.voiceOn ? 'on' : ''); b.textContent = '🗣 ' + (audio.voiceOn ? 'On' : 'Off'); }
    else if (h === 'exit') exitClass(false); };
}
function record(pl, finished) { const min = Math.round(pl.active / 60 * 10) / 10; if (pl.active < 45) return null; const s = { t: Date.now(), cat: pl.cat, name: pl.name, min: Math.max(1, Math.round(pl.active / 60)), planned: pl.minutes, finished, poses: [...pl.poses] }; D().sessions.push(s); store.save(); return s; }
function endPlayer() { const pl = player; clearInterval(pl.iv); audio.stopVoice(); stage.breathOverride = null; stage.paused = false; player = null; return pl; }
function finishClass() { const pl = endPlayer(), s = record(pl, true), st = stats(); audio.bell(); audio.speak('Beautifully done. Namaste.', {}); tab = 'progress'; render(); stage.setPose(POSE_BY_ID.easypose, { dur: 2.5 });
  const m = $('#modal'); m.className = 'on'; m.innerHTML = `<div class="mbox glass" style="text-align:center"><h2>Class complete 🙏</h2><p>${esc(pl.name)} · ${s ? s.min : 0} minutes · ${pl.poses.size} poses</p><div class="tiles"><div class="tile"><b>${st.sessions}</b><span>sessions</span></div><div class="tile"><b>${st.minutes}</b><span>total minutes</span></div><div class="tile"><b>${st.streak}</b><span>day streak</span></div></div><p>${BADGES.filter(b => b[2](st)).length} of ${BADGES.length} badges earned.</p><button class="btn" id="mclose">Continue</button></div>`; $('#mclose').onclick = () => { m.className = ''; m.innerHTML = ''; }; }
function exitClass(silent) { const pl = endPlayer(); const s = record(pl, false); tab = silent ? tab : 'classes'; if (!silent) { render(); toast(s ? `Session saved (${s.min} min)` : 'Class ended'); } }
// ---------- COACH ----------
let chat = [{ b: 1, t: "Namaste! I'm your yoga guide. Ask me to explain a pose, recommend a class for your goal and time, or build a weekly plan." }];
function rCoach() {
  const pr = D().profile;
  $('#panel').innerHTML = `<h2>AI Yoga Coach</h2><p class="mut">A built-in guide that runs entirely in your browser: it never sends your messages anywhere. It is not a medical professional.</p>
  <div class="row"><div class="field"><label class="mut">Level</label><select id="pLevel">${['Beginner', 'Intermediate', 'Advanced'].map(l => `<option ${pr.level === l ? 'selected' : ''}>${l}</option>`).join('')}</select></div><div class="field"><label class="mut">Days / week</label><select id="pDays">${[2, 3, 4, 5, 6, 7].map(n => `<option ${pr.days === n ? 'selected' : ''}>${n}</option>`).join('')}</select></div></div>
  <div class="chat" id="chat"></div><div class="chips">${['Explain warrior II', 'I have 15 minutes and a stiff back', 'Make a 4 day plan for flexibility', 'Easier crow pose', 'Should I rest today?', 'Help me with stress'].map(q => `<button class="chip" data-q="${q}">${q}</button>`).join('')}</div>
  <form class="ask" id="ask"><input id="askIn" placeholder="Ask your coach…" autocomplete="off"><button class="btn">Send</button></form>`;
  const drawChat = () => { const c = $('#chat'); c.innerHTML = chat.map((m, i) => `<div class="msg ${m.b ? 'b' : 'u'}">${esc(m.t)}${(m.acts || []).map((a, k) => `<div style="margin-top:8px"><button class="btn sm" data-ac="${i}:${k}">${esc(a.label)}</button></div>`).join('')}</div>`).join(''); c.scrollTop = c.scrollHeight; };
  const send = t => { if (!t.trim()) return; chat.push({ t }); const r = reply(t, { profile: D().profile, weekMinutes: stats().weekMinutes }); chat.push({ b: 1, t: r.text, acts: r.acts }); drawChat(); const fp = findPose(t); if (fp) demo(fp.id); };
  drawChat(); const P = $('#panel');
  $('#ask').onsubmit = e => { e.preventDefault(); const i = $('#askIn'); send(i.value); i.value = ''; };
  P.querySelectorAll('[data-q]').forEach(b => b.onclick = () => send(b.dataset.q));
  $('#chat').onclick = e => { const b = e.target.closest('[data-ac]'); if (!b) return; const [i, k] = b.dataset.ac.split(':'), a = chat[+i].acts[+k]; runAction(a.run); };
  $('#pLevel').onchange = e => { D().profile.level = e.target.value; store.save(); }; $('#pDays').onchange = e => { D().profile.days = +e.target.value; store.save(); };
  demo('tadasana'); stage.view = 'auto';
}
function runAction(r) {
  if (r[0] === 'class') { selCat = r[1]; selDur = r[2]; go('classes'); } else if (r[0] === 'pose') { demoId = r[1]; dockTab = 'info'; go('studio'); } else if (r[0] === 'tab') go(r[1]);
  else if (r[0] === 'level') { D().profile.level = r[1]; store.save(); toast('Level set to ' + r[1]); } else if (r[0] === 'plan') { D().schedule = {}; for (const [d, v] of Object.entries(r[1])) D().schedule[d] = v.map((x, i) => ({ id: Date.now() + i, cat: x.cat, min: x.min })); store.save(); go('schedule'); toast('Plan saved to My Schedule'); }
}
// ---------- POSTURE (mirror mode) ----------
let camStream = null; function stopCam() { if (camStream) { camStream.getTracks().forEach(t => t.stop()); camStream = null; } clearInterval(holdIv); }
let holdIv = null;
function rPosture() {
  $('#panel').innerHTML = `<h2>Live Posture</h2><p><b>Mirror mode</b> is available now: turn on your camera to watch yourself next to the 3D instructor and time your holds. Pose detection with automatic alignment feedback is planned for the next phase.</p>
  <div class="warn"><b>Privacy:</b> the camera feed stays on your device. Nothing is recorded, uploaded or stored; it stops when you leave this tab. Feedback from any automated system would be approximate and is never a substitute for a qualified yoga instructor.</div>
  <div class="row"><button class="btn" id="camOn">📷 Turn on mirror camera</button><button class="btn alt" id="camOff" style="display:none">Stop camera</button></div>
  <video id="cam" playsinline muted style="display:none;width:100%;border-radius:16px;margin-top:10px;transform:scaleX(-1);background:#000;max-height:260px;object-fit:cover"></video>
  <div class="row" style="margin-top:10px"><select id="postureSel" style="border-radius:12px;border:1px solid var(--line);padding:8px;background:#fff;font:inherit">${POSES.map(p => `<option value="${p.id}" ${p.id === demoId ? 'selected' : ''}>${p.name}</option>`).join('')}</select><button class="btn alt sm" id="holdBtn">⏱ Start hold timer</button><b id="holdT" style="font-family:var(--serif);font-size:1.6rem;color:var(--leaf2)">0:00</b></div>
  <h3 style="margin-top:14px">Coming in the next phase</h3><ul class="mut" style="line-height:1.7"><li>Body landmark detection (on-device, e.g. MediaPipe)</li><li>Comparison with the reference pose and highlighted alignment tips</li><li>Automatic hold-time tracking</li></ul>`;
  $('#postureSel').onchange = e => demo(e.target.value);
  $('#camOn').onclick = async () => { try { camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false }); const v = $('#cam'); v.srcObject = camStream; v.style.display = 'block'; v.play(); $('#camOff').style.display = ''; $('#camOn').style.display = 'none'; } catch (e) { toast('Camera unavailable or permission denied'); } };
  $('#camOff').onclick = () => { stopCam(); $('#cam').style.display = 'none'; $('#camOff').style.display = 'none'; $('#camOn').style.display = ''; };
  $('#holdBtn').onclick = e => { if (holdIv) { clearInterval(holdIv); holdIv = null; e.target.textContent = '⏱ Start hold timer'; return; } let s = 0; $('#holdT').textContent = '0:00'; e.target.textContent = '■ Stop'; holdIv = setInterval(() => { s++; $('#holdT').textContent = mmss(s); }, 1000); };
  demo(demoId); stage.view = 'front'; stage.setView('front');
}
// ---------- MEDITATION / BREATHING ----------
const PATTERNS = { box: { n: 'Box breathing', p: [['Inhale', 4], ['Hold', 4], ['Exhale', 4], ['Hold', 4]], d: 'Equal 4-4-4-4 breaths for focus and calm.' }, deep: { n: 'Deep breathing', p: [['Inhale', 5], ['Exhale', 6]], d: 'Slow belly breaths to release tension.' }, relax: { n: 'Relaxation breathing (4-7-8)', p: [['Inhale', 4], ['Hold', 7], ['Exhale', 8]], d: 'A long exhale to prepare for sleep.' } };
let bsel = 'box', bdur = 3, breathIv = null;
function stopBreath() { if (breathIv) { clearInterval(breathIv); breathIv = null; } stage.breathOverride = null; audio.stopVoice(); }
function rMeditation() {
  const pt = PATTERNS[bsel];
  $('#panel').innerHTML = `<h2>Meditation & Breathing</h2><p>Follow the circle: it grows as you inhale, holds, and shrinks as you exhale. Your instructor breathes with you.</p>
  <div class="chips">${Object.entries(PATTERNS).map(([k, v]) => `<button class="chip ${bsel === k ? 'on' : ''}" data-b="${k}">${v.n}</button>`).join('')}</div><p class="mut">${pt.d}</p>
  <div class="chips">${[1, 3, 5, 10].map(m => `<button class="chip ${bdur === m ? 'on' : ''}" data-m="${m}">${m} min</button>`).join('')}</div>
  <div class="breath"><div class="bc" id="bc"><div><span id="bl">Ready</span><small id="bs">${bdur} min</small></div></div></div><div class="row" style="justify-content:center"><button class="btn" id="bgo">▶ Begin</button></div>
  <div class="warn">Stop if you feel light-headed. Avoid long breath holds if you are pregnant or have high blood pressure.</div>
  <h3 style="margin-top:14px">Guided meditation sessions</h3><div class="grid">${[5, 10, 20].map(m => `<button class="card catcard" data-med="${m}"><span class="ic">🧘</span><span><b>Meditation · ${m} min</b><br><small>Breath awareness, stillness and yoga nidra</small></span></button>`).join('')}</div>`;
  const P = $('#panel'); P.querySelectorAll('[data-b]').forEach(b => b.onclick = () => { bsel = b.dataset.b; stopBreath(); rMeditation(); }); P.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { bdur = +b.dataset.m; stopBreath(); rMeditation(); });
  P.querySelectorAll('[data-med]').forEach(b => b.onclick = () => startClass('meditation', +b.dataset.med));
  $('#bgo').onclick = () => { if (breathIv) { stopBreath(); rMeditation(); return; } audio.init(); $('#bgo').textContent = '■ Stop'; const cyc = pt.p.reduce((a, x) => a + x[1], 0), t0 = performance.now(), total = bdur * 60; let lastPh = ''; audio.speak('Sit comfortably and follow the circle.', {});
    breathIv = setInterval(() => { const t = (performance.now() - t0) / 1000; if (t >= total) { stopBreath(); audio.bell(); rMeditation(); toast('Breathing session complete'); const S = D().sessions; S.push({ t: Date.now(), cat: 'meditation', name: pt.n, min: Math.max(1, Math.round(bdur)), planned: bdur, finished: true, poses: ['breathing'] }); store.save(); return; }
      let x = t % cyc, ph = pt.p[0], acc = 0; for (const p of pt.p) { if (x < acc + p[1]) { ph = p; break; } acc += p[1]; } const f = (x - acc) / ph[1], idx = pt.p.indexOf(ph), prevV = idx === 0 ? (pt.p[pt.p.length - 1][0] === 'Hold' ? 1 : 0) : 0;
      let v; if (ph[0] === 'Inhale') v = 0.5 - 0.5 * Math.cos(Math.PI * f); else if (ph[0] === 'Exhale') v = 0.5 + 0.5 * Math.cos(Math.PI * f); else v = (pt.p[idx - 1] && pt.p[idx - 1][0] === 'Inhale') || (idx === 0 && false) ? 1 : 0; if (ph[0] === 'Hold' && idx > 0 && pt.p[idx - 1][0] === 'Exhale') v = 0;
      const bc = $('#bc'); if (!bc) { stopBreath(); return; } bc.style.transform = `scale(${0.62 + v * 0.5})`; $('#bl').textContent = ph[0]; $('#bs').textContent = Math.ceil(ph[1] - (x - acc)) + 's · ' + mmss(total - t) + ' left'; stage.breathOverride = v; if (ph[0] + idx !== lastPh) { lastPh = ph[0] + idx; audio.speak(ph[0], { rate: 0.8 }); } }, 50); };
  demo('breathing'); stage.view = 'three';
}
// ---------- PROGRESS ----------
function rProgress() {
  const s = stats(), max = a => Math.max(10, ...a.map(x => x.min)), bar = a => `<div class="bars">${a.map(x => `<div><span>${x.min || ''}</span><i style="height:${Math.max(3, x.min / max(a) * 92)}%"></i><span>${x.label}</span></div>`).join('')}</div>`;
  $('#panel').innerHTML = `<h2>My Progress</h2><div class="tiles"><div class="tile"><b>${s.sessions}</b><span>completed sessions</span></div><div class="tile"><b>${s.minutes}</b><span>total yoga minutes</span></div><div class="tile"><b>${s.streak}</b><span>day streak</span></div><div class="tile"><b>${s.level}</b><span>current level</span></div></div>
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))"><div class="card"><h3>This week · ${s.weekMinutes} min</h3>${bar(s.week)}</div><div class="card"><h3>Last 4 weeks</h3>${bar(s.month)}</div></div>
  <h3 style="margin-top:16px">Favourite poses</h3>${s.fav.length ? `<div class="grid">${s.fav.map(id => `<button class="card" data-p="${id}"><div class="th">${thumb(id)}</div><h4>${esc(POSE_BY_ID[id].name)}</h4></button>`).join('')}</div>` : '<p class="mut">Practise a class or star poses in the Library to see favourites here.</p>'}
  <h3 style="margin-top:16px">Achievements</h3><div class="badges">${BADGES.map(b => `<div class="badge ${b[2](s) ? '' : 'off'}"><b>${b[0]}</b>${b[1]}</div>`).join('')}</div>
  <h3 style="margin-top:16px">Recent sessions</h3>${[...D().sessions].reverse().slice(0, 8).map(x => `<div class="seq"><li><span>${esc(x.name)}${x.finished ? '' : ' (partial)'}</span><span>${x.min} min · ${new Date(x.t).toLocaleDateString()}</span></li></div>`).join('') || '<p class="mut">No sessions yet — start a class!</p>'}
  <p class="mut">Progress is stored privately in this browser on this device. <button class="chip" id="reset">Reset my data</button></p>`;
  $('#panel').querySelectorAll('[data-p]').forEach(b => b.onclick = () => openPose(b.dataset.p));
  $('#reset').onclick = () => { if (confirm('Delete all yoga progress stored in this browser?')) { Object.assign(D(), { sessions: [], favPoses: [], favClasses: [], schedule: {}, envs: [] }); store.save(); rProgress(); } };
  demo('urdhvahastasana'); stage.view = 'three';
}
// ---------- SCHEDULE ----------
function rSchedule() {
  const today = DAYS[(new Date().getDay() + 6) % 7], mon = new Date(); mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7)); mon.setHours(0, 0, 0, 0);
  const doneOn = (d, cat) => { const x = new Date(mon); x.setDate(mon.getDate() + DAYS.indexOf(d)); return D().sessions.some(s => dayKey(s.t) === dayKey(x) && s.cat === cat); };
  $('#panel').innerHTML = `<h2>My Schedule</h2><p>Plan your week. Items tick off automatically when you complete a matching class. Ask the AI Coach to generate a plan for you.</p>
  <div class="week">${DAYS.map(d => `<div class="day" style="${d === today ? 'outline:2px solid var(--leaf)' : ''}"><h5>${d}${d === today ? ' · today' : ''}</h5>${(D().schedule[d] || []).map(it => `<div class="it">${doneOn(d, it.cat) ? '✅ ' : ''}${CAT_BY_ID[it.cat].icon} ${CAT_BY_ID[it.cat].name}<br>${it.min} min<br><button data-st="${it.cat}:${it.min}">▶ Start</button> <button data-rm="${d}:${it.id}">Remove</button></div>`).join('')}<select data-add="${d}"><option value="">+ Add class</option>${CATS.map(c => `<option value="${c.id}">${c.name}</option>`).join('')}</select></div>`).join('')}</div>
  <div class="row" style="margin-top:12px"><span class="mut">New items use</span><select id="schDur" style="border-radius:10px;border:1px solid var(--line);padding:6px;background:#fff">${DURATIONS.map(d => `<option ${d === 15 ? 'selected' : ''}>${d}</option>`).join('')}</select><span class="mut">minutes</span><button class="btn alt sm" id="aiPlan">✨ Generate plan for my level</button></div>`;
  const P = $('#panel'); P.querySelectorAll('[data-add]').forEach(s => s.onchange = () => { if (!s.value) return; (D().schedule[s.dataset.add] = D().schedule[s.dataset.add] || []).push({ id: Date.now(), cat: s.value, min: +$('#schDur').value }); store.save(); rSchedule(); });
  P.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { const [d, id] = b.dataset.rm.split(':'); D().schedule[d] = D().schedule[d].filter(x => String(x.id) !== id); store.save(); rSchedule(); });
  P.querySelectorAll('[data-st]').forEach(b => b.onclick = () => { const [c, m] = b.dataset.st.split(':'); startClass(c, +m); });
  $('#aiPlan').onclick = () => runAction(['plan', makePlan(D().profile.goal || 'stress and flexibility', D().profile.level, D().profile.days)]);
  demo('vrksasana'); stage.view = 'three';
}
// ---------- header ----------
$('#btnSound').onclick = () => { muted = !muted; audio.init(); audio.setMuted(muted); $('#btnSound').textContent = muted ? '🔇' : '🔊'; };
$('#btnFull').onclick = () => { const a = $('#app'); try { if (document.fullscreenElement) document.exitFullscreen(); else (a.requestFullscreen || a.webkitRequestFullscreen).call(a); } catch (e) { toast('Full screen is not supported here'); } };
addEventListener('keydown', e => { if (!player || e.target.tagName === 'INPUT') return; if (e.code === 'Space') { e.preventDefault(); $('[data-h=pause]') && $('[data-h=pause]').click(); } else if (e.code === 'ArrowRight') nextStep(player.i + 1); else if (e.code === 'ArrowLeft') nextStep(player.i - 1); else if (e.code === 'Escape') exitClass(false); });
// ---------- thumbnails ----------
function makeThumbs() {
  let r; try { r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true }); } catch (e) { return; }
  const S = 240; r.setSize(S, S); r.setClearColor(0x000000, 0); r.outputColorSpace = THREE.SRGBColorSpace; const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xffffff, 0xb0a890, 1.5)); const dl = new THREE.DirectionalLight(0xffffff, 2.2); dl.position.set(2, 4, 3); sc.add(dl);
  const gnd = new THREE.Mesh(new THREE.CircleGeometry(1.3, 32), new THREE.MeshBasicMaterial({ color: 0xc9d4b8 })); gnd.rotation.x = -Math.PI / 2; gnd.position.y = -0.002; sc.add(gnd);
  const rig = new Rig(INSTRUCTORS[0]); sc.add(rig.root); const cam = new THREE.PerspectiveCamera(32, 1, 0.1, 30); let i = 0;
  const step = () => { if (i >= POSES.length) { r.dispose(); return; } const p = POSES[i++]; rig.apply(toQuats(p.pose)); rig.setEyes(1); const b = rig.bounds, size = Math.max(rig.top, b.w, b.d), dist = Math.max(2.6, size * 2.5), yaw = (p.matRot === 90 ? 10 : 38) * Math.PI / 180; cam.position.set(Math.sin(yaw) * dist, rig.top * 0.55 + 0.3, Math.cos(yaw) * dist); cam.lookAt(0, rig.top * 0.45, 0); gnd.scale.setScalar(Math.max(0.8, size * 0.6)); r.render(sc, cam); thumbs[p.id] = r.domElement.toDataURL('image/png');
    document.querySelectorAll(`[data-th="${p.id}"]`).forEach(el => el.innerHTML = thumb(p.id)); document.querySelectorAll(`[data-p="${p.id}"] .th`).forEach(el => el.innerHTML = thumb(p.id)); setTimeout(step, 20); };
  setTimeout(step, 600);
}
// ---------- boot ----------
const pr = D().profile; if (stage.ok) { stage.setInstructor(pr.instructor); stage.setEnv(pr.env); }
if (!D().envs.includes(pr.env)) D().envs.push(pr.env);
const startTab = location.hash.slice(1); tab = TABS.some(x => x[0] === startTab) ? startTab : 'home'; render(); if (stage.ok) makeThumbs();
window.__yoga = { stage, go, startClass, demo, store, audio, get player() { return player; }, nextStep, tick, stats };
