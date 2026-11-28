// The engine: every cool age for one person in a time window, scored and merged.
//
//   computeEvents(birthMs, fromMs, toMs) -> [event], sorted by time
//
// event = {
//   t, allDay, score, pattern, unitId,
//   pre, main, mono, note, post,  // "You are" | "1000…0" | "in binary" | "seconds old"
//   say, why, also: [say…],        // spoken form, why it's cool, other ways to say it
//   headline                       // one plain-text sentence (calendar title, sharing)
// }

import { UNITS, PREFIXES, PREFIX_BASES, TIME } from "./units.js";
import { PATTERNS } from "./patterns.js";
import { LIFESPANS } from "./lifespans.js";
import { ordinal, groupDigits, sup } from "./format.js";

const { SECOND, MINUTE, HOUR, DAY, JULIAN_YEAR } = TIME;

export const MIN_SCORE = 5.5;   // quality gate: nothing below this is ever shown
const MIN_AGE_MS = HOUR;        // ignore events in the first hour of life
const MONTH_APPROX = 30.436875 * DAY;

// ---------- calendar arithmetic (local time) ----------

export function addDays(ms, n) {
    const d = new Date(ms);
    d.setDate(d.getDate() + n);
    return d.getTime();
}

export function addMonths(ms, n) {
    const b = new Date(ms);
    const d = new Date(ms);
    d.setDate(1);
    d.setMonth(d.getMonth() + n);
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(b.getDate(), last));
    return d.getTime();
}

function startOfDay(ms) {
    const d = new Date(ms);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
}

function unitTime(unit, birth, v) {
    if (unit.kind === "exact") return birth + v * unit.ms;
    if (unit.kind === "days") return addDays(birth, v * unit.days);
    return addMonths(birth, v * unit.months);
}

function unitApproxMs(unit) {
    if (unit.kind === "exact") return unit.ms;
    if (unit.kind === "days") return unit.days * DAY;
    return unit.months * MONTH_APPROX;
}

// ---------- prefix aliases: 1,000,000,000 seconds -> "1 gigasecond" ----------

const ALIAS_BASES = { s: "second", min: "minute", h: "hour", d: "day", wk: "week" };

function prefixAlias(unitId, v) {
    const base = ALIAS_BASES[unitId];
    if (!base) return null;
    const k = Math.floor(Math.log10(v));
    const pf = PREFIXES.filter(p => p.e > 0 && p.e % 3 === 0 && p.e <= k && k - p.e <= 2).pop();
    if (!pf) return null;
    const n = Math.round(v / 10 ** pf.e);
    if (n * 10 ** pf.e !== v) return null;
    return `${n} ${pf.p}${base}${n === 1 ? "" : "s"}`;
}

// ---------- families ----------

function numericEvents(birth, from, to) {
    const out = [];
    for (const unit of UNITS) {
        const approx = unitApproxMs(unit);
        const slack = unit.kind === "exact" ? 1 : 1.03;
        const lo = Math.max(1, ((from - birth) / approx) / slack);
        const hi = ((to - birth) / approx) * slack;
        if (hi < 1) continue;
        for (const pid of unit.patterns) {
            for (const c of PATTERNS[pid](lo, hi)) {
                const t = unitTime(unit, birth, c.v);
                if (t < from || t > to || t - birth < MIN_AGE_MS) continue;
                const score = c.base * unit.factor;
                if (score < MIN_SCORE) continue;
                const light = unit.light;
                const alias = c.pattern === "round" ? prefixAlias(unit.id, c.v) : null;
                out.push({
                    t, allDay: false, score, pattern: c.pattern, unitId: unit.id,
                    pre: light ? "The light from the moment you were born is now" : "You are",
                    main: c.main, mono: c.mono, note: c.note,
                    post: light ? `${unit.label} away` : `${unit.label} old`,
                    say: `${c.say} ${unit.label}${c.pattern === "hex" ? " (in hex)" : ""}`,
                    why: [c.why, unit.blurb].filter(Boolean).join(" · "),
                    also: alias ? [alias] : [],
                    headline: light
                        ? `The light from your birth is now ${c.say} ${unit.label} away`
                        : `You are ${c.say} ${unit.label} old${c.pattern === "hex" ? " (in hex)" : ""}`,
                });
            }
        }
    }
    return out;
}

