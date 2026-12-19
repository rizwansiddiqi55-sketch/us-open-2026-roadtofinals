import { Preview } from './preview.js';
import { LEVELS } from './ai.js';
import { Tournament, TIERS, CALENDAR, POOL, pointsFor, rankings, load, save, newCareer, defaultProfile } from './career.js';
const R = window.React, h = R.createElement, { useState, useEffect, useRef, useCallback } = R;
const hex = n => '#' + n.toString(16).padStart(6, '0');
const SKINS = [0xf1c9a5, 0xe0ac86, 0xc68a5f, 0x8d5a3b, 0x5e3a26], HAIRS = [0x15110e, 0x3a2a1c, 0x7a5230, 0xc9a25a, 0xb5532a, 0xd8d8d8];
const OUTFIT = [0xf2f2f2, 0x1c2f5a, 0xd23b2e, 0xf0b429, 0x2e86de, 0x3fae6a, 0x111111, 0xff7ac8, 0x8f4fd9, 0xff8a3c];
const RACKETS = [0xd23b2e, 0x2e86de, 0x111111, 0xf0b429, 0x3fae6a, 0xff7ac8, 0xeeeeee, 0xff8a3c];
const ATTR_LABEL = { power: 'Power', accuracy: 'Accuracy', speed: 'Speed', spin: 'Spin', stamina: 'Stamina' };
const SURF = { hard: 'Hard court', clay: 'Clay', grass: 'Grass' };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function Btn({ onClick, children, kind = '', disabled, small }) { return h('button', { className: 'ut-btn ' + kind + (small ? ' sm' : ''), onClick, disabled }, children) }
function Panel({ title, children, onBack, wide }) { return h('div', { className: 'ut-screen' }, h('div', { className: 'ut-panel' + (wide ? ' wide' : '') }, h('div', { className: 'ut-ph' }, onBack && h('button', { className: 'ut-back', onClick: onBack, 'aria-label': 'Back' }, '‹ Back'), h('h2', null, title)), children)) }
function Swatches({ list, value, onPick, label }) { return h('div', { className: 'ut-sw' }, h('span', null, label), list.map(c => h('button', { key: c, className: c === value ? 'on' : '', style: { background: hex(c) }, onClick: () => onPick(c), 'aria-label': label + ' ' + hex(c) }))) }
function Seg({ options, value, onChange, label }) { return h('div', { className: 'ut-seg' }, label && h('span', null, label), options.map(([v, t]) => h('button', { key: v, className: v === value ? 'on' : '', onClick: () => onChange(v) }, t))) }

// ---------------- player customisation ----------------
function PlayerEditor({ profile, setProfile }) {
  const cv = useRef(null), pv = useRef(null);
  useEffect(() => { pv.current = new Preview(cv.current); return () => pv.current.dispose(); }, []);
  useEffect(() => { pv.current && pv.current.setLook({ ...profile.look, female: profile.female }); }, [profile]);
  const set = (k, v) => setProfile({ ...profile, look: { ...profile.look, [k]: v } });
  const used = Object.values(profile.attrs).reduce((a, b) => a + b, 0), budget = 32, left = budget - used;
  const attr = (k, d) => { const v = clamp(profile.attrs[k] + d, 1, 10); if (d > 0 && left <= 0) return; setProfile({ ...profile, attrs: { ...profile.attrs, [k]: v } }); };
  return h('div', { className: 'ut-edit' },
    h('div', { className: 'ut-prev' }, h('canvas', { ref: cv })),
    h('div', { className: 'ut-form' },
      h('label', { className: 'ut-name' }, 'Name', h('input', { value: profile.name, maxLength: 14, onChange: e => setProfile({ ...profile, name: e.target.value || 'You' }) })),
      h(Seg, { label: 'Player', value: profile.female ? 'f' : 'm', onChange: v => setProfile({ ...profile, female: v === 'f' }), options: [['m', 'Male'], ['f', 'Female']] }),
      h(Swatches, { label: 'Skin', list: SKINS, value: profile.look.skin, onPick: c => set('skin', c) }),
      h(Swatches, { label: 'Hair', list: HAIRS, value: profile.look.hair, onPick: c => set('hair', c) }),
      h(Seg, { label: 'Style', value: profile.look.hairStyle, onChange: v => set('hairStyle', v), options: [[0, 'Short'], [1, 'Headband'], [2, 'Ponytail']] }),
      h(Swatches, { label: 'Shirt', list: OUTFIT, value: profile.look.shirt, onPick: c => set('shirt', c) }),
      h(Swatches, { label: profile.female ? 'Skirt' : 'Shorts', list: OUTFIT, value: profile.look.shorts, onPick: c => set('shorts', c) }),
      h(Swatches, { label: 'Racket', list: RACKETS, value: profile.look.racket, onPick: c => set('racket', c) }),
      h('div', { className: 'ut-attrs' }, h('div', { className: 'ut-ah' }, 'Attributes ', h('b', null, left + ' points left')),
        Object.keys(ATTR_LABEL).map(k => h('div', { className: 'ut-ar', key: k }, h('span', null, ATTR_LABEL[k]), h('button', { onClick: () => attr(k, -1), 'aria-label': 'less ' + k }, '−'), h('i', null, h('u', { style: { width: profile.attrs[k] * 10 + '%' } })), h('button', { onClick: () => attr(k, 1), 'aria-label': 'more ' + k }, '+'), h('em', null, profile.attrs[k]))))));
}

