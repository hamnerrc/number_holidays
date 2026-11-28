import { test } from "node:test";
import assert from "node:assert/strict";
import { computeEvents, addMonths, MIN_SCORE } from "../js/engine.js";
import { UNITS } from "../js/units.js";

const DAY = 86400000;
const YEAR = 365.2425 * DAY;
const birth = Date.parse("2000-01-01T00:00:00");
const life = computeEvents(birth, birth, birth + 100 * YEAR);

test("gigasecond: named '1 gigasecond', 10^9 SI seconds after birth (minus 5 leap seconds), absorbs the plain names", () => {
    const g = life.filter(e => e.t === birth + 1e12 - 5000); // leap seconds 2006, 2009, 2012, 2015, 2017
    assert.equal(g.length, 1);
    assert.equal(g[0].headline, "You are 1 gigasecond old");
    assert.ok(g[0].also.includes("1 billion seconds"));
});

test("2^30 seconds is named '1 gibisecond' and keeps the binary visual", () => {
    const e = life.find(e => e.t === birth + 2 ** 30 * 1000 - 5000);
    assert.equal(e.headline, "You are 1 gibisecond old");
    assert.equal(e.sub.main, "1" + "0".repeat(30));
    assert.equal(e.sub.note, "in binary");
});

test("calendar months keep the day of month", () => {
    const b = Date.parse("2019-07-03T04:46:00");
    assert.equal(new Date(addMonths(b, 100)).toDateString(), new Date("2027-11-03T04:46:00").toDateString());
    const jan31 = Date.parse("2001-01-31T12:00:00");
    assert.equal(new Date(addMonths(jan31, 1)).getDate(), 28); // clamped to month end
});

test("born on a Friday: that day is your 1st Friday", () => {
    const fri = Date.parse("1999-01-01T09:00:00"); // a Friday
    const ev = computeEvents(fri, fri, fri + 30 * YEAR).find(e => e.headline === "Your 1,000th Friday");
    assert.ok(ev);
    assert.equal(Math.round((ev.t - Date.parse("1999-01-01T00:00:00")) / DAY), 999 * 7);
});

test("quality gate: nothing below MIN_SCORE, no estimated units, no 0x", () => {
    for (const e of life) {
        assert.ok(e.score >= MIN_SCORE - 0.01, e.headline); // tiebreaks may shave < 0.01
        assert.ok(!/0x/.test(e.main), e.main);
    }
    const ids = UNITS.map(u => u.label).join(" ");
    for (const banned of ["heartbeat", "breath", "lunar", "Planck", "dog"]) assert.ok(!ids.includes(banned), banned);
});

test("events are sorted and inside the window", () => {
    for (let i = 1; i < life.length; i++) assert.ok(life[i].t >= life[i - 1].t);
    const from = birth + 30 * YEAR, to = from + YEAR;
    for (const e of computeEvents(birth, from, to)) assert.ok(e.t + DAY > from && e.t <= to);
});

test("prefix events: 1 millicentury is 36.5 days (beats 1 deciyear at the same instant)", async () => {
    const { candidates } = await import("../js/engine.js");
    const e = candidates(birth, birth, birth + 60 * DAY).find(e => e.say === "1 millicentury");
    assert.ok(e);
    assert.equal(Math.round(e.t - birth), Math.round(3155760 * 1000));
    assert.ok(e.also.includes("1 deciyear"));
});

test("no duplicate times: timed events on distinct clock minutes, all-day ones on distinct dates", () => {
    const mins = life.filter(e => !e.allDay).map(e => Math.floor(e.t / 60000));
    assert.equal(new Set(mins).size, mins.length);
    const dates = life.filter(e => e.allDay).map(e => new Date(e.t).toDateString());
    assert.equal(new Set(dates).size, dates.length);
});

test("same minute: 999,999,999 s (a second earlier) folds into 1 gigasecond", () => {
    const e = life.find(e => e.t === birth + 1e12 - 5000);
    assert.ok(e.also.some(a => a.startsWith("999,999,999 seconds (1 s earlier)")));
});

