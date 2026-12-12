// TEMPORARY probe: shows how each provider responds (no keys are ever returned). Will be deleted.
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; ScoreHub/1.0)' };
const names = Object.keys(process.env).filter(k => /bigball|bbs|highlight|apisport|api_sports/i.test(k));
const envKey = re => { const k = Object.keys(process.env).find(x => re.test(x)); return k ? process.env[k] : ''; };
const call = async (url, headers) => {
  try {
    const r = await fetch(url, { headers: { ...UA, ...headers }, signal: AbortSignal.timeout(9000) });
    const text = await r.text();
    const rl = {};
    r.headers.forEach((v, k) => { if (/ratelimit|remaining|limit/i.test(k)) rl[k] = v; });
    return { status: r.status, rl, body: text.slice(0, 1800) };
  } catch (e) { return { error: e.message }; }
};
module.exports = async (req, res) => {
  if (req.query.t !== 'x7q') return res.status(404).end();
  const today = new Date().toISOString().slice(0, 10);
  const out = { envNames: names };
  const a = envKey(/^apisports_key$|^api_sports_key$|^apifootball/i);
  const h = envKey(/^highlightly/i);
  const b = envKey(/^bigballs|^bbs_/i);
  if (req.query.p === 'a' && a) out.apisports = await call('https://v3.football.api-sports.io/fixtures?live=all', { 'x-apisports-key': a });
  if (req.query.p === 'h' && h) {
    out.highlightly = await call('https://soccer.highlightly.net/matches?date=' + today + '&limit=3', { 'x-rapidapi-key': h });
    if (out.highlightly.status !== 200) out.highlightly2 = await call('https://sports.highlightly.net/football/matches?date=' + today + '&limit=3', { 'x-rapidapi-key': h });
  }
  if (req.query.p === 'b' && b) out.bbs = await call('https://api.bigballsdata.com/v1/matches?sport=football&status=live&limit=3', { 'x-api-key': b });
  res.status(200).json(out);
};