// n × (prefix × base): "333 megaseconds", "1 microcentury", "69 kiloseconds".
const PREFIX_COUNTS = [
    ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => ({ n, base: n === 1 ? 7 : 6, kind: "small" })),
    ...[11, 22, 33, 44, 55, 66, 77, 88, 99, 111, 222, 333, 444, 555, 666, 777, 888, 999]
        .map(n => ({ n, base: 6.5, kind: "repdigit" })),
    { n: 69, base: 7, kind: "nice" },
    { n: 42, base: 6, kind: "nice" },
    { n: 420, base: 6, kind: "nice" },
];
const EXACT_BASES = new Set(["second", "minute", "hour", "day", "week"]);
const YEARS_IN = { year: 1, decade: 10, century: 100, millennium: 1000 };

function prefixedEvents(birth, from, to) {
    const out = [];
    PREFIX_BASES.forEach((b, bi) => {
        for (const pf of PREFIXES) {
            const unitMs = b.ms * 10 ** pf.e;
            for (const { n, base, kind } of PREFIX_COUNTS) {
                // n = 1..9 on second/minute/hour/day/week is just a round number (aliased above).
                if (kind === "small" && EXACT_BASES.has(b.base)) continue;
                // Whole numbers of years are birthdays, not prefix events.
                if (YEARS_IN[b.base]) {
                    const years = n * YEARS_IN[b.base] * 10 ** pf.e;
                    if (years >= 1 && Math.abs(years - Math.round(years)) < 1e-9) continue;
                }
                const t = birth + n * unitMs;
                if (t < from || t > to || t - birth < MIN_AGE_MS) continue;
                const score = (base - (pf.e % 3 ? 0.5 : 0)) * 0.95 + bi * 0.001;
                if (score < MIN_SCORE) continue;
                const name = `${pf.p}${n === 1 ? b.base : b.plural}`;
                out.push({
                    t, allDay: false, score, pattern: "prefix", unitId: `${pf.p}${b.base}`,
                    pre: "You are", main: String(n), mono: false, note: "",
                    post: `${name} old`,
                    say: `${n} ${name}`,
                    why: `1 ${pf.p}${b.base} = 10${sup(pf.e)} ${b.plural} · ${describeDuration(n * unitMs)}`,
                    also: [],
                    headline: `You are ${n} ${name} old`,
                });
            }
        }
    });
    return out;
}

