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
import { PATTERNS, TOWERS, FAMOUS } from "./patterns.js";
import { fullMoonsBetween, newMoonsBetween, seasons, eclipsesBetween, apsides } from "./astro.js";
import { rdFromLocal, localFromRd, hebrewFromFixed, hebrewBirthday, islamicFromFixed, fixedFromIslamic,
    fixedFromHebrew, chineseNewYear, chineseDate, ZODIAC_ANIMALS, ZODIAC_ELEMENTS } from "./calendars.js";
import { LIFESPANS } from "./lifespans.js";
import { ordinal, groupDigits, sup } from "./format.js";

const { SECOND, MINUTE, HOUR, DAY, JULIAN_YEAR } = TIME;

export const MIN_SCORE = 5.5;   // quality gate: nothing below this is ever shown
export const DAY_CAP = 12;      // at most this many per day (the best ones)
const MIN_AGE_MS = HOUR;        // ignore events in the first hour of life
const MONTH_APPROX = 30.436875 * DAY;

// Rule (round 7): a series that comes round more often than once a month isn't worth
// celebrating ("347 attoexbiweeks", every 8 days). Below that step only its very nicest
// numbers stay, and of two nice counts less than a month apart only the nicer one.
const RARE_GAP = MONTH_APPROX;
const countRank = n => (n === 1 ? 4 : n === 69 ? 3 : /^[1-9]0+$/.test(String(n)) ? 2 : /^(\d)\1+$/.test(String(n)) && n > 10 ? 1 : 0);
const NICE_COUNTS = [1, 69, 1000]; // 1000 is never shown (the next prefix takes over) but outranks 999
for (let d = 1; d <= 9; d++) NICE_COUNTS.push(10 * d, 100 * d, 11 * d, 111 * d);
export function rareCount(n, stepMs) {
    if (stepMs >= RARE_GAP) return true;
    const r = countRank(n);
    if (!r) return false;
    return NICE_COUNTS.every(m => m === n || Math.abs(m - n) * stepMs >= RARE_GAP || countRank(m) < r);
}
// Counts 1–999 of a unit that survive the rule, in [lo, hi].
function rareCounts(lo, hi, stepMs) {
    if (stepMs >= RARE_GAP) { const out = []; for (let n = lo; n <= hi; n++) out.push(n); return out; }
    return NICE_COUNTS.filter(n => n >= lo && n <= hi && rareCount(n, stepMs)).sort((a, b) => a - b);
}
// Distance, in units, to the nearest neighbour at least as nice in a pattern's series:
// round 300 → 400 is 100; repdigit 333 → 444 is 111; 999 → 1,000 is 1.
// "1 followed by zeros" and the sparse patterns (2ⁿ, hex words, towers) are exempt here.
function seriesStep(c) {
    if (c.pattern === "round") {
        const k = Math.floor(Math.log10(c.v) + 1e-9);
        return Math.round(c.v / 10 ** k) === 1 ? Infinity : 10 ** k;
    }
    if (c.pattern === "repdigit") {
        const digits = c.main.replace(/\D/g, ""), L = digits.length, d = Number(digits[0]);
        const ones = (10 ** L - 1) / 9, p = 10 ** (L - 1);
        return Math.min(ones, ones * d - d * p, (d + 1) * p - ones * d);
    }
    return Infinity;
}
// Sparse series that still bunch up (BED and BEE weeks are a week apart; 3¹¹ and 5⁸
// seconds 2.5 days): of members less than a month apart only the best stays. Decided on
// the whole series, so the answer never depends on the window being computed.
const thinCache = new Map();
function thinned(key, cands, stepMs) {
    if (thinCache.has(key)) return thinCache.get(key);
    const kept = [];
    for (const c of [...cands].sort((a, b) => b.base - a.base || a.v - b.v)) {
        if (kept.every(k => Math.abs(k - c.v) * stepMs >= RARE_GAP)) kept.push(c.v);
    }
    const set = new Set(kept);
    thinCache.set(key, set);
    return set;
}
const THINNED = ["hex", "power", "factorial", "tower", "perfect", "repsq", "gauss"];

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

// ---------- leap seconds ----------
// "N seconds old" means N SI seconds elapsed. Clocks (and JS time) skip the 27 leap
// seconds inserted 1972–2016, so an exact-duration moment lands that many seconds
// earlier on the clock for anyone born before them. No more are planned (CGPM 2026).
const LEAP_SECONDS = ["1972-07-01", "1973-01-01", "1974-01-01", "1975-01-01", "1976-01-01", "1977-01-01",
    "1978-01-01", "1979-01-01", "1980-01-01", "1981-07-01", "1982-07-01", "1983-07-01", "1985-07-01", "1988-01-01",
    "1990-01-01", "1991-01-01", "1992-07-01", "1993-07-01", "1994-07-01", "1996-01-01", "1997-07-01", "1999-01-01",
    "2006-01-01", "2009-01-01", "2012-07-01", "2015-07-01", "2017-01-01"].map(d => Date.parse(d + "T00:00:00Z"));

// Clock time of the moment `elapsed` SI milliseconds after birth.
export function afterExact(birth, elapsed) {
    let t = birth + elapsed;
    for (let i = 0; i < 2; i++) {
        const n = LEAP_SECONDS.filter(l => l > birth && l <= t).length;
        t = birth + elapsed - n * SECOND;
    }
    return t;
}