// ---------------- main menu ----------------
function Menu({ go, records, career }) {
  return h('div', { className: 'ut-screen menu' }, h('div', { className: 'ut-hero' },
    h('div', { className: 'ut-logo' }, h('a', { className: 'ut-site', href: '/home' }, '‹ TennisByte.com'), h('small', null, 'TENNISBYTE'), h('h1', null, 'ULTIMATE', h('br'), 'TENNIS'), h('p', null, 'Realistic 3D tennis in your browser')),
    h('div', { className: 'ut-menu' },
      h(Btn, { kind: 'primary', onClick: () => go('quick') }, 'Quick Match'),
      h(Btn, { onClick: () => go('career') }, career ? 'Career · Continue' : 'Career Mode'),
      h(Btn, { onClick: () => go('tournament') }, 'Tournament'),
      h(Btn, { onClick: () => go('practice') }, 'Practice'),
      h(Btn, { onClick: () => go('local') }, 'Local Multiplayer'),
      h(Btn, { onClick: () => go('rankings') }, 'Rankings'),
      h('div', { className: 'two' }, h(Btn, { onClick: () => go('settings'), small: true }, 'Settings'), h(Btn, { onClick: () => go('controls'), small: true }, 'Controls')),
      h('div', { className: 'ut-soon' }, h('span', null, 'Doubles'), h('span', null, 'Online play'), h('em', null, 'Coming soon · needs a game server')),
      h('div', { className: 'ut-rec' }, `Played ${records.played} · Won ${records.won} · Aces ${records.aces} · Titles ${records.titles}`))));
}

// ---------------- match setup (shared by quick/tournament/career/practice/local) ----------------
function MatchSetup({ title, mode, state, setState, onStart, onBack, fixed = {}, children, startLabel = 'Start match' }) {
  const { profile, settings } = state, s = { ...settings, ...fixed };
  const setS = (k, v) => setState({ ...state, settings: { ...settings, [k]: v } });
  const setProfile = p => setState({ ...state, profile: p });
  return h(Panel, { title, onBack, wide: true },
    h(PlayerEditor, { profile, setProfile }),
    h('div', { className: 'ut-opts' },
      children,
      !fixed.surface && h(Seg, { label: 'Surface', value: s.surface, onChange: v => setS('surface', v), options: [['hard', 'Hard'], ['clay', 'Clay'], ['grass', 'Grass']] }),
      !fixed.time && h(Seg, { label: 'Time', value: s.time, onChange: v => setS('time', v), options: [['day', 'Day'], ['dusk', 'Dusk'], ['night', 'Night']] }),
      h(Seg, { label: 'Weather', value: s.weather, onChange: v => setS('weather', v), options: [['clear', 'Clear'], ['cloudy', 'Cloudy'], ['windy', 'Windy'], ['rain', 'Rain']] }),
      h(Seg, { label: 'Stadium', value: s.stadium, onChange: v => setS('stadium', v), options: [['grand', 'Grand Slam'], ['classic', 'Classic Club'], ['arena', 'Night Arena']] }),
      mode !== 'practice' && !fixed.level && h(Seg, { label: 'Opponent', value: s.level, onChange: v => setS('level', v), options: LEVELS.map((l, i) => [i, l.name]) }),
      mode !== 'practice' && !fixed.bestOf && h(Seg, { label: 'Match', value: s.bestOf, onChange: v => setS('bestOf', v), options: [[1, '1 set'], [3, 'Best of 3'], [5, 'Best of 5']] }),
      mode !== 'practice' && h(Seg, { label: 'Set length', value: s.short ? 1 : 0, onChange: v => setS('short', !!v), options: [[1, 'Short (4 games)'], [0, 'Full (6 games)']] }),
      h(Btn, { kind: 'primary', onClick: onStart }, startLabel)));
}

