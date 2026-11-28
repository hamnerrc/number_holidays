// Series that come round more often than once a month (rule, round 7): lists every
// pair of shown events of the same unit and kind less than 28 days apart (calendar months can be 28).
// Usage: node tools/frequency.js [birthISO]
import { computeEvents } from "../js/engine.js";

const DAY = 86400000, YEAR = 365.2425 * DAY, MONTH = YEAR / 12;
const birth = Date.parse(process.argv[2] || "1990-03-17T08:41:00");
const ev = computeEvents(birth, birth, birth + 90 * YEAR);
const last = new Map(), hits = new Map();
for (const e of ev) {
    const key = `${e.unitId} · ${e.pattern}`;
    const prev = last.get(key);
    if (prev && e.t - prev.t < 28 * DAY) {
        if (!hits.has(key)) hits.set(key, []);
        hits.get(key).push(`${(((prev.t - birth) / YEAR)).toFixed(2)}y "${prev.headline}" → ${((e.t - prev.t) / DAY).toFixed(1)} d → "${e.headline}"`);
    }
    last.set(key, e);
}
console.log(`${ev.length} events, ${hits.size} series with repeats under a month`);
for (const [k, v] of hits) console.log(`\n${k} (${v.length})\n  ` + v.slice(0, 4).join("\n  "));
