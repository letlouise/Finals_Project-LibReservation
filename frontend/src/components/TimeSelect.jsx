import { useId } from "react";
import { fmtTime, timeSlots, toMinutes } from "../utils/time";

/**
 * Time dropdown limited to library hours.
 * mode="start": every slot except closing time.
 * mode="end":   every slot after opening; options at or before `after`
 *               (and longer than `maxMinutes`) are disabled.
 */
export default function TimeSelect({ label, value, onChange, rules, mode, after, maxMinutes, error, id, className = "" }) {
  const autoId = useId();
  const selectId = id || autoId;
  const all = timeSlots(rules.open_time, rules.close_time, rules.slot_minutes);
  const options = mode === "start" ? all.slice(0, -1) : all.slice(1);
  const afterMin = after ? toMinutes(after) : null;

  return (
    <div className={className}>
      <label htmlFor={selectId} className="label">{label}</label>
      <select
        id={selectId}
        className="input"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? "true" : undefined}
        aria-describedby={error ? `${selectId}-err` : undefined}
      >
        {options.map((t) => {
          const m = toMinutes(t);
          const disabled = mode === "end" && afterMin !== null &&
            (m <= afterMin || (maxMinutes && m - afterMin > maxMinutes));
          return (
            <option key={t} value={t} disabled={disabled}>
              {fmtTime(t)}
            </option>
          );
        })}
      </select>
      {error && <p id={`${selectId}-err`} className="field-error">{error}</p>}
    </div>
  );
}

/** Keep an end time valid when the start changes. */
export function fixEnd(start, end, rules) {
  const s = toMinutes(start);
  const e = toMinutes(end);
  const max = rules.max_booking_hours * 60;
  const close = toMinutes(rules.close_time);
  if (e > s && e - s <= max) return end;
  const next = Math.min(s + 120, s + max, close);
  const h = String(Math.floor(next / 60)).padStart(2, "0");
  const m = String(next % 60).padStart(2, "0");
  return `${h}:${m}`;
}
