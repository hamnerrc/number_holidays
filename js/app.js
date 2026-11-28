import { computeEvents, ageYears } from "./engine.js";
import { relative, countdown } from "./format.js";
import { downloadIcs } from "./ics.js";

const DAY = 86400000;
const YEAR = 365.2425 * DAY;
const STORE = "nh-birth";
const $ = id => document.getElementById(id);

// ---------- birth moment: URL hash wins, then localStorage ----------
// Hash format: #1995-06-15 or #1995-06-15T14:30

function parseBirth(s) {
    const m = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}))?$/.exec(s || "");
    if (!m) return null;
    const ms = new Date(`${m[1]}T${m[2] || "12:00"}:00`).getTime();
    if (!Number.isFinite(ms) || ms > Date.now()) return null;
    return { date: m[1], time: m[2] || "", ms, timeKnown: Boolean(m[2]) };
}

function loadBirth() {
    return parseBirth(decodeURIComponent(location.hash.slice(1))) || parseBirth(localStorage.getItem(STORE));
}

function saveBirth(b) {
    const s = b.time ? `${b.date}T${b.time}` : b.date;
    localStorage.setItem(STORE, s);
    history.replaceState(null, "", `#${s}`);
}

// ---------- rendering ----------

const fmtDate = t => new Date(t).toLocaleDateString(undefined,
    { weekday: "short", month: "short", day: "numeric", year: "numeric" });
const fmtTime = t => new Date(t).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
}

// Scale long numbers (binary strings) so they fit on one line or two.
function fitMain(node, text, mono, maxRem) {
    const len = Math.max(text.length, 4);
    const perChar = mono ? 0.68 : 0.62;
    node.style.fontSize = `max(0.95rem, min(${maxRem}rem, ${(84 / (len * perChar)).toFixed(2)}vw, ${(820 / (len * perChar)).toFixed(0)}px))`;
}

function numberBlock(e, size) {
    const wrap = el("div", `num num-${size}`);
    if (e.pre) wrap.append(el("div", "num-pre", e.pre));
    const main = el("div", "num-main" + (e.mono ? " mono" : ""), e.main);
    if (size === "hero") fitMain(main, e.main, e.mono, 6);
    else if (e.main.length > 18) fitMain(main, e.main, e.mono, 1.6);
    wrap.append(main);
    const post = el("div", "num-post");
    if (e.note) post.append(el("span", "badge", e.note));
    post.append(document.createTextNode(e.post));
    wrap.append(post);
    return wrap;
}

function whenText(e) {
    return e.allDay ? `${fmtDate(e.t)} · all day` : `${fmtDate(e.t)} · ${fmtTime(e.t)}`;
}

function renderHero(e, birth) {
    const hero = $("hero");
    hero.replaceChildren();
    if (!e) {
        hero.append(el("div", "hero-label", "Nothing in the next 100 years. Impressive."));
        return;
    }
    const label = el("div", "hero-label");
    label.append(el("span", null, "Next up"), el("span", "countdown", ""));
    hero.append(label, numberBlock(e, "hero"));
    if (e.mono && e.say) hero.append(el("div", "hero-say", `Say it: “${e.say}”`));

    const meta = el("div", "hero-meta",
        `${whenText(e)} · age ${ageYears(birth.ms, e.t).toFixed(2)}`);
    hero.append(meta);
    hero.append(el("p", "hero-why", e.why));
    if (e.also.length) hero.append(el("p", "hero-also", `Also: ${e.also.join(" · ")}`));
    if (!birth.timeKnown && !e.allDay) {
        hero.append(el("p", "hero-warn", "Your birth time isn't set, so this could be off by up to 12 hours. Add it for the exact moment."));
    }
    const actions = el("div", "actions");
    const cal = el("button", "btn btn-ghost", "Add to calendar");
    cal.type = "button";
    cal.addEventListener("click", () => downloadIcs(e));
    actions.append(cal);
    hero.append(actions);
}