// ---------------- HUD ----------------
function Scoreboard({ hud }) {
  if (!hud.names) return null; const pts = hud.points, sv = hud.server;
  const setsCols = hud.sets.map((s, i) => h('td', { key: i, className: 'set' }, s[0] > s[1] ? h('b', null, s[0]) : s[0]));
  const row = (i) => h('tr', { key: i, className: sv === i ? 'sv' : '' },
    h('td', { className: 'nm' }, hud.names[i], sv === i && h('i', { className: 'ball', title: 'serving' })),
    hud.sets.map((s, k) => h('td', { key: k, className: 'set' }, s[i] > s[1 - i] ? h('b', null, s[i]) : s[i])), h('td', { className: 'g' }, hud.games[i]), h('td', { className: 'p' }, pts[i]));
  return h('div', { className: 'ut-score' }, h('table', null, h('tbody', null, row(0), row(1))), hud.tiebreak && h('div', { className: 'tb' }, 'TIE-BREAK'), !hud.practice && hud.serveNum === 2 && h('div', { className: 'tb' }, '2nd serve'));
}
function Meter({ m }) {
  if (!m || !m.on) return null; const p = clamp((m.t || 0) / (m.tc + 0.25), 0, 1), ideal = (m.tc - 0.1) / (m.tc + 0.25);
  return h('div', { className: 'ut-meter' }, h('span', null, m.t < (m.tr || 0.2) ? 'Press to hit…' : 'Press now!'), h('div', { className: 'bar' }, h('u', { style: { left: (ideal * 100 - 6) + '%', width: '12%' } }), h('i', { style: { left: p * 100 + '%' } })));
}
function Game({ api, cfg, onExit, onOver, settings, setSettings }) {
  const [hud, setHud] = useState({}), [banner, setBanner] = useState(null), [meter, setMeter] = useState(null), [paused, setPaused] = useState(false), [prompt, setPrompt] = useState(null), [kmh, setKmh] = useState(null);
  const eng = api.eng, bt = useRef(0);
  useEffect(() => {
    api.audio.init(); api.world.applyQuality(settings.quality, settings.shadows); api.audio.voiceOn = settings.voice; api.audio.setMaster(settings.master); api.audio.setCrowd(settings.crowd);
    eng.camMode = settings.camera; eng.cb = {
      hud: setHud, meter: m => setMeter(m), prompt: p => setPrompt(p),
      banner: (t, s) => { setBanner({ t, s }); clearTimeout(bt.current); bt.current = setTimeout(() => setBanner(null), 1500) },
      point: p => { const i = p.info, name = eng.pl[p.winner].name; const t = i.ace ? 'ACE!' : i.df ? 'DOUBLE FAULT' : i.out ? 'OUT!' : i.reason === 'Net' ? 'NET' : i.winner ? 'WINNER' : 'POINT'; setBanner({ t, s: eng.practice ? `Rally: ${i.rally}` : name + ' · ' + (p.call || ''), win: p.winner === 0 }); clearTimeout(bt.current); bt.current = setTimeout(() => setBanner(null), 1700); setPrompt(null) },
      hit: e => { if (e.kind === 'serve' || e.kmh > 105) setKmh(Math.round(e.kmh)) },
      over: r => onOver(r), call: t => api.audio.speak && api.audio.speak(t),
    };
    api.input.enabled = true; const touch = settings.touch === 'on' || (settings.touch === 'auto' && ('ontouchstart' in window || navigator.maxTouchPoints > 0));
    if (touch) api.input.mountTouch(document.getElementById('ut-root')); api.input.p2 = !!cfg.twoPlayer;
    eng.start(cfg); eng.camMode = settings.camera; api.world.setStadium(settings.stadium);
    const key = e => { if (e.code === 'Escape' || e.code === 'KeyP') { eng.paused = !eng.paused; setPaused(eng.paused); } if (e.code === 'KeyC') { const m = ['broadcast', 'low', 'side', 'top']; eng.camMode = m[(m.indexOf(eng.camMode) + 1) % 4]; setBanner({ t: 'Camera: ' + eng.camMode, s: '' }); clearTimeout(bt.current); bt.current = setTimeout(() => setBanner(null), 900) } };
    addEventListener('keydown', key); return () => { removeEventListener('keydown', key); eng.cb = {}; api.input.unmountTouch(); eng.stop(); };
  }, []);
  const m = hud.names ? hud : {};
  return h('div', { className: 'ut-hud' },
    h(Scoreboard, { hud: m }),
    h('div', { className: 'ut-top' }, h('button', { className: 'ut-icon', onClick: () => { eng.paused = true; setPaused(true) }, 'aria-label': 'Pause' }, 'II'), h('button', { className: 'ut-icon', onClick: () => { const ms = ['broadcast', 'low', 'side', 'top']; eng.camMode = ms[(ms.indexOf(eng.camMode) + 1) % 4] }, 'aria-label': 'Camera' }, '🎥')),
    kmh != null && h('div', { className: 'ut-speed' }, kmh, h('small', null, ' km/h')),
    m.rally > 3 && h('div', { className: 'ut-rally' }, 'Rally ', m.rally),
    h('div', { className: 'ut-stam' }, h('span', null, 'STAMINA'), h('i', null, h('u', { style: { width: Math.round((m.stamina ?? 1) * 100) + '%' } }))),
    h(Meter, { m: meter }),
    prompt && !meter?.on && h('div', { className: 'ut-prompt' }, 'Press SPACE / DRIVE to serve'),
    banner && h('div', { className: 'ut-banner' + (banner.win ? ' win' : '') }, h('b', null, banner.t), banner.s && h('span', null, banner.s)),
    paused && h('div', { className: 'ut-pause' }, h('div', null, h('h2', null, 'Paused'),
      h(Btn, { kind: 'primary', onClick: () => { eng.paused = false; setPaused(false) } }, 'Resume'),
      h(Seg, { label: 'Camera', value: eng.camMode, onChange: v => { eng.camMode = v; setSettings({ ...settings, camera: v }) }, options: [['broadcast', 'Broadcast'], ['low', 'Low'], ['side', 'Side'], ['top', 'Top']] }),
      h(Btn, { onClick: () => onExit() }, 'Quit to menu'), h('a', { className: 'ut-site', href: '/home' }, '‹ Back to TennisByte.com'))));
}

