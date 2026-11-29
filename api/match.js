// Vercel serverless function: match detail (stats, form, H2H, lineups, standings) from ESPN summary.
const PATH = { football: 'soccer', basketball: 'basketball', hockey: 'hockey', amfootball: 'football' };
const BASE = 'https://site.api.espn.com/apis/site/v2/sports/';
const num = v => { const n = parseFloat(v); return isNaN(n) ? 0 : n; };
const PICK = [['possessionPct', 'Possession'], ['totalShots', 'Shots'], ['shotsOnTarget', 'Shots on target'], ['wonCorners', 'Corners'], ['foulsCommitted', 'Fouls'], ['yellowCards', 'Yellow cards'], ['redCards', 'Red cards'], ['offsides', 'Offsides'], ['saves', 'Saves'], ['totalPasses', 'Passes'], ['accuratePasses', 'Accurate passes']];
const sm = t => { const o = {}; (t.statistics || []).forEach(s => { o[s.name] = { l: s.label || s.name, v: s.displayValue }; }); return o; };
const lu = r => {
  const p = x => ({ n: x.jersey || '', p: (x.athlete || {}).displayName || '', pos: (x.position || {}).abbreviation || '' });
  const all = r.roster || [];
  return { f: r.formation || '', s: all.filter(x => x.starter).map(p), b: all.filter(x => !x.starter).map(p) };
};

module.exports = async (req, res) => {
  const { sp, lg, id } = req.query || {};
  if (!PATH[sp] || !/^[a-z0-9.]+$/.test(lg || '') || !/^\d+$/.test(id || '')) return res.status(400).json({ error: 'bad request' });
  res.setHeader('Cache-Control', 'public, s-maxage=20, stale-while-revalidate=90');
  let d;
  try {
    const r = await fetch(BASE + PATH[sp] + '/' + lg + '/summary?event=' + id, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; ScoreHub/1.0)' }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return res.status(200).json({ ok: false });
    d = await r.json();
  } catch (e) { return res.status(200).json({ ok: false }); }
  const out = { ok: true };
  const bt = (d.boxscore && d.boxscore.teams) || [];
  const H = bt.find(t => t.homeAway === 'home'), A = bt.find(t => t.homeAway === 'away');
  const hteam = (H && H.team) || {}, ateam = (A && A.team) || {};
  try {
    const f = { h: '', a: '' };
    (d.lastFiveGames || []).forEach(x => {
      const k = String(x.team && x.team.id) === String(hteam.id) ? 'h' : 'a';
      f[k] = (x.events || []).map(e => e.gameResult || '').join('');
    });
    out.form = f;
  } catch (e) {}
  try {
    if (H && A) {
      const hs = sm(H), as = sm(A);
      const names = sp === 'football' ? PICK : Object.keys(hs).slice(0, 10).map(k => [k, hs[k].l]);
      out.stats = names.filter(([k]) => hs[k] && as[k]).map(([k, l]) => [l, hs[k].v, as[k].v]);
    }
  } catch (e) {}
  try {
    const ss = (d.seasonseries || [])[0];
    out.h2h = ((ss && ss.events) || []).map(e => {
      const c = e.competitors || [];
      const h = c.find(x => x.homeAway === 'home') || {}, a = c.find(x => x.homeAway === 'away') || {};
      return { t: e.date, h: (h.team || {}).displayName || '', a: (a.team || {}).displayName || '', hs: num(h.score), as: num(a.score), c: e.competitionName || '' };
    });
  } catch (e) {}
  try {
    const rr = d.rosters || [];
    const rh = rr.find(r => r.homeAway === 'home'), ra = rr.find(r => r.homeAway === 'away');
    if (rh && ra && (rh.roster || []).length) out.lu = { h: lu(rh), a: lu(ra) };
  } catch (e) {}
  try {
    const g = (d.standings && d.standings.groups) || [];
    const names = [hteam.displayName, ateam.displayName];
    const grp = g.find(x => ((x.standings || {}).entries || []).some(e => names.includes(e.team))) || g[0];
    if (grp && grp.standings && grp.standings.entries) {
      out.table = grp.standings.entries.map(e => {
        const s = {};
        (e.stats || []).forEach(x => { s[x.name] = x.value; });
        return { r: s.rank || 0, t: e.team, p: s.gamesPlayed, w: s.wins, d: s.ties, lo: s.losses, gd: s.pointDifferential, pts: s.points, hl: names.includes(e.team) };
      }).sort((a, b) => a.r - b.r).slice(0, 30);
    }
  } catch (e) {}
  res.status(200).json(out);
};
