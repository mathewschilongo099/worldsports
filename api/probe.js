// Temporary probe: shows the shape of ESPN responses (restricted to site.api.espn.com).
const shape = (o, d = 0) => Array.isArray(o) ? ['[]' + o.length, o.length && d < 4 ? shape(o[0], d + 1) : null] : (o && typeof o === 'object' ? (d >= 4 ? '{..}' : Object.fromEntries(Object.entries(o).slice(0, 30).map(([k, v]) => [k, shape(v, d + 1)]))) : typeof o);
module.exports = async (req, res) => {
  const p = String(req.query.p || ''), v2 = req.query.v2 ? 'v2/' : 'site/v2/';
  if (!/^[a-z0-9._\/?=&,-]+$/i.test(p)) return res.status(400).json({ error: 'bad path' });
  try {
    const r = await fetch('https://site.api.espn.com/apis/' + v2 + 'sports/' + p, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; ScoreHub/1.0)' }, signal: AbortSignal.timeout(8000) });
    const d = await r.json();
    if (req.query.pick) {
      let x = d; String(req.query.pick).split('.').forEach(k => { x = x == null ? x : x[k]; });
      return res.status(200).send(JSON.stringify(x).slice(0, 2500));
    }
    res.status(200).json({ status: r.status, shape: shape(d) });
  } catch (e) { res.status(500).json({ error: e.message }); }
};
