// Formatting helpers shared by the engine and the UI.

const SUP = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "-": "⁻" };
export const sup = n => String(n).split("").map(c => SUP[c] ?? c).join("");

// Thousands separators on an integer (number or digit string).
export function groupDigits(n) {
    const s = typeof n === "string" ? n : BigInt(Math.round(n)).toString();
    return s.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

const SCALE = ["", "thousand", "million", "billion", "trillion", "quadrillion", "quintillion",
    "sextillion", "septillion", "octillion", "nonillion", "decillion"];

// d × 10^k as words: (1, 9) -> "1 billion", (5, 4) -> "50 thousand".
export function bigName(d, k) {
    if (k < 3) return String(d * 10 ** k);
    const idx = Math.floor(k / 3);
    if (idx >= SCALE.length) return `${d} × 10${sup(k)}`;
    return `${d * 10 ** (k % 3)} ${SCALE[idx]}`;
}

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
    "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
export function countWord(n) {
    if (n < 20) return WORDS[n];
    if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? "-" + WORDS[n % 10] : "");
    return String(n);
}

export function ordinal(n) {
    const s = groupDigits(n);
    const m100 = n % 100;
    if (m100 >= 11 && m100 <= 13) return s + "th";
    return s + ({ 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th");
}

// "in 3 days", "in 4 h 12 min", "2 days ago"
export function relative(ms) {
    const future = ms >= 0;
    const a = Math.abs(ms);
    const m = Math.round(a / 60000);
    let s;
    if (a < 60000) s = "under a minute";
    else if (m < 60) s = `${m} min`;
    else if (m < 60 * 24) {
        const h = Math.floor(m / 60), mm = m % 60;
        s = mm ? `${h} h ${mm} min` : `${h} h`;
    } else {
        const d = Math.round(a / 86400000);
        s = d === 1 ? "1 day" : `${d.toLocaleString()} days`;
    }
    return future ? `in ${s}` : `${s} ago`;
}

// Live countdown: "3d 04:12:55"
export function countdown(ms) {
    if (ms <= 0) return "now";
    const t = Math.floor(ms / 1000);
    const d = Math.floor(t / 86400);
    const h = Math.floor((t % 86400) / 3600);
    const m = Math.floor((t % 3600) / 60);
    const s = t % 60;
    const pad = x => String(x).padStart(2, "0");
    return (d ? `${d}d ` : "") + `${pad(h)}:${pad(m)}:${pad(s)}`;
}
