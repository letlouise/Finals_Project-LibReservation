/** Time/date helpers. Times are "HH:MM" strings, dates "YYYY-MM-DD" (local). */

export const toMinutes = (hhmm) => {
  const [h, m] = hhmm.slice(0, 5).split(":").map(Number);
  return h * 60 + m;
};

export const fromMinutes = (mins) =>
  `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;

export const hhmm = (t) => (t ? t.slice(0, 5) : "");

/** "13:30" -> "1:30 PM" */
export function fmtTime(t) {
  if (!t) return "";
  const mins = toMinutes(t);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const suffix = h >= 12 ? "PM" : "AM";
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${suffix}`;
}

export const fmtRange = (start, end) => `${fmtTime(start)} – ${fmtTime(end)}`;

/** Every slot from open to close inclusive, in `step` minutes. */
export function timeSlots(open, close, step) {
  const out = [];
  for (let m = toMinutes(open); m <= toMinutes(close); m += step) out.push(fromMinutes(m));
  return out;
}

export function todayISO() {
  const d = new Date();
  return toISO(d);
}

export function toISO(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function addDays(iso, n) {
  const [y, m, d] = iso.split("-").map(Number);
  return toISO(new Date(y, m - 1, d + n));
}

/** "2026-12-03" -> "Thu, Dec 3, 2026" */
export function fmtDate(iso, { weekday = true, year = true } = {}) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    weekday: weekday ? "short" : undefined,
    month: "short",
    day: "numeric",
    year: year ? "numeric" : undefined,
  });
}

/**
 * Default search window: the next free slot today (or 8 AM tomorrow when
 * the library is closing), lasting two hours or until closing.
 */
export function defaultWindow(rules) {
  const { open_time: open, close_time: close, slot_minutes: step } = rules;
  const now = new Date();
  let date = todayISO();
  let start = Math.ceil((now.getHours() * 60 + now.getMinutes() + 1) / step) * step;
  start = Math.max(start, toMinutes(open));
  if (start > toMinutes(close) - step) {
    date = addDays(date, 1);
    start = toMinutes(open);
  }
  const end = Math.min(start + 120, toMinutes(close));
  return { date, start: fromMinutes(start), end: fromMinutes(end) };
}
