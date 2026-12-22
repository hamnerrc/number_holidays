# Number Holidays

Shows when your age is a beautiful number. Plain scripts, no build step; GitHub Pages serves `main`.

- What counts as cool was settled in rating rounds with the developer: `PLAN.md` §4. Those rules are decisions, so don't loosen them to fix density. Read the round you need, not the whole file.
- `js/engine.js` finds and ranks moments · `js/patterns.js` number patterns · `js/units.js` units · `js/astro.js` planets and sky · `js/calendars.js` calendars · `js/app.js` page.
- `npm test` before and after every change. After changing rules or units, also run `node tools/density.js` and compare the events per day.
- Exact, canonical units only. No estimates.
- Generators are closed-form or enumerated for the time window: never scan every integer.
- Birth dates stay in the browser (localStorage and the URL hash).
