import { computeEvents, ageYears } from "./engine.js";
import { countdown, groupDigits } from "./format.js";
import { downloadIcs } from "./ics.js";

const DAY = 86400000;
const YEAR = 365.2425 * DAY;
const STORE = "nh-birth";
const MIN_AGENDA = 8;       // extend the window until at least this many are listed
const STEP_DAYS = 60;       // "Show more" adds this many days
const $ = id => document.getElementById(id);

// ---------- birth moment: URL hash wins, then localStorage ----------
// #1995-06-15 or #1995-06-15T14:30

function parseBirth(s) {
    const m = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}))?$/.exec(s || "");
    if (!m) return null;
    const ms = new Date(`${m[1]}T${m[2] || "12:00"}:00`).getTime();
    if (!Number.isFinite(ms) || ms > Date.now()) return null;
    return { date: m[1], time: m[2] || "", ms, timeKnown: Boolean(m[2]) };
}
const loadBirth = () => parseBirth(decodeURIComponent(location.hash.slice(1))) || parseBirth(localStorage.getItem(STORE));
function saveBirth(b) {
    const s = b.time ? `${b.date}T${b.time}` : b.date;
    localStorage.setItem(STORE, s);
    history.replaceState(null, "", `#${s}`);
}

// ---------- small DOM helpers ----------

function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
}
const fmtTime = t => new Date(t).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
const fmtDate = t => new Date(t).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();

// "1 gigasecond old": the number, then the unit in italics.
function phrase(e, { compact = false } = {}) {
    const frag = document.createDocumentFragment();
    if (e.pre && e.pre !== "You are") frag.append(el("span", "pre", e.pre + " "));
    else if (!compact) frag.append(el("span", "pre", e.pre));
    frag.append(el("span", e.mono ? "mono" : "num", e.main));
    frag.append(" ");
    frag.append(el("span", "unit", e.post));
    return frag;
}

// ---------- stage ----------

let state = null;

function renderStage() {
    const { birth, featured, next } = state;
    const e = featured || next;
    const isNext = !featured;
    $("stage-label").textContent = isNext ? "Next" : "Featured";
    $("stage-back").hidden = isNext;

    const moment = $("moment");
    moment.replaceChildren();
    if (!e) {
        moment.textContent = "Nothing in the next two years.";
        return;
    }
    moment.append(phrase(e));
    if (e.mono) {
        const len = e.main.length;
        moment.style.fontSize = len > 12 ? `clamp(1.2rem, ${(150 / len).toFixed(2)}vw, 4rem)` : "";
    } else moment.style.fontSize = "";

    const visual = $("visual");
    visual.replaceChildren();
    visual.hidden = !e.sub;
    if (e.sub) {
        visual.append("= ", el("span", "bits", e.sub.main), el("span", "tag", e.sub.note));
    }

    $("when").textContent = `${fmtDate(e.t)}${e.allDay ? "" : " at " + fmtTime(e.t)} · age ${ageYears(birth.ms, e.t).toFixed(2)}`;
    $("why").textContent = e.why;
    $("also").textContent = e.also.length ? `Also: ${e.also.join(" · ")}` : "";
    $("warn").hidden = birth.timeKnown || e.allDay;
    $("odometer").hidden = !e.track;
    state.stageEvent = e;
    tick(true);
}

// The odometer: your age right now, in the unit of the featured moment.
function odometerText(e, now) {
    const age = now - state.birth.ms;
    const bits = e.sub?.track ? e.sub : e.mono && e.track ? e : null;
    if (bits && bits.track.unitMs >= 1) {
        const base = bits.note === "in hex" ? 16 : 2;
        const n = BigInt(Math.floor(age / bits.track.unitMs));
        return { value: n.toString(base).toUpperCase(), unit: `${bits.track.unit} (${bits.note.replace("in ", "")})` };
    }
    const { unitMs, unit } = e.track;
    const decimals = Math.max(0, Math.min(9, Math.ceil(Math.log10(unitMs / 40))));
    const v = age / unitMs;
    const [i, f] = v.toFixed(decimals).split(".");
    return { value: groupDigits(i) + (f ? "." + f : ""), unit };
}

let lastSecond = 0;
function tick(force = false) {
    if (!state?.stageEvent) return;
    const now = Date.now();
    const e = state.stageEvent;
    if (e.track) {
        const { value, unit } = odometerText(e, now);
        $("odo-value").textContent = value;
        $("odo-unit").textContent = unit;
    }
    const sec = Math.floor(now / 1000);
    if (force || sec !== lastSecond) {
        lastSecond = sec;
        const dt = e.t - now;
        $("stage-count").textContent = e.allDay
            ? (sameDay(e.t, now) ? "today" : dt > 0 ? `in ${countdown(dt)}` : "passed")
            : dt > 0 ? `in ${countdown(dt)}` : dt > -60000 ? "happening now" : "passed";
        // The "next" moment passed a minute ago (or the day rolled over): move on.
        if (!force && !state.featured && state.next && (now - state.next.t > 60000 || !sameDay(now, state.builtAt))) build(state.birth);
    }
}

let raf = 0, lastFrame = 0;
function loop(ts) {
    if (ts - lastFrame > 45) { lastFrame = ts; tick(); }
    raf = requestAnimationFrame(loop);
}

// ---------- agenda ----------