// ---------------- results ----------------
function Results({ res, onNext, onMenu, nextLabel, again }) {
  const s = res.stats, pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '—', win = res.winner === 0;
  const rows = [['Aces', s[0].aces, s[1].aces], ['Double faults', s[0].doubleFaults, s[1].doubleFaults], ['Winners', s[0].winners, s[1].winners], ['Unforced errors', s[0].errors, s[1].errors], ['1st serve in', pct(s[0].firstIn, s[0].firstTot), pct(s[1].firstIn, s[1].firstTot)], ['Points won', s[0].points, s[1].points], ['Breaks', s[0].breaks, s[1].breaks], ['Fastest serve', s[0].maxServe ? s[0].maxServe + ' km/h' : '—', s[1].maxServe ? s[1].maxServe + ' km/h' : '—'], ['Distance run', res.dist[0] + ' m', res.dist[1] + ' m']];
  return h(Panel, { title: win ? 'Victory!' : 'Match over' },
    h('div', { className: 'ut-final' }, h('div', { className: 'who' }, win ? '🏆' : '🎾', ' ', res.names[res.winner] + (res.names[res.winner] === 'You' ? ' win' : ' wins')), h('table', { className: 'sc' }, h('tbody', null, [0, 1].map(i => h('tr', { key: i }, h('td', null, res.names[i]), res.sets.map((st, k) => h('td', { key: k, className: st[i] > st[1 - i] ? 'w' : '' }, st[i])))))), h('p', { className: 'lg' }, 'Longest rally: ', res.longest, ' shots')),
    h('table', { className: 'ut-stats' }, h('tbody', null, rows.map(r => h('tr', { key: r[0] }, h('td', null, r[1]), h('th', null, r[0]), h('td', null, r[2]))))),
    h('div', { className: 'ut-row' }, onNext && h(Btn, { kind: 'primary', onClick: onNext }, nextLabel), again && h(Btn, { onClick: again }, 'Rematch'), h(Btn, { onClick: onMenu }, 'Main menu'), h('a', { className: 'ut-site', href: '/home' }, 'TennisByte.com')));
}

