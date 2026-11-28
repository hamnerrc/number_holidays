// Full moons and equinox/solstice instants, from Jean Meeus, "Astronomical Algorithms"
// (2nd ed.): ch. 49 (phases of the Moon) and ch. 27 (equinoxes and solstices), with the
// Espenak–Meeus ΔT polynomials. Accurate to about a minute; times are shown to the minute.

const rad = d => (d * Math.PI) / 180;
const sin = d => Math.sin(rad(d));
const cos = d => Math.cos(rad(d));
const JD_UNIX = 2440587.5; // Julian Day of 1970-01-01T00:00Z

// ΔT = TT − UT in seconds (Espenak & Meeus, NASA eclipse site).
function deltaT(year) {
    let t;
    if (year < 1920) { t = year - 1900; return -2.79 + 1.494119 * t - 0.0598939 * t ** 2 + 0.0061966 * t ** 3 - 0.000197 * t ** 4; }
    if (year < 1941) { t = year - 1920; return 21.2 + 0.84493 * t - 0.0761 * t ** 2 + 0.0020936 * t ** 3; }
    if (year < 1961) { t = year - 1950; return 29.07 + 0.407 * t - t ** 2 / 233 + t ** 3 / 2547; }
    if (year < 1986) { t = year - 1975; return 45.45 + 1.067 * t - t ** 2 / 260 - t ** 3 / 718; }
    if (year < 2005) {
        t = year - 2000;
        return 63.86 + 0.3345 * t - 0.060374 * t ** 2 + 0.0017275 * t ** 3 + 0.000651814 * t ** 4 + 0.00002373599 * t ** 5;
    }
    if (year < 2050) { t = year - 2000; return 62.92 + 0.32217 * t + 0.005589 * t ** 2; }
    return -20 + 32 * ((year - 1820) / 100) ** 2 - 0.5628 * (2150 - year);
}

// JDE (TT) -> Unix ms (UT).
function jdeToMs(jde) {
    const year = 2000 + (jde - 2451545) / 365.25;
    return (jde - JD_UNIX) * 86400000 - deltaT(year) * 1000;
}

// Phase k of the Moon (Meeus ch. 49). k = 0 is the new moon of 2000-01-06; whole k are
// new moons, k + 0.5 full moons.
function moonPhase(k, full) {
    const T = k / 1236.85;
    let jde = 2451550.09766 + 29.530588861 * k + 0.00015437 * T ** 2 - 0.00000015 * T ** 3 + 0.00000000073 * T ** 4;
    const E = 1 - 0.002516 * T - 0.0000074 * T ** 2;
    const M = 2.5534 + 29.1053567 * k - 0.0000014 * T ** 2 - 0.00000011 * T ** 3;
    const Mp = 201.5643 + 385.81693528 * k + 0.0107582 * T ** 2 + 0.00001238 * T ** 3 - 0.000000058 * T ** 4;
    const F = 160.7108 + 390.67050284 * k - 0.0016118 * T ** 2 - 0.00000227 * T ** 3 + 0.000000011 * T ** 4;
    const Om = 124.7746 - 1.56375588 * k + 0.0020672 * T ** 2 + 0.00000215 * T ** 3;
    const [c1, c2, c3, c4, c5, c6, c7] = full
        ? [-0.40614, 0.17302, 0.01614, 0.01043, 0.00734, -0.00515, 0.00209]
        : [-0.40720, 0.17241, 0.01608, 0.01039, 0.00739, -0.00514, 0.00208];
    jde += c1 * sin(Mp) + c2 * E * sin(M) + c3 * sin(2 * Mp) + c4 * sin(2 * F)
        + c5 * E * sin(Mp - M) + c6 * E * sin(Mp + M) + c7 * E * E * sin(2 * M)
        - 0.00111 * sin(Mp - 2 * F) - 0.00057 * sin(Mp + 2 * F) + 0.00056 * E * sin(2 * Mp + M)
        - 0.00042 * sin(3 * Mp) + 0.00042 * E * sin(M + 2 * F) + 0.00038 * E * sin(M - 2 * F)
        - 0.00024 * E * sin(2 * Mp - M) - 0.00017 * sin(Om) - 0.00007 * sin(Mp + 2 * M)
        + 0.00004 * sin(2 * Mp - 2 * F) + 0.00004 * sin(3 * M) + 0.00003 * sin(Mp + M - 2 * F)
        + 0.00003 * sin(2 * Mp + 2 * F) - 0.00003 * sin(Mp + M + 2 * F) + 0.00003 * sin(Mp - M + 2 * F)
        - 0.00002 * sin(Mp - M - 2 * F) - 0.00002 * sin(3 * Mp + M) + 0.00002 * sin(4 * Mp);
    const A = [
        [0.000325, 299.77 + 0.107408 * k - 0.009173 * T ** 2], [0.000165, 251.88 + 0.016321 * k],
        [0.000164, 251.83 + 26.651886 * k], [0.000126, 349.42 + 36.412478 * k], [0.00011, 84.66 + 18.206239 * k],
        [0.000062, 141.74 + 53.303771 * k], [0.00006, 207.14 + 2.453732 * k], [0.000056, 154.84 + 7.30686 * k],
        [0.000047, 34.52 + 27.261239 * k], [0.000042, 207.19 + 0.121824 * k], [0.00004, 291.34 + 1.844379 * k],
        [0.000037, 161.72 + 24.198154 * k], [0.000035, 239.56 + 25.513099 * k], [0.000023, 331.55 + 3.592518 * k],
    ];
    for (const [c, a] of A) jde += c * sin(a);
    return jdeToMs(jde);
}
// Full moon number k (k = 0 is the first full moon after 2000-01-06's new moon).
export const fullMoon = kInt => moonPhase(kInt + 0.5, true);
export const newMoon = kInt => moonPhase(kInt, false);

