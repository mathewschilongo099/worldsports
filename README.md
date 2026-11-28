# WorldSports (ScoreHub)

Mobile-first live scores website in an AiScore-style layout.

## Current state
`index.html` is a single-file front-end prototype with demo data and simulated live updates:
- Live and All Games lists grouped by league, with sport chips (Football, Basketball, AM. Football)
- Match page: events, stats, form, Who will win vote
- Tips: top games of the day, Home / Draw / Away picks, editorial analysis
- News, Favorites (saved in the browser), Leagues with standings
- Dark and light mode

Open `index.html` in a browser to try it.

## Plan (next)
- Next.js backend with provider adapters that map every API into one normalized schema (Match, Team, League, Event, Standing, Article)
- League-to-provider routing table with a per-provider quota budget (Football-Data.org, API-Football, Sportmonks free, ESPN unofficial endpoints)
- Worker that polls only when matches are live, caches in Redis, stores in Postgres, pushes updates with Server-Sent Events
- Admin panel: score overrides, Tips selection and analysis, news
- Free AI APIs (Gemini, Groq, OpenRouter) to draft match previews, reviewed by editors before publishing

Note: ESPN endpoints are unofficial; check ESPN terms before commercial use.