// ---------------- tournament / career bracket ----------------
function Bracket({ t, you }) {
  return h('div', { className: 'ut-bracket' }, t.rounds.map((r, ri) => h('div', { className: 'rd', key: ri }, h('h4', null, t.roundNames[ri] || 'Final'),
    r.map((m, mi) => h('div', { className: 'mt' + (m.a === you || m.b === you ? ' me' : ''), key: mi }, [m.a, m.b].map(n => h('div', { key: n, className: 'pl' + (m.winner === n ? ' w' : m.winner ? ' l' : '') }, n)), m.score && h('small', null, m.score))))));
}
function TournamentScreen({ state, t, onPlay, onDone, title, onBack, extra }) {
  const you = state.profile.name, opp = t.opponent();
  return h(Panel, { title, onBack, wide: true }, h('p', { className: 'ut-sub' }, `${SURF[t.surface]} · ${t.size}-player draw`), extra, h(Bracket, { t, you }),
    t.lastFinished ? h('div', { className: 'ut-row' }, h('div', { className: 'ut-champ' }, t.champion === you ? '🏆 You won the title!' : `Champion: ${t.champion}`), h(Btn, { kind: 'primary', onClick: onDone }, 'Continue'))
      : h('div', { className: 'ut-row' }, h('div', { className: 'ut-next' }, `${t.roundName}: ${you} vs ${opp}`, h('small', null, ' · ' + LEVELS[t.level()].name)), h(Btn, { kind: 'primary', onClick: onPlay }, 'Play match')));
}
function Rankings({ state, onBack }) {
  const pts = state.career ? state.career.points : 0, list = rankings(state.profile.name, pts, state.profile.female).slice(0, 25), you = list.find(p => p.you);
  return h(Panel, { title: 'World rankings', onBack }, h('table', { className: 'ut-rank' }, h('tbody', null, list.map(p => h('tr', { key: p.name, className: p.you ? 'you' : '' }, h('td', null, p.rank), h('td', null, p.name), h('td', null, p.pts)))), !you && h('tr', { className: 'you' }, h('td', null, '—'), h('td', null, state.profile.name), h('td', null, pts))), h('p', { className: 'ut-sub' }, 'Earn points in Career Mode to climb the rankings.'));
}
function Settings({ state, setState, onBack }) {
  const s = state.settings, set = (k, v) => setState({ ...state, settings: { ...s, [k]: v } });
  return h(Panel, { title: 'Settings', onBack }, h('div', { className: 'ut-opts one' },
    h('label', { className: 'rng' }, 'Master volume', h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: s.master, onChange: e => set('master', +e.target.value) })),
    h('label', { className: 'rng' }, 'Crowd', h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: s.crowd, onChange: e => set('crowd', +e.target.value) })),
    h(Seg, { label: 'Umpire voice', value: s.voice ? 1 : 0, onChange: v => set('voice', !!v), options: [[1, 'On'], [0, 'Off']] }),
    h(Seg, { label: 'Graphics', value: s.quality, onChange: v => set('quality', v), options: [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']] }),
    h(Seg, { label: 'Shadows', value: s.shadows ? 1 : 0, onChange: v => set('shadows', !!v), options: [[1, 'On'], [0, 'Off']] }),
    h(Seg, { label: 'Camera', value: s.camera, onChange: v => set('camera', v), options: [['broadcast', 'Broadcast'], ['low', 'Low'], ['side', 'Side'], ['top', 'Top']] }),
    h(Seg, { label: 'Touch controls', value: s.touch, onChange: v => set('touch', v), options: [['auto', 'Auto'], ['on', 'On'], ['off', 'Off']] }),
    h('p', { className: 'ut-sub' }, 'Graphics changes apply to the next match.')));
}
function Controls({ onBack }) {
  const row = (a, b, c) => h('tr', null, h('th', null, a), h('td', null, b), h('td', null, c));
  return h(Panel, { title: 'Controls', onBack, wide: true }, h('table', { className: 'ut-ctl' }, h('tbody', null,
    h('tr', { className: 'hd' }, h('th', null, 'Action'), h('td', null, 'Keyboard / mouse'), h('td', null, 'Gamepad · Touch')),
    row('Move', 'W A S D', 'Left stick · on-screen stick'), row('Sprint', 'Shift', 'RT / RB · RUN button'),
    row('Serve (toss, then hit)', 'Space (press twice, 2nd press on the glowing mark)', 'A · DRIVE (twice)'),
    row('Topspin drive', 'Space / J / left click', 'A · DRIVE'), row('Slice', 'K / right click', 'B · SLICE'), row('Lob', 'L / middle click', 'X · LOB'), row('Drop shot', 'U / Shift+click', 'Y · DROP'), row('Power (flat) shot', 'I / mouse wheel', 'RB · POWER'),
    row('Aim', 'Hold A/D (side) and W/S (depth) as you hit, or point the mouse', 'Stick direction while hitting'),
    row('Volley / smash', 'Automatic: near the net or on high balls', 'Automatic'), row('Camera', 'C', 'Camera button'), row('Pause', 'Esc / P', 'II button'),
    row('Player 2 (local)', 'Arrows · , . / ; M · Right Shift', 'Second gamepad'))),
    h('p', { className: 'ut-sub' }, 'Tip: hit the ball with the centre of the strike zone and run to it early — timing and position decide power and accuracy. Clay is slippery and slower; grass is fast and low.'));
}

