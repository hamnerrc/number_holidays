// Exact calendar arithmetic (algorithms from Reingold & Dershowitz, "Calendrical
// Calculations"). Dates are fixed day numbers (RD): RD 1 = 0001-01-01 Gregorian.

import { newMoonsBetween, solarLongitude, seasons } from "./astro.js";

const RD_UNIX_EPOCH = 719163; // RD of 1970-01-01

export const rdFromLocal = ms => {
    const d = new Date(ms);
    return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000) + RD_UNIX_EPOCH;
};
// Local midnight of an RD.
export const localFromRd = rd => {
    const u = new Date((rd - RD_UNIX_EPOCH) * 86400000);
    return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate()).getTime();
};

const fdiv = (a, b) => Math.floor(a / b);
const mod = (a, b) => a - b * Math.floor(a / b);

// ---------- Hebrew ----------

const HEBREW_EPOCH = -1373427;
const hebrewLeap = y => mod(7 * y + 1, 19) < 7;
const lastMonthOfHebrewYear = y => (hebrewLeap(y) ? 13 : 12);

function hebrewElapsedDays(y) {
    const months = fdiv(235 * y - 234, 19);
    const parts = 12084 + 13753 * months;
    const day = 29 * months + fdiv(parts, 25920);
    return mod(3 * (day + 1), 7) < 3 ? day + 1 : day;
}
function hebrewYearLengthCorrection(y) {
    const ny0 = hebrewElapsedDays(y - 1), ny1 = hebrewElapsedDays(y), ny2 = hebrewElapsedDays(y + 1);
    if (ny2 - ny1 === 356) return 2;
    if (ny1 - ny0 === 382) return 1;
    return 0;
}
const hebrewNewYear = y => HEBREW_EPOCH + hebrewElapsedDays(y) + hebrewYearLengthCorrection(y);
const daysInHebrewYear = y => hebrewNewYear(y + 1) - hebrewNewYear(y);
const longMarheshvan = y => [355, 385].includes(daysInHebrewYear(y));
const shortKislev = y => [353, 383].includes(daysInHebrewYear(y));

function lastDayOfHebrewMonth(m, y) {
    if ([2, 4, 6, 10, 13].includes(m)) return 29;
    if (m === 12 && !hebrewLeap(y)) return 29;
    if (m === 8 && !longMarheshvan(y)) return 29;
    if (m === 9 && shortKislev(y)) return 29;
    return 30;
}

export function fixedFromHebrew(y, m, d) {
    let days = hebrewNewYear(y) + d - 1;
    if (m < 7) {
        for (let mm = 7; mm <= lastMonthOfHebrewYear(y); mm++) days += lastDayOfHebrewMonth(mm, y);
        for (let mm = 1; mm < m; mm++) days += lastDayOfHebrewMonth(mm, y);
    } else {
        for (let mm = 7; mm < m; mm++) days += lastDayOfHebrewMonth(mm, y);
    }
    return days;
}

export function hebrewFromFixed(rd) {
    const approx = fdiv(rd - HEBREW_EPOCH, 35975351 / 98496) + 1;
    let y = approx - 1;
    while (hebrewNewYear(y + 1) <= rd) y++;
    const start = rd < fixedFromHebrew(y, 1, 1) ? 7 : 1;
    let m = start;
    while (rd > fixedFromHebrew(y, m, lastDayOfHebrewMonth(m, y))) m++;
    return { y, m, d: rd - fixedFromHebrew(y, m, 1) + 1 };
}

// Hebrew birthday in Hebrew year y (Calendrical Calculations rule): Adar / Adar II
// birthdays use the last month of the year; a 30th that doesn't exist rolls forward.
export function hebrewBirthday(birth, y) {
    const m = birth.m === lastMonthOfHebrewYear(birth.y) ? lastMonthOfHebrewYear(y) : birth.m;
    return fixedFromHebrew(y, m, 1) + birth.d - 1;
}

// ---------- Islamic (arithmetic / tabular) ----------

const ISLAMIC_EPOCH = 227015;
export const fixedFromIslamic = (y, m, d) =>
    d + 29 * (m - 1) + fdiv(6 * m - 1, 11) + (y - 1) * 354 + fdiv(3 + 11 * y, 30) + ISLAMIC_EPOCH - 1;
export function islamicFromFixed(rd) {
    const y = fdiv(30 * (rd - ISLAMIC_EPOCH) + 10646, 10631);
    const prior = rd - fixedFromIslamic(y, 1, 1);
    const m = fdiv(11 * prior + 330, 325);
    return { y, m, d: rd - fixedFromIslamic(y, m, 1) + 1 };
}

// ---------- Julian ----------

