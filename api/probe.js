// TEMPORARY probe v2 (no keys returned). Will be deleted.
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; ScoreHub/1.0)' };
const envKey = re => { const k = Object.keys(process.env).find(x => re.test(x)); return k ? process.env[k] : ''; };
const call = async (url, headers) => {
  try {
    const r = await fetch(url, { headers: { ...UA, ...headers }, signal: AbortSignal.timeout(9000) });
    const text = await r.text();
    return { status: r.status, body: text.slice(0, +(process.env.__N || 1700)) };
  } catch (e) { return { error: e.message }; }
};
module.exports = async (req, res) => {
  if (req.query.t !== 'x7q') return res.status(404).end();
  const h = envKey(/^highlightly/i);
  const y = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
  const H = { 'x-rapidapi-key': h };
  const out = {};
  if (req.query.p === '1') out.highlights = await call('https://soccer.highlightly.net/highlights?limit=2', H);
  if (req.query.p === '2') out.finished = await call('https://soccer.highlightly.net/matches?date=' + y + '&limit=4&leagueName=Premier%20League', H);
  if (req.query.p === '3') out.live = await call('https://soccer.highlightly.net/matches?date=' + new Date().toISOString().slice(0, 10) + '&limit=4&leagueName=Ligue%202', H);
  res.status(200).json(out);
};
