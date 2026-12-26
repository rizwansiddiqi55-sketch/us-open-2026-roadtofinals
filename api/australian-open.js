// Australian Open 2027 singles (men and women) from ESPN's public scoreboard: draw, times, live scores and results.
// One request returns the whole event. Matches with no named player yet are left out, so the list is empty until the draw is made.
const URL = 'https://site.api.espn.com/apis/site/v2/sports/tennis/atp/scoreboard?dates=20270118';
let last = null;

function player(c) {
  const a = (c && c.athlete) || {}, name = a.displayName || 'TBD';
  return { name, country: (a.flag && a.flag.alt) || '', win: !!(c && c.winner), sets: ((c && c.linescores) || []).map((s) => (s.tiebreak != null ? [s.value, s.tiebreak] : [s.value])) };
}
function parse(json, re) {
  const ev = ((json && json.events) || []).filter((e) => re.test(e.name || ''))[0];
  if (!ev) return null;
  const out = [];
  (ev.groupings || []).forEach((g) => {
    const n = (g.grouping && g.grouping.displayName) || '';
    const draw = /^men's singles$/i.test(n) ? 'M' : (/^women's singles$/i.test(n) ? 'W' : '');
    if (!draw) return;
    (g.competitions || []).forEach((c) => {
      const round = (c.round && c.round.displayName) || '';
      if (/qualif/i.test(round)) return;
      const cs = (c.competitors || []).slice().sort((x, y) => (x.order || 0) - (y.order || 0)).map(player);
      if (cs.length !== 2 || (cs[0].name === 'TBD' && cs[1].name === 'TBD')) return;
      const t = (c.status && c.status.type) || {};
      const m = /RETIRED/.test(t.name) ? 'Retired' : /WALKOVER/.test(t.name) ? 'Walkover' : /CANCEL/.test(t.name) ? 'Cancelled' : /SUSPEND|DELAY/.test(t.name) ? 'Suspended' : '';
      out.push({ id: c.id, draw, round, start: c.date, timeSet: c.timeValid !== false, state: t.state === 'in' ? 'live' : t.state === 'post' ? 'done' : 'next', note: m, court: (c.venue && c.venue.court) || '', p: cs });
    });
  });
  out.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
  return { name: ev.name, start: ev.date, end: ev.endDate, matches: out };
}

module.exports = async (req, res) => {
  let out = null;
  try {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 8000);
    const r = await fetch(URL, { signal: ctl.signal, headers: { accept: 'application/json', 'user-agent': 'Mozilla/5.0 (compatible; tennis-fan-page)' } });
    if (r.ok) out = parse(await r.json(), /australian open/i);
    clearTimeout(timer);
  } catch (e) { /* fall back to the last good answer */ }
  if (out) { out.fetched = new Date().toISOString(); last = out; }
  else if (last) out = Object.assign({}, last, { stale: true });
  else { res.setHeader('Cache-Control', 'no-store'); return res.status(502).json({ error: 'scores unavailable' }); }
  const live = out.matches.some((m) => m.state === 'live');
  res.setHeader('Cache-Control', live ? 'public, s-maxage=30, stale-while-revalidate=60' : 'public, s-maxage=180, stale-while-revalidate=600');
  return res.status(200).json(out);
};
module.exports.parse = parse;
