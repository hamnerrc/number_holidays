// Fraction of days with at least one event, by age band. Goal: ~99% of days.
// Usage: node tools/coverage.js [birthISO]
import { computeEvents } from "../js/engine.js";

const DAY = 86400000, YEAR = 365.2425 * DAY;
const birth = Date.parse(process.argv[2] || "1990-03-17T08:41:00");
const bands = [[0, 1], [1, 5], [5, 10], [10, 20], [20, 30], [30, 40], [40, 50], [50, 60], [60, 70], [70, 80], [80, 90]];
let totDays = 0, totCovered = 0;
console.log("ages      days-with-event   events/day");
for (const [a, b] of bands) {
    const from = birth + a * YEAR, to = birth + b * YEAR;
    const ev = computeEvents(birth, from, to);
    const days = new Set(ev.map(e => new Date(e.t).toDateString()));
    const n = Math.round((to - from) / DAY);
    totDays += n; totCovered += days.size;
    console.log(`${String(a).padStart(2)}–${String(b).padEnd(3)}   ${(100 * days.size / n).toFixed(1).padStart(6)}%          ${(ev.length / n).toFixed(2)}`);
}
console.log(`0–90     ${(100 * totCovered / totDays).toFixed(1).padStart(6)}%   (goal 99%)`);
