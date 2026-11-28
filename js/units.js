// Unit catalog. Exact, canonical units only (see PLAN.md §4).
// Banned: anything estimated (heartbeats, breaths, real lunar months, distance travelled),
// arbitrary "units" (songs, films), and Planck time (its value isn't known exactly).
//
// kind:
//   "exact"  - fixed duration in ms
//   "days"   - calendar days (local date + n days, same clock time; DST-safe)
//   "months" - calendar months (same day of month, clamped to month end)
// factor: quality multiplier for the unit (1 = everyday unit).
// patterns: which pattern families apply to this unit.

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const JULIAN_YEAR = 365.25 * DAY; // used by SI-style definitions (century = 100 Julian years)
const C = 299792458; // speed of light, m/s, exact by definition
const CS_HZ = 9192631770; // caesium-133 ticks per second, exact by definition

const ALL = ["pow2", "ones", "round", "repdigit", "hex", "nice", "tower", "factorial", "power", "perfect", "repsq", "gauss"];
const NUMERIC = ALL;

export const UNITS = [
    { id: "ns", family: "second", label: "nanoseconds", kind: "exact", ms: 1e-6, factor: 0.85, patterns: ["pow2", "ones", "round", "tower"] },
    { id: "ms", family: "second", label: "milliseconds", kind: "exact", ms: 1, factor: 0.9, patterns: ["pow2", "ones", "round", "repdigit", "tower"] },
    { id: "s", family: "second", label: "seconds", kind: "exact", ms: SECOND, factor: 1, patterns: ALL },
    { id: "min", family: "minute", label: "minutes", kind: "exact", ms: MINUTE, factor: 1, patterns: ALL },
    { id: "h", family: "hour", label: "hours", kind: "exact", ms: HOUR, factor: 1, patterns: ALL },
    { id: "d", family: "day", label: "days", kind: "days", days: 1, factor: 1, patterns: NUMERIC },
    { id: "wk", family: "week", label: "weeks", kind: "days", days: 7, factor: 1, patterns: NUMERIC },
    { id: "fn", family: "fortnight", label: "fortnights", kind: "days", days: 14, factor: 0.9, patterns: ["pow2", "ones", "round", "repdigit"] },
    { id: "mo", family: "month", label: "months", kind: "months", months: 1, factor: 1, patterns: NUMERIC },
    { id: "yr", family: "year", label: "years", kind: "months", months: 12, factor: 1, patterns: ["pow2", "ones", "nice"] },

    { id: "mercury", family: "mercury", label: "Mercury years", kind: "exact", ms: 87.9691 * DAY, factor: 1, patterns: ["pow2", "round", "repdigit", "nice"] },
    { id: "venus", family: "venus", label: "Venus years", kind: "exact", ms: 224.701 * DAY, factor: 1, patterns: ["pow2", "round", "repdigit", "nice"] },
    { id: "mars", family: "mars", label: "Mars years", kind: "exact", ms: 686.98 * DAY, factor: 1, patterns: ["pow2", "round", "repdigit", "nice"] },
    { id: "jupiter", family: "jupiter", label: "Jupiter years", kind: "exact", ms: 4332.59 * DAY, factor: 1, patterns: ["round", "nice"] },
    { id: "saturn", family: "saturn", label: "Saturn years", kind: "exact", ms: 10759.22 * DAY, factor: 1, patterns: ["round", "nice"] },
    { id: "uranus", family: "uranus", label: "Uranus years", kind: "exact", ms: 30688.5 * DAY, factor: 1, patterns: [] },

    // Round 17: days on other planets (measured rotation periods), at round counts only.
    { id: "mars-day", family: "planetday", group: "planetday", label: "Mars days", kind: "exact", ms: 88775.244 * SECOND, factor: 1, patterns: ["round"],
        blurb: "1 Mars day (a sol) = 24 h 39 min 35 s" },
    { id: "jupiter-day", family: "planetday", group: "planetday", label: "Jupiter days", kind: "exact", ms: 35729.71 * SECOND, factor: 1, patterns: ["round"],
        blurb: "Jupiter spins once every 9 h 55 min 30 s" },
    { id: "venus-day", family: "planetday", group: "planetday", label: "Venus days", kind: "exact", ms: 243.0226 * DAY, factor: 1, patterns: ["round"],
        blurb: "Venus spins once every 243 Earth days, longer than its year" },

    { id: "cs", family: "cs", label: "caesium-133 ticks", kind: "exact", ms: SECOND / CS_HZ, factor: 0.9, patterns: ["pow2", "round"],
        blurb: "9,192,631,770 per second" },

    // Light from the moment you were born: distance = age × c (c is exact).
    { id: "light-km", family: "light", label: "km", kind: "exact", ms: (1000 / C) * SECOND, factor: 0.75, patterns: ["round"], light: true },
    { id: "light-mi", family: "light", label: "miles", kind: "exact", ms: (1609.344 / C) * SECOND, factor: 0.75, patterns: ["round"], light: true },
    { id: "light-au", family: "light", label: "astronomical units", kind: "exact", ms: (149597870700 / C) * SECOND, factor: 0.75, patterns: ["round"], light: true },
];

