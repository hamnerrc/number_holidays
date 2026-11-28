// The engine: every cool age for one person in a time window, scored and merged.
//
//   computeEvents(birthMs, fromMs, toMs) -> [event], sorted by time
//
// event = {
//   t, allDay, score, pattern, unitId,
//   pre, main, mono, note, post,  // "You are" | "1000…0" | "in binary" | "seconds old"
//   say, why, also: [say…],        // spoken form, why it's cool, other ways to say it
//   headline,                      // one plain-text sentence (calendar title, sharing)
//   named,                         // true for prefixed names ("1 gibisecond")
//   sub,                           // { main, note } binary/hex visual kept from a renamed event
//   track                          // { unitMs, count, unit } for the live odometer (timed events)
// }

import { UNITS, PREFIXES, BINARY_PREFIXES, PREFIX_BASES, PLANETS, TIME } from "./units.js";
import { PATTERNS, TOWERS } from "./patterns.js";
import { LIFESPANS } from "./lifespans.js";
import { ordinal, groupDigits, sup } from "./format.js";

const { SECOND, MINUTE, HOUR, DAY, JULIAN_YEAR } = TIME;

export const MIN_SCORE = 5.5;   // quality gate: nothing below this is ever shown
export const DAY_CAP = 12;      // at most this many per day (the best ones)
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
                out.push({
                    t, allDay: false, score, pattern: c.pattern, unitId: unit.id,
                    pre: light ? "The light from the moment you were born is now" : "You are",
                    main: c.main, mono: c.mono, note: c.note,
                    post: light ? `${unit.label} away` : `${unit.label} old`,
                    say: `${c.say} ${unit.label}${c.pattern === "hex" ? " (in hex)" : ""}`,
                    why: [c.why, unit.blurb].filter(Boolean).join(" · "),
                    also: [],
                    named: false,
                    track: { unitMs: approx, count: c.v, unit: unit.label },
                    headline: light
                        ? `The light from your birth is now ${c.say} ${unit.label} away`
                        : `You are ${c.say} ${unit.label} old${c.pattern === "hex" ? " (in hex)" : ""}`,
                });
            }
        }
    }
    return out;
}

// n × (prefix × base): "68 hectodays", "1 gibisecond", "333 megaseconds", "1 picopebiweek".
// Any whole count 1–999 (above that the next prefix takes over), plus power towers.
const YEARS_IN = { year: 1, decade: 10, century: 100, millennium: 1000 };
const MAX_COUNT = 999;

const PREFIXED_UNITS = (() => {
    const out = [];
    const si = [{ p: "", e: 0 }, ...PREFIXES];
    const bin = [{ p: "", b: 0 }, ...BINARY_PREFIXES];
    for (const base of PREFIX_BASES) {
        for (const s of si) {
            for (const bp of bin) {
                if (!s.p && !bp.p) continue;
                const mult = 10 ** s.e * 2 ** bp.b;
                const expr = [s.e ? `10${sup(s.e)}` : "", bp.b ? `2${sup(bp.b)}` : ""].filter(Boolean).join(" × ");
                out.push({
                    single: s.p + bp.p + base.base,
                    plural: s.p + bp.p + base.plural,
                    ms: base.ms * mult,
                    days: base.days ? base.days * mult : null,
                    years: YEARS_IN[base.base] ? YEARS_IN[base.base] * mult : null,
                    stacked: Boolean(s.p && bp.p),
                    odd: s.e % 3 !== 0, // deci/centi/deca/hecto
                    def: `1 ${s.p + bp.p + base.base} = ${expr} ${base.plural}`,
                });
            }
        }
    }
    return out;
})();

const isInt = x => Math.abs(x - Math.round(x)) < 1e-9;
const isRepdigit = n => n > 10 && /^(\d)\1+$/.test(String(n));

function countScore(n) {
    if (n === 1) return 7;
    if (n === 69) return 7;
    if (isRepdigit(n)) return 6.5;
    if (n % 10 === 0 && /^\d0+$/.test(String(n))) return 6.5; // 10, 20, 300…
    return 6;
}