function unitTime(unit, birth, v) {
    if (unit.kind === "exact") return afterExact(birth, v * unit.ms);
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
            for (let c of PATTERNS[pid](lo, hi)) {
                // (A neighbour under a minute away just folds into it: 999,999,999 s into 1 gigasecond.)
                const gap = seriesStep(c) * approx;
                if (gap < RARE_GAP && gap >= MINUTE) continue;
                if (THINNED.includes(pid) && !thinned(`${unit.id}/${pid}`, PATTERNS[pid](1, Infinity), approx).has(c.v)) continue;
                const t = unitTime(unit, birth, c.v);
                if (t < from || t > to || t - birth < MIN_AGE_MS) continue;
                // Round 14: factorials of seconds and minutes from 10!/9! up are whole weeks.
                const weeks = c.pattern === "factorial" && ["s", "min"].includes(unit.id) ? (c.v * unit.ms) / (7 * DAY) : 0;
                if (weeks && isInt(weeks)) c = { ...c, base: 7, why: `${c.why} · exactly ${groupDigits(Math.round(weeks))} weeks` };
                const score = c.base * unit.factor;
                if (score < MIN_SCORE) continue;
                const light = unit.light;
                out.push({
                    t, allDay: false, score, pattern: c.pattern, unitId: unit.id, family: unit.family, kind: unit.group,
                    pre: light ? "Light from your birth is now" : "You are",
                    main: c.main, mono: c.mono, note: c.note,
                    post: light ? `${unit.label} away` : `${unit.label} old`,
                    say: `${c.say} ${unit.label}${c.pattern === "hex" ? " (in hex)" : ""}`,
                    why: [c.why, unit.blurb].filter(Boolean).join(" · "),
                    also: [],
                    named: false,
                    track: { unitMs: approx, count: c.v, unit: unit.label },
                    headline: light
                        ? `Light from your birth is now ${c.say} ${unit.label} away`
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
                    months: base.months ? base.months * mult : null,
                    family: YEARS_IN[base.base] ? "year" : base.base,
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
        for (const n of rareCounts(nLo, nHi, u.ms)) counts.push({ n, main: String(n), say: String(n), base: countScore(n), why: "" });
        for (const tw of TOWERS) {
            // Towers only on single-prefix units ("3↑↑3 microseconds"), never stacked ones.
            if (tw.v <= MAX_COUNT || u.stacked) continue;
            if (!thinned(`${u.single}/tower`, TOWERS.filter(x => x.v > MAX_COUNT), u.ms).has(tw.v)) continue;
            const t = birth + tw.v * u.ms;
            if (t >= from && t <= to) counts.push({ n: tw.v, main: tw.main, say: tw.say, base: tw.base, why: tw.why });
        }
        for (const c of counts) {
            // Whole numbers of years are ordinary birthdays, not prefix events.
            if (u.years && c.n * u.years >= 1 && isInt(c.n * u.years)) continue;
            const months = u.months ? c.n * u.months : null;
            if (months && isInt(months) && Math.round(months) % 12 === 0) continue;
            const days = u.days ? c.n * u.days : null;
            const t = months && isInt(months) ? addMonths(birth, Math.round(months))
                : days && isInt(days) ? addDays(birth, Math.round(days)) : afterExact(birth, c.n * u.ms);
            if (t < from || t > to || t - birth < MIN_AGE_MS) continue;
            // Ties between names for the same moment: smaller counts (68 hectodays over
            // 680 decadays), then standard prefixes (milli over deci), then shorter names.
            const quality = c.base - (u.stacked ? 0.5 : 0);
            if (quality < MIN_SCORE) continue; // the gate uses quality only, never tiebreaks
            const score = quality - 0.002 * String(c.n).length
                - (u.odd ? 0.0005 : 0) - 0.00001 * (c.n === 1 ? u.single : u.plural).length;
            const name = c.n === 1 ? u.single : u.plural;
            out.push({
                t, allDay: false, score, pattern: "prefix", unitId: u.single, family: u.family,
                // Stacked prefix + an uninteresting count is the "unit-maxxing" kind: one a day.
                // Round 9: interesting counts (1, 69, 300, 333, towers) are their own kind and group.
                kind: c.base > 6 ? (u.stacked ? "stacked" : "prefix-nice") : u.stacked ? "stacked-plain" : "prefix",
                pre: "You are", main: c.main, mono: false, note: "",
                post: `${name} old`,
                say: `${c.say} ${name}`,
                why: [c.why, u.def].filter(Boolean).join(" · "),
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
            // Round 9: Mercury (every 88 days) only at nice counts: 1st, 50th, 150th, 222nd, 69th.
            if (id === "mercury" && !(n === 1 || n === 69 || countRank(n) > 0 || (n >= 100 && n % 50 === 0))) continue;
            const t = afterExact(birth, n * u.ms);
            out.push({
                t, allDay: false, score: 6.5, pattern: "planet", unitId: `${id}-birthday`, family: id,
                pre: "Your", main: ordinal(n), mono: false, note: "",
                post: `${planet} birthday`,
                say: `your ${ordinal(n)} ${planet} birthday`,
                why: `1 ${planet} year = ${groupDigits(Math.round(u.ms / DAY))} days`,
                also: [], named: false,
                track: { unitMs: u.ms, count: n, unit: `${planet} years` },
                headline: `Your ${ordinal(n)} ${planet} birthday`,
            });
        }
    }
    return out;
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function weekdayEvents(birth, from, to) {
    const out = [];
    const birthDay = startOfDay(birth);
    const bw = new Date(birth).getDay();
    // Only the weekday you were born on: the 1,000th of each weekday falls on seven days
    // in a row, which is one thing said seven times.
    for (const w of [bw]) {
        const first = birthDay; // your 1st one is the day you were born
        const lo = Math.max(1, (from - first) / (7 * DAY) - 1);
        const hi = (to - first) / (7 * DAY) + 2;
        const cands = [...PATTERNS.round(lo, hi), ...PATTERNS.repdigit(lo, hi)];
        for (const c of cands) {
            if (c.v < 100 || seriesStep(c) * 7 * DAY < RARE_GAP) continue;
            const t = addDays(first, (c.v - 1) * 7);
            if (t + DAY <= from || t > to) continue;
            const isThousand = c.pattern === "round" && /^1,000/.test(c.main) && c.v >= 1000;
            const score = c.v < 1000 ? 6.5 : isThousand ? 8 : 7;
            out.push({
                t, allDay: true, score, pattern: "weekday", unitId: `weekday-${w}`, family: "weekday",
                pre: "Your", main: ordinal(c.v), mono: false, note: "",
                post: WEEKDAYS[w],
                say: `your ${ordinal(c.v)} ${WEEKDAYS[w]}`,
                why: `You were born on a ${WEEKDAYS[w]}`,
                also: [], named: false,
                headline: `Your ${ordinal(c.v)} ${WEEKDAYS[w]}`,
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
        out.push({
            t, allDay: true, score: 7, pattern: "lifespan", unitId: "lifespan", family: "lifespan",
            pre: "As old as", main: p.name, mono: false, note: "",
            post: "ever got",
            say: `as old as ${p.name} ever got`,
            why: `${p.born} to ${p.died}, ${groupDigits(days)} days`,
            also: [], named: false,
            headline: `As old as ${p.name} ever got`,
        });
    }
    return out;
}

// ---------- calendar birthdays: Hebrew, tabular Islamic (exact arithmetic) ----------
// (No Julian-calendar birthdays: from 1900 to 2099 they fall on the Gregorian birthday itself.)

const HEBREW_MONTHS = ["", "Nisan", "Iyyar", "Sivan", "Tammuz", "Av", "Elul", "Tishri", "Marheshvan", "Kislev",
    "Tevet", "Shevat", "Adar", "Adar II"];
const ISLAMIC_MONTHS = ["", "Muharram", "Safar", "Rabi al-Awwal", "Rabi al-Thani", "Jumada al-Ula", "Jumada al-Akhirah",
    "Rajab", "Shaban", "Ramadan", "Shawwal", "Dhu al-Qidah", "Dhu al-Hijjah"];
const MONTH_NAMES = ["", "January", "February", "March", "April", "May", "June", "July", "August", "September",
    "October", "November", "December"];

// Round 11: shown at nice counts only (1st, 10th, 25th, 33rd, 50th, 69th); `all` keeps every one
// for the two-birthdays-on-one-day check.
const niceBirthday = n => n === 1 || n === 69 || countRank(n) > 0 || n % 25 === 0;
function calendarBirthdays(birth, from, to, all = false) {
    const out = [];
    const brd = rdFromLocal(birth), fromRd = rdFromLocal(from) - 2, toRd = rdFromLocal(to) + 2;
    const push = (rd, n, cal, why) => {
        const t = localFromRd(rd);
        if (n < 1 || t + DAY <= from || t > to || (!all && !niceBirthday(n))) return;
        out.push({
            t, allDay: true, score: 7, pattern: "calendar", unitId: `cal-${cal}`, family: "calendar",
            pre: "Your", main: ordinal(n), mono: false, note: "", post: `${cal} birthday`,
            say: `your ${ordinal(n)} ${cal} birthday`, why, also: [], named: false,
            headline: `Your ${ordinal(n)} ${cal} birthday`,
        });
    };
    const hb = hebrewFromFixed(brd);
    const hWhy = `Born ${hb.d} ${HEBREW_MONTHS[hb.m]} ${hb.y} in the Hebrew calendar`;
    for (let y = Math.max(hb.y + 1, hebrewFromFixed(fromRd).y - 1); y <= hebrewFromFixed(toRd).y + 1; y++) {
        push(hebrewBirthday(hb, y), y - hb.y, "Hebrew", hWhy);
    }
    const ib = islamicFromFixed(brd);
    const iWhy = `Born ${ib.d} ${ISLAMIC_MONTHS[ib.m]} ${ib.y} in the tabular Islamic calendar`;
    for (let y = Math.max(ib.y + 1, islamicFromFixed(fromRd).y - 1); y <= islamicFromFixed(toRd).y + 1; y++) {
        push(fixedFromIslamic(y, ib.m, ib.d), y - ib.y, "Islamic", iWhy);
    }
    return out;
}

// ---------- lunar months: the Hebrew calendar's exact molad month ----------
// 29 days 12 hours 793 halakim = 765,433 × 10/3 s. Unlike a real lunation, it never varies.
const LUNAR_MONTH_MS = 765433 * 10 / 3 * SECOND;

function lunarMonths(birth, from, to) {
    const out = [];
    const nLo = Math.max(1, Math.ceil((from - birth) / LUNAR_MONTH_MS));
    const nHi = Math.min(MAX_COUNT, Math.floor((to - birth) / LUNAR_MONTH_MS));
    for (const n of rareCounts(nLo, nHi, LUNAR_MONTH_MS)) {
        out.push({
            t: afterExact(birth, n * LUNAR_MONTH_MS), allDay: false, score: countScore(n), pattern: "lunar", unitId: "lunar",
            family: "lunar", pre: "You are", main: String(n), mono: false, note: "", post: "lunar months old",
            say: `${n} lunar months`, why: "1 lunar month = 29 days 12 h 44 min 3⅓ s, the Hebrew calendar's fixed month",
            also: [], named: false, track: { unitMs: LUNAR_MONTH_MS, count: n, unit: "lunar months" },
            headline: `You are ${n} lunar months old`,
        });
    }
    return out;
}

// ---------- calendar counts: Friday the 13ths and leap days since birth ----------

function calendarCounts(birth, from, to) {
    const out = [];
    const b = new Date(birth);
    const birthDay = startOfDay(birth);
    let fri = 0, leap = 0;
    for (let y = b.getFullYear(); y <= new Date(to).getFullYear(); y++) {
        for (let m = 0; m < 12; m++) {
            const d13 = new Date(y, m, 13).getTime();
            if (d13 >= birthDay && new Date(d13).getDay() === 5) {
                fri++;
                // Round 11: nice counts only (13th, 50th, 100th, 111th…).
                if (d13 + DAY > from && d13 <= to && (fri === 13 || countRank(fri) > 0)) out.push(dayCount(d13, fri, "Friday the 13th", 7));
            }
        }
        const feb29 = new Date(y, 1, 29);
        if (feb29.getMonth() === 1 && feb29.getTime() >= birthDay) {
            leap++;
            const t = feb29.getTime();
            if (t + DAY > from && t <= to) out.push(dayCount(t, leap, "leap day", 7.5));
        }
    }
    return out;
}
function dayCount(t, n, what, score) {
    return {
        t, allDay: true, score, pattern: "calcount", unitId: what, family: "calcount",
        pre: "Your", main: ordinal(n), mono: false, note: "", post: what,
        say: `your ${ordinal(n)} ${what}`, why: "", also: [], named: false,
        headline: `Your ${ordinal(n)} ${what}`,
    };
}

// ---------- the same number across units: "33 years, 33 days, 33 minutes, 33 seconds" ----------

function mixedRepeats(birth, from, to) {
    const out = [];
    const variants = [
        { max: 11, parts: ["years", "months", "days"], at: y => addDays(addMonths(birth, 13 * y), y) },
        { max: 23, parts: ["years", "days", "hours", "minutes"], at: y => addDays(addMonths(birth, 12 * y), y) + y * HOUR + y * MINUTE },
        { max: 59, parts: ["years", "days", "minutes", "seconds"], at: y => addDays(addMonths(birth, 12 * y), y) + y * MINUTE + y * SECOND },
        { max: 51, parts: ["years", "weeks"], at: y => addDays(addMonths(birth, 12 * y), 7 * y) },
        { max: 23, parts: ["years", "hours"], at: y => addMonths(birth, 12 * y) + y * HOUR },
        // Round 15: every unit once ("1 year, 1 month, 1 week, 1 day, 1 hour, 1 minute, 1 second").
        { max: 4, parts: ["years", "months", "weeks", "days", "hours", "minutes", "seconds"],
            at: y => addDays(addMonths(birth, 13 * y), 8 * y) + y * HOUR + y * MINUTE + y * SECOND },
    ];
    for (const v of variants) {
        for (let y = 1; y <= v.max; y++) {
            const t = v.at(y);
            if (t < from || t > to) continue;
            const text = v.parts.map(p => `${y} ${y === 1 ? p.slice(0, -1) : p}`).join(", ");
            out.push({
                t, allDay: false, score: 7, pattern: "mixed", unitId: `mixed-${v.parts.length}-${v.max}`, family: "mixed",
                pre: "You are", main: text, mono: false, note: "", post: "old", say: text, why: "",
                also: [], named: false, headline: `You are ${text} old`,
            });
        }
    }
    return out;
}

// ---------- counting words: "four score years", "a myriad days" ----------

const SCORE_UNITS = [
    { label: "hours", family: "hour", ms: HOUR, at: (b, n) => afterExact(b, n * HOUR) },
    { label: "days", family: "day", ms: DAY, at: (b, n) => addDays(b, n) },
    { label: "weeks", family: "week", ms: 7 * DAY, at: (b, n) => addDays(b, 7 * n) },
    { label: "months", family: "month", ms: MONTH_APPROX, at: (b, n) => addMonths(b, n) },
    { label: "years", family: "year", ms: 12 * MONTH_APPROX, at: (b, n) => addMonths(b, 12 * n) },
    ...PLANETS.map(id => { const u = UNITS.find(x => x.id === id); return { label: u.label, family: id, ms: u.ms, at: (b, n) => afterExact(b, n * u.ms) }; }),
];
const NUMBER_WORDS = ["", "a", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven",
    "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];

function wordEvents(birth, from, to) {
    const out = [];
    const push = (t, main, post, score, family, unitId, why) => {
        if (t < from || t > to || t - birth < MIN_AGE_MS) return;
        out.push({
            t, allDay: false, score, pattern: "word", unitId, family, pre: "You are", main, mono: false, note: "",
            post: `${post} old`, say: `${main} ${post}`, why, also: [], named: true,
            headline: `You are ${main} ${post} old`,
        });
    };
    for (const u of SCORE_UNITS) {
        for (let n = 1; n <= 19; n++) {
            // "a score of" and "four score" always; the rest only when scores are a month+ apart
            if (n !== 1 && n !== 4 && 20 * u.ms < RARE_GAP) continue;
            const main = n === 1 ? "a score of" : `${NUMBER_WORDS[n]} score`;
            push(u.at(birth, 20 * n), main, u.label, n === 1 || n === 4 ? 7.5 : 7, u.family, `score-${u.label}`,
                "1 score = 20");
        }
    }
    for (const u of [{ label: "seconds", family: "second", ms: SECOND }, { label: "minutes", family: "minute", ms: MINUTE },
        { label: "hours", family: "hour", ms: HOUR }]) {
        push(afterExact(birth, 1e4 * u.ms), "a myriad", u.label, 7.5, u.family, `myriad-${u.label}`, "1 myriad = 10,000");
    }
    push(addDays(birth, 1e4), "a myriad", "days", 7.5, "day", "myriad-days", "1 myriad = 10,000");
    // Round 15: "a century of months", "a millennium of weeks".
    for (const [n, word] of [[100, "a century of"], [1000, "a millennium of"]]) {
        push(addDays(birth, n), word, "days", 7, "day", `${word}-days`, `${groupDigits(n)} days`);
        push(addDays(birth, 7 * n), word, "weeks", 7, "week", `${word}-weeks`, `${groupDigits(n)} weeks`);
        push(addMonths(birth, n), word, "months", 7, "month", `${word}-months`, `${groupDigits(n)} months`);
    }
    return out;
}

// ---------- famous integers ----------

function famousEvents(birth, from, to) {
    const out = [];
    for (const f of FAMOUS) {
        const unit = UNITS.find(u => u.id === f.unit);
        const t = unitTime(unit, birth, f.v);
        if (t < from || t > to) continue;
        out.push({
            t, allDay: false, score: 7.5, pattern: "famous", unitId: `famous-${f.v}`, family: unit.family,
            pre: "You are", main: f.main, mono: false, note: "", post: `${unit.label} old`,
            say: `${f.main} ${unit.label}`, why: f.why, also: [], named: false,
            track: { unitMs: unitApproxMs(unit), count: f.v, unit: unit.label },
            headline: `You are ${f.main} ${unit.label} old`,
        });
    }
    return out;
}

// ---------- lived through: full moons, blue moons, seasons ----------
// Real astronomical instants (js/astro.js), not averages. Counted only at interesting
// numbers (500th, 333rd), except blue moons, which are rare enough to count every one.

const niceCount = n => n >= 100 && (/^[1-9]0+$/.test(String(n)) || /^(\d)\1+$/.test(String(n)));
const niceScore = n => (/^[1-9]0+$/.test(String(n)) ? 7 : 6.5);

function lived(t, n, what, score, family, why = "") {
    return {
        t, allDay: false, score, pattern: "lived", unitId: what, family, pre: "Your", main: ordinal(n), mono: false,
        note: "", post: what, say: `your ${ordinal(n)} ${what}`, why, also: [], named: false,
        headline: `Your ${ordinal(n)} ${what}`,
    };
}

function livedEvents(birth, from, to) {
    const out = [];
    const moons = fullMoonsBetween(birth - 32 * DAY, to);
    let n = 0, blue = 0;
    const perMonth = new Map();
    for (const t of moons) {
        const d = new Date(t), key = d.getFullYear() * 12 + d.getMonth();
        perMonth.set(key, (perMonth.get(key) || 0) + 1);
        if (t <= birth) continue;
        n++;
        const inWindow = t >= from && t <= to;
        if (inWindow && niceCount(n) && !/^9+$/.test(String(n))) out.push(lived(t, n, "full moon", niceScore(n), "moon"));
        if (perMonth.get(key) === 2) {
            blue++;
            if (inWindow) out.push(lived(t, blue, "blue moon", 7, "moon", "The second full moon in one calendar month"));
        }
    }
    let s = 0, sol = 0, eq = 0;
    for (let y = new Date(birth).getFullYear(); y <= new Date(to).getFullYear(); y++) {
        seasons(y).forEach((t, i) => {
            if (t <= birth) return;
            s++;
            const solstice = i % 2 === 1;
            if (solstice) sol++; else eq++;
            if (t < from || t > to) return;
            if (niceCount(s)) out.push(lived(t, s, "season", niceScore(s) - 0.5, "season"));
            const c = solstice ? sol : eq;
            if (niceCount(c)) out.push(lived(t, c, solstice ? "solstice" : "equinox", niceScore(c) - 0.5, "season"));
        });
    }
    return out;
}

// ---------- your birthday's weekday and your birth year's calendar ----------

function calendarCoincidences(birth, from, to) {
    const out = [];
    const b = new Date(birth), bw = b.getDay(), by = b.getFullYear();
    const leap = y => new Date(y, 1, 29).getMonth() === 1;
    for (let y = 1; addMonths(birth, 12 * y) <= to + DAY; y++) {
        const day = startOfDay(addMonths(birth, 12 * y));
        if (day + DAY <= from || day > to || new Date(day).getDay() !== bw) continue;
        out.push({
            t: day, allDay: true, score: 7, pattern: "coincidence", unitId: "birthday-weekday", family: "coincidence",
            pre: "Your birthday is on a", main: WEEKDAYS[bw], mono: false, note: "", post: "like the day you were born",
            say: `your birthday on a ${WEEKDAYS[bw]}`, why: "", also: [], named: false,
            headline: `Your birthday is on a ${WEEKDAYS[bw]}, like the day you were born`,
        });
    }
    for (let y = by + 1; y <= new Date(to).getFullYear(); y++) {
        if (new Date(y, 0, 1).getDay() !== new Date(by, 0, 1).getDay() || leap(y) !== leap(by)) continue;
        const t = new Date(y, 0, 1).getTime();
        if (t + DAY <= from || t > to) continue;
        out.push({
            t, allDay: true, score: 7, pattern: "coincidence", unitId: "calendar-repeat", family: "coincidence",
            pre: `${y} has the same calendar as`, main: String(by), mono: false, note: "", post: "your birth year",
            say: `${y} has your birth year's calendar`, why: "", also: [], named: false,
            headline: `${y} has the same calendar as ${by}, your birth year`,
        });
    }
    return out;
}

// ---------- light from your birth, in parsecs; Earth's spins ----------
// 1 parsec = 648,000/π au exactly; c is exact. A sidereal day is 86,164.0905 s (measured).
const PARSEC_LIGHT_MS = (648000 / Math.PI) * 149597870700 / 299792458 * SECOND;
const SIDEREAL_DAY_MS = 86164.0905 * SECOND;

function parsecsAndSpins(birth, from, to) {
    const out = [];
    for (let n = Math.max(1, Math.floor((from - birth) / PARSEC_LIGHT_MS)); ; n++) {
        const t = afterExact(birth, n * PARSEC_LIGHT_MS);
        if (t > to) break;
        if (t < from) continue;
        out.push({
            t, allDay: false, score: 7, pattern: "parsec", unitId: "parsec", family: "light",
            pre: "Light from your birth is now", main: String(n), mono: false, note: "",
            post: n === 1 ? "parsec away" : "parsecs away", say: `${n} parsec${n === 1 ? "" : "s"}`,
            why: "1 parsec = 648,000/π astronomical units, about 3.26 light-years", also: [], named: false,
            track: { unitMs: PARSEC_LIGHT_MS, count: n, unit: "parsecs" },
            headline: `Light from your birth is now ${n} parsec${n === 1 ? "" : "s"} away`,
        });
    }
    const lo = Math.max(1, Math.floor((from - birth) / SIDEREAL_DAY_MS)), hi = Math.ceil((to - birth) / SIDEREAL_DAY_MS);
    for (const c of [...PATTERNS.round(lo, hi), ...PATTERNS.repdigit(lo, hi)]) {
        if (c.v < 1000 || seriesStep(c) * SIDEREAL_DAY_MS < RARE_GAP) continue;
        const t = afterExact(birth, c.v * SIDEREAL_DAY_MS);
        if (t < from || t > to) continue;
        out.push({
            t, allDay: false, score: c.pattern === "round" ? 6.5 : 6, pattern: "spin", unitId: "spin", family: "spin",
            pre: "Earth has spun", main: groupDigits(c.v), mono: false, note: "", post: "times since you were born",
            say: `${groupDigits(c.v)} spins of the Earth`, why: "1 spin relative to the stars = 23 h 56 min 4.09 s",
            also: [], named: false, headline: `Earth has spun ${groupDigits(c.v)} times since you were born`,
        });
    }
    return out;
}


// ---------- round 9: birthday coincidences, stars, π, hex-years, the zodiac ----------

const BODIES = ["mercury", "venus", "mars", "jupiter", "saturn", "uranus"].map(id => {
    const u = UNITS.find(x => x.id === id);
    return { id, name: u.label.replace(" years", ""), at: n => afterExact(u0, n * u.ms), ms: u.ms };
});
let u0 = 0; // birth, for BODIES.at (set per call)
const dateKey = t => new Date(t).toDateString();
const earthBirthdays = (birth, from, to) => {
    const out = [];
    for (let n = Math.max(1, Math.floor((from - birth) / (366 * DAY))); ; n++) {
        const t = addMonths(birth, 12 * n);
        if (t > to + DAY) break;
        if (startOfDay(t) + DAY > from) out.push({ n, t });
    }
    return out;
};
const allDayEvent = (t, pattern, unitId, family, pre, main, post, why, score, headline) => ({
    t: startOfDay(t), allDay: true, score, pattern, unitId, family, pre, main, mono: false, note: "", post,
    say: headline, why, also: [], named: false, headline,
});

function birthdayCoincidences(birth, from, to) {
    const out = [];
    u0 = birth;
    const inWindow = t => startOfDay(t) + DAY > from && startOfDay(t) <= to;
    // Two birthdays on one day: Earth's and the planets', every count.
    const byDate = new Map();
    const add = (body, n, t) => { const k = dateKey(t); if (!byDate.has(k)) byDate.set(k, []); byDate.get(k).push({ body, n, t }); };
    for (const { n, t } of earthBirthdays(birth, from, to)) add(null, n, t);
    const moons = fullMoonsBetween(from - 400 * DAY, to + DAY), news = newMoonsBetween(from - 400 * DAY, to + DAY);
    const eclipses = eclipsesBetween(from - DAY, to + DAY);
    const dayLength = t => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1) - new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
    for (const b of BODIES) {
        for (let n = Math.max(1, Math.floor((from - birth) / b.ms) - 1); ; n++) {
            const t = b.at(n);
            if (t > to + DAY) break;
            if (!inWindow(t)) continue;
            add(b, n, t);
            const d = new Date(t);
            // Round 11: a planet birthday on a fixed-date holiday known everywhere.
            const fixed = FIXED_HOLIDAYS[`${d.getMonth() + 1}-${d.getDate()}`];
            // Round 12: the globally known moving holidays too.
            const moving = holidaysOf(d.getFullYear()).find(h => h.m === d.getMonth() + 1 && h.d === d.getDate());
            const hol = fixed || moving?.name;
            if (hol) {
                out.push(allDayEvent(t, "planethol", `holiday-${b.id}`, "holiday", `Your ${ordinal(n)} ${b.name} birthday is on`,
                    hol, "", moving?.why || "", 7, `Your ${ordinal(n)} ${b.name} birthday is on ${hol}`));
            }
            // Round 12: 25-hour planet birthdays, and the sky on a planet birthday.
            const len = dayLength(t);
            if (Math.abs(len - DAY) >= 30 * MINUTE) {
                const h = Math.round(len / HOUR);
                out.push(allDayEvent(t, "dst", `dst-${b.id}`, "dst", `Your ${ordinal(n)} ${b.name} birthday is`, `${h} hours long`, "",
                    len > DAY ? "The clocks go back that day" : "The clocks go forward that day", 7,
                    `Your ${ordinal(n)} ${b.name} birthday is ${h} hours long`));
            }
            // A Mercury year is almost exactly 3 lunar months, so full moons come in streaks on
            // consecutive Mercury birthdays; only the first of a streak counts.
            const moonOn = tt => moons.find(x => dateKey(x) === dateKey(tt));
            const fm = moonOn(t) && !(n > 1 && moonOn(b.at(n - 1))) ? moonOn(t) : null;
            const ec = eclipses.find(x => dateKey(x.t) === dateKey(t));
            // Round 13: new moons (first of a streak), solstices and equinoxes, perihelion and aphelion.
            const newOn = tt => news.find(x => dateKey(x) === dateKey(tt));
            const nm = newOn(t) && !(n > 1 && newOn(b.at(n - 1))) ? newOn(t) : null;
            const yr = d.getFullYear();
            const se = seasons(yr).map((x, i) => [x, `the ${SEASON_NAMES[i]}`]).find(([x]) => dateKey(x) === dateKey(t));
            const ap = apsides(yr).find(x => dateKey(x.t) === dateKey(t));
            const sky = ec ? [ec.t, `${/^[aeiou]/.test(ec.kind) ? "an" : "a"} ${ec.kind} eclipse`] : fm ? [fm, "a full moon"]
                : nm ? [nm, "a new moon"] : se ? se
                : ap ? [ap.t, ap.kind === "perihelion" ? "Earth closest to the Sun" : "Earth farthest from the Sun"] : null;
            if (sky && sky[0] >= from && sky[0] <= to) {
                out.push({
                    t: sky[0], allDay: false, score: 7, pattern: "skybday", unitId: `sky-${b.id}`, family: "skybday",
                    pre: `${sky[1][0].toUpperCase()}${sky[1].slice(1)} on your`, main: ordinal(n), mono: false, note: "",
                    post: `${b.name} birthday`, say: `${sky[1]} on your ${ordinal(n)} ${b.name} birthday`, why: "", also: [], named: false,
                    headline: `${sky[1][0].toUpperCase()}${sky[1].slice(1)} on your ${ordinal(n)} ${b.name} birthday`,
                });
            }
            if (d.getDate() === 13 && d.getDay() === 5) {
                out.push(allDayEvent(t, "planetf13", `f13-${b.id}`, "fri13", `Your ${ordinal(n)} ${b.name} birthday is`,
                    "a Friday the 13th", "", "", 7.5, `Your ${ordinal(n)} ${b.name} birthday is a Friday the 13th`));
            }
        }
    }
    // Round 10: Hebrew and Islamic birthdays join in ("Your 76th birthday is also your 76th Hebrew birthday").
    for (const c of calendarBirthdays(birth, from, to, true)) {
        const d = new Date(c.t), fixed = FIXED_HOLIDAYS[`${d.getMonth() + 1}-${d.getDate()}`];
        const cal = c.post.replace(" birthday", "");
        if (fixed && inWindow(c.t)) out.push(allDayEvent(c.t, "planethol", `holiday-${cal}`, "holiday", `Your ${c.main} ${cal} birthday is on`,
            fixed, "", c.why, 7, `Your ${c.main} ${cal} birthday is on ${fixed}`));
        const len = dayLength(c.t);
        if (inWindow(c.t) && Math.abs(len - DAY) >= 30 * MINUTE) {
            const h = Math.round(len / HOUR);
            out.push(allDayEvent(c.t, "dst", `dst-${cal}`, "dst", `Your ${c.main} ${cal} birthday is`, `${h} hours long`, "",
                len > DAY ? "The clocks go back that day" : "The clocks go forward that day", 6.5, `Your ${c.main} ${cal} birthday is ${h} hours long`));
        }
    }
    for (const c of calendarBirthdays(birth, from, to, true)) add({ name: c.post.replace(" birthday", "") }, parseInt(c.main, 10), c.t);
    for (const list of byDate.values()) {
        if (list.length < 2) continue;
        const earth = list.find(x => !x.body), planets = list.filter(x => x.body);
        const names = planets.map(x => `${ordinal(x.n)} ${x.body.name} birthday`);
        const joined = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];
        const headline = earth
            ? `Your ${ordinal(earth.n)} birthday is also your ${joined}`
            : `Your ${joined} are on the same day`;
        out.push(allDayEvent(list[0].t, "double", "two-birthdays", "double",
            earth ? `Your ${ordinal(earth.n)} birthday is also your` : "Your", joined, earth ? "" : "are on the same day",
            "", 7.5, headline));
    }
    // A full moon on your birthday; a Friday the 13th birthday; real birthdays for leap-day babies.
    const bd = new Date(birth);
    const onBirthday = (when, what, n, score, unitId, pattern, why = "") => {
        if (when < from || when > to) return;
        out.push({
            t: when, allDay: false, score, pattern, unitId, family: pattern === "moonbday" ? "moon" : "skybday",
            pre: `${what[0].toUpperCase()}${what.slice(1)} on your`, main: ordinal(n), mono: false, note: "", post: "birthday",
            say: `${what} on your ${ordinal(n)} birthday`, why, also: [], named: false,
            headline: `${what[0].toUpperCase()}${what.slice(1)} on your ${ordinal(n)} birthday`,
        });
    };
    for (const { n, t } of earthBirthdays(birth, from, to)) {
        const m = moons.find(x => dateKey(x) === dateKey(t));
        if (m) {
            const md = new Date(m);
            const blue = moons.some(x => x < m && new Date(x).getMonth() === md.getMonth() && new Date(x).getFullYear() === md.getFullYear());
            if (blue) onBirthday(m, "a blue moon", n, 7.5, "blue-moon-birthday", "moonbday", "The second full moon in one calendar month");
            else onBirthday(m, "a full moon", n, 7, "full-moon-birthday", "moonbday");
        }
        const nm = news.find(x => dateKey(x) === dateKey(t));
        if (nm) onBirthday(nm, "a new moon", n, 7, "new-moon-birthday", "moonbday");
        const y = new Date(t).getFullYear();
        seasons(y).forEach((x, i) => {
            if (dateKey(x) === dateKey(t)) onBirthday(x, `the ${SEASON_NAMES[i]}`, n, 7, "season-birthday", "skybday");
        });
        for (const ap of apsides(y)) {
            if (dateKey(ap.t) === dateKey(t)) onBirthday(ap.t, ap.kind === "perihelion" ? "Earth closest to the Sun" : "Earth farthest from the Sun",
                n, 6.5, "apsis-birthday", "skybday", ap.kind === "perihelion" ? "Perihelion, about 147.1 million km" : "Aphelion, about 152.1 million km");
        }
        for (const ec of eclipses) {
            if (dateKey(ec.t) === dateKey(t)) onBirthday(ec.t, `${/^[aeiou]/.test(ec.kind) ? "an" : "a"} ${ec.kind} eclipse`, n, 7.5, "eclipse-birthday", "skybday",
                "The moment of greatest eclipse. It can be seen from part of the Earth, not everywhere");
        }
        const d = new Date(t);
        if (bd.getDate() === 13 && d.getDate() === 13 && d.getDay() === 5 && inWindow(t)) {
            out.push(allDayEvent(t, "fri13bday", "friday-13th-birthday", "fri13", `Your ${ordinal(n)} birthday is`,
                "a Friday the 13th", "", "", 8.5, `Your ${ordinal(n)} birthday is a Friday the 13th`));
        }
    }
    if (bd.getMonth() === 1 && bd.getDate() === 29) {
        let n = 0;
        for (let y = bd.getFullYear() + 1; y <= new Date(to).getFullYear(); y++) {
            const f = new Date(y, 1, 29);
            if (f.getMonth() !== 1) continue;
            n++;
            if (inWindow(f.getTime())) {
                out.push(allDayEvent(f.getTime(), "leapling", "leap-birthday", "leapling", "Your", ordinal(n), "real birthday",
                    "Born on 29 February, a date most years don't have", 8, `Your ${ordinal(n)} real birthday`));
            }
        }
    }
    // Holidays with moving dates that land on your birthday; 25-hour birthdays; palindrome dates.
    for (const { n, t } of earthBirthdays(birth, from, to)) {
        if (!inWindow(t)) continue;
        const d = new Date(t), y = d.getFullYear();
        const len = new Date(y, d.getMonth(), d.getDate() + 1) - new Date(y, d.getMonth(), d.getDate());
        if (Math.abs(len - DAY) >= 30 * MINUTE) {
            const h = Math.round(len / HOUR);
            out.push(allDayEvent(t, "dst", "dst-birthday", "dst", `Your ${ordinal(n)} birthday is`, `${h} hours long`, "",
                len > DAY ? "The clocks go back on your birthday" : "The clocks go forward on your birthday", 8,
                `Your ${ordinal(n)} birthday is ${h} hours long`));
        }
        // Round 12: the clocks repeat or skip the minute you were born. (An unknown birth time is
        // taken as 12:00, when clocks never change, so this needs a real birth time.)
        const H = bd.getHours(), Mi = bd.getMinutes(), hm = `${String(H).padStart(2, "0")}:${String(Mi).padStart(2, "0")}`;
        const wall = new Date(y, d.getMonth(), d.getDate(), H, Mi), later = new Date(wall.getTime() + HOUR);
        if (wall.getHours() !== H || wall.getMinutes() !== Mi) {
            out.push(allDayEvent(t, "dst", "dst-birth-minute", "dst", `On your ${ordinal(n)} birthday, the minute you were born,`, hm,
                "doesn't exist", "The clocks go forward through it", 7.5,
                `On your ${ordinal(n)} birthday, the minute you were born, ${hm}, doesn't exist`));
        } else if (later.getHours() === H && later.getMinutes() === Mi) {
            out.push({
                t: wall.getTime(), allDay: false, score: 7.5, pattern: "dst", unitId: "dst-birth-minute", family: "dst",
                pre: "You turn", main: String(n), mono: false, note: "", post: `twice: at ${hm}, and again an hour later`,
                say: `you turn ${n} twice`, why: "The clocks go back through the minute you were born", also: [], named: false,
                headline: `You turn ${n} twice: at ${hm}, and again an hour later`,
            });
        }
        const yy = y % 100, dd = d.getDate(), mm = d.getMonth() + 1;
        if (dd === mm && (dd <= 9 ? yy === 11 * dd : yy === dd)) {
            const txt = `${mm}/${dd}/${String(yy).padStart(2, "0")}`;
            out.push(allDayEvent(t, "palindrome", "repdate-birthday", "palindrome", `Your ${ordinal(n)} birthday is`, txt, "",
                "Day, month and year all the same", 7, `Your ${ordinal(n)} birthday is ${txt}`));
        }
        const ymd = `${y}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
        if (ymd === [...ymd].reverse().join("")) {
            const iso = `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6)}`;
            out.push(allDayEvent(t, "palindrome", "palindrome-birthday", "palindrome", `Your ${ordinal(n)} birthday is a palindrome date,`,
                iso, "", `${ymd} reads the same both ways`, 7, `Your ${ordinal(n)} birthday is a palindrome date, ${iso}`));
        }
        for (const h of holidaysOf(y)) {
            if (h.m !== d.getMonth() + 1 || h.d !== d.getDate()) continue;
            out.push(allDayEvent(t, "holiday", `holiday-${h.name}`, "holiday", `Your ${ordinal(n)} birthday is on`, h.name, "",
                h.why, 6.5, `Your ${ordinal(n)} birthday is on ${h.name}`));
        }
    }
    return out;
}

const SEASON_NAMES = ["March equinox", "June solstice", "September equinox", "December solstice"];
const FIXED_HOLIDAYS = { "12-25": "Christmas Day", "1-1": "New Year's Day", "10-31": "Halloween", "2-14": "Valentine's Day" };

// Gregorian Easter (anonymous computus).
function easter(y) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
    return { m: month, d: day };
}
const nthWeekday = (y, month, weekday, n) => { // n-th weekday (0 = Sunday) of month (1–12)
    const first = new Date(y, month - 1, 1).getDay();
    return { m: month, d: 1 + ((weekday - first + 7) % 7) + 7 * (n - 1) };
};
const shift = ({ m, d }, days) => { const x = new Date(2001, m - 1, d + days); return { m: x.getMonth() + 1, d: x.getDate() }; };
// Eid al-Fitr (1 Shawwal) can fall twice in one Gregorian year.
const eids = y => {
    const out = [];
    const i0 = islamicFromFixed(rdFromLocal(new Date(y, 0, 1).getTime())).y;
    for (const iy of [i0, i0 + 1]) {
        const d = new Date(localFromRd(fixedFromIslamic(iy, 10, 1)));
        if (d.getFullYear() === y) out.push({ name: "Eid al-Fitr", m: d.getMonth() + 1, d: d.getDate(),
            why: "From the tabular Islamic calendar; where Eid follows the sighting of the new moon it can be a day later" });
    }
    return out;
};
const fromRd = rd => { const d = new Date(localFromRd(rd)); return { m: d.getMonth() + 1, d: d.getDate() }; };
const holidayCache = new Map();
function holidaysOf(y) {
    if (holidayCache.has(y)) return holidayCache.get(y);
    const heb = "It begins at sunset the evening before";
    // Round 11: only holidays known around the world, on a date that is the same everywhere.
    const list = [
        { name: "Easter", ...easter(y), why: "Easter's date moves each year (the first Sunday after the spring full moon, by the church's fixed rule)" },
        { name: "Good Friday", ...shift(easter(y), -2), why: "Good Friday is the Friday before Easter" },
        { name: "Mardi Gras", ...shift(easter(y), -47), why: "Mardi Gras is 47 days before Easter" },
        { name: "Chinese New Year", ...chineseNewYear(y), why: "Chinese New Year falls on a new moon between 21 January and 20 February" },
        ...eids(y),
        { name: "Passover", ...fromRd(fixedFromHebrew(y + 3760, 1, 15)), why: heb },
        { name: "Hanukkah", ...fromRd(fixedFromHebrew(y + 3761, 9, 25)), why: `The first day of Hanukkah. ${heb}` },
    ];
    holidayCache.set(y, list);
    return list;
}

// Light from your birth reaches the best-known stars. Distances from parallax:
// Proxima Centauri (Gaia DR3, 768.07 mas) to about ±3 hours; Sirius (Hipparcos, 379.21 mas)
// to about ±2 weeks, so both are shown as days.
const STARS = [
    { name: "Proxima Centauri", ly: 4.2465, what: "the nearest star", why: "4.2465 light-years away, measured to within a few hours of light travel" },
    { name: "Sirius", ly: 8.601, what: "the brightest star in the night sky", why: "8.60 light-years away, measured to within about two weeks of light travel" },
];
// π as an age: π years, π decades (decades of Julian years, like every prefixed decade).
const CONSTANT_AGES = [
    { years: Math.PI, main: "π", post: "years old", why: "π = 3.14159…" },
    { years: 10 * Math.PI, main: "π", post: "decades old", why: "π decades = 31.4159… years" },
    { years: 10 * Math.E, main: "e", post: "decades old", why: "e (Euler's number) decades = 27.1828… years" },
];
// Round 15: π and e on prefixed units ("e gigaseconds" = e billion seconds).
for (const [c, name] of [[Math.PI, "π"], [Math.E, "e"]]) {
    for (const [ms, unit, def] of [[1e9 * SECOND, "gigaseconds", "1 gigasecond = 10⁹ seconds"], [1e6 * MINUTE, "megaminutes", "1 megaminute = 10⁶ minutes"],
        [1e3 * DAY, "kilodays", "1 kiloday = 1,000 days"], [7e3 * DAY, "kiloweeks", "1 kiloweek = 1,000 weeks"]]) {
        CONSTANT_AGES.push({ years: (c * ms) / JULIAN_YEAR, main: name, post: `${unit} old`, why: `${name} = ${c.toFixed(5)}… · ${def}` });
    }
}

function roundNineMisc(birth, from, to) {
    const out = [];
    const inWindow = t => startOfDay(t) + DAY > from && startOfDay(t) <= to;
    for (const s of STARS) {
        const t = afterExact(birth, s.ly * JULIAN_YEAR);
        if (inWindow(t)) out.push(allDayEvent(t, "star", `star-${s.name}`, "light", "Light from your birth reaches",
            s.name, s.what, s.why, 6.5, `Light from your birth reaches ${s.name}, ${s.what}`));
    }
    for (const c of CONSTANT_AGES) {
        const t = afterExact(birth, c.years * JULIAN_YEAR);
        if (t >= from && t <= to) out.push({
            t, allDay: false, score: 7, pattern: "constant", unitId: `const-${c.main}-${c.post}`, family: "constant",
            pre: "You are", main: c.main, mono: false, note: "", post: c.post, say: `${c.main} ${c.post.replace(" old", "")}`,
            why: c.why, also: [], named: false, headline: `You are ${c.main} ${c.post}`,
        });
    }
    // Cat years (round 11): 15 for the first year, 9 for the second, then 4 a year.
    for (let c = 30; c <= 400; c++) {
        if (!(c === 69 || /^[1-9]0+$/.test(String(c)) || /^([1-9])\1+$/.test(String(c)))) continue;
        const a = 2 + (c - 24) / 4, y = Math.floor(a);
        const t = addMonths(birth, 12 * y) + (a - y) * (addMonths(birth, 12 * (y + 1)) - addMonths(birth, 12 * y));
        if (t < from || t > to) continue;
        out.push({
            t, allDay: false, score: 7, pattern: "dog", unitId: "cat-years", family: "cat",
            pre: "You are", main: groupDigits(c), mono: false, note: "", post: "cat years old", say: `${c} cat years`,
            why: "By the common rule: 15 cat years for your first year, 9 for your second, then 4 a year", also: [], named: false,
            headline: `You are ${groupDigits(c)} cat years old`,
        });
    }
    // Dog years (round 10): the 1-to-7 convention, at nice counts, spread evenly within each year of life.
    for (let n = 10; n <= 700; n++) {
        if (!(n === 69 || /^[1-9]0+$/.test(String(n)) || /^([1-9])\1\1$/.test(String(n)))) continue;
        const y = Math.floor(n / 7), a = addMonths(birth, 12 * y), z = addMonths(birth, 12 * (y + 1));
        const t = a + ((n % 7) / 7) * (z - a);
        if (t < from || t > to) continue;
        out.push({
            t, allDay: false, score: 7.5, pattern: "dog", unitId: "dog-years", family: "dog",
            pre: "You are", main: groupDigits(n), mono: false, note: "", post: "dog years old", say: `${n} dog years`,
            why: "By the old rule of thumb, 1 year = 7 dog years", also: [], named: false,
            headline: `You are ${groupDigits(n)} dog years old`,
        });
    }
    // Hex-years: 16, 32, 48, 64, 80, 96 are 10, 20, 30, 40, 50, 60 in hexadecimal.
    for (let k = 1; k <= 6; k++) {
        const t = addMonths(birth, 12 * 16 * k);
        if (t < from || t > to) continue;
        const hex = (16 * k).toString(16);
        out.push({
            t, allDay: false, score: 6.5, pattern: "hexage", unitId: "hex-years", family: "hex",
            pre: "You are", main: hex, mono: true, note: "", post: "hex-years old", say: `${hex} hex-years`,
            why: `${16 * k} written in hexadecimal is ${hex}`, also: [], named: false,
            headline: `You are ${hex} hex-years old`,
        });
    }
    // Half your life in each century (born before 2000).
    const c2000 = new Date(2000, 0, 1).getTime();
    if (birth < c2000) {
        const t = c2000 + (c2000 - birth);
        if (t >= from && t <= to) out.push({
            t, allDay: false, score: 6.5, pattern: "century", unitId: "half-century-life", family: "century",
            pre: "You've now lived as long in the", main: "2000s", mono: false, note: "", post: "as in the 1900s",
            say: "as long in the 2000s as in the 1900s", why: "", also: [], named: false,
            headline: "You've now lived as long in the 2000s as in the 1900s",
        });
    }
    return out;
}

// Great conjunctions of Jupiter and Saturn, 1901–2100, in right ascension (Wikipedia,
// "Great conjunction", list of great conjunctions 1200 to 2400). 1940–41 and 1980–81 were triple.
const GREAT_CONJUNCTIONS = [[1901, 11, 28], [1921, 9, 8], [1940, 8, 6], [1940, 10, 21], [1941, 2, 14], [1961, 2, 18],
    [1981, 1, 1], [1981, 3, 6], [1981, 7, 25], [2000, 5, 28], [2020, 12, 21], [2040, 11, 4], [2060, 4, 8], [2080, 3, 15],
    [2100, 9, 18]].map(([y, m, d]) => new Date(y, m - 1, d).getTime());

// Round 13: one-time milestones of your whole life so far.
function lifeMilestones(birth, from, to) {
    const out = [];
    const inWindow = t => startOfDay(t) + DAY > from && startOfDay(t) <= to;
    const by = new Date(birth).getFullYear();
    const seen = new Set();
    for (let n = 0; n <= 12; n++) {
        const t = addMonths(birth, 12 * n);
        seen.add(new Date(t).getDay());
        if (seen.size === 7) {
            if (inWindow(t)) out.push(allDayEvent(t, "life", "every-weekday", "life", "You've now had a birthday on", "every day of the week", "",
                "Leap years make your birthday skip a weekday now and then, so this takes 7 to 10 years", 8,
                "You've now had a birthday on every day of the week"));
            break;
        }
    }
    const leap = y => new Date(y, 1, 29).getMonth() === 1, kinds = new Set();
    for (let y = by; y < by + 60; y++) {
        kinds.add(`${new Date(y, 0, 1).getDay()}${leap(y)}`);
        if (kinds.size === 14) {
            const t = new Date(y, 0, 1).getTime();
            if (inWindow(t)) out.push(allDayEvent(t, "life", "all-calendars", "life", "You've now lived through", "all 14 possible calendars", "",
                "A year starts on one of 7 weekdays and is a leap year or not, so there are only 14 calendars", 8,
                "You've now lived through all 14 possible calendars"));
            break;
        }
    }
    // Every kind of eclipse lived through (total, annular, hybrid, partial solar; total, partial lunar).
    const kinds6 = new Set();
    for (const e of eclipsesBetween(birth, birth + 60 * JULIAN_YEAR)) {
        kinds6.add(e.kind);
        if (kinds6.size === 6) {
            if (inWindow(e.t)) out.push(allDayEvent(e.t, "life", "every-eclipse", "life", "You've now lived through", "every kind of eclipse", "",
                "Total, annular, hybrid and partial solar eclipses; total and partial lunar ones", 7, "You've now lived through every kind of eclipse"));
            break;
        }
    }
    // All 12 Chinese zodiac animals: the New Year that starts the last one you hadn't lived through.
    {
        const ny = chineseNewYear(by), bdt = new Date(birth);
        const zy = bdt.getMonth() + 1 < ny.m || (bdt.getMonth() + 1 === ny.m && bdt.getDate() < ny.d) ? by - 1 : by;
        const d = chineseNewYear(zy + 11), t = new Date(zy + 11, d.m - 1, d.d).getTime();
        if (inWindow(t)) out.push(allDayEvent(t, "life", "all-zodiac", "life", "You've now lived through", "all 12 animals",
            "of the Chinese zodiac", "Each Chinese year has one of 12 animals, in turn", 7, "You've now lived through all 12 animals of the Chinese zodiac"));
    }
    // Every birthday you've had, counting Earth and every planet, at nice counts.
    {
        const all = [];
        for (let n = 1; addMonths(birth, 12 * n) <= to; n++) all.push(addMonths(birth, 12 * n));
        u0 = birth;
        for (const b of BODIES) for (let n = 1; b.at(n) <= to; n++) all.push(b.at(n));
        all.sort((x, y) => x - y);
        all.forEach((t, i) => {
            const n = i + 1;
            if (n < 100 || !(countRank(n) > 0) || t < from || t > to) return;
            out.push({
                t, allDay: false, score: 7, pattern: "life", unitId: "all-birthdays", family: "life",
                pre: "Your", main: ordinal(n), mono: false, note: "", post: "birthday, counting every planet",
                say: `your ${ordinal(n)} birthday, counting every planet`, why: "Earth's birthdays and those on Mercury, Venus, Mars, Jupiter, Saturn and Uranus",
                also: [], named: false, headline: `Your ${ordinal(n)} birthday, counting every planet`,
            });
        });
    }
    // Round 18: weekends and Mondays. Day `n` (1-based) of a set of weekdays after your birth day.
    const firstDay = addDays(startOfDay(birth), 1);
    const nthOf = (weekdays, n) => {
        const offs = [0, 1, 2, 3, 4, 5, 6].filter(i => weekdays.includes(new Date(addDays(firstDay, i)).getDay()));
        return addDays(firstDay, offs[(n - 1) % offs.length] + 7 * Math.floor((n - 1) / offs.length));
    };
    // Your 1,000th, 2,000th… weekend (counting Saturdays).
    for (let k = 1; k <= 5; k++) {
        const t = nthOf([6], 1000 * k);
        if (inWindow(t)) out.push(allDayEvent(t, "life", "weekends", "life", "Your", ordinal(1000 * k), "weekend", "", 6.5,
            `Your ${ordinal(1000 * k)} weekend`));
    }
    // Whole years of your life spent on weekends, and on Mondays.
    for (const [days, what, per] of [[[0, 6], "weekends", 2], [[1], "Mondays", 1]]) {
        for (let k = 1; k <= Math.ceil((90 * per) / 7); k++) {
            const target = k * 365.2425, n = Math.ceil(target), day = nthOf(days, n);
            const t = day + (target - (n - 1)) * (addDays(day, 1) - day);
            if (t < from || t > to) continue;
            const amount = k === 1 ? "a whole year" : `${k} years`;
            out.push({
                t, allDay: false, score: 7, pattern: "life", unitId: `years-of-${what}`, family: "life",
                pre: `You've now spent`, main: amount, mono: false, note: "", post: `of your life on ${what}`,
                say: `${amount} on ${what}`, why: `All your ${what === "weekends" ? "Saturdays and Sundays" : "Mondays"} added up`,
                also: [], named: false, headline: `You've now spent ${amount} of your life on ${what}`,
            });
        }
    }
    // Leap seconds you've lived through (round 17): 27 from 1972 to 2016, none since.
    LEAP_SECONDS.map(d => d - SECOND).filter(t => t > birth).forEach((t, i) => {
        if (t < from || t > to) return;
        const n = i + 1;
        out.push({
            t, allDay: false, score: 7, pattern: "life", unitId: "leap-seconds", family: "life",
            pre: "You've now lived through", main: n === 1 ? "a leap second" : `${n} leap seconds`,
            mono: false, note: "", post: "", say: `${n} leap seconds`,
            why: "A leap second is added to keep clocks in step with the Earth's spin: 27 from 1972 to 2016, none since",
            also: [], named: false, headline: `You've now lived through ${n === 1 ? "a leap second" : `${n} leap seconds`}`,
        });
    });
    // Great conjunctions of Jupiter and Saturn you've lived through (round 16), every one.
    GREAT_CONJUNCTIONS.filter(t => t > startOfDay(birth)).forEach((t, i) => {
        if (inWindow(t)) out.push(allDayEvent(t, "life", "great-conjunction", "life", "Your", ordinal(i + 1),
            "great conjunction of Jupiter and Saturn", "Jupiter and Saturn line up in the sky about every 20 years (dates in right ascension)", 6.5,
            `Your ${ordinal(i + 1)} great conjunction of Jupiter and Saturn`));
    });
    // Eclipses you've lived through, at nice counts (round 15).
    eclipsesBetween(birth, to).forEach((e, i) => {
        const n = i + 1;
        if (niceCount(n) && e.t >= from && e.t <= to) out.push(lived(e.t, n, "eclipse", 7, "life", `A ${e.kind} eclipse`));
    });
    // Every date on the calendar: a full year lived, and a 29 February.
    let feb = by;
    while (new Date(feb, 1, 29).getMonth() !== 1 || new Date(feb, 1, 29).getTime() < startOfDay(birth)) feb++;
    const allDates = Math.max(new Date(feb, 1, 29).getTime(), startOfDay(addMonths(birth, 12)) - DAY);
    if (inWindow(allDates)) out.push(allDayEvent(allDates, "life", "every-date", "life", "You've now lived through every date on the calendar,",
        "29 February included", "", "", 7, "You've now lived through every date on the calendar, 29 February included"));
    // 1,000 of every weekday: the day the last of the seven reaches 1,000.
    const thousand = addDays(startOfDay(birth), 999 * 7 + 6);
    if (inWindow(thousand)) out.push(allDayEvent(thousand, "life", "thousand-weekdays", "life", "You've now lived 1,000", "of every day of the week", "",
        "", 7, "You've now lived 1,000 of every day of the week"));
    const months = new Set();
    for (let y = by; y < by + 30; y++) {
        for (let m = 0; m < 12; m++) {
            const d = new Date(y, m, 13);
            if (d.getTime() < startOfDay(birth) || d.getDay() !== 5) continue;
            months.add(m);
            if (months.size === 12) {
                if (inWindow(d.getTime())) out.push(allDayEvent(d.getTime(), "life", "f13-every-month", "life", "Every month has now had",
                    "a Friday the 13th", "in your life", "", 7, "Every month has now had a Friday the 13th in your life"));
                return out;
            }
        }
    }
    return out;
}

// Your Chinese zodiac year returns every 12 years; the same element and animal every 60.
function zodiacEvents(birth, from, to) {
    const out = [];
    const b = new Date(birth), by = b.getFullYear();
    const ny = chineseNewYear(by);
    const bornBefore = b.getMonth() + 1 < ny.m || (b.getMonth() + 1 === ny.m && b.getDate() < ny.d);
    const zy = bornBefore ? by - 1 : by;
    const animal = ZODIAC_ANIMALS[(((zy - 4) % 12) + 12) % 12], element = ZODIAC_ELEMENTS[(((zy - 4) % 10) + 10) % 10];
    const why = `Each Chinese year has one of 12 animals, in turn; with 5 elements they make a 60-year cycle. ` +
        `You were born in a Year of the ${animal} (${element} ${animal}).`;
    for (let k = 1; zy + 12 * k <= new Date(to).getFullYear(); k++) {
        const y = zy + 12 * k, d = chineseNewYear(y), t = new Date(y, d.m - 1, d.d).getTime();
        if (t + DAY <= from || t > to) continue;
        const full = k % 5 === 0;
        out.push(allDayEvent(t, "zodiac", "zodiac", "zodiac",
            full ? `A ${element} ${animal} year begins, like your birth year:` : `The Year of the ${animal} begins,`,
            full ? `${12 * k} years` : `your ${ordinal(k + 1)}`, full ? "a full 60-year cycle" : "", why, full ? 7 : 6.5,
            full ? `A ${element} ${animal} year begins: a full 60-year cycle since your birth year`
                : `The Year of the ${animal} begins, your ${ordinal(k + 1)}`));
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

// Keep the DAY_CAP best events on each local day, with no unit dominating:
// at most one per unit and two per unit family (seconds, days, Mars, calendars…) a day,
// and at most one stacked-prefix name with an uninteresting count ("321 rontoyobicenturies")
// a day. Stacked names with an interesting count (1, 69, 444, 300) aren't limited by kind.
const PER_UNIT = 1, PER_FAMILY = 2, PER_KIND = { "stacked-plain": 1, stacked: Infinity, prefix: 3, "prefix-nice": 3 };
function capPerDay(events) {
    const byDay = new Map();
    for (const e of events) {
        const k = new Date(e.t).toDateString();
        if (!byDay.has(k)) byDay.set(k, []);
        byDay.get(k).push(e);
    }
    const keep = new Set();
    for (const list of byDay.values()) {
        const units = new Map(), fams = new Map(), kinds = new Map();
        let n = 0;
        for (const e of [...list].sort((a, b) => b.score - a.score || a.t - b.t)) {
            if (n >= DAY_CAP) break;
            const fam = e.family || e.unitId;
            if ((units.get(e.unitId) || 0) >= PER_UNIT || (fams.get(fam) || 0) >= PER_FAMILY) continue;
            if (e.kind && (kinds.get(e.kind) || 0) >= PER_KIND[e.kind]) continue;
            if (e.kind) kinds.set(e.kind, (kinds.get(e.kind) || 0) + 1);
            units.set(e.unitId, (units.get(e.unitId) || 0) + 1);
            fams.set(fam, (fams.get(fam) || 0) + 1);
            keep.add(e);
            n++;
        }
    }
    return events.filter(e => keep.has(e));
}

// ---------- share caps (round 8): no kind of holiday and no unit takes over ----------
// Holidays are sorted into groups by what makes them feel the same. In each year of life,
// with K groups present, no group may be more than SHARE_FACTOR/K of that year's holidays;
// inside a group with N units, no unit more than SHARE_FACTOR/N of the group's. So the
// total is set by the variety of rare things, and adding new kinds lets more through.
export const SHARE_FACTOR = 3; // round 18: ~60 a year for an adult (round 9 had 1.5, before that 2)
const GROUP_OF = {
    pow2: "binary", ones: "binary", perfect: "expressions", repsq: "expressions", gauss: "expressions", planetday: "planet days",
    round: "round numbers", repdigit: "round numbers", nice: "round numbers", famous: "famous numbers",
    power: "expressions", tower: "expressions", factorial: "expressions",
    hex: "hex words",
    prefix: "prefix names", "stacked-plain": "stacked prefix names",
    "prefix-nice": "prefix names, interesting count", stacked: "prefix names, interesting count",
    planet: "planets",
    calendar: "other calendars", lunar: "other calendars",
    lived: "sky", parsec: "sky", spin: "sky", star: "sky",
    calcount: "calendar counts", weekday: "calendar counts", century: "calendar counts",
    coincidence: "coincidences", double: "coincidences", moonbday: "coincidences", fri13bday: "coincidences",
    holiday: "coincidences", leapling: "coincidences", skybday: "coincidences", planetf13: "coincidences",
    dog: "pet years", life: "life milestones", dst: "coincidences", palindrome: "coincidences", planethol: "coincidences",
    zodiac: "other calendars", constant: "expressions", hexage: "hex words",
    word: "number words", mixed: "repeats", lifespan: "lifespans",
};
export const groupOf = e => GROUP_OF[e.kind || e.pattern] || e.pattern;

// Largest T with T = Σ min(cᵢ, F·T/n): the most holidays such that none of the n parts
// is over F/n of them.
function fairShares(counts) {
    const n = counts.length;
    let T = counts.reduce((a, c) => a + c, 0);
    for (let i = 0; i < 500; i++) {
        const t = counts.reduce((a, c) => a + Math.min(c, (SHARE_FACTOR * T) / n), 0);
        if (T - t < 1e-9) break;
        T = t;
    }
    return counts.map(c => Math.min(c, (SHARE_FACTOR * T) / n));
}
// Whole-number allowances that add up to (at most) `total`, largest remainders first.
function allot(counts, total = Infinity) {
    let real = fairShares(counts);
    const sum = real.reduce((a, c) => a + c, 0);
    if (sum > total) real = real.map(x => (x * total) / sum);
    const target = Math.min(Math.round(Math.min(sum, total) + 1e-9), counts.reduce((a, c) => a + c, 0));
    const out = real.map(Math.floor);
    let left = target - out.reduce((a, c) => a + c, 0);
    const order = real.map((x, i) => [x - Math.floor(x), i]).sort((a, b) => b[0] - a[0]);
    for (const [, i] of order) { if (left <= 0) break; if (out[i] < counts[i]) { out[i]++; left--; } }
    return out;
}
// Van der Corput order of 0…n−1: taking the first k of it spreads k picks evenly.
function spreadOrder(n) {
    const order = [], seen = new Set();
    let bits = 0;
    while (2 ** bits < n) bits++;
    for (let i = 0; i < 2 ** bits && order.length < n; i++) {
        let r = 0;
        for (let b = 0; b < bits; b++) if (i & (1 << b)) r += 2 ** (bits - 1 - b);
        const p = Math.floor((r / 2 ** bits) * n);
        if (!seen.has(p)) { seen.add(p); order.push(p); }
    }
    for (let p = 0; p < n; p++) if (!seen.has(p)) order.push(p);
    return order;
}
// Keep q of a group's holidays: nicer ones first (by half-point of quality); within a tier,
// spread evenly through the year; no unit over its fair share (at least one each).
function pickGroup(list, q) {
    if (q >= list.length) return list;
    const units = [...groupMap(list, e => e.unitId)];
    const real = fairShares(units.map(([, u]) => u.length));
    const sum = real.reduce((a, c) => a + c, 0);
    const cap = new Map(units.map(([id], k) => [id, Math.max(1, Math.ceil(real[k] * Math.min(1, q / sum) - 1e-9))]));
    const used = new Map();
    const tier = e => Math.floor(e.score * 2);
    const tiers = [...groupMap(list, tier)].sort((a, b) => b[0] - a[0]);
    const out = [];
    for (const [, evs] of tiers) {
        const byTime = [...evs].sort((a, b) => a.t - b.t);
        for (const k of spreadOrder(byTime.length)) {
            if (out.length >= q) return out;
            const e = byTime[k], n = used.get(e.unitId) || 0;
            if (n >= cap.get(e.unitId)) continue;
            used.set(e.unitId, n + 1);
            out.push(e);
        }
    }
    return out;
}
const groupMap = (xs, f) => {
    const m = new Map();
    for (const x of xs) { const k = f(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); }
    return m;
};
function capShares(events) {
    const groups = [...groupMap(events, groupOf).values()];
    const gq = allot(groups.map(g => g.length));
    const out = [];
    groups.forEach((g, i) => out.push(...pickGroup(g, gq[i])));
    return out.sort((a, b) => a.t - b.t);
}

// Everything before the share caps (exported for tests of naming and merging).
export function candidates(birth, from, to) {
    return capPerDay(merge([
        ...numericEvents(birth, from, to),
        ...prefixedEvents(birth, from, to),
        ...planetBirthdays(birth, from, to),
        ...weekdayEvents(birth, from, to),
        ...lifespanEvents(birth, from, to),
        ...calendarBirthdays(birth, from, to),
        ...lunarMonths(birth, from, to),
        ...calendarCounts(birth, from, to),
        ...mixedRepeats(birth, from, to),
        ...wordEvents(birth, from, to),
        ...famousEvents(birth, from, to),
        ...livedEvents(birth, from, to),
        ...calendarCoincidences(birth, from, to),
        ...parsecsAndSpins(birth, from, to),
        ...birthdayCoincidences(birth, from, to),
        ...roundNineMisc(birth, from, to),
        ...zodiacEvents(birth, from, to),
        ...lifeMilestones(birth, from, to),
    ]));
}

// One year of life, from the local day of one birthday to the next, decided as a whole so
// the answer never depends on which window is being shown.
const yearCache = new Map();
const yearStart = (birth, y) => (y === 0 ? birth : startOfDay(addMonths(birth, 12 * y)));
function lifeYear(birth, y) {
    const key = `${birth}/${y}`;
    if (!yearCache.has(key)) {
        if (yearCache.size > 400) yearCache.clear();
        const a = yearStart(birth, y), z = yearStart(birth, y + 1);
        yearCache.set(key, capShares(candidates(birth, a, z).filter(e => e.t >= a && e.t < z)));
    }
    return yearCache.get(key);
}

export function computeEvents(birth, from, to) {
    from = Math.max(from, birth);
    if (to <= from) return [];
    const out = [];
    let y = Math.max(0, Math.floor((from - birth) / (366 * DAY)) - 1);
    while (yearStart(birth, y + 1) <= from) y++;
    for (; yearStart(birth, y) <= to; y++) out.push(...lifeYear(birth, y));
    return out.filter(e => (e.allDay ? e.t + DAY > from : e.t >= from) && e.t <= to);
}

export const ageYears = (birth, t) => (t - birth) / (365.2425 * DAY);