export function newMoonsBetween(fromMs, toMs) {
    const k0 = Math.floor(((fromMs - Date.UTC(2000, 0, 6)) / 86400000) / 29.530588861) - 2;
    const out = [];
    for (let k = k0; ; k++) {
        const t = newMoon(k);
        if (t > toMs) break;
        if (t >= fromMs) out.push(t);
    }
    return out;
}

// Apparent longitude of the Sun in degrees (Meeus ch. 25, low precision: ~0.01°, ~15 min).
export function solarLongitude(ms) {
    const year = 1970 + ms / (365.2425 * 86400000);
    const jde = ms / 86400000 + JD_UNIX + deltaT(year) / 86400;
    const T = (jde - 2451545) / 36525;
    const L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T;
    const M = 357.52911 + 35999.05029 * T - 0.0001537 * T * T;
    const C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * sin(M) + (0.019993 - 0.000101 * T) * sin(2 * M) + 0.000289 * sin(3 * M);
    const om = 125.04 - 1934.136 * T;
    const lon = L0 + C - 0.00569 - 0.00478 * sin(om);
    return ((lon % 360) + 360) % 360;
}

// Full moons (Unix ms) between two instants.
export function fullMoonsBetween(fromMs, toMs) {
    const k0 = Math.floor(((fromMs - Date.UTC(2000, 0, 6)) / 86400000) / 29.530588861) - 2;
    const out = [];
    for (let k = k0; ; k++) {
        const t = fullMoon(k);
        if (t > toMs) break;
        if (t >= fromMs) out.push(t);
    }
    return out;
}

// Equinoxes and solstices of a year: [March equinox, June solstice, September equinox, December solstice].
const PERIODIC = [
    [485, 324.96, 1934.136], [203, 337.23, 32964.467], [199, 342.08, 20.186], [182, 27.85, 445267.112],
    [156, 73.14, 45036.886], [136, 171.52, 22518.443], [77, 222.54, 65928.934], [74, 296.72, 3034.906],
    [70, 243.58, 9037.513], [58, 119.81, 33718.147], [52, 297.17, 150.678], [50, 21.02, 2281.226],
    [45, 247.54, 29929.562], [44, 325.15, 31555.956], [29, 60.93, 4443.417], [18, 155.12, 67555.328],
    [17, 288.79, 4562.452], [16, 198.04, 62894.029], [14, 199.76, 31436.921], [12, 95.39, 14577.848],
    [12, 287.11, 31931.756], [12, 320.81, 34777.259], [9, 227.73, 1222.114], [8, 15.45, 16859.074],
];
export function seasons(year) {
    const Y = (year - 2000) / 1000;
    const mean = [
        2451623.80984 + 365242.37404 * Y + 0.05169 * Y ** 2 - 0.00411 * Y ** 3 - 0.00057 * Y ** 4,
        2451716.56767 + 365241.62603 * Y + 0.00325 * Y ** 2 + 0.00888 * Y ** 3 - 0.0003 * Y ** 4,
        2451810.21715 + 365242.01767 * Y - 0.11575 * Y ** 2 + 0.00337 * Y ** 3 + 0.00078 * Y ** 4,
        2451900.05952 + 365242.74049 * Y - 0.06223 * Y ** 2 - 0.00823 * Y ** 3 + 0.00032 * Y ** 4,
    ];
    return mean.map(jde0 => {
        const T = (jde0 - 2451545) / 36525;
        const W = 35999.373 * T - 2.47;
        const dl = 1 + 0.0334 * cos(W) + 0.0007 * cos(2 * W);
        const S = PERIODIC.reduce((s, [a, b, c]) => s + a * cos(b + c * T), 0);
        return jdeToMs(jde0 + (0.00001 * S) / dl);
    });
}

