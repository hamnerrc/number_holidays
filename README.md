# Number Holidays

The exact moments your age becomes a beautiful number: 1 gibisecond (2³⁰ seconds, a 1 and thirty 0s in binary), 68 hectodays, 3↑↑3 microseconds, your 1,000th Friday, your 131st Mercury birthday, C0FFEE minutes in hex.

Live: https://hamnerrc.github.io/number_holidays/

- Exact, canonical units only. No estimates.
- Rules for what counts as cool come from calibration rounds (see `PLAN.md` §4). Anything that fails them is never shown.
- Everything runs in the browser. Your birth date stays in localStorage and the URL hash.

## Develop

```sh
python3 -m http.server     # then open http://localhost:8000
npm test                   # engine tests (Node 18+)
node tools/density.js      # events/day by age
```
