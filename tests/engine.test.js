import { test } from "node:test";
import assert from "node:assert/strict";
import { computeEvents, addMonths, MIN_SCORE } from "../js/engine.js";
import { UNITS } from "../js/units.js";

const DAY = 86400000;
const YEAR = 365.2425 * DAY;
const birth = Date.parse("2000-01-01T00:00:00");
const life = computeEvents(birth, birth, birth + 100 * YEAR);

test("gigasecond lands exactly 10^9 s after birth and absorbs the ns/ms duplicates", () => {
    const g = life.filter(e => e.t === birth + 1e12);
    assert.equal(g.length, 1);
    assert.equal(g[0].unitId, "s");
    assert.ok(g[0].also.includes("1 gigasecond"));
    assert.ok(g[0].also.some(a => a.includes("milliseconds")));
});

test("2^30 seconds is shown in binary as a 1 and thirty 0s", () => {
    const e = life.find(e => e.pattern === "pow2" && e.unitId === "s" && e.t === birth + 2 ** 30 * 1000);
    assert.ok(e);
    assert.equal(e.main, "1" + "0".repeat(30));
    assert.equal(e.note, "in binary");
});

test("calendar months keep the day of month", () => {
    const b = Date.parse("2019-07-03T04:46:00");
    assert.equal(new Date(addMonths(b, 100)).toDateString(), new Date("2027-11-03T04:46:00").toDateString());
    const jan31 = Date.parse("2001-01-31T12:00:00");
    assert.equal(new Date(addMonths(jan31, 1)).getDate(), 28); // clamped to month end
});

test("born on a Friday: that day is your 1st Friday", () => {
    const fri = Date.parse("1999-01-01T09:00:00"); // a Friday
    const ev = computeEvents(fri, fri, fri + 30 * YEAR).find(e => e.headline === "Today is your 1,000th Friday");
    assert.ok(ev);
    assert.equal(Math.round((ev.t - Date.parse("1999-01-01T00:00:00")) / DAY), 999 * 7);
});

test("quality gate: nothing below MIN_SCORE, no estimated units, no 0x", () => {
    for (const e of life) {
        assert.ok(e.score >= MIN_SCORE, e.headline);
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

test("prefix events: 1 millicentury is 36.5 days (beats 1 deciyear at the same instant)", () => {
    const e = life.find(e => e.say === "1 millicentury");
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

test("1,000,000,000 s beats 999,999,999 s a second earlier", () => {
    const e = life.find(e => e.t === birth + 1e12);
    assert.equal(e.main, "1,000,000,000");
    assert.ok(e.also.some(a => a.startsWith("999,999,999 seconds (1 s earlier)")));
});

test("events a minute apart both stay (2^24 - 1 and 2^24 minutes)", () => {
    assert.ok(life.find(e => e.unitId === "min" && e.pattern === "ones" && e.main === "1".repeat(24)));
    assert.ok(life.find(e => e.unitId === "min" && e.pattern === "pow2" && e.main === "1" + "0".repeat(24)));
});