// Eclipses (Meeus ch. 54). For each new moon (solar) or full moon (lunar) near a node:
// the instant of greatest eclipse and its kind, as seen from anywhere on Earth.
// Penumbral lunar eclipses are left out: they are hard to notice.
function eclipseAt(k, solar) {
    const T = k / 1236.85;
    const jde0 = 2451550.09766 + 29.530588861 * k + 0.00015437 * T ** 2 - 0.00000015 * T ** 3 + 0.00000000073 * T ** 4;
    const F = 160.7108 + 390.67050284 * k - 0.0016118 * T ** 2 - 0.00000227 * T ** 3 + 0.000000011 * T ** 4;
    if (Math.abs(sin(F)) > 0.36) return null;
    const M = 2.5534 + 29.1053567 * k - 0.0000014 * T ** 2 - 0.00000011 * T ** 3;
    const Mp = 201.5643 + 385.81693528 * k + 0.0107582 * T ** 2 + 0.00001238 * T ** 3 - 0.000000058 * T ** 4;
    const Om = 124.7746 - 1.56375588 * k + 0.0020672 * T ** 2 + 0.00000215 * T ** 3;
    const E = 1 - 0.002516 * T - 0.0000074 * T ** 2;
    const F1 = F - 0.02665 * sin(Om), A1 = 299.77 + 0.107408 * k - 0.009173 * T ** 2;
    const jde = jde0 + (solar ? -0.4075 * sin(Mp) + 0.1721 * E * sin(M) : -0.4065 * sin(Mp) + 0.1727 * E * sin(M))
        + 0.0161 * sin(2 * Mp) - 0.0097 * sin(2 * F1) + 0.0073 * E * sin(Mp - M) - 0.005 * E * sin(Mp + M)
        - 0.0023 * sin(Mp - 2 * F1) + 0.0021 * E * sin(2 * M) + 0.0012 * sin(Mp + 2 * F1) + 0.0006 * E * sin(2 * Mp + M)
        - 0.0004 * sin(3 * Mp) - 0.0003 * E * sin(M + 2 * F1) + 0.0003 * sin(A1) - 0.0002 * E * sin(M - 2 * F1)
        - 0.0002 * E * sin(2 * Mp - M) - 0.0002 * sin(Om);
    const P = 0.207 * E * sin(M) + 0.0024 * E * sin(2 * M) - 0.0392 * sin(Mp) + 0.0116 * sin(2 * Mp)
        - 0.0073 * E * sin(Mp + M) + 0.0067 * E * sin(Mp - M) + 0.0118 * sin(2 * F1);
    const Q = 5.2207 - 0.0048 * E * cos(M) + 0.002 * E * cos(2 * M) - 0.3299 * cos(Mp)
        - 0.006 * E * cos(Mp + M) + 0.0041 * E * cos(Mp - M);
    const W = Math.abs(cos(F1));
    const g = (P * cos(F1) + Q * sin(F1)) * (1 - 0.0048 * W), ag = Math.abs(g);
    const u = 0.0059 + 0.0046 * E * cos(M) - 0.0182 * cos(Mp) + 0.0004 * cos(2 * Mp) - 0.0005 * cos(M + Mp);
    const t = jdeToMs(jde);
    if (solar) {
        if (ag > 1.5433 + u) return null;
        if (ag > 0.9972) return { t, kind: "partial solar" }; // (non-central total/annular ones are vanishingly rare)
        if (u < 0) return { t, kind: "total solar" };
        if (u > 0.0047) return { t, kind: "annular solar" };
        return { t, kind: u < 0.00464 * Math.sqrt(1 - g * g) ? "hybrid solar" : "annular solar" };
    }
    const umbral = (1.0128 - u - ag) / 0.545;
    if (umbral > 1) return { t, kind: "total lunar" };
    if (umbral > 0) return { t, kind: "partial lunar" };
    return null;
}
export function eclipsesBetween(fromMs, toMs) {
    const k0 = Math.floor(((fromMs - Date.UTC(2000, 0, 6)) / 86400000) / 29.530588861) - 2;
    const out = [];
    for (let k = k0; ; k++) {
        if (jdeToMs(2451550.09766 + 29.530588861 * k) > toMs + 2 * 86400000) break;
        for (const e of [eclipseAt(k, true), eclipseAt(k + 0.5, false)]) if (e && e.t >= fromMs && e.t <= toMs) out.push(e);
    }
    return out;
}

