// Vercel serverless function: fetches ESPN scoreboards, normalizes them into one Match format.
// Edge-cached for 10s so every visitor shares one upstream fetch.
const L = {
  football: [
    ['uefa.champions', 'Europe: UEFA Champions League', '🌍'], ['uefa.europa', 'Europe: UEFA Europa League', '🌍'], ['uefa.europa.conf', 'Europe: UEFA Conference League', '🌍'],
    ['eng.1', 'England: Premier League', '🇬🇧'], ['eng.2', 'England: Championship', '🇬🇧'], ['esp.1', 'Spain: La Liga', '🇪🇸'],
    ['ger.1', 'Germany: Bundesliga', '🇩🇪'], ['ita.1', 'Italy: Serie A', '🇮🇹'], ['fra.1', 'France: Ligue 1', '🇫🇷'],
    ['ned.1', 'Netherlands: Eredivisie', '🇳🇱'], ['por.1', 'Portugal: Primeira Liga', '🇵🇹'], ['sco.1', 'Scotland: Premiership', '🇬🇧'],
    ['tur.1', 'Turkey: Super Lig', '🇹🇷'], ['bra.1', 'Brazil: Serie A', '🇧🇷'], ['arg.1', 'Argentina: Liga Profesional', '🇦🇷'],
    ['mex.1', 'Mexico: Liga MX', '🇲🇽'], ['usa.1', 'USA: MLS', '🇺🇸'], ['aus.1', 'Australia: A-League', '🇦🇺'],
    ['fifa.world', 'International: FIFA World Cup', '🌍'], ['fifa.friendly', 'International: Friendlies', '🌍']
  ],
  basketball: [['nba', 'USA: NBA', '🇺🇸']],
  hockey: [['nhl', 'USA: NHL', '🇺🇸']],
  amfootball: [['nfl', 'USA: NFL', '🇺🇸']]
};
const PATH = { football: 'soccer', basketball: 'basketball', hockey: 'hockey', amfootball: 'football' };
const BASE = 'https://site.api.espn.com/apis/site/v2/sports/';
const day = d => d.toISOString().slice(0, 10).replace(/-/g, '');
const clean = s => String(s || '').trim();
// Betting / fantasy content is left out of the news feed.
const BAD = /\b(bet|bets|betting|odds|fantasy|parlay|picks?|prediction|predictions|sportsbook|gambl\w*)\b/i;
let LOG = [];
const get = async url => {
  const h = { 'User-Agent': 'Mozilla/5.0 (compatible; ScoreHub/1.0)', Accept: 'application/json' };
  try {
    const r = await fetch(url, { headers: h, signal: AbortSignal.timeout(8000) });
    LOG.push(r.status + ' ' + url.replace(BASE, ''));
    return r.ok ? await r.json() : null;
  } catch (e) {
    LOG.push('ERR ' + (e && e.message) + ' ' + url.replace(BASE, ''));
    return null;
  }
};

function label(sp, s, nm) {
  if (nm === 'STATUS_HALFTIME') return 'HT';
  if (sp === 'football') {
    if (/EXTRA/.test(nm)) return 'ET';
    if (/PENALT|SHOOTOUT/.test(nm)) return 'PEN';
    return parseInt(s.displayClock) || (s.type && s.type.shortDetail) || 'Live';
  }
  if (nm === 'STATUS_END_PERIOD') return 'End P' + s.period;
  const max = sp === 'hockey' ? 3 : 4;
  return (s.period > max ? 'OT' : (sp === 'hockey' ? 'P' : 'Q') + s.period) + ' ' + (s.displayClock || '');
}

