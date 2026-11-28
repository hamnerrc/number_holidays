# Number Holidays

The exact moments your age becomes a beautiful number: 2³⁰ seconds (a 1 followed by thirty 0s in binary), 1 gigasecond, your 1,000th Friday, 69 Venus years, C0FFEE minutes in hex.

Live: https://hamnerrc.github.io/number_holidays/

- Exact, canonical units only. No estimates.
- Every candidate is scored against a calibrated taste model (see `PLAN.md` §4). Anything below the bar is never shown.
- Everything runs in the browser. Your birth date stays in localStorage and the URL hash.

## Develop

```sh
python3 -m http.server     # then open http://localhost:8000
npm test                   # engine tests (Node 18+)
node tools/density.js      # events/day by age
```
