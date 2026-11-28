// What-if coverage simulator: engine events + candidate families, cumulatively.
// Coverage = share of days with at least one event. Usage: node tools/whatif.js
import { computeEvents } from "../js/engine.js";
import { PREFIXES, BINARY_PREFIXES, PREFIX_BASES } from "../js/units.js";

const S = 1000, MIN = 60 * S, H = 60 * MIN, D = 24 * H, JY = 365.25 * D, YEAR = 365.2425 * D;
const birth = Date.parse(process.argv[2] || "1990-03-17T08:41:00");
const bands = [[0, 1], [1, 5], [5, 10], [10, 20], [20, 40], [40, 60], [60, 90]];
const LIFE = 90 * YEAR;
const dayIdx = t => Math.floor((t - birth) / D);

// Generic "count × unit" family: units = [{ms}], counts filter.
function unitFamily(units, maxCount) {
    const out = [];
    for (const u of units) {
        const top = Math.min(maxCount, Math.floor(LIFE / u.ms));
        for (let n = 1; n <= top; n++) { const dt = n * u.ms; if (dt >= H) out.push(dt); }
    }
    return out;
}
function prefixed(bases, maxCount, { si = true, bin = true, stacked = true } = {}) {
    const units = [];
    const S0 = [{ e: 0 }, ...(si ? PREFIXES : [])], B0 = [{ b: 0 }, ...(bin ? BINARY_PREFIXES : [])];
    for (const b of bases) for (const s of S0) for (const p of B0) {
        if (!s.e && !p.b) continue;
        if (s.e && p.b && !stacked) continue;
        units.push({ ms: b.ms * 10 ** s.e * 2 ** p.b });
    }
    return unitFamily(units, maxCount);
}

const baseEvents = computeEvents(birth, birth, birth + LIFE).map(e => e.t - birth);
const EXTRA_BASES = [
    { name: "fortnight", ms: 14 * D }, { name: "month", ms: YEAR / 12 }, { name: "beat", ms: 86.4 * S },
    { name: "helek", ms: 10 * S / 3 }, { name: "moment", ms: 90 * S }, { name: "ke", ms: 14.4 * MIN },
    { name: "shake", ms: 1e-5 }, { name: "olympiad", ms: 4 * JY }, { name: "lustrum", ms: 5 * JY },
    { name: "indiction", ms: 15 * JY },
];
const WORDS = [12, 20, 144, 1728, 1e4, 1e5, 1e7]; // dozen score gross great-gross myriad lakh crore
const wordUnits = PREFIX_BASES.flatMap(b => WORDS.map(w => ({ ms: b.ms * w })));
const MOONS = [1.769137786, 3.551181, 7.15455296, 16.6890184, 15.945, 0.31891023, 1.263, 0.942, 1.370218, 1.887802, 2.736915, 4.518212, 1.413479, 2.520379, 5.876854]
    .map(d => ({ ms: d * D }));

const scenarios = [
    ["v2 engine as shipped", []],
    ["+ more prefix bases (fortnight, month, beat, helek, moment, ke, shake, olympiad, lustrum, indiction)", prefixed(EXTRA_BASES, 999)],
    ["+ number words × bases (dozen, score, gross, great gross, myriad, lakh, crore), counts ≤ 999", unitFamily(wordUnits, 999)],
    ["+ moon birthdays (15 moons), counts ≤ 999", unitFamily(MOONS, 999)],
    ["+ prefixed counts up to 9,999 (all bases)", prefixed([...PREFIX_BASES, ...EXTRA_BASES], 9999)],
    ["+ moon birthdays, any count", unitFamily(MOONS, 1e9)],
];

let pool = [...baseEvents];
for (const [name, extra] of scenarios) {
    pool = pool.concat(extra);
    const days = new Set(pool.filter(dt => dt <= LIFE).map(dt => dayIdx(birth + dt)));
    const row = bands.map(([a, b]) => {
        const lo = Math.floor(a * YEAR / D), hi = Math.floor(b * YEAR / D);
        let c = 0; for (let d = lo; d < hi; d++) if (days.has(d)) c++;
        return (100 * c / (hi - lo)).toFixed(0).padStart(4) + "%";
    });
    const total = (100 * days.size / Math.floor(LIFE / D)).toFixed(1);
    console.log(`${total.padStart(5)}% | ${row.join(" ")} | ${name}`);
}
console.log("        ages:   " + bands.map(([a, b]) => `${a}-${b}`.padStart(5)).join(""));