// ---------------- app ----------------
export function App({ api }) {
  const [state, setStateRaw] = useState(() => load());
  const setState = useCallback(v => { setStateRaw(v); save(v); }, []);
  const [screen, setScreen] = useState('menu'), [ctx, setCtx] = useState({}), [result, setResult] = useState(null);
  const go = s => { setResult(null); setScreen(s) };
  useEffect(() => { // menu background demo
    const demo = screen === 'menu' || screen === 'rankings' || screen === 'settings' || screen === 'controls';
    if (demo && !ctx.playing) { api.eng.start({ mode: 'demo', auto: true, level: 2, bestOf: 1, setGames: 4, surface: state.settings.surface, time: state.settings.time, weather: 'clear', p0: { name: 'A. Moreau', look: { ...state.profile.look } }, p1: { name: 'K. Tanaka', look: { skin: 0xc68a5f, shirt: 0xf0b429, shorts: 0x15284f, racket: 0x2e86de } }, timeScale: 1 }); api.eng.camMode = 'broadcast'; api.world.setStadium(state.settings.stadium); api.eng.cb = { over: () => { api.eng.start({ ...api.eng.cfg }) } }; document.body.classList.add('ut-demo') }
    else document.body.classList.remove('ut-demo');
    return () => { };
  }, [screen]);
  const s = state.settings, cfgBase = (mode, extra = {}) => {
    const p = state.profile, lookP = { ...p.look, female: p.female };
    const opp = extra.opp || 'CPU', oppFemale = extra.oppFemale ?? p.female;
    return { mode, surface: s.surface, time: s.time, weather: s.weather, stadium: s.stadium, level: s.level, bestOf: s.bestOf, setGames: s.short ? 4 : 6, twoPlayer: false,
      p0: { name: p.name, look: lookP, attrs: p.attrs }, p1: { name: opp, look: extra.oppLook || { female: oppFemale, skin: SKINS[(opp.length) % 5], hair: HAIRS[(opp.charCodeAt(0)) % 6], shirt: OUTFIT[(opp.charCodeAt(1) || 3) % 10], shorts: OUTFIT[(opp.charCodeAt(0)) % 10], racket: RACKETS[(opp.length * 3) % 8], hairStyle: oppFemale ? 2 : opp.length % 2 }, attrs: { power: 5 + (extra.lvl ?? s.level), accuracy: 5 + (extra.lvl ?? s.level), speed: 5 + (extra.lvl ?? s.level), spin: 6, stamina: 7 } }, ...extra.cfg };
  };
  const start = (cfg, ret) => { setCtx({ ...ctx, playing: true, cfg, ret }); setScreen('game'); };
  const finish = (res) => { // update records and route to results
    const st = { ...state, records: { ...state.records, played: state.records.played + 1, won: state.records.won + (res.winner === 0 ? 1 : 0), aces: state.records.aces + res.stats[0].aces } }; setState(st); setResult(res); setScreen('results');
  };
  const exitToMenu = () => { setCtx({}); go('menu') };
  const bo = () => h('div', null);

  if (screen === 'menu') return h(Menu, { go: v => { if (v === 'quick' || v === 'practice' || v === 'local') setCtx({ mode: v }); if (v === 'career') { if (!state.career) setState({ ...state, career: newCareer() }); } go(v === 'career' ? 'career' : v) }, records: state.records, career: state.career });
  if (screen === 'quick') return h(MatchSetup, { title: 'Quick Match', mode: 'quick', state, setState, onBack: () => go('menu'), onStart: () => start(cfgBase('quick', { opp: state.profile.female ? 'Mia Laurent' : 'K. Tanaka' }), 'menu') });
  if (screen === 'practice') return h(MatchSetup, { title: 'Practice', mode: 'practice', state, setState, onBack: () => go('menu'), startLabel: 'Start practice', onStart: () => start(cfgBase('practice', { opp: 'Coach', cfg: { drill: ctx.drill || 'rally', level: 0 } }), 'menu') },
    h(Seg, { label: 'Drill', value: ctx.drill || 'rally', onChange: v => setCtx({ ...ctx, drill: v }), options: [['rally', 'Rally with coach'], ['serve', 'Serve practice']] }));
  if (screen === 'local') return h(MatchSetup, { title: 'Local Multiplayer', mode: 'local', state, setState, onBack: () => go('menu'), fixed: { level: 1 }, onStart: () => start(cfgBase('quick', { opp: 'Player 2', cfg: { twoPlayer: true } }), 'menu') },
    h('p', { className: 'ut-sub' }, 'Player 1: WASD + Space/J/K/L/U · Player 2: Arrow keys + , . / ; M (or two gamepads). Camera stays behind Player 1.'));
  if (screen === 'rankings') return h(Rankings, { state, onBack: () => go('menu') });
  if (screen === 'settings') return h(Settings, { state, setState, onBack: () => go('menu') });
  if (screen === 'controls') return h(Controls, { onBack: () => go('menu') });
  if (screen === 'tournament') return h(MatchSetup, { title: 'Tournament', mode: 'tournament', state, setState, onBack: () => go('menu'), fixed: { bestOf: 1 }, startLabel: 'Enter draw', onStart: () => { const t = new Tournament({ name: 'Tennisbyte Open', surface: s.surface, size: ctx.size || 8, player: state.profile.name, female: state.profile.female, baseLevel: s.level }); setCtx({ t, kind: 'tournament' }); setScreen('bracket') } },
    h(Seg, { label: 'Draw', value: ctx.size || 8, onChange: v => setCtx({ ...ctx, size: v }), options: [[4, '4 players'], [8, '8 players']] }));
  if (screen === 'bracket') { const t = ctx.t, career = ctx.kind === 'career';
    return h(TournamentScreen, { state, t, title: career ? ctx.ev.name : 'Tournament', onBack: career ? undefined : () => go('menu'),
      onPlay: () => { const opp = t.opponent(); start(cfgBase('tournament', { opp, lvl: t.level(), cfg: { level: t.level(), bestOf: career ? 3 : 1, setGames: career ? (s.short ? 4 : 6) : (s.short ? 4 : 6), surface: t.surface, time: career ? ctx.ev.time : s.time } }), 'bracket') },
      onDone: () => { if (career) { const rounds = t.rounds.length, pl = t.placement(), pts = pointsFor(ctx.ev.tier, pl, rounds), c = state.career; const nc = { ...c, event: c.event + 1, points: c.points + pts, upgrade: c.upgrade + 1 + pl, history: [...c.history, { name: ctx.ev.name, result: t.champion === state.profile.name ? 'Champion' : t.roundNames[Math.min(pl, rounds - 1)] + ' exit', pts }] }; setState({ ...state, career: nc, records: { ...state.records, titles: state.records.titles + (t.champion === state.profile.name ? 1 : 0) } }); setCtx({}); go('career') } else { setState({ ...state, records: { ...state.records, titles: state.records.titles + (t.champion === state.profile.name ? 1 : 0) } }); go('menu') } } }); }
  if (screen === 'career') { const c = state.career || newCareer(), ev = CALENDAR[c.event % CALENDAR.length], rk = rankings(state.profile.name, c.points, state.profile.female).find(p => p.you).rank, tier = TIERS[ev.tier];
    const upg = k => { if (c.upgrade <= 0 || state.profile.attrs[k] >= 10) return; setState({ ...state, profile: { ...state.profile, attrs: { ...state.profile.attrs, [k]: state.profile.attrs[k] + 1 } }, career: { ...c, upgrade: c.upgrade - 1 } }) };
    return h(Panel, { title: 'Career · Season ' + (1 + Math.floor(c.event / CALENDAR.length)), onBack: () => go('menu'), wide: true },
      h('div', { className: 'ut-career' },
        h('div', { className: 'card' }, h('h3', null, 'Ranking #' + rk), h('p', null, c.points + ' points'), h(Btn, { small: true, onClick: () => go('rankings') }, 'World rankings'),
          h('h4', null, 'Upgrade points: ' + c.upgrade), Object.keys(ATTR_LABEL).map(k => h('div', { className: 'ut-ar', key: k }, h('span', null, ATTR_LABEL[k]), h('i', null, h('u', { style: { width: state.profile.attrs[k] * 10 + '%' } })), h('button', { onClick: () => upg(k), disabled: c.upgrade <= 0 || state.profile.attrs[k] >= 10 }, '+'), h('em', null, state.profile.attrs[k]))),
          h(Btn, { small: true, onClick: () => { setCtx({ mode: 'edit' }); setScreen('careeredit') } }, 'Edit look')),
        h('div', { className: 'card' }, h('h3', null, 'Next event'), h('p', null, h('b', null, ev.name)), h('p', null, tier.name + ' · ' + SURF[ev.surface] + ' · ' + ev.time), h('p', { className: 'ut-sub' }, 'Win the title for ' + tier.pts[5] + ' ranking points.'),
          h(Btn, { kind: 'primary', onClick: () => { const t = new Tournament({ name: ev.name, surface: ev.surface, size: tier.size, player: state.profile.name, female: state.profile.female, baseLevel: Math.min(3, tier.lv + (rk < 10 ? 1 : 0)), tier: ev.tier }); setCtx({ t, kind: 'career', ev }); setScreen('bracket') } }, 'Enter event')),
        h('div', { className: 'card' }, h('h3', null, 'Season results'), c.history.length ? c.history.slice(-6).reverse().map((x, i) => h('p', { key: i }, x.name, h('small', null, ` · ${x.result} · +${x.pts}`))) : h('p', { className: 'ut-sub' }, 'No events played yet.'), h(Btn, { small: true, onClick: () => { if (confirm('Reset your career?')) setState({ ...state, career: newCareer() }) } }, 'Reset career'))));
  }
  if (screen === 'careeredit') return h(Panel, { title: 'Edit look', onBack: () => go('career') }, h(PlayerEditor, { profile: state.profile, setProfile: p => setState({ ...state, profile: { ...p, attrs: state.profile.attrs } }) }));
  if (screen === 'game') return h(Game, { api, cfg: ctx.cfg, settings: s, setSettings: v => setState({ ...state, settings: v }), onExit: exitToMenu, onOver: finish });
  if (screen === 'results') {
    const ret = ctx.ret, win = result.winner === 0;
    if (ret === 'bracket') return h(Results, { res: result, nextLabel: 'Continue', onNext: () => { ctx.t.report(win, result.sets.map(x => x.join('-')).join(' ')); setCtx({ ...ctx, playing: false }); setScreen('bracket') }, onMenu: exitToMenu });
    return h(Results, { res: result, nextLabel: null, again: () => start(ctx.cfg, ret), onMenu: exitToMenu });
  }
  return null;
}
