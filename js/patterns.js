// Pattern families. Each generator returns the cool integers in [lo, hi] as candidates:
//   { v, pattern, main, mono, note, say, why, base }
// `base` is the quality score before the unit factor (calibrated in PLAN.md §4).
//
// Survivors of calibration: 2ⁿ in binary (9.5), binary all-ones (8), round (6.5–7.5),
// repdigits (7), hex words (7), "nice" small numbers (69 Venus years = 8).
// Dropped: palindromes, squares/cubes, Fibonacci, digits of constants, counting digits,
// niche memes, binary block/alternating art.

import { sup, groupDigits, bigName } from "./format.js";

const MIN_BITS = 5;

export const PATTERNS = {
    pow2(lo, hi) {
        const out = [];
        for (let k = Math.max(MIN_BITS, Math.ceil(Math.log2(Math.max(lo, 1)))); 2 ** k <= hi; k++) {
            if (2 ** k < lo) continue;
            out.push({
                v: 2 ** k, pattern: "pow2",
                main: "1" + "0".repeat(k), mono: true, note: "in binary",
                say: `2${sup(k)}`,
                why: "",
                base: k <= 40 ? (k >= 10 ? 9.5 : 8.5) : k <= 50 ? 8 : 6.5, // long strings are harder to say
            });
        }
        return out;
    },

    ones(lo, hi) {
        const out = [];
        for (let k = Math.max(MIN_BITS, Math.floor(Math.log2(Math.max(lo, 1)))); 2 ** k - 1 <= hi; k++) {
            const v = 2 ** k - 1;
            if (v < lo) continue;
            out.push({
                v, pattern: "ones",
                main: "1".repeat(k), mono: true, note: "in binary",
                say: `2${sup(k)} − 1`,
                why: "",
                base: k <= 40 ? (k >= 10 ? 8 : 7) : k <= 50 ? 7 : 6,
            });
        }
        return out;
    },

    round(lo, hi) {
        const out = [];
        const kMin = Math.max(1, Math.floor(Math.log10(Math.max(lo, 1))));
        for (let k = kMin; 10 ** k <= hi; k++) {
            for (let d = 1; d <= 9; d++) {
                const v = d * 10 ** k;
                if (v < lo || v > hi) continue;
                out.push({
                    v, pattern: "round",
                    main: groupDigits(v), mono: false, note: "",
                    say: bigName(d, k),
                    why: "",
                    base: d === 1 ? (k >= 3 ? 7.5 : 6.5) : 6,
                });
            }
        }
        return out;
    },

    repdigit(lo, hi) {
        const out = [];
        for (let n = 3; n <= 22; n++) {
            for (let d = 1; d <= 9; d++) {
                const s = String(d).repeat(n);
                const v = Number(s);
                if (v < lo) continue;
                if (v > hi) break;
                out.push({
                    v, pattern: "repdigit",
                    main: groupDigits(s), mono: false, note: "",
                    say: groupDigits(s),
                    why: "",
                    base: n >= 7 ? 7 : n >= 5 ? 6.5 : 6,
                });
            }
        }
        return out;
    },

    hex(lo, hi) {
        return [...HEX_WORDS, ...Object.keys(HEX_COLORS)]
            .map(w => ({ w, v: parseInt(w, 16) }))
            .filter(({ v }) => v >= lo && v <= hi)
            .map(({ w, v }) => ({
                v, pattern: "hex",
                main: w, mono: true, note: "in hex",
                say: w,
                why: HEX_COLORS[w] ? `The hex colour code for ${HEX_COLORS[w]} · ${groupDigits(v)} in decimal` : `${groupDigits(v)} in decimal`,
                base: HEX_COLORS[w] ? 8.5 : w === "BADA55" ? 7.5 : w.length >= 4 ? 7 : 6, // round 5: "really funny"
            }));
    },

    factorial(lo, hi) {
        const out = [];
        let f = 1;
        for (let n = 1; n <= 25; n++) {
            f *= n;
            if (n < 5 || f < lo) continue;
            if (f > hi) break;
            out.push({ v: f, pattern: "factorial", main: `${n}!`, mono: false, note: "", say: `${n}!`,
                why: `${n}! = ${groupDigits(f)}`, base: 6.5 });
        }
        return out;
    },

    // Small-base powers written as an expression: 3¹⁹, 5¹³, 6¹¹, 7¹¹. (Bases 2, 4, 8 are
    // powers of 2 and 10 is round; 9 = 3².) Base one digit, exponent at most two digits.
    power(lo, hi) {
        const out = [];
        for (const a of [3, 5, 6, 7]) {
            for (let k = 3; k <= 40; k++) {
                const v = a ** k;
                if (v > hi) break;
                if (v < lo || k === a) continue; // k === a is a tower (nⁿ), handled there
                out.push({ v, pattern: "power", main: `${a}${sup(k)}`, mono: false, note: "", say: `${a}${sup(k)}`,
                    why: `${a}${sup(k)} = ${groupDigits(v)}`, base: 7 });
            }
        }
        return out;
    },

    // Round 14: perfect numbers (the sum of their divisors).
    perfect(lo, hi) {
        return [496, 8128, 33550336].filter(v => v >= lo && v <= hi).map(v => ({
            v, pattern: "perfect", main: groupDigits(v), mono: false, note: "", say: groupDigits(v),
            why: "A perfect number: the sum of its divisors", base: 7,
        }));
    },

    // Round 14: squares of 111…, which come out as digit pyramids (111² = 12,321).
    repsq(lo, hi) {
        const out = [];
        for (let k = 3; k <= 6; k++) {
            const r = Number("1".repeat(k)), v = r * r;
            if (v >= lo && v <= hi) out.push({ v, pattern: "repsq", main: `${groupDigits(r)}²`, mono: false, note: "",
                say: `${groupDigits(r)}²`, why: `${groupDigits(r)}² = ${groupDigits(v)}`, base: 6 });
        }
        return out;
    },

    // Round 17: Gauss's sums, 1 + 2 + … + 100 = 5,050 (and 1,000 and 10,000).
    gauss(lo, hi) {
        return [100, 1000, 10000].map(n => ({ n, v: (n * (n + 1)) / 2 })).filter(({ v }) => v >= lo && v <= hi).map(({ n, v }) => ({
            v, pattern: "gauss", main: `1 + 2 + … + ${groupDigits(n)}`, mono: false, note: "", say: `1 + 2 + … + ${groupDigits(n)}`,
            why: `1 + 2 + … + ${groupDigits(n)} = ${groupDigits(v)}, the sum the young Gauss is said to have done in seconds`, base: 6.5,
        }));
    },

    tower(lo, hi) {
        return TOWERS
            .filter(({ v }) => v >= lo && v <= hi)
            .map(x => ({ ...x, pattern: "tower", mono: false, note: "" }));
    },

    nice(lo, hi) {
        return NICE_NUMBERS
            .filter(({ v }) => v >= lo && v <= hi)
            .map(({ v, why, base }) => ({
                v, pattern: "nice", main: String(v), mono: false, note: "",
                say: String(v), why, base,
            }));
    },
};

