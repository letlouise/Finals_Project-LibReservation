import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import api from "../api/client";
import { errorMessage } from "../api/errors";
import { Alert, Card, ConfirmDialog, EmptyRow, SkeletonRows, StatusBadge, TimeRange } from "../components/ui";
import { useToast } from "../context/ToastContext";
import useRules from "../hooks/useRules";
import { fmtDate, fmtRange } from "../utils/time";

const COLS = 6;

function CancelAction({ r, onCancel }) {
  if (r.can_cancel) {
    return (
      <button type="button" className="btn-danger" onClick={() => onCancel(r)}
        aria-label={`Cancel ${r.space.name} on ${fmtDate(r.date)}`}>
        Cancel
      </button>
    );
  }
  return r.display_status === "Confirmed" ? <span className="text-[12px] text-muted">In progress</span> : null;
}

function ReservationTable({ rows, loading, highlightId, rowRef, onCancel, empty, caption }) {
  return (
    <div className="table-wrap">
      <table className="table sm:min-w-[640px]">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Space</th>
            <th scope="col" className="hidden sm:table-cell">Location</th>
            <th scope="col">Date<span className="sm:hidden"> &amp; time</span></th>
            <th scope="col" className="hidden sm:table-cell">Time</th>
            <th scope="col">Status</th>
            <th scope="col" className="hidden sm:table-cell"><span className="sr-only">Cancel</span></th>
          </tr>
        </thead>
        <tbody>
          {loading ? <SkeletonRows cols={COLS} rows={3} /> :
            rows.length === 0 ? <EmptyRow cols={COLS}>{empty}</EmptyRow> :
              rows.map((r) => {
                const isNew = String(r.id) === highlightId;
                return (
                  <tr key={r.id} ref={isNew ? rowRef : undefined} className={isNew ? "bg-ok-soft!" : undefined}
                    aria-current={isNew ? "true" : undefined}>
                    <td>
                      <div className="font-medium sm:whitespace-nowrap">
                        {r.space.name}
                        {isNew && <span className="ml-2 text-[12px] font-semibold text-ok">New</span>}
                      </div>
                      <div className="text-[12px] text-muted sm:hidden">{r.space.location}</div>
                      {r.purpose && <div className="text-[12px] text-muted">{r.purpose}</div>}
                    </td>
                    <td className="hidden text-muted sm:table-cell">{r.space.location}</td>
                    <td className="num">
                      <span className="whitespace-nowrap sm:hidden">{fmtDate(r.date, { year: false })}</span>
                      <span className="hidden whitespace-nowrap sm:inline">{fmtDate(r.date)}</span>
                      <div className="text-[12px] text-muted sm:hidden"><TimeRange start={r.start_time} end={r.end_time} /></div>
                    </td>
                    <td className="hidden sm:table-cell"><TimeRange start={r.start_time} end={r.end_time} /></td>
                    <td>
                      <StatusBadge status={r.display_status} />
                      {/* On phones the action sits under the status so it never scrolls out of view. */}
                      <div className="mt-2 sm:hidden"><CancelAction r={r} onCancel={onCancel} /></div>
                    </td>
                    <td className="hidden text-right sm:table-cell"><CancelAction r={r} onCancel={onCancel} /></td>
                  </tr>
                );
              })}
        </tbody>
      </table>
    </div>
  );
}

export default function MyReservations() {
  const rules = useRules();
  const toast = useToast();
  const [params] = useSearchParams();
  const highlightId = params.get("new");
  const [upcoming, setUpcoming] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [target, setTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState("");
  const rowRef = useRef(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const [u, h] = await Promise.all([
        api.get("/reservations/", { params: { scope: "upcoming" } }),
        api.get("/reservations/", { params: { scope: "history" } }),
      ]);
      setUpcoming(u.data);
      setHistory(h.data);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!loading && rowRef.current) rowRef.current.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [loading]);

  const confirmCancel = async () => {
    setCancelling(true);
    setCancelError("");
    try {
      await api.post(`/reservations/${target.id}/cancel/`);
      toast(`Cancelled ${target.space.name}, ${fmtDate(target.date, { year: false })}.`);
      setTarget(null);
      await load();
    } catch (err) {
      setCancelError(errorMessage(err));
    } finally {
      setCancelling(false);
    }
  };

  const atLimit = upcoming.length >= rules.max_upcoming_per_student;

  return (
    <Card title="My Reservations" titleId="mine-title"
      actions={<Link to="/spaces" className="btn btn-sm no-underline">Reserve a space</Link>}>
      {highlightId && <Alert tone="ok" className="-mt-2 mb-4">Reservation confirmed!</Alert>}
      <Alert className="mb-4">{error}</Alert>

      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[16px] font-semibold">Upcoming</h2>
        {!loading && (
          <span className={`num text-[13px] ${atLimit ? "font-medium text-warn" : "text-muted"}`}>
            {upcoming.length} of {rules.max_upcoming_per_student} upcoming bookings used
            {atLimit && " · cancel one to book again"}
          </span>
        )}
      </div>
      <ReservationTable rows={upcoming} loading={loading} highlightId={highlightId} rowRef={rowRef}
        onCancel={(r) => { setCancelError(""); setTarget(r); }} caption="Upcoming reservations"
        empty={<>You have no upcoming reservations. <Link to="/spaces" className="link">Check availability</Link> to book a seat or room.</>} />

      <h2 className="section-title">History</h2>
      <ReservationTable rows={history} loading={loading} onCancel={() => {}} caption="Past and cancelled reservations"
        empty="Past and cancelled reservations will appear here." />

      <ConfirmDialog
        open={Boolean(target)}
        title="Cancel this reservation?"
        confirmLabel="Cancel reservation"
        cancelLabel="Keep it"
        busy={cancelling}
        onConfirm={confirmCancel}
        onClose={() => !cancelling && setTarget(null)}
      >
        {target && (
          <>
            <p>
              <strong className="text-ink">{target.space.name}</strong> on {fmtDate(target.date)},{" "}
              <span className="num">{fmtRange(target.start_time, target.end_time)}</span>. The space will be released for others.
            </p>
            {cancelError && <p className="mt-3 text-bad" role="alert">{cancelError}</p>}
          </>
        )}
      </ConfirmDialog>
    </Card>
  );
}
