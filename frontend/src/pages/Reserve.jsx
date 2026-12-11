import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import api from "../api/client";
import { errorMessage, fieldErrors } from "../api/errors";
import TimeSelect, { fixEnd } from "../components/TimeSelect";
import { Alert, Card } from "../components/ui";
import { useToast } from "../context/ToastContext";
import useRules from "../hooks/useRules";
import { addDays, defaultWindow, fmtDate, fmtRange, todayISO, toMinutes } from "../utils/time";

export default function Reserve() {
  const { spaceId } = useParams();
  const [params] = useSearchParams();
  const rules = useRules();
  const navigate = useNavigate();
  const toast = useToast();

  const fallback = defaultWindow(rules);
  const [form, setForm] = useState({
    date: params.get("date") || fallback.date,
    start: params.get("start") || fallback.start,
    end: params.get("end") || fallback.end,
    purpose: "",
  });
  const [space, setSpace] = useState(null);
  const [taken, setTaken] = useState([]);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get(`/spaces/${spaceId}/`)
      .then((r) => setSpace(r.data))
      .catch((err) => setLoadError(err.response?.status === 404 ? "That space doesn't exist." : errorMessage(err)));
  }, [spaceId]);

  // That day's taken slots for this space, so the student can see conflicts before submitting.
  useEffect(() => {
    if (!form.date) return;
    let alive = true;
    api.get("/spaces/availability/", { params: { date: form.date } })
      .then((r) => alive && setTaken(r.data.spaces.find((s) => String(s.id) === String(spaceId))?.taken_slots || []))
      .catch(() => alive && setTaken([]));
    return () => { alive = false; };
  }, [form.date, spaceId]);

  const back = `/spaces?${new URLSearchParams({ date: form.date, start: form.start, end: form.end })}`;

  const setStart = (start) => setForm((f) => ({ ...f, start, end: fixEnd(start, f.end, rules) }));

  const clash = taken.find((t) => toMinutes(t.start) < toMinutes(form.end) && toMinutes(t.end) > toMinutes(form.start));
  const endInvalid = toMinutes(form.end) <= toMinutes(form.start);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setErrors({});
    if (endInvalid) {
      setErrors({ end_time: "End time must be after the start time." });
      return;
    }
    setBusy(true);
    try {
      const { data } = await api.post("/reservations/", {
        space: Number(spaceId),
        date: form.date,
        start_time: form.start,
        end_time: form.end,
        purpose: form.purpose.trim(),
      });
      toast(`Reserved ${data.space.name} for ${fmtDate(data.date, { year: false })}, ${fmtRange(data.start_time, data.end_time)}.`);
      navigate(`/my-reservations?new=${data.id}`);
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors(fe);
      setError(Object.keys(fe).length ? "" : errorMessage(err));
      setBusy(false);
    }
  };

  if (loadError) {
    return (
      <Card title="Reserve a space" titleId="reserve-title">
        <Alert>{loadError}</Alert>
        <p className="mt-4"><Link to="/spaces" className="link">Back to Check Availability</Link></p>
      </Card>
    );
  }

  if (!space) {
    return (
      <section className="card" aria-busy="true">
        <div className="skeleton mb-3 h-6 w-56" />
        <div className="skeleton mb-6 h-3.5 w-72" />
        {[0, 1, 2].map((i) => <div key={i} className="skeleton mb-4 h-9 w-full max-w-xs" />)}
        <span className="sr-only">Loading space…</span>
      </section>
    );
  }

  const closed = space.status !== "Available";

  return (
    <Card title={`Reserve ${space.name}`} titleId="reserve-title"
      subtitle={`${space.type} - ${space.location} (capacity ${space.capacity})`}>
      {closed && <Alert className="mb-4">{space.name} is currently unavailable for booking. <Link to="/spaces" className="link">Choose another space</Link>.</Alert>}

      <form onSubmit={submit} noValidate className="max-w-xs space-y-4">
        <Alert>{error}</Alert>
        <div>
          <label htmlFor="r-date" className="label">Date</label>
          <input id="r-date" type="date" className="input" required value={form.date}
            min={todayISO()} max={addDays(todayISO(), rules.max_days_ahead)}
            aria-invalid={errors.date ? "true" : undefined}
            onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} />
          {errors.date && <p className="field-error">{errors.date}</p>}
        </div>
        <TimeSelect label="Start" mode="start" rules={rules} value={form.start} onChange={setStart} error={errors.start_time} />
        <TimeSelect label="End" mode="end" rules={rules} value={form.end} after={form.start}
          maxMinutes={rules.max_booking_hours * 60} error={errors.end_time}
          onChange={(end) => setForm((f) => ({ ...f, end }))} />
        <p className="hint -mt-2">End times at or before the start, or longer than {rules.max_booking_hours} hours, can't be picked.</p>

        <div>
          <label htmlFor="r-purpose" className="label">Purpose <span className="font-normal text-muted">(optional)</span></label>
          <textarea id="r-purpose" rows={2} maxLength={255} className="input" value={form.purpose}
            placeholder="e.g. Group study for finals"
            onChange={(e) => setForm((f) => ({ ...f, purpose: e.target.value }))} />
        </div>

        <div className="rounded border border-line bg-page/60 px-3 py-2 text-[13px]" aria-live="polite">
          {taken.length === 0 ? (
            <span className="text-ok">No other bookings for {space.name} on {fmtDate(form.date, { year: false })}.</span>
          ) : (
            <>
              <span className="text-muted">Already taken on {fmtDate(form.date, { year: false })}: </span>
              <span className="num">{taken.map((t) => fmtRange(t.start, t.end)).join(", ")}</span>
              {clash && <p className="mt-1 font-medium text-bad">Your time overlaps {fmtRange(clash.start, clash.end)}. Pick another time.</p>}
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
          <button type="submit" className="btn" disabled={busy || closed || endInvalid || Boolean(clash)}>
            {busy ? "Confirming…" : "Confirm Reservation"}
          </button>
          <Link to={back} className="link">Back</Link>
        </div>
      </form>
    </Card>
  );
}
