// TEMPORARY probe v3 (no keys returned). Will be deleted.
const envKey = re => { const k = Object.keys(process.env).find(x => re.test(x)); return k ? process.env[k] : ''; };
module.exports = async (req, res) => {
  if (req.query.t !== 'x7q') return res.status(404).end();
  const p = String(req.query.u || '');
  if (!/^[a-z0-9\/?=&._%,-]+$/i.test(p)) return res.status(400).end();
  try {
    const r = await fetch('https://soccer.highlightly.net/' + p, { headers: { 'x-rapidapi-key': envKey(/^highlightly/i), 'User-Agent': 'Mozilla/5.0 (compatible; ScoreHub/1.0)' }, signal: AbortSignal.timeout(9000) });
    const text = await r.text();
    res.status(200).send(r.status + ' ' + text.slice(0, +(req.query.n || 2200)));
  } catch (e) { res.status(500).send(e.message); }
};