test("events a minute apart both stay (2^24 - 1 and 2^24 minutes)", () => {
    // 2²⁴ − 1 minutes is FFFFFF in hex, the colour code for white (round 14), with the binary as an "also".
    assert.ok(life.find(e => e.unitId === "min" && e.main === "FFFFFF" && e.also.includes("2²⁴ − 1 minutes")));
    const pow = life.find(e => e.t === birth + 2 ** 24 * 60000 - 5000);
    assert.equal(pow.headline, "You are 16 mebiminutes old");
    assert.equal(pow.sub.main, "1" + "0".repeat(24));
});

test("prefixed counts: any whole number 1–999, never more", () => {
    const pre = life.filter(e => e.pattern === "prefix" && /^\d+$/.test(e.main));
    assert.ok(pre.length > 100); // most plain counts now give way to the share caps (round 8)
    for (const e of pre) assert.ok(+e.main >= 1 && +e.main <= 999, e.headline);
});

test("planet birthdays, power towers, and the per-day cap", () => {
    assert.ok(life.some(e => e.headline === "Your 100th Mercury birthday" || e.also.includes("your 100th Mercury birthday")));
    assert.ok(life.some(e => e.headline === "Your 1st Uranus birthday" || e.also.includes("your 1st Uranus birthday")));
    assert.ok(life.some(e => e.main === "9⁹" || e.also.some(a => a.startsWith("9⁹"))));
    const perDay = new Map();
    for (const e of life) perDay.set(new Date(e.t).toDateString(), (perDay.get(new Date(e.t).toDateString()) || 0) + 1);
    assert.ok(Math.max(...perDay.values()) <= 12);
});

test("stacked SI×binary plain counts pass the gate", () => {
    assert.ok(life.some(e => e.pattern === "prefix" && /^\d{3}$/.test(e.main) && /(kibi|mebi|gibi|tebi|pebi|exbi)/.test(e.post) && /^(milli|micro|nano|pico|femto|atto|zepto|yocto|kilo|mega|giga)/.test(e.post)));
});

test("calendar birthdays: born 2000-01-01 (23 Tevet 5760) -> 23 Tevet each Hebrew year", async () => {
    const { hebrewFromFixed, rdFromLocal } = await import("../js/calendars.js");
    const heb = life.filter(e => e.unitId === "cal-Hebrew");
    assert.ok(heb.length > 10 && heb.length < 40); // round 11: nice counts only
    for (const e of heb.slice(0, 20)) {
        const h = hebrewFromFixed(rdFromLocal(e.t));
        assert.equal(h.m, 10);
        assert.equal(h.d, 23);
    }
    assert.ok(!life.some(e => /Julian/.test(e.headline)), "Julian birthdays equal Gregorian ones 1900–2099");
    assert.ok(life.some(e => e.headline === "Your 1st Islamic birthday"));
});

test("round 5 families exist; Swatch beats are gone", () => {
    for (const p of ["lunar", "calcount", "mixed", "word", "famous", "factorial"]) assert.ok(life.some(e => e.pattern === p), p);
    assert.ok(life.some(e => e.headline === "You are four score years old" || e.also.includes("four score years")));
    assert.ok(!life.some(e => /beat/.test(e.post)));
});

test("no unit dominates a day: at most one event per unit, two per family", () => {
    const seen = new Map();
    for (const e of life) {
        const day = new Date(e.t).toDateString();
        const u = `${day}|${e.unitId}`, f = `${day}|F${e.family || e.unitId}`;
        seen.set(u, (seen.get(u) || 0) + 1);
        seen.set(f, (seen.get(f) || 0) + 1);
        assert.ok(seen.get(u) <= 1 && seen.get(f) <= 2, e.headline);
        if (e.kind === "stacked-plain") { const k = `${day}|stacked-plain`; seen.set(k, (seen.get(k) || 0) + 1); assert.ok(seen.get(k) <= 1, e.headline); }
    }
});