function norm(e, j) {
  const c = (e.competitions || [])[0];
  if (!c) return null;
  const H = (c.competitors || []).find(x => x.homeAway === 'home');
  const A = (c.competitors || []).find(x => x.homeAway === 'away');
  if (!H || !A) return null;
  const s = e.status || c.status || {}, t = s.type || {}, nm = t.name || '';
  if (/POSTPONED|CANCEL/.test(nm)) return null;
  const st = t.state === 'in' ? 'live' : t.state === 'post' ? 'ft' : 'sched';
  const ht0 = H.team || {}, at0 = A.team || {};
  let ev = [], ht = '';
  if (j.sp === 'football') {
    ev = (c.details || []).filter(d => d.scoringPlay || d.yellowCard || d.redCard).map(d => {
      const ty = d.scoringPlay ? 'g' : d.redCard ? 'r' : 'y';
      return {
        mn: parseInt((d.clock || {}).displayValue) || 0, ty,
        tm: d.team && String(d.team.id) === String(ht0.id) ? 'h' : 'a',
        p: clean(((d.athletesInvolved || [])[0] || {}).displayName) || (ty === 'g' ? 'Goal' : ty === 'r' ? 'Red card' : 'Yellow card')
      };
    });
    const a = (H.linescores || [])[0], b = (A.linescores || [])[0];
    if (a && b && (s.period >= 2 || st === 'ft')) ht = a.value + '-' + b.value;
  }
  return {
    id: Number(e.id), sp: j.sp, src: 'espn', slug: j.slug, lg: j.name, fl: j.flag, pr: j.pr,
    h: clean(ht0.shortDisplayName || ht0.displayName) || 'TBD', a: clean(at0.shortDisplayName || at0.displayName) || 'TBD',
    hf: clean(ht0.displayName), af: clean(at0.displayName),
    hl: ht0.logo || '', al: at0.logo || '', st,
    mn: st === 'live' ? label(j.sp, s, nm) : null,
    hs: Number(H.score) || 0, as: Number(A.score) || 0,
    t: e.date, ts: Date.parse(e.date), ht, ev,
    ven: clean((c.venue || {}).fullName), city: clean(((c.venue || {}).address || {}).city)
  };
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'public, s-maxage=10, stale-while-revalidate=30');
  LOG = [];
  const now = Date.now();
  const dbg = req.query && req.query.debug;
  if (req.query && req.query.type === 'news') {
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=300');
    const src = [['Football', 'soccer/eng.1'], ['Football', 'soccer/uefa.champions'], ['Football', 'soccer/esp.1'], ['Basketball', 'basketball/nba'], ['Hockey', 'hockey/nhl'], ['AM. Football', 'football/nfl']];
    const out = await Promise.all(src.map(async ([sp, p]) => {
      const d = await get(BASE + p + '/news?limit=8');
      return ((d && d.articles) || []).map(a => ({
        sp, title: clean(a.headline),
        url: String((a.links && a.links.web && a.links.web.href) || '').replace(/^http:\/\//, 'https://'),
        ts: Date.parse(a.published) || 0
      })).filter(a => a.title && a.url && !BAD.test(a.title));
    }));
    const seen = {};
    const news = out.flat().filter(a => !seen[a.url] && (seen[a.url] = 1)).sort((a, b) => b.ts - a.ts).slice(0, 24);
    return res.status(200).json({ news, log: dbg ? LOG : undefined });
  }
  const rng = day(new Date(now - 864e5)) + '-' + day(new Date(now + 864e5));
  const jobs = [];
  Object.entries(L).forEach(([sp, list]) => list.forEach(([slug, name, flag], i) => jobs.push({ sp, slug, name, flag, pr: i })));
  const out = await Promise.all(jobs.map(async j => {
    const u = BASE + PATH[j.sp] + '/' + j.slug + '/scoreboard';
    const d = (await get(u + '?limit=200&dates=' + rng)) || (await get(u));
    return ((d && d.events) || []).map(e => { try { return norm(e, j); } catch (x) { LOG.push('NORM ' + j.slug + ' ' + x.message); return null; } }).filter(Boolean);
  }));
  const all = out.flat();
  const matches = all.filter(m => m.st === 'live' || (m.st === 'ft' && m.ts > now - 18 * 36e5) || (m.st === 'sched' && m.ts < now + 30 * 36e5));
  const leagues = jobs.map(j => ({ slug: j.slug, name: j.name, flag: j.flag, sp: j.sp }));
  res.status(200).json({ updated: now, matches, leagues, raw: dbg ? all.length : undefined, log: dbg ? LOG.slice(0, 60) : undefined });
};