function prefixedEvents(birth, from, to) {
    const out = [];
    for (const u of PREFIXED_UNITS) {
        const counts = [];
        const nLo = Math.max(1, Math.ceil((from - birth) / u.ms - 1e-9));
        const nHi = Math.min(MAX_COUNT, Math.floor((to - birth) / u.ms + 1e-9));
        for (let n = nLo; n <= nHi; n++) counts.push({ n, main: String(n), say: String(n), base: countScore(n), why: "" });
        for (const tw of TOWERS) {
            // Towers only on single-prefix units ("3↑↑3 microseconds"), never stacked ones.
            if (tw.v <= MAX_COUNT || u.stacked) continue;
            const t = birth + tw.v * u.ms;
            if (t >= from && t <= to) counts.push({ n: tw.v, main: tw.main, say: tw.say, base: tw.base, why: tw.why });
        }
        for (const c of counts) {
            // Whole numbers of years are ordinary birthdays, not prefix events.
            if (u.years && c.n * u.years >= 1 && isInt(c.n * u.years)) continue;
            const days = u.days ? c.n * u.days : null;
            const t = days && isInt(days) ? addDays(birth, Math.round(days)) : birth + c.n * u.ms;
            if (t < from || t > to || t - birth < MIN_AGE_MS) continue;
            // Ties between names for the same moment: smaller counts (68 hectodays over
            // 680 decadays), then standard prefixes (milli over deci), then shorter names.
            const score = c.base - (u.stacked ? 0.5 : 0) - 0.002 * String(c.n).length
                - (u.odd ? 0.0005 : 0) - 0.00001 * (c.n === 1 ? u.single : u.plural).length;
            if (score < MIN_SCORE) continue;
            const name = c.n === 1 ? u.single : u.plural;
            out.push({
                t, allDay: false, score, pattern: "prefix", unitId: u.single,
                pre: "You are", main: c.main, mono: false, note: "",
                post: `${name} old`,
                say: `${c.say} ${name}`,
                why: [c.why, `${u.def} · ${describeDuration(c.n * u.ms)}`].filter(Boolean).join(" · "),
                also: [], named: true,
                track: { unitMs: u.ms, count: c.n, unit: u.plural },
                headline: `You are ${c.say} ${name} old`,
            });
        }
    }
    return out;
}

function planetBirthdays(birth, from, to) {
    const out = [];
    for (const id of PLANETS) {
        const u = UNITS.find(x => x.id === id);
        const planet = u.label.replace(" years", "");
        const nLo = Math.max(1, Math.ceil((from - birth) / u.ms));
        const nHi = Math.floor((to - birth) / u.ms);
        for (let n = nLo; n <= nHi; n++) {
            const t = birth + n * u.ms;
            out.push({
                t, allDay: false, score: 6.5, pattern: "planet", unitId: `${id}-birthday`,
                pre: "Happy", main: ordinal(n), mono: false, note: "",
                post: `${planet} birthday`,
                say: `your ${ordinal(n)} ${planet} birthday`,
                why: `one ${planet} year is ${groupDigits(Math.round(u.ms / DAY))} Earth days`,
                also: [], named: false,
                track: { unitMs: u.ms, count: n, unit: `${planet} years` },
                headline: `Happy ${ordinal(n)} ${planet} birthday`,
            });
        }
    }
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
                also: [], named: false,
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
            also: [], named: false,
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

// A prefixed name replaces a plain one at the same moment ("1 gibisecond" over
// "2³⁰ seconds"); the binary/hex visual is kept as `sub`.
function pickBest(cluster) {
    const top = cluster.reduce((a, b) => (b.score > a.score ? b : a));
    // Renaming only applies to the exact same moment, not a neighbour in the same minute.
    const same = cluster.filter(e => Math.abs(e.t - top.t) <= 1);
    const named = same.filter(e => e.named);
    const best = named.length ? named.reduce((a, b) => (b.score > a.score ? b : a)) : top;
    const visual = same.find(e => e.mono && e !== best);
    if (visual && !best.mono) best.sub = { main: visual.main, note: visual.note, track: visual.track };
    best.score = top.score;
    const also = [];
    for (const e of cluster) {
        if (e === best) { also.push(...e.also); continue; }
        also.push(e.allDay ? e.headline : e.say + offsetNote(e.t - best.t), ...e.also);
    }
    best.also = [...new Set(also)].slice(0, 5);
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

// Keep the DAY_CAP best events on each local day.
function capPerDay(events) {
    const byDay = new Map();
    for (const e of events) {
        const k = new Date(e.t).toDateString();
        if (!byDay.has(k)) byDay.set(k, []);
        byDay.get(k).push(e);
    }
    const keep = new Set();
    for (const list of byDay.values()) {
        [...list].sort((a, b) => b.score - a.score || a.t - b.t).slice(0, DAY_CAP).forEach(e => keep.add(e));
    }
    return events.filter(e => keep.has(e));
}

export function computeEvents(birth, from, to) {
    from = Math.max(from, birth);
    if (to <= from) return [];
    // Work in whole local days so the per-day cap sees every candidate of a day.
    const dayFrom = Math.max(birth, startOfDay(from));
    const dayTo = addDays(startOfDay(to), 1);
    const all = capPerDay(merge([
        ...numericEvents(birth, dayFrom, dayTo),
        ...prefixedEvents(birth, dayFrom, dayTo),
        ...planetBirthdays(birth, dayFrom, dayTo),
        ...weekdayEvents(birth, dayFrom, dayTo),
        ...lifespanEvents(birth, dayFrom, dayTo),
    ]));
    return all.filter(e => (e.allDay ? e.t + DAY > from : e.t >= from) && e.t <= to);
}

export const ageYears = (birth, t) => (t - birth) / (365.2425 * DAY);