test("stacked names with an interesting count are their own kind", () => {
    const st = life.filter(e => e.kind === "stacked" || e.kind === "stacked-plain");
    assert.ok(st.some(e => e.kind === "stacked" && (e.main === "1" || /^(\d)\1+$/.test(e.main))));
    for (const e of st.filter(e => e.kind === "stacked-plain")) assert.ok(!/^(\d)\1+$/.test(e.main) && e.main !== "1" && e.main !== "69", e.headline);
});

test("leap seconds: born before 1972 gets all 27; born after 2017 gets none", async () => {
    const { afterExact } = await import("../js/engine.js");
    const old = Date.parse("1960-05-05T00:00:00Z"), young = Date.parse("2018-01-01T00:00:00Z");
    assert.equal(afterExact(old, 2e12) - old, 2e12 - 27000);
    assert.equal(afterExact(young, 1e12) - young, 1e12);
});

test("lived-through and coincidence families", async () => {
    // Existence checks run before the share caps, which may drop any single one.
    const { candidates } = await import("../js/engine.js");
    const life = candidates(birth, birth, birth + 90 * YEAR);
    assert.ok(life.some(e => e.headline === "Your 500th full moon"));
    assert.ok(life.some(e => /blue moon$/.test(e.headline)));
    assert.ok(life.some(e => e.headline === "Your 100th season"));
    assert.ok(life.some(e => e.headline === "Your birthday is on a Saturday, like the day you were born"));
    const cal = "2028 has the same calendar as 2000, your birth year"; // on Jan 1, so it may share the birthday's day
    assert.ok(life.some(e => e.headline === cal || e.also.includes(cal)));
    assert.ok(life.some(e => e.headline === "Light from your birth is now 10 parsecs away"));
    assert.ok(life.some(e => e.headline === "Earth has spun 10,000 times since you were born"));
});

test("nothing comes round more often than once a month (round 7)", () => {
    const b = Date.parse("1990-03-17T08:41:00");
    const ev = computeEvents(b, b + 1 * YEAR, b + 40 * YEAR);
    // No plain counts of units shorter than a month ("347 attoexbiweeks", every 8 days).
    assert.ok(!ev.some(e => /attoexbiweeks? old$/.test(e.headline) && !/^You are (1|69|[1-9]0+|(\d)\2+) /.test(e.headline)));
    assert.ok(!ev.some(e => e.unitId === "lunar" && !/^You are (69|[1-9]0+|(\d)\2+) /.test(e.headline)));
    // Within one unit and kind, no two shown events less than 28 days apart
    // (Friday the 13ths can be, in February and March; famous lifespans are people, not a series).
    const last = new Map();
    for (const e of ev) {
        if (["calcount", "lifespan"].includes(e.pattern)) continue;
        const key = `${e.unitId}/${e.pattern}`;
        if (last.has(key)) assert.ok(e.t - last.get(key) >= 28 * DAY, `${e.headline} follows another ${key} within 28 days`);
        last.set(key, e.t);
    }
    // One weekday series: the one you were born on.
    assert.ok(ev.filter(e => e.pattern === "weekday").every(e => e.unitId === `weekday-${new Date(b).getDay()}`));
});

test("share caps: in each year of life no group is over 2/K, no unit over 2/N of its group (round 8)", async () => {
    const { groupOf, SHARE_FACTOR } = await import("../js/engine.js");
    const b = Date.parse("1990-03-17T08:41:00");
    for (let y = 0; y < 60; y++) {
        const a = y === 0 ? b : new Date(new Date(b).getFullYear() + y, 2, 17).getTime();
        const z = new Date(new Date(b).getFullYear() + y + 1, 2, 17).getTime() - 1;
        const ev = computeEvents(b, a, z);
        const groups = new Map();
        for (const e of ev) groups.set(groupOf(e), (groups.get(groupOf(e)) || 0) + 1);
        const K = groups.size;
        for (const [g, n] of groups) assert.ok(n <= (SHARE_FACTOR * ev.length) / K + 1, `age ${y}: ${g} has ${n} of ${ev.length} (K=${K})`);
    }
    // The very best still get through.
    const b2 = Date.parse("2000-01-01T00:00:00");
    assert.ok(computeEvents(b2, b2 + 31 * YEAR, b2 + 32 * YEAR).some(e => e.headline === "You are 1 gigasecond old"));
});