function renderList(listId, events, now, birth, opts = {}) {
    const list = $(listId);
    list.replaceChildren();
    let lastGroup = null;
    for (const e of events) {
        if (opts.groupByYear) {
            const y = new Date(e.t).getFullYear();
            if (y !== lastGroup) {
                list.append(el("li", "group", String(y)));
                lastGroup = y;
            }
        }
        const li = el("li", "event" + (e.t < now && !isToday(e, now) ? " past" : ""));
        const when = el("div", "event-when");
        when.append(el("div", "event-date", fmtDate(e.t)));
        when.append(el("div", "event-time", e.allDay ? "all day" : fmtTime(e.t)));
        const body = el("div", "event-body");
        body.append(numberBlock(e, "row"));
        body.append(el("div", "event-why", e.why));
        const side = el("div", "event-side");
        side.append(el("div", "event-rel", isToday(e, now) ? "today" : relative(e.t - now)));
        side.append(el("div", "event-age", `age ${ageYears(birth.ms, e.t).toFixed(2)}`));
        const cal = el("button", "icon-btn", "＋ cal");
        cal.type = "button";
        cal.title = "Add to calendar";
        cal.addEventListener("click", () => downloadIcs(e));
        side.append(cal);
        li.append(when, body, side);
        list.append(li);
    }
}

function isToday(e, now) {
    const a = new Date(e.t), b = new Date(now);
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

// ---------- main ----------

let state = null;
let timer = null;

function render(birth) {
    const now = Date.now();
    const life = computeEvents(birth.ms, birth.ms, birth.ms + 100 * YEAR);

    const upcoming = life.filter(e => e.t > now && !isToday(e, now));
    const today = life.filter(e => isToday(e, now));
    const recent = life.filter(e => !isToday(e, now) && e.t <= now && e.t > now - 2 * YEAR).slice(-6).reverse();
    const nextTimed = life.find(e => e.t > now);
    const highlights = [...life].sort((a, b) => b.score - a.score || a.t - b.t).slice(0, 12).sort((a, b) => a.t - b.t);

    state = { birth, next: nextTimed, renderedAt: now };
    renderHero(nextTimed, birth);
    $("today-block").hidden = today.length === 0;
    renderList("today-list", today, now, birth);
    renderList("upcoming-list", upcoming.filter(e => e !== nextTimed).slice(0, 40), now, birth, { groupByYear: true });
    renderList("highlight-list", highlights, now, birth);
    $("recent-block").hidden = recent.length === 0;
    renderList("recent-list", recent, now, birth);

    const chip = $("birth-chip");
    chip.hidden = false;
    chip.textContent = `Born ${new Date(birth.ms).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}${birth.timeKnown ? ", " + fmtTime(birth.ms) : ""} · edit`;

    tick();
    clearInterval(timer);
    timer = setInterval(tick, 1000);
}

function tick() {
    if (!state?.next) return;
    const now = Date.now();
    const target = state.next.t;
    const cd = document.querySelector("#hero .countdown");
    if (cd) cd.textContent = target > now ? countdown(target - now) : "happening now";
    // Roll over once the hero event is a minute in the past, or at midnight.
    if (now - target > 60000 || new Date(now).getDate() !== new Date(state.renderedAt).getDate()) render(state.birth);
}

function showSetup(prefill) {
    $("app").hidden = true;
    $("birth-chip").hidden = true;
    $("setup").hidden = false;
    if (prefill) {
        $("birth-date").value = prefill.date;
        $("birth-time").value = prefill.time;
    }
    $("birth-date").max = new Date().toISOString().slice(0, 10);
    $("birth-date").focus();
}

function showApp(birth) {
    $("setup").hidden = true;
    $("app").hidden = false;
    render(birth);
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
$("birth-chip").addEventListener("click", () => showSetup(state?.birth));
window.addEventListener("hashchange", () => {
    const b = loadBirth();
    if (b) showApp(b);
});

const initial = loadBirth();
if (initial) showApp(initial);
else showSetup();