// Broadly known English words that hex can spell. 0 stands in for O, 5 for S.
// Round 14: the best-known web colour codes.
export const HEX_COLORS = { FFFFFF: "white", FF0000: "red" };

export const HEX_WORDS = [
    "ACE", "ADD", "BAD", "BED", "BEE", "CAB", "DAD", "FAD", "FED",
    "ABBA", "BABE", "BEAD", "BEEF", "CAFE", "DEAD", "DEAF", "DEED", "FACE", "FADE", "FEED",
    "F00D", "C0DE", "C0C0A", "D0D0", "5AFE", "BA5E", "DECAF", "ACCEDE", "BEADED",
    "DECADE", "FACADE", "DEFACE", "DEC0DE", "C0FFEE", "BA0BAB", "DEFACED",
    "DEADBEEF", "CAFEBABE", "FEEDFACE", "BADC0FFEE", "BADA55",
];

// Power towers / up-arrow notation, all with one repeated digit.
// n↑↑2 = nⁿ; 2↑↑4 = 2^2^2^2 = 65,536; 3↑↑3 = 3^3^3 = 7,625,597,484,987.
export const TOWERS = [
    ...[3, 5, 6, 7, 9, 11, 12, 13, 14, 15].map(n => ({   // skip 2, 4, 8 (powers of 2) and 10 (round)
        v: n ** n, main: `${n}${sup(n)}`, say: `${n}${sup(n)}`,
        why: `${n}↑↑2 = ${groupDigits(n ** n)}`, base: 7,
    })),
    { v: 65536, main: "2↑↑4", say: "2↑↑4", why: "2^2^2^2 = 65,536", base: 7.5 },
    { v: 7625597484987, main: "3↑↑3", say: "3↑↑3", why: "3^3^3 = 7,625,597,484,987", base: 7.5 },
];

// Famous integers, each in the one unit where it lands on a human age. The note is
// a plain fact for people who don't know the number.
export const FAMOUS = [
    { v: 8675309, unit: "min", main: "8,675,309", why: "867-5309 is the phone number in Tommy Tutone's 1981 song \"867-5309/Jenny\"" },
    { v: 24601, unit: "d", main: "24,601", why: "24601 is Jean Valjean's prisoner number in Les Misérables" },
    { v: 525600, unit: "min", main: "525,600", why: "\"Five hundred twenty-five thousand, six hundred minutes\": the minutes in a 365-day year, from \"Seasons of Love\" in the musical Rent" },
    // Round 14.
    { v: 5318008, unit: "min", main: "5,318,008", why: "5318008 spells BOOBIES on a calculator turned upside down" },
    { v: 58008, unit: "h", main: "58,008", why: "58008 spells BOOBS on a calculator turned upside down" },
    { v: 299792458, unit: "s", main: "c", why: "c = 299,792,458 metres per second, the speed of light, exact by definition" },
    // Round 15.
    { v: 80085, unit: "h", main: "80,085", why: "80085 reads BOOBS on a calculator" },
    { v: 8008135, unit: "min", main: "8,008,135", why: "8008135 reads BOOBIES on a calculator" },
    // Round 16.
    { v: 69420, unit: "h", main: "69,420", why: "69 and 420, the two joke numbers, as one" },
    { v: 404, unit: "wk", main: "404", why: "404: the web's \"page not found\" error" },
    { v: 232792560, unit: "s", main: "232,792,560", why: "The smallest number divisible by every number from 1 to 20" },
];

// Small numbers everyone knows. Calibrated on "69 Venus years" (8/10).
export const NICE_NUMBERS = [
    { v: 69, why: "", base: 7.5 },
    { v: 42, why: "The Answer to the Ultimate Question of Life, the Universe, and Everything, in The Hitchhiker's Guide to the Galaxy", base: 6 },
    { v: 420, why: "", base: 6 },
];