function describeDuration(ms) {
    if (ms >= 2 * JULIAN_YEAR) return `${(ms / JULIAN_YEAR).toFixed(2)} years`;
    if (ms >= 2 * DAY) return `${groupDigits(Math.round(ms / DAY))} days`;
    if (ms >= 2 * HOUR) return `${(ms / HOUR).toFixed(1)} hours`;
    if (ms >= 2 * MINUTE) return `${(ms / MINUTE).toFixed(1)} minutes`;
    return `${(ms / SECOND).toFixed(1)} seconds`;
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function weekdayEvents(birth, from, to) {
    const out = [];
    const birthDay = startOfDay(birth);
    const bw = new Date(birth).getDay();
    for (let w = 0; w < 7; w++) {
        const first = addDays(birthDay, (w - bw + 7) % 7); // your 1st one (birthday counts)
        const lo = Math.max(1, (from - first) / (7 * DAY) - 1);
        const hi = (to - first) / (7 * DAY) + 2;
        const cands = [...PATTERNS.round(lo, hi), ...PATTERNS.repdigit(lo, hi)];
        for (const c of cands) {
            if (c.v < 100) continue;
            const t = addDays(first, (c.v - 1) * 7);
            if (t + DAY <= from || t > to) continue;
            const isThousand = c.pattern === "round" && /^1,000/.test(c.main) && c.v >= 1000;
            const score = c.v < 1000 ? 6.5 : isThousand ? 8 : 7;
            out.push({
                t, allDay: true, score, pattern: "weekday", unitId: `weekday-${w}`,
                pre: "Today is your", main: ordinal(c.v), mono: false, note: "",
                post: WEEKDAYS[w],
                say: `your ${ordinal(c.v)} ${WEEKDAYS[w]}`,
                why: `counting every ${WEEKDAYS[w]} since you were born${w === bw ? " (you were born on one)" : ""}`,
                also: [],
                headline: `Today is your ${ordinal(c.v)} ${WEEKDAYS[w]}`,
            });
        }
    }
    return out;
}

function lifespanEvents(birth, from, to) {
    const out = [];
    const birthDay = startOfDay(birth);
    for (const p of LIFESPANS) {
        const days = Math.round((Date.parse(p.died) - Date.parse(p.born)) / DAY);
        const t = addDays(birthDay, days);
        if (t + DAY <= from || t > to) continue;
        const years = Math.floor(days / 365.2425);
        out.push({
            t, allDay: true, score: 7, pattern: "lifespan", unitId: "lifespan",
            pre: "Today you're exactly as old as", main: p.name, mono: false, note: "",
            post: "ever got",
            say: `as old as ${p.name} ever got`,
            why: `${p.name} lived ${groupDigits(days)} days, about ${years} years (${p.born.slice(0, 4)}–${p.died.slice(0, 4)}). Tomorrow you'll have outlived them.`,
            also: [],
            headline: `Today you're exactly as old as ${p.name} ever got`,
        });
    }
    return out;
}

// ---------- merge + public API ----------

// Duplicate times keep only the best event. "Same time" means the same clock minute
// (1 gigasecond = 10¹⁸ ns = 10¹² ms, and 999,999,999 s is a second before it, both
// 12:46), or the same date for all-day events. The others become "also" lines on the
// winner. Events a minute apart (2²⁴ − 1 and 2²⁴ minutes) both stay.
const minuteOf = t => Math.floor(t / MINUTE);

function offsetNote(dt) {
    const a = Math.abs(dt);
    if (a < SECOND) return "";
    const s = a < MINUTE ? `${Math.round(a / SECOND)} s` : `${Math.round(a / MINUTE)} min`;
    return ` (${s} ${dt < 0 ? "earlier" : "later"})`;
}

function pickBest(cluster) {
    const best = cluster.reduce((a, b) => (b.score > a.score ? b : a));
    const also = [];
    for (const e of cluster) {
        if (e === best) { also.push(...e.also); continue; }
        also.push(e.allDay ? e.headline : e.say + offsetNote(e.t - best.t), ...e.also);
    }
    best.also = [...new Set(also)];
    return best;
}

function merge(events) {
    events.sort((a, b) => a.t - b.t || b.score - a.score);
    const out = [];
    let cluster = [];
    const flush = () => { if (cluster.length) out.push(pickBest(cluster)); cluster = []; };

    for (const e of events.filter(e => !e.allDay)) {
        if (cluster.length && minuteOf(e.t) !== minuteOf(cluster[0].t)) flush();
        cluster.push(e);
    }
    flush();

    const byDate = new Map();
    for (const e of events.filter(e => e.allDay)) {
        const key = new Date(e.t).toDateString();
        if (!byDate.has(key)) byDate.set(key, []);
        byDate.get(key).push(e);
    }
    for (const group of byDate.values()) out.push(pickBest(group));

    return out.sort((a, b) => a.t - b.t);
}

export function computeEvents(birth, from, to) {
    from = Math.max(from, birth);
    if (to <= from) return [];
    return merge([
        ...numericEvents(birth, from, to),
        ...prefixedEvents(birth, from, to),
        ...weekdayEvents(birth, from, to),
        ...lifespanEvents(birth, from, to),
    ]);
}

export const ageYears = (birth, t) => (t - birth) / (365.2425 * DAY);