test("round 9: coincidences, stars, π, hex-years, zodiac, holidays, Mercury at nice counts", async () => {
    const { chineseNewYear } = await import("../js/calendars.js");
    for (const [y, m, d] of [[1990, 1, 27], [2026, 2, 17], [2033, 1, 31], [2034, 2, 19], [2050, 1, 23]]) {
        assert.deepEqual(chineseNewYear(y), { y, m, d });
    }
    const b = Date.parse("1990-03-17T08:41:00");
    const ev = computeEvents(b, b, b + 90 * YEAR);
    const has = h => ev.some(e => e.headline === h || e.also.includes(h));
    assert.ok(has("A full moon on your 51st birthday"));
    assert.ok(has("Your 46th birthday is also your 191st Mercury birthday"));
    assert.ok(has("Light from your birth reaches Proxima Centauri, the nearest star"));
    assert.ok(has("You are π decades old"));
    assert.ok(has("You are 30 hex-years old"));
    assert.ok(has("The Year of the Horse begins, your 4th"));
    assert.ok(has("You've now lived as long in the 2000s as in the 1900s"));
    // Mercury birthdays only at nice counts.
    for (const e of ev.filter(e => e.unitId === "mercury-birthday")) assert.match(e.main, /^(1st|69th|\d*0th|(\d)\2+(st|nd|rd|th)|\d+[05]0th)$/);
    // Friday the 13th birthdays, Easter on a birthday, leap-day babies.
    const f = Date.parse("1990-09-13T12:00:00");
    assert.ok(computeEvents(f, f, f + 40 * YEAR).some(e => e.headline === "Your 34th birthday is a Friday the 13th"));
    const e = Date.parse("1990-04-05T12:00:00");
    assert.ok(computeEvents(e, e + 35 * YEAR, e + 37 * YEAR).some(x => x.headline === "Your 36th birthday is on Easter"));
    const l = Date.parse("1996-02-29T12:00:00");
    assert.ok(computeEvents(l, l + 39 * YEAR, l + 41 * YEAR).some(x => x.headline === "Your 10th real birthday"));
});

test("round 10: eclipses, holidays, sky and calendar coincidences on birthdays, dog years, e decades", async () => {
    const { eclipsesBetween } = await import("../js/astro.js");
    const { chineseDate } = await import("../js/calendars.js");
    const kinds = eclipsesBetween(Date.UTC(2024, 0, 1), Date.UTC(2025, 0, 1)).map(e => [new Date(e.t).toISOString().slice(0, 10), e.kind]);
    assert.deepEqual(kinds, [["2024-04-08", "total solar"], ["2024-09-18", "partial lunar"], ["2024-10-02", "annular solar"]]);
    for (const [y, m, d] of [[2017, 10, 4], [2020, 10, 1], [2025, 10, 6]]) assert.deepEqual(chineseDate(y, 8, 15), { y, m, d });
    const at = (iso, a, z) => { const b = Date.parse(iso); return computeEvents(b, b + a * YEAR, b + z * YEAR).flatMap(e => [e.headline, ...e.also]); };
    assert.ok(at("1990-04-08T12:00:00", 33, 35).includes("A total solar eclipse on your 34th birthday"));
    assert.ok(at("1990-08-30T12:00:00", 32, 34).includes("A blue moon on your 33rd birthday"));
    assert.ok(at("1990-02-17T12:00:00", 35, 37).includes("Your 36th birthday is on Chinese New Year")); // with Mardi Gras, 2026
    assert.ok(!at("1990-10-06T12:00:00", 34, 36).some(h => /Mid-Autumn/.test(h))); // round 11: globally known holidays only
    const life = at("1990-03-17T08:41:00", 0, 90);
    for (const h of ["Your 76th birthday is also your 76th Hebrew birthday", "Your 18th Venus birthday is a Friday the 13th",
        "A new moon on your 28th birthday", "You are 100 dog years old", "You are e decades old"]) assert.ok(life.includes(h), h);
});

