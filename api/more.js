// Vercel serverless function: extra data sources, each cached long enough to respect free-tier quotas.
//   ?k=live  API-Football live matches (all leagues, with events)   cache adapts to the plan's daily quota (15 s to 15 min)
//   ?k=day   API-Football today's fixtures (all leagues)            cache 2 h
//   ?k=chk   BigBalls Data live scores (used to cross-check ESPN)   cache 60 s
//   ?k=hl    Highlightly video highlights                           cache 2 h
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; ScoreHub/1.0)', Accept: 'application/json' };
const env = re => { const k = Object.keys(process.env).find(x => re.test(x)); return k ? process.env[k] : ''; };
const day = () => new Date().toISOString().slice(0, 10);
const QU = {};
const note = (k, h) => { const r = h.get('x-ratelimit-requests-remaining'); if (r !== null) QU[k] = { n: +r, d: day() }; };
const low = k => QU[k] && QU[k].d === day() && QU[k].n <= 8;
const get = async (url, headers, qk) => {
  try {
    const r = await fetch(url, { headers: { ...UA, ...headers }, signal: AbortSignal.timeout(9000) });
    if (qk) note(qk, r.headers);
    return r.ok ? await r.json() : null;
  } catch (e) { return null; }
};
// Spread the remaining daily requests over the rest of the day (with a safety margin).
// Free plan (100/day) -> about 15 min. A plan with thousands of requests a day -> down to 15 s, the provider's own update speed.
const adaptive = () => {
  const d = new Date(), end = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
  const left = Math.max(60, (end - Date.now()) / 1000);
  const q = QU.af, rem = q && q.d === day() ? q.n : 50;
  return Math.round(Math.min(900, Math.max(15, (left / Math.max(rem, 1)) * 1.5)));
};
const emo = u => {
  const m = /\/flags\/([a-z]{2})\.svg/i.exec(u || '');
  return m ? String.fromCodePoint(...[...m[1].toUpperCase()].map(c => 127397 + c.charCodeAt(0))) : '🌍';
};
const MAP = { NS: 'sched', TBD: 'sched', '1H': 'live', '2H': 'live', HT: 'live', ET: 'live', BT: 'live', P: 'live', INT: 'live', LIVE: 'live', FT: 'ft', AET: 'ft', PEN: 'ft' };
// Clips that are not match highlights are dropped (press conferences, reactions, previews).
const NOT_HL = /pre-?match|post-?match|reaction|press conference|interview|preview|training|behind the scenes/i;

function af(f, withEv) {
  const fx = f.fixture || {}, s = fx.status || {}, st = MAP[s.short];
  if (!st) return null;
  const T = f.teams || {}, G = f.goals || {}, L = f.league || {};
  const hid = T.home && T.home.id;
  let ev = [];
  if (withEv) {
    ev = (f.events || []).filter(e => (e.type === 'Goal' && !/Missed/i.test(e.detail || '')) || e.type === 'Card').map(e => {
      const own = /Own/i.test(e.detail || ''), home = !!(e.team && e.team.id === hid);
      return {
        mn: (e.time && e.time.elapsed) || 0,
        ty: e.type === 'Goal' ? 'g' : /Red|Second/i.test(e.detail || '') ? 'r' : 'y',
        tm: home !== own ? 'h' : 'a',
        p: (e.player && e.player.name) || (e.type === 'Goal' ? 'Goal' : 'Card')
      };
    });
  }
  const hh = (f.score || {}).halftime || {};
  return {
    id: 1e10 + fx.id, sp: 'football', src: 'apisports', slug: 'af' + L.id, pr: 100,
    lg: (L.country ? L.country + ': ' : '') + L.name, fl: emo(L.flag),
    h: T.home.name, a: T.away.name, hid: T.home.id, aid: T.away.id, st,
    mn: st === 'live' ? (s.short === 'HT' ? 'HT' : s.short === 'ET' ? 'ET' : s.short === 'P' ? 'PEN' : (s.elapsed || 'Live')) : null,
    hs: G.home || 0, as: G.away || 0, t: fx.date, ts: Date.parse(fx.date),
    ht: hh.home != null && hh.away != null && st !== 'sched' ? hh.home + '-' + hh.away : '', ev,
    ven: (fx.venue && fx.venue.name) || '', city: (fx.venue && fx.venue.city) || ''
  };
}

module.exports = async (req, res) => {
  const k = (req.query || {}).k;
  const BASE_TTL = { live: 900, day: 7200, chk: 60, hl: 7200 };
  let ttl = BASE_TTL[k];
  if (!ttl) return res.status(400).json({ error: 'bad request' });
  let out = { ok: false };
  const now = Date.now();
  if (k === 'live' || k === 'day') {
    const key = env(/^apisports/i);
    if (!key) out = { ok: false, error: 'no key' };
    else if (low('af')) out = { ok: false, quota: true };
    else {
      const d = await get('https://v3.football.api-sports.io/fixtures?' + (k === 'live' ? 'live=all' : 'date=' + day()), { 'x-apisports-key': key }, 'af');
      if (k === 'live') ttl = adaptive();
      if (d && Array.isArray(d.response)) {
        let items = d.response.map(f => { try { return af(f, k === 'live'); } catch (e) { return null; } }).filter(Boolean);
        if (k === 'day') items = items.filter(m => m.st === 'live' || (m.st === 'sched' && m.ts < now + 16 * 36e5) || (m.st === 'ft' && m.ts > now - 12 * 36e5));
        out = { ok: true, updated: now, ttl, items };
      }
    }
  } else if (k === 'chk') {
    const key = env(/^bigballs|^bbs_/i);
    const d = key && await get('https://api.bigballsdata.com/v1/matches?sport=football&status=live&limit=100', { 'x-api-key': key });
    if (d && Array.isArray(d.data)) {
      out = { ok: true, updated: now, items: d.data.map(g => ({ id: g.id, h: g.home && g.home.name, a: g.away && g.away.name, hs: +((g.score || {}).home) || 0, as: +((g.score || {}).away) || 0, ts: Date.parse(g.kickoff_utc) })).filter(x => x.h && x.a) };
    }
  } else if (k === 'hl') {
    const key = env(/^highlightly/i);
    if (!key) out = { ok: false, error: 'no key' };
    else if (low('hl')) out = { ok: false, quota: true };
    else {
      const ds = [day(), new Date(now - 864e5).toISOString().slice(0, 10)];
      const rs = await Promise.all(ds.map(x => get('https://soccer.highlightly.net/highlights?date=' + x + '&limit=40', { 'x-rapidapi-key': key }, 'hl')));
      const items = rs.flatMap(r => (r && r.data) || []).filter(x => !x.category || /highlight/i.test(x.category)).map(x => {
        const m = x.match || {};
        return { id: x.id, title: String(x.title || '').trim(), url: x.url || '', img: x.imgUrl || '', ch: String(x.channel || '').trim(), h: m.homeTeam && m.homeTeam.name, a: m.awayTeam && m.awayTeam.name, ts: Date.parse(m.date), lg: (m.league || {}).name || '' };
      }).filter(x => x.url && x.h && x.a && !NOT_HL.test(x.title));
      if (rs.some(Boolean)) out = { ok: true, updated: now, items };
    }
  }
  res.setHeader('Cache-Control', 'public, s-maxage=' + (out.ok ? ttl : 120) + ', stale-while-revalidate=' + Math.min(ttl, 30));
  res.status(200).json(out);
};