// Earth–Sun distance in AU from the main VSOP87 terms (Meeus, Appendix III), which
// include the Moon's pull on the Earth; the Moon moves perihelion by up to about a day.
const R0 = [[100013989, 0, 0], [1670700, 3.0984635, 6283.07585], [13956, 3.05525, 12566.1517], [3084, 5.1985, 77713.7715],
    [1628, 1.1739, 5753.3849], [1576, 2.8469, 7860.4194], [925, 5.453, 11506.77], [542, 4.564, 3930.21], [472, 3.661, 5884.927],
    [346, 0.964, 5507.553], [329, 5.9, 5223.694], [307, 0.299, 5573.143], [243, 4.273, 11790.629], [212, 5.847, 1577.344],
    [186, 5.022, 10977.079], [175, 3.012, 18849.228], [110, 5.055, 5486.778], [98, 0.89, 6069.78], [86, 5.69, 15720.84],
    [86, 1.27, 161000.69], [65, 0.27, 17260.15], [63, 0.92, 529.69], [57, 2.01, 83996.85], [56, 5.24, 71430.7],
    [49, 3.25, 2544.31], [47, 2.58, 775.52], [45, 5.54, 9437.76], [43, 6.01, 6275.96], [39, 5.36, 4694], [38, 2.39, 8827.39],
    [37, 0.83, 19651.05], [37, 4.9, 12139.55], [36, 1.67, 12036.46], [35, 1.84, 2942.46], [33, 0.24, 7084.9],
    [32, 0.18, 5088.63], [32, 1.78, 398.15], [28, 1.21, 6286.6], [28, 1.9, 6279.55], [26, 4.59, 10447.39]];
const R1 = [[103019, 1.10749, 6283.07585], [1721, 1.0644, 12566.1517], [702, 3.142, 0], [32, 1.02, 18849.23],
    [31, 2.84, 5507.55], [25, 1.32, 5223.69], [18, 1.42, 1577.34], [10, 5.91, 10977.08], [9, 1.42, 6275.96], [9, 0.27, 5486.78]];
const R2 = [[4359, 5.7846, 6283.0758], [124, 5.579, 12566.152], [12, 3.14, 0], [9, 3.63, 77713.77], [6, 1.87, 5573.14], [3, 5.47, 18849.23]];
const R3 = [[145, 4.273, 6283.076], [7, 3.92, 12566.15]];
const R4 = [[4, 2.56, 6283.08]];
export function earthSunDistance(ms) {
    const year = 1970 + ms / (365.2425 * 86400000);
    const tau = (ms / 86400000 + JD_UNIX + deltaT(year) / 86400 - 2451545) / 365250;
    const sum = terms => terms.reduce((a, [A, B, C]) => a + A * Math.cos(B + C * tau), 0);
    return (sum(R0) + tau * sum(R1) + tau ** 2 * sum(R2) + tau ** 3 * sum(R3) + tau ** 4 * sum(R4)) / 1e8;
}
// Perihelion (early January) and aphelion (early July) of a year, to within minutes.
export function apsides(year) {
    const H = 3600000;
    const find = (from, to, sign) => {
        let best = from, bv = Infinity;
        for (let t = from; t <= to; t += H) { const v = sign * earthSunDistance(t); if (v < bv) { bv = v; best = t; } }
        for (let step = H / 2; step > 1000; step /= 2) {
            for (const t of [best - step, best + step]) { const v = sign * earthSunDistance(t); if (v < bv) { bv = v; best = t; } }
        }
        return best;
    };
    return [
        { t: find(Date.UTC(year, 0, 1) - 3 * 86400000, Date.UTC(year, 0, 9), 1), kind: "perihelion" },
        { t: find(Date.UTC(year, 5, 30), Date.UTC(year, 6, 10), -1), kind: "aphelion" },
    ];
}