test("round 11: 25-hour birthdays, apsides, palindromes, cat years, planet birthdays on holidays, nice counts", async () => {
    const { apsides } = await import("../js/astro.js");
    const [p, a] = apsides(2025);
    assert.ok(Math.abs(p.t - Date.UTC(2025, 0, 4, 13, 28)) < 3600000 && Math.abs(a.t - Date.UTC(2025, 6, 3, 19, 55)) < 3600000);
    const at = (iso, a0, z) => { const b = Date.parse(iso); return computeEvents(b, b + a0 * YEAR, b + z * YEAR).flatMap(e => [e.headline, ...e.also]); };
    assert.ok(at("1990-02-02T12:00:00", 29, 31).includes("Your 30th birthday is a palindrome date, 2020-02-02"));
    assert.ok(at("1990-01-03T12:00:00", 35, 37).includes("Earth closest to the Sun on your 36th birthday"));
    const life = at("1990-03-17T08:41:00", 0, 90);
    assert.ok(life.includes("You are 100 cat years old"));
    assert.ok(life.includes("Your 161st Mercury birthday is on Christmas Day"));
    assert.ok(!life.some(h => /Fourth of July|Thanksgiving|Labor Day/.test(h)));
    assert.ok(!life.includes("Your 64th Friday the 13th") && !life.includes("Your 36th Hebrew birthday"));
    // A 25-hour birthday, wherever the clocks change on it in this time zone.
    const b = Date.parse("1990-11-02T12:00:00"), len = new Date(2025, 10, 3) - new Date(2025, 10, 2);
    if (len !== 86400000) assert.ok(at("1990-11-02T12:00:00", 34, 36).includes(`Your 35th birthday is ${Math.round(len / 3600000)} hours long`));
});

test("round 12: birth minute twice or skipped, planet birthdays on holidays, 25-hour planet birthdays, sky, repeating dates", () => {
    const at = (iso, a0, z) => { const b = Date.parse(iso); return computeEvents(b, b + a0 * YEAR, b + z * YEAR).flatMap(e => [e.headline, ...e.also]); };
    const life = at("1990-03-17T08:41:00", 0, 90);
    for (const h of ["Your 174th Mercury birthday is on Chinese New Year", "Your 161st Mercury birthday is on Christmas Day",
        "Your 74th Islamic birthday is on New Year's Day", "A total solar eclipse on your 33rd Mercury birthday",
        "An annular solar eclipse on your 35th Mercury birthday", "A full moon on your 199th Mercury birthday"]) assert.ok(life.includes(h), h);
    assert.ok(!life.includes("A full moon on your 200th Mercury birthday"), "only the first of a full-moon streak");
    assert.ok(at("1990-03-03T12:00:00", 42, 44).includes("Your 43rd birthday is 3/3/33"));
    // Depends on this machine's time zone having clock changes; checked only where it does.
    const fallBack = new Date(2025, 10, 3) - new Date(2025, 10, 2) > 86400000;
    if (fallBack) assert.ok(at("1990-11-02T01:30:00", 34, 36).includes("You turn 35 twice: at 01:30, and again an hour later"));
    assert.ok(!at("1990-11-02T12:00:00", 34, 36).some(h => /twice/.test(h)), "an unknown (noon) birth time never triggers it");
});

test("round 13: life milestones, more sky on planet birthdays, 25-hour calendar birthdays", () => {
    const b = Date.parse("1990-03-17T08:41:00");
    const life = computeEvents(b, b, b + 90 * YEAR).flatMap(e => [e.headline, ...e.also]);
    for (const h of ["You've now had a birthday on every day of the week", "You've now lived through all 14 possible calendars",
        "Every month has now had a Friday the 13th in your life", "The June solstice on your 26th Mercury birthday",
        "A new moon on your 79th Mercury birthday", "Earth closest to the Sun on your 186th Mercury birthday"]) assert.ok(life.includes(h), h);
    const weekdays = computeEvents(b, b, b + 90 * YEAR).filter(e => e.unitId === "every-weekday");
    assert.equal(weekdays.length, 1);
    assert.equal(new Date(weekdays[0].t).getFullYear(), 1997);
});

