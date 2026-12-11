import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import api from "../api/client";
import { errorMessage } from "../api/errors";
import TimeSelect, { fixEnd } from "../components/TimeSelect";
import { Alert, Card, EmptyRow, SkeletonRows, StateText } from "../components/ui";
import useRules from "../hooks/useRules";
import { addDays, defaultWindow, fmtDate, fmtRange, todayISO } from "../utils/time";

const COLS = 6;

/** Join back-to-back bookings (9–11 and 11–1 read as 9–1) so students see free gaps at a glance. */
function mergeSlots(slots) {
  const out = [];
  for (const s of slots) {
    const last = out[out.length - 1];
    if (last && last.end >= s.start) last.end = s.end > last.end ? s.end : last.end;
    else out.push({ ...s });
  }
  return out;
}

function readParams(params, rules) {
  const fallback = defaultWindow(rules);
  return {
    date: params.get("date") || fallback.date,
    start: params.get("start") || fallback.start,
    end: params.get("end") || fallback.end,
    type: params.get("type") || "",
    min_capacity: params.get("min_capacity") || "",
  };
}

export default function Spaces() {
  const rules = useRules();
  const [params, setParams] = useSearchParams();
  const query = readParams(params, rules);
  const [form, setForm] = useState(query);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const queryKey = params.toString();

  // Fetch whenever the URL query changes (Check button, back/forward).
  useEffect(() => {
    const q = readParams(params, rules);
    setForm(q);
    let alive = true;
    setLoading(true);
    setError("");
    const clean = Object.fromEntries(Object.entries(q).filter(([, v]) => v !== ""));
    api.get("/spaces/availability/", { params: clean })
      .then((r) => alive && setData(r.data))
      .catch((err) => alive && (setError(errorMessage(err)), setData(null)))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryKey]);

  const submit = (e) => {
    e.preventDefault();
    const next = Object.fromEntries(Object.entries(form).filter(([, v]) => v !== ""));
    setParams(next);
  };

  const set = (key) => (value) =>
    setForm((f) => {
      const n = { ...f, [key]: value };
      if (key === "start") n.end = fixEnd(value, f.end, rules);
      return n;
    });

  const reserveLink = (space) =>
    `/reserve/${space.id}?${new URLSearchParams({ date: query.date, start: query.start, end: query.end })}`;

  const windowProblem = data?.window_errors?.[0];
  const counts = data?.counts;

  return (
    <Card title="Check Availability" titleId="spaces-title"
      subtitle={`Library hours ${fmtRange(rules.open_time, rules.close_time)} · up to ${rules.max_booking_hours} hours per booking, ${rules.max_days_ahead} days ahead.`}>
      <form onSubmit={submit} className="grid grid-cols-2 items-end gap-3 sm:grid-cols-3 md:grid-cols-[1.35fr_1fr_1fr_1.05fr_0.95fr_auto]" aria-label="Availability filters">
        <div className="col-span-2 sm:col-span-1">
          <label htmlFor="f-date" className="label">Date</label>
          <input id="f-date" type="date" className="input" required value={form.date}
            min={todayISO()} max={addDays(todayISO(), rules.max_days_ahead)}
            onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} />
        </div>
        <TimeSelect label="From" mode="start" rules={rules} value={form.start} onChange={set("start")} />
        <TimeSelect label="To" mode="end" rules={rules} value={form.end} onChange={set("end")} after={form.start}
          maxMinutes={rules.max_booking_hours * 60} />
        <div>
          <label htmlFor="f-type" className="label">Type</label>
          <select id="f-type" className="input" value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}>
            <option value="">All types</option>
            <option value="Seat">Seat</option>
            <option value="Study Room">Study Room</option>
          </select>
        </div>
        <div>
          <label htmlFor="f-cap" className="label">Min. capacity</label>
          <select id="f-cap" className="input" value={form.min_capacity} onChange={(e) => setForm((f) => ({ ...f, min_capacity: e.target.value }))}>
            <option value="">Any</option>
            {[2, 4, 6, 8].map((n) => <option key={n} value={n}>{n}+ people</option>)}
          </select>
        </div>
        <div className="col-span-2 sm:col-span-1">
          <button type="submit" className="btn w-full md:w-auto md:px-5" disabled={loading}>Check</button>
        </div>
      </form>

      <div className="mt-6 mb-2 flex flex-wrap items-baseline justify-between gap-2 text-[13px] text-muted" aria-live="polite">
        <span>
          Showing <strong className="font-semibold text-ink">{fmtDate(query.date)}</strong>, <span className="num">{fmtRange(query.start, query.end)}</span>
        </span>
        {counts && !loading && (
          <span className="num">
            <span className="text-ok">{counts.Available} available</span> · <span className="text-bad">{counts.Booked} booked</span> · <span>{counts.Unavailable} unavailable</span>
          </span>
        )}
      </div>

      {windowProblem && !loading && (
        <Alert tone="warn" className="mb-3">This time can't be booked: {windowProblem} Pick another date or time.</Alert>
      )}
      <Alert className="mb-3">{error}</Alert>

      <div className="table-wrap">
        <table className="table sm:min-w-[640px]" aria-labelledby="spaces-title" aria-busy={loading}>
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col" className="hidden sm:table-cell">Type</th>
              <th scope="col" className="hidden sm:table-cell">Location</th>
              <th scope="col" className="text-right"><abbr title="Capacity" className="no-underline sm:hidden">Cap.</abbr><span className="hidden sm:inline">Capacity</span></th>
              <th scope="col">Status</th>
              <th scope="col"><span className="sr-only">Action</span></th>
            </tr>
          </thead>
          <tbody>
            {loading ? <SkeletonRows cols={COLS} rows={6} /> :
              !data?.spaces?.length ? (
                <EmptyRow cols={COLS}>
                  No spaces match these filters.{" "}
                  {(query.type || query.min_capacity) && (
                    <button type="button" className="link" onClick={() => setParams({ date: query.date, start: query.start, end: query.end })}>
                      Clear type and capacity
                    </button>
                  )}
                </EmptyRow>
              ) : data.spaces.map((s) => (
                <tr key={s.id}>
                  <td>
                    <div className="font-medium sm:whitespace-nowrap">{s.name}</div>
                    <div className="text-[12px] text-muted sm:hidden">{s.type} · {s.location}</div>
                  </td>
                  <td className="hidden whitespace-nowrap sm:table-cell">{s.type}</td>
                  <td className="hidden text-muted sm:table-cell">{s.location}</td>
                  <td className="num text-right">{s.capacity}</td>
                  <td>
                    <StateText state={s.state} />
                    {s.state !== "Unavailable" && s.taken_slots.length > 0 && (
                      <div className="mt-0.5 text-[12px] text-muted">
                        Taken: <span className="num">{mergeSlots(s.taken_slots).map((t) => fmtRange(t.start, t.end)).join(", ")}</span>
                      </div>
                    )}
                    {s.state === "Unavailable" && <div className="mt-0.5 text-[12px] text-muted">Closed by the library</div>}
                  </td>
                  <td className="text-right">
                    {s.state === "Available" && !windowProblem && (
                      <Link to={reserveLink(s)} className="btn btn-sm no-underline" aria-label={`Reserve ${s.name}`}>Reserve</Link>
                    )}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
