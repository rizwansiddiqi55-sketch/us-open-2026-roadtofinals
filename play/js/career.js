// Tournament brackets, season calendar, ranking points and save data (all fictional players).
export const POOL = ['A. Moreau', 'K. Tanaka', 'L. Fernandez', 'M. Okafor', 'S. Lindqvist', 'D. Petrov', 'R. Haddad', 'J. Whitfield', 'T. Nakamura', 'E. Rossi', 'C. Dubois', 'N. Kowalski', 'H. Al-Mansoori', 'P. Silva', 'V. Novak', 'B. Carter', 'I. Sokolov', 'O. Brennan', 'G. Marino', 'F. Keller', 'Y. Park', 'Z. Ibrahim', 'W. Hughes', 'U. Demir', 'Q. Santos', 'X. Chen', 'Mia Laurent', 'Sofia Bianchi', 'Aiko Mori', 'Nora Eriksen', 'Lena Vogel', 'Ines Duarte', 'Maya Hassan', 'Zoe Walker', 'Alina Volkova', 'Priya Nair', 'Elena Costa', 'Hana Sato', 'Clara Meyer', 'Tess Murphy'];
export const TIERS = { 250: { name: 'Challenger 250', pts: [0, 20, 45, 90, 180, 250], lv: 0, size: 4 }, 500: { name: 'Pro Series 500', pts: [0, 45, 90, 180, 360, 500], lv: 1, size: 8 }, 1000: { name: 'Masters 1000', pts: [0, 100, 200, 400, 720, 1000], lv: 2, size: 8 }, 2000: { name: 'Grand Slam', pts: [0, 180, 360, 720, 1200, 2000], lv: 3, size: 8 } };
export const CALENDAR = [
  { id: 1, name: 'Harbour City Open', tier: 250, surface: 'hard', time: 'day' },
  { id: 2, name: 'Costa Clay Classic', tier: 250, surface: 'clay', time: 'day' },
  { id: 3, name: 'Greenfield Championships', tier: 500, surface: 'grass', time: 'day' },
  { id: 4, name: 'Royal Bay Masters', tier: 1000, surface: 'hard', time: 'dusk' },
  { id: 5, name: 'Terra Rossa Masters', tier: 1000, surface: 'clay', time: 'day' },
  { id: 6, name: 'Night City Open', tier: 500, surface: 'hard', time: 'night' },
  { id: 7, name: 'Tennisbyte Grand Slam', tier: 2000, surface: 'grass', time: 'day' },
  { id: 8, name: 'World Tour Finals', tier: 2000, surface: 'hard', time: 'night' },
];
const rnd = (n) => Math.floor(Math.random() * n);
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1);[a[i], a[j]] = [a[j], a[i]] } return a };
export function rating(i) { return 30 + ((i * 37) % 55); }           // fixed pseudo ratings for pool players

