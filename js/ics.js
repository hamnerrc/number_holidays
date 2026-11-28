// Minimal iCalendar export for a single event.

const pad = n => String(n).padStart(2, "0");
const utcStamp = ms => {
    const d = new Date(ms);
    return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
};
const localDate = ms => {
    const d = new Date(ms);
    return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
};
const esc = s => s.replace(/\\/g, "\\\\").replace(/[,;]/g, m => "\\" + m).replace(/\n/g, "\\n");

export function eventToIcs(e) {
    const lines = [
        "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Number Holidays//EN", "BEGIN:VEVENT",
        `UID:${e.t}-${e.unitId}-${e.pattern}@number-holidays`,
        `DTSTAMP:${utcStamp(Date.now())}`,
    ];
    if (e.allDay) {
        lines.push(`DTSTART;VALUE=DATE:${localDate(e.t)}`, `DTEND;VALUE=DATE:${localDate(e.t + 86400000 * 1.5)}`);
    } else {
        lines.push(`DTSTART:${utcStamp(e.t)}`, `DTEND:${utcStamp(e.t + 15 * 60000)}`);
    }
    lines.push(`SUMMARY:${esc(e.headline)}`, `DESCRIPTION:${esc(e.why)}`, "END:VEVENT", "END:VCALENDAR");
    return lines.join("\r\n");
}

export function downloadIcs(e) {
    const blob = new Blob([eventToIcs(e)], { type: "text/calendar" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "number-holiday.ics";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