test("round 14: calculator words, c, hex colours, perfect numbers, factorial weeks, 111², life milestones", () => {
    const b = Date.parse("1990-03-17T08:41:00");
    const life = computeEvents(b, b, b + 90 * YEAR).flatMap(e => [e.headline, ...e.also]);
    for (const h of ["You are 5,318,008 minutes old", "You are c seconds old", "You are FFFFFF minutes old (in hex)",
        "You are 8,128 days old", "You are 12! seconds old", "You are 111² days old",
        "You've now lived through every kind of eclipse", "You've now lived 1,000 of every day of the week",
        "You've now lived through every date on the calendar, 29 February included"]) assert.ok(life.includes(h), h);
});

test("round 15: every unit once, π and e with prefixes, a century of months, zodiac, all-planet birthdays, eclipse counts", () => {
    const b = Date.parse("1990-03-17T08:41:00");
    const life = computeEvents(b, b, b + 90 * YEAR).flatMap(e => [e.headline, ...e.also]);
    for (const h of ["You are 1 year, 1 month, 1 week, 1 day, 1 hour, 1 minute, 1 second old", "You are 80,085 hours old",
        "You are 8,008,135 minutes old", "You are e gigaseconds old", "You are a millennium of weeks old",
        "You've now lived through all 12 animals of the Chinese zodiac", "Your 300th birthday, counting every planet",
        "Your 100th eclipse", "You are 5,318,008 minutes old"]) assert.ok(life.includes(h), h);
});

test("round 16: 69,420 hours, 404 weeks, 232,792,560 seconds, great conjunctions", () => {
    const b = Date.parse("1990-03-17T08:41:00");
    const life = computeEvents(b, b, b + 90 * YEAR).flatMap(e => [e.headline, ...e.also]);
    for (const h of ["You are 69,420 hours old", "You are 404 weeks old", "You are 232,792,560 seconds old",
        "Your 1st great conjunction of Jupiter and Saturn", "Your 2nd great conjunction of Jupiter and Saturn"]) assert.ok(life.includes(h), h);
});

test("round 17: Mars, Jupiter and Venus days, Gauss's sums, leap seconds", () => {
    const b = Date.parse("1990-03-17T08:41:00");
    const life = computeEvents(b, b, b + 90 * YEAR).flatMap(e => [e.headline, ...e.also]);
    for (const h of ["You are 10 thousand Mars days old", "You are 10 thousand Jupiter days old", "You are 50 Venus days old",
        "You are 1 + 2 + … + 100 days old", "You've now lived through 10 leap seconds"]) assert.ok(life.includes(h), h);
    assert.ok(!life.some(h => /2,345 Mars days/.test(h)), "round counts only");
});

test("round 18: weekends, years of weekends and Mondays, share factor 3", async () => {
    const { SHARE_FACTOR } = await import("../js/engine.js");
    assert.equal(SHARE_FACTOR, 3);
    const b = Date.parse("1990-03-17T08:41:00");
    const ev = computeEvents(b, b, b + 90 * YEAR);
    const life = ev.flatMap(e => [e.headline, ...e.also]);
    for (const h of ["Your 1,000th weekend", "You've now spent a whole year of your life on Mondays",
        "You've now spent 10 years of your life on weekends"]) assert.ok(life.includes(h), h);
    const ten = ev.find(e => e.headline === "You've now spent 10 years of your life on weekends");
    assert.ok(Math.abs((ten.t - b) / YEAR - 35) < 0.05);
    assert.ok([0, 6].includes(new Date(ten.t).getDay()), "it happens on a weekend");
});