export class Tournament {
  constructor({ name = 'Tournament', surface = 'hard', size = 8, player = 'You', female = false, baseLevel = 1, tier = 500 }) {
    this.name = name; this.surface = surface; this.size = size; this.tier = tier; this.baseLevel = baseLevel; this.player = player;
    const pool = shuffle(POOL.filter(n => female ? /^[A-Z][a-z]+ [A-Z]/.test(n) && n.indexOf('. ') < 0 : n.indexOf('. ') > 0)).slice(0, size - 1);
    this.players = shuffle([player, ...pool]);
    this.rounds = []; let cur = this.players; this.rounds.push(this.pair(cur));
    this.roundIdx = 0; this.alive = true; this.champion = null; this.reached = 0; this.lastFinished = false;
  }
  pair(list) { const m = []; for (let i = 0; i < list.length; i += 2) m.push({ a: list[i], b: list[i + 1], winner: null, score: '' }); return m }
  get roundNames() { const n = Math.log2(this.size), all = ['Final', 'Semi-final', 'Quarter-final', 'Round of 16']; return Array.from({ length: n }, (_, i) => all[n - 1 - i]); }
  get roundName() { return this.roundNames[this.roundIdx] || 'Final'; }
  current() { return this.rounds[this.roundIdx]; }
  playerMatch() { return this.current().find(m => m.a === this.player || m.b === this.player); }
  opponent() { const m = this.playerMatch(); return m ? (m.a === this.player ? m.b : m.a) : null; }
  level() { return Math.min(3, this.baseLevel + (this.roundIdx >= this.rounds.length - 1 ? 1 : 0) + (this.size > 4 && this.roundIdx >= 1 ? 0 : 0)); }
  // report result of the player's match; simulate the rest of the round; advance
  report(playerWon, score = '') {
    const pm = this.playerMatch(); pm.winner = playerWon ? this.player : (pm.a === this.player ? pm.b : pm.a); pm.score = score;
    for (const m of this.current()) if (!m.winner) { const ra = rating(POOL.indexOf(m.a)), rb = rating(POOL.indexOf(m.b)), p = 1 / (1 + Math.pow(10, (rb - ra) / 40)); m.winner = Math.random() < p ? m.a : m.b; const s = [[6, 3], [6, 4], [7, 5], [6, 2], [7, 6]][rnd(5)]; m.score = (m.winner === m.a ? s : [s[1], s[0]]).join('-'); }
    if (!playerWon) { this.alive = false; this.reached = this.roundIdx; }
    const winners = this.current().map(m => m.winner);
    if (winners.length === 1) { this.champion = winners[0]; this.lastFinished = true; return; }
    if (!this.alive) { // finish the rest of the tournament instantly
      let w = winners; while (w.length > 1) { const next = this.pair(w); next.forEach(m => { const ra = rating(POOL.indexOf(m.a)), rb = rating(POOL.indexOf(m.b)); m.winner = Math.random() < 1 / (1 + Math.pow(10, (rb - ra) / 40)) ? m.a : m.b; m.score = '6-4'; }); this.rounds.push(next); w = next.map(m => m.winner); }
      this.champion = w[0]; this.lastFinished = true; return;
    }
    this.rounds.push(this.pair(winners)); this.roundIdx++;
  }
  // 0 = first-round exit ... rounds.length = champion
  placement() { return this.champion === this.player ? this.rounds.length : this.reached; }
}
export function pointsFor(tier, placement, rounds) { const t = TIERS[tier].pts, idx = placement >= rounds ? 5 : Math.max(0, 4 - (rounds - 1 - placement)); return t[idx] }

const KEY = 'tennisbyte-ultimate-v1';
export const defaultProfile = () => ({ name: 'You', female: false, look: { skin: 0xe0ac86, hair: 0x3a2a1c, hairStyle: 0, shirt: 0xf2f2f2, shorts: 0x1c2f5a, racket: 0xd23b2e }, attrs: { power: 6, accuracy: 6, speed: 6, spin: 6, stamina: 6 } });
export const defaultSettings = () => ({ master: 0.8, crowd: 0.7, voice: true, shadows: true, quality: 'high', camera: 'broadcast', touch: 'auto', level: 1, surface: 'hard', time: 'day', weather: 'clear', bestOf: 3, short: true, stadium: 'grand' });
export function load() { try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); return { profile: Object.assign(defaultProfile(), o.profile), settings: Object.assign(defaultSettings(), o.settings), career: o.career || null, records: o.records || { played: 0, won: 0, aces: 0, titles: 0 } }; } catch (e) { return { profile: defaultProfile(), settings: defaultSettings(), career: null, records: { played: 0, won: 0, aces: 0, titles: 0 } }; } }
export function save(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { } }
export function newCareer() { return { event: 0, points: 0, upgrade: 3, history: [], season: 1 }; }
// world ranking: AI players hold pseudo-points; the player is ranked by career points
export function rankings(playerName, playerPts, female) {
  const pool = POOL.filter(n => female ? n.indexOf('. ') < 0 : n.indexOf('. ') > 0).map((n, i) => ({ name: n, pts: 150 + rating(POOL.indexOf(n)) * 14 + ((i * 53) % 200) }));
  pool.push({ name: playerName, pts: playerPts, you: true }); pool.sort((a, b) => b.pts - a.pts); return pool.map((p, i) => ({ ...p, rank: i + 1 }));
}