const JULIAN_EPOCH = -1;
const julianLeap = y => mod(y, 4) === (y > 0 ? 0 : 3);
export function fixedFromJulian(y, m, d) {
    const yy = y < 0 ? y + 1 : y;
    return JULIAN_EPOCH - 1 + 365 * (yy - 1) + fdiv(yy - 1, 4) + fdiv(367 * m - 362, 12)
        + (m <= 2 ? 0 : julianLeap(y) ? -1 : -2) + d;
}
export function julianFromFixed(rd) {
    const approx = fdiv(4 * (rd - JULIAN_EPOCH) + 1464, 1461);
    const y = approx <= 0 ? approx - 1 : approx;
    const prior = rd - fixedFromJulian(y, 1, 1);
    const corr = rd < fixedFromJulian(y, 3, 1) ? 0 : julianLeap(y) ? 1 : 2;
    const m = fdiv(12 * (prior + corr) + 373, 367);
    return { y, m, d: rd - fixedFromJulian(y, m, 1) + 1 };
}

// ---------- Chinese New Year (Calendrical Calculations, ch. 19) ----------
// Days are counted in Beijing time (UTC+8). Month 11 holds the winter solstice; the new
// year is normally the second new moon after it, the third when a leap month comes between.

const BEIJING = 8 * 3600000, MEAN_SYNODIC = 29.530588861;
const chinaDay = ms => Math.floor((ms + BEIJING) / 86400000);
const chinaMidnight = day => day * 86400000 - BEIJING;
const moonCache = new Map();
function newMoonDays(year) {
    if (!moonCache.has(year)) {
        moonCache.set(year, newMoonsBetween(Date.UTC(year, 0, 1) - 40 * 86400000, Date.UTC(year + 1, 0, 1) + 40 * 86400000).map(chinaDay));
    }
    return moonCache.get(year);
}
const yearOfDay = day => new Date(day * 86400000).getUTCFullYear();
function newMoonOnOrAfter(day) {
    const y = yearOfDay(day);
    return [...newMoonDays(y - 1), ...newMoonDays(y), ...newMoonDays(y + 1)].find(d => d >= day);
}
function newMoonBefore(day) {
    const y = yearOfDay(day);
    return [...newMoonDays(y - 1), ...newMoonDays(y), ...newMoonDays(y + 1)].filter(d => d < day).pop();
}
function winterSolsticeOnOrBefore(day) {
    const y = yearOfDay(day);
    for (const yy of [y, y - 1]) { const d = chinaDay(seasons(yy)[3]); if (d <= day) return d; }
}
const majorTerm = day => Math.floor(solarLongitude(chinaMidnight(day)) / 30);
const noMajorTerm = day => majorTerm(day) === majorTerm(newMoonOnOrAfter(day + 1));
function newYearInSui(day) {
    const s1 = winterSolsticeOnOrBefore(day), s2 = winterSolsticeOnOrBefore(s1 + 370);
    const m12 = newMoonOnOrAfter(s1 + 1), m13 = newMoonOnOrAfter(m12 + 1), nextM11 = newMoonBefore(s2 + 1);
    const leap = Math.round((nextM11 - m12) / MEAN_SYNODIC) === 12 && (noMajorTerm(m12) || noMajorTerm(m13));
    return leap ? newMoonOnOrAfter(m13 + 1) : m13;
}
// The date (y, m, d) of Chinese New Year in Gregorian year `year`.
export function chineseNewYear(year) {
    const day = chinaDay(Date.UTC(year, 6, 1) - BEIJING);
    let ny = newYearInSui(day);
    if (ny > day) ny = newYearInSui(day - 180);
    const d = new Date(ny * 86400000);
    return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
}
export const ZODIAC_ANIMALS = ["Rat", "Ox", "Tiger", "Rabbit", "Dragon", "Snake", "Horse", "Goat", "Monkey", "Rooster", "Dog", "Pig"];
export const ZODIAC_ELEMENTS = ["Wood", "Wood", "Fire", "Fire", "Earth", "Earth", "Metal", "Metal", "Water", "Water"];

// Day d of Chinese month m (no leap months) in the Chinese year that starts in Gregorian
// year `year`, e.g. the Mid-Autumn Festival (8/15). In a 13-month year, the first month
// with no major solar term is the leap month and repeats the previous month's number.
export function chineseDate(year, m, d) {
    const ny = chineseNewYear(year), nyDay = Math.round(Date.UTC(ny.y, ny.m - 1, ny.d) / 86400000);
    const s1 = winterSolsticeOnOrBefore(nyDay), s2 = winterSolsticeOnOrBefore(s1 + 370);
    const m11a = newMoonBefore(s1 + 1), m11b = newMoonBefore(s2 + 1);
    let leapStart = null;
    if (Math.round((m11b - m11a) / MEAN_SYNODIC) === 13) {
        for (let x = newMoonOnOrAfter(m11a + 1); x < m11b; x = newMoonOnOrAfter(x + 1)) {
            if (noMajorTerm(x)) { leapStart = x; break; }
        }
    }
    let start = nyDay, month = 1;
    while (month < m) {
        start = newMoonOnOrAfter(start + 1);
        if (start !== leapStart) month++;
    }
    const day = new Date((start + d - 1) * 86400000);
    return { y: day.getUTCFullYear(), m: day.getUTCMonth() + 1, d: day.getUTCDate() };
}