// Planets whose every whole year is a birthday ("Happy 131st Mercury birthday").
export const PLANETS = ["mercury", "venus", "mars", "jupiter", "saturn", "uranus"];

// Rule (round 5): the base unit must be one an average person knows.
// Prefixed units: "68 hectodays", "1 gibisecond", "333 megaseconds", "1 picopebiweek".
// SI prefix, binary prefix, or both stacked, on each base unit. Any whole count from
// 1 to 999 counts (above that, the next prefix takes over). SI × SI stacking is left
// out on purpose: it is always another power of 10, so it adds no new moments.
export const PREFIXES = [
    { p: "quecto", e: -30 }, { p: "ronto", e: -27 }, { p: "yocto", e: -24 }, { p: "zepto", e: -21 },
    { p: "atto", e: -18 }, { p: "femto", e: -15 }, { p: "pico", e: -12 }, { p: "nano", e: -9 },
    { p: "micro", e: -6 }, { p: "milli", e: -3 }, { p: "centi", e: -2 }, { p: "deci", e: -1 },
    { p: "deca", e: 1 }, { p: "hecto", e: 2 }, { p: "kilo", e: 3 }, { p: "mega", e: 6 },
    { p: "giga", e: 9 }, { p: "tera", e: 12 }, { p: "peta", e: 15 }, { p: "exa", e: 18 },
    { p: "zetta", e: 21 }, { p: "yotta", e: 24 }, { p: "ronna", e: 27 }, { p: "quetta", e: 30 },
];

export const BINARY_PREFIXES = [
    { p: "kibi", b: 10 }, { p: "mebi", b: 20 }, { p: "gibi", b: 30 }, { p: "tebi", b: 40 },
    { p: "pebi", b: 50 }, { p: "exbi", b: 60 }, { p: "zebi", b: 70 }, { p: "yobi", b: 80 },
];

export const PREFIX_BASES = [
    { base: "second", plural: "seconds", ms: SECOND },
    { base: "minute", plural: "minutes", ms: MINUTE },
    { base: "hour", plural: "hours", ms: HOUR },
    { base: "day", plural: "days", ms: DAY, days: 1 },
    { base: "week", plural: "weeks", ms: 7 * DAY, days: 7 },
    { base: "month", plural: "months", ms: 365.2425 * DAY / 12, months: 1 },
    { base: "year", plural: "years", ms: JULIAN_YEAR },
    { base: "decade", plural: "decades", ms: 10 * JULIAN_YEAR },
    { base: "century", plural: "centuries", ms: 100 * JULIAN_YEAR },
    { base: "millennium", plural: "millennia", ms: 1000 * JULIAN_YEAR },
];

export const TIME = { SECOND, MINUTE, HOUR, DAY, JULIAN_YEAR };