function dayLabel(t, now) {
    const days = Math.round((new Date(t).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / DAY);
    if (days === 0) return "Today";
    if (days === 1) return "Tomorrow";
    if (days === -1) return "Yesterday";
    if (days > 1 && days < 7) return new Date(t).toLocaleDateString(undefined, { weekday: "long" });
    return new Date(t).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
}

function renderDays(container, events, now) {
    container.replaceChildren();
    const days = new Map();
    for (const e of events) {
        const k = new Date(e.t).toDateString();
        if (!days.has(k)) days.set(k, []);
        days.get(k).push(e);
    }
    for (const list of days.values()) {
        const t = list[0].t;
        const day = el("div", "day");
        const head = el("div", "day-head");
        head.append(el("div", "day-name", dayLabel(t, now)),
            el("div", "day-date", new Date(t).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })));
        const items = el("ul", "items");
        for (const e of list) {
            const li = el("li");
            const btn = el("button", "item" + (e.t < now && !e.allDay ? " gone" : "") + (state.stageEvent === e ? " on" : ""));
            btn.type = "button";
            const name = el("span", "item-name");
            name.append(phrase(e, { compact: true }));
            const note = e.sub?.note || e.note;
            if (note) name.append(el("span", "tag", note.replace("in ", "")));
            btn.append(el("span", "item-time", e.allDay ? "all day" : fmtTime(e.t)), name);
            btn.addEventListener("click", () => feature(e));
            li.append(btn);
            items.append(li);
        }
        day.append(head, items);
        container.append(day);
    }
}

function renderAgenda() {
    const now = Date.now();
    renderDays($("agenda"), state.upcoming, now);
    renderDays($("passed"), state.passed, now);
    $("passed-block").hidden = state.passed.length === 0;
}

function feature(e) {
    state.featured = e === state.next ? null : e;
    renderStage();
    renderAgenda();
    $("stage").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}

// ---------- build ----------

function build(birth) {
    const now = Date.now();
    let horizon = now + STEP_DAYS * DAY;
    let upcoming = computeEvents(birth.ms, now, horizon);
    while (upcoming.length < MIN_AGENDA && horizon < now + 2 * YEAR) {
        horizon += STEP_DAYS * DAY;
        upcoming = computeEvents(birth.ms, now, horizon);
    }
    const passed = computeEvents(birth.ms, now - 14 * DAY, now).filter(e => e.t <= now).slice(-6);
    state = {
        birth, horizon, builtAt: now, featured: null,
        upcoming: upcoming.filter(e => e.t > now || (e.allDay && sameDay(e.t, now))),
        passed: passed.filter(e => !(e.allDay && sameDay(e.t, now))).reverse(),
    };
    state.next = state.upcoming.find(e => e.t > now) || null;

    const b = $("born");
    b.hidden = false;
    b.textContent = `born ${new Date(birth.ms).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}${birth.timeKnown ? ", " + fmtTime(birth.ms) : ""}`;
    renderStage();
    renderAgenda();
}

function showMore() {
    const from = state.horizon;
    state.horizon += STEP_DAYS * DAY;
    const seen = new Set(state.upcoming.map(e => `${e.t}|${e.headline}`));
    state.upcoming.push(...computeEvents(state.birth.ms, from, state.horizon).filter(e => !seen.has(`${e.t}|${e.headline}`)));
    renderAgenda();
}

// ---------- setup ----------

const DEMOS = ["1 gibisecond old", "68 hectodays old", "your 1,000th Friday", "9⁹ seconds old",
    "3↑↑3 microseconds old", "C0FFEE minutes old, in hex", "1 millicentury old", "on your 100th Mercury birthday",
    "as old as Mozart ever got", "1 gigasecond old"];
let demoTimer = 0;
function runDemo() {
    let i = 0;
    const node = $("setup-demo");
    clearInterval(demoTimer);
    demoTimer = setInterval(() => {
        node.style.opacity = 0;
        setTimeout(() => { i = (i + 1) % DEMOS.length; node.textContent = DEMOS[i]; node.style.opacity = 1; }, 400);
    }, 2400);
}

function showSetup(prefill) {
    cancelAnimationFrame(raf);
    $("app").hidden = true;
    $("born").hidden = true;
    $("setup").hidden = false;
    if (prefill) {
        $("birth-date").value = prefill.date;
        $("birth-time").value = prefill.time;
    }
    $("birth-date").max = new Date().toISOString().slice(0, 10);
    runDemo();
}

function showApp(birth) {
    clearInterval(demoTimer);
    $("setup").hidden = true;
    $("app").hidden = false;
    build(birth);
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);
}

$("birth-form").addEventListener("submit", ev => {
    ev.preventDefault();
    const date = $("birth-date").value;
    const time = $("birth-time").value;
    const birth = parseBirth(time ? `${date}T${time}` : date);
    if (!birth) {
        $("birth-date").setCustomValidity("Pick a date in the past.");
        $("birth-date").reportValidity();
        return;
    }
    saveBirth(birth);
    showApp(birth);
});
$("birth-date").addEventListener("input", () => $("birth-date").setCustomValidity(""));
$("born").addEventListener("click", () => showSetup(state?.birth));
$("stage-back").addEventListener("click", () => feature(state.next));
$("cal").addEventListener("click", () => state?.stageEvent && downloadIcs(state.stageEvent));
$("more").addEventListener("click", showMore);
window.addEventListener("hashchange", () => { const b = loadBirth(); if (b) showApp(b); });

const initial = loadBirth();
if (initial) showApp(initial);
else showSetup();
