// United Cup 2027: matches grouped into country ties, from ESPN's public scoreboard for this one event.
// Each tie is a men's single, a women's single and a mixed double. The feed lists the mixed as "TBD" until teams are named; those rows are left out.
const URL = 'https://site.api.espn.com/apis/site/v2/sports/tennis/atp/scoreboard/918-2027';
let last = null;

function side(c) {
  const people = c.roster ? (c.roster.athletes || []) : (c.athlete ? [c.athlete] : []);
  const flag = people.map((a) => a.flag && a.flag.alt).filter(Boolean)[0] || '';
  return {
    name: people.map((a) => a.displayName).filter(Boolean).join(' / ') || (c.roster && c.roster.displayName) || 'TBD',
    country: flag, win: c.winner === true,
    sets: (c.linescores || []).map((s) => (s.tiebreak != null ? [s.value, s.tiebreak] : [s.value])),
  };
}
function parse(ev) {
  if (!ev || !Array.isArray(ev.groupings)) return null;
  const by = {}, ties = [];
  const all = [].concat.apply([], ev.groupings.map((g) => g.competitions || [])).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  all.forEach((c) => {
    if (!c.competitors || c.competitors.length !== 2) return;
    const cs = c.competitors.slice().sort((x, y) => (x.order || 0) - (y.order || 0));
    let p = cs.map(side);
    if (!p[0].country || !p[1].country) return;
    const round = (c.round && c.round.displayName) || '', key = round + '|' + [p[0].country, p[1].country].sort().join('|');
    let t = by[key];
    if (!t) { t = by[key] = { round, start: c.date, court: (c.venue && c.venue.court) || '', teams: [p[0].country, p[1].country], wins: [0, 0], matches: [] }; ties.push(t); }
    if (p[0].country !== t.teams[0]) p = [p[1], p[0]];
    const st = (c.status && c.status.type) || {}, n = st.name || '';
    const state = st.state === 'in' ? 'live' : st.state === 'post' ? 'done' : 'next';
    if (state === 'done') p.forEach((x, i) => { if (x.win) t.wins[i]++; });
    t.matches.push({ start: c.date, timeSet: c.timeValid !== false, mixed: cs[0].type === 'team', state, p,
      note: /RETIRED/.test(n) ? 'Retired' : /WALKOVER/.test(n) ? 'Walkover' : /CANCEL/.test(n) ? 'Not played' : /SUSPEND|DELAY/.test(n) ? 'Suspended' : '' });
  });
  ties.forEach((t) => { t.state = t.matches.some((m) => m.state === 'live') ? 'live' : t.matches.every((m) => m.state === 'next') ? 'next' : (t.matches.length >= 3 && t.matches.every((m) => m.state === 'done')) ? 'done' : 'on'; });
  return { name: ev.name, ties };
}

module.exports = async (req, res) => {
  let out = null;
  try {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 8000);
    const r = await fetch(URL, { signal: ctl.signal, headers: { accept: 'application/json', 'user-agent': 'Mozilla/5.0 (compatible; tennis-fan-page)' } });
    if (r.ok) out = parse(await r.json());
    clearTimeout(timer);
  } catch (e) { /* fall back to the last good answer */ }
  if (out && out.ties.length) { out.fetched = new Date().toISOString(); last = out; }
  else if (last) out = Object.assign({}, last, { stale: true });
  else { res.setHeader('Cache-Control', 'no-store'); return res.status(502).json({ error: 'scores unavailable' }); }
  const live = out.ties.some((t) => t.state === 'live');
  res.setHeader('Cache-Control', live ? 'public, s-maxage=30, stale-while-revalidate=60' : 'public, s-maxage=120, stale-while-revalidate=300');
  return res.status(200).json(out);
};
module.exports.parse = parse;
