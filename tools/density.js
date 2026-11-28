// Events/day by age from the real engine, for one person. Target: >= 4/day.
// Usage: node tools/density.js [birthISO]
import { computeEvents } from "../js/engine.js";

const DAY = 86400000, YEAR = 365.2425 * DAY;
const birth = Date.parse(process.argv[2] || "1990-03-17T08:41:00");
const ages = [0, 1, 2, 5, 10, 20, 30, 40, 50, 60, 70, 80, 90];
const byPattern = {};
console.log("age   events/day   (window: that year of life)");
for (const a of ages) {
    const ev = computeEvents(birth, birth + a * YEAR, birth + (a + 1) * YEAR);
    for (const e of ev) byPattern[e.pattern] = (byPattern[e.pattern] || 0) + 1;
    console.log(String(a).padStart(3), (ev.length / 365.2425).toFixed(3).padStart(10), "  " + "█".repeat(Math.min(60, Math.round(ev.length / 2))));
}
const life = computeEvents(birth, birth, birth + 90 * YEAR);
console.log(`\nlifetime (0–90): ${life.length} events = ${(life.length / (90 * 365.2425)).toFixed(3)}/day; target 4/day = ${Math.round(4 * 90 * 365.2425)}`);
const fam = {};
for (const e of life) fam[e.pattern] = (fam[e.pattern] || 0) + 1;
console.log("by family:", Object.entries(fam).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(", "));
