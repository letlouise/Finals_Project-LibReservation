import { useCallback, useEffect, useState } from "react";
import api from "../../api/client";
import { errorMessage } from "../../api/errors";
import { Alert, ConfirmDialog, EmptyRow, SkeletonRows, StatusBadge, TimeRange } from "../../components/ui";
import { useToast } from "../../context/ToastContext";
import { fmtDate, fmtRange } from "../../utils/time";

const COLS = 6;
const EMPTY = { student: "", space: "", status: "", date_from: "", date_to: "" };

const clean = (f) => Object.fromEntries(Object.entries(f).filter(([, v]) => v !== ""));

export default function AllReservations({ spaces, onChanged }) {
  const toast = useToast();
  const [filters, setFilters] = useState(EMPTY);
  const [applied, setApplied] = useState(EMPTY);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [target, setTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState("");

  // Selects apply at once; the student search waits for typing to pause.
  useEffect(() => {
    const t = setTimeout(() => setApplied(filters), filters.student !== applied.student ? 350 : 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get("/admin/reservations/", { params: clean(applied) });
      setRows(data);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [applied]);

  useEffect(() => { load(); }, [load]);

  const set = (k) => (e) => setFilters((f) => ({ ...f, [k]: e.target.value }));
  const filtered = Object.values(applied).some(Boolean);

  const exportCsv = async () => {
    setExporting(true);
    try {
      const res = await api.get("/admin/reservations/export/", { params: clean(applied), responseType: "blob" });
      const name = /filename="?([^"]+)"?/.exec(res.headers["content-disposition"] || "")?.[1] || "reservations.csv";
      const url = URL.createObjectURL(res.data);
      const a = Object.assign(document.createElement("a"), { href: url, download: name });
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast(errorMessage(err, "Couldn't export the CSV."), "bad");
    } finally {
      setExporting(false);
    }
  };

  const confirmCancel = async () => {
    setCancelling(true);
    setCancelError("");
    try {
      await api.post(`/admin/reservations/${target.id}/cancel/`);
      toast(`Cancelled ${target.user.full_name}'s booking of ${target.space.name}.`);
      setTarget(null);
      await load();
      onChanged?.();
    } catch (err) {
      setCancelError(errorMessage(err));
    } finally {
      setCancelling(false);
    }
  };

  return (
    <section aria-labelledby="res-h">
      <div className="section-title flex flex-wrap items-center justify-between gap-2">
        <h2 id="res-h">All Reservations</h2>
        <button type="button" className="btn-ghost" onClick={exportCsv} disabled={exporting || loading || rows.length === 0}>
          {exporting ? "Exporting…" : "Export CSV"}
        </button>
      </div>

      <form onSubmit={(e) => e.preventDefault()} aria-label="Filter reservations"
        className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-[1.4fr_1fr_1fr] md:grid-cols-[1.4fr_1fr_1fr_1fr_1fr]">
        <div className="col-span-2 sm:col-span-1">
          <label htmlFor="ar-student" className="label">Student</label>
          <input id="ar-student" type="search" className="input" placeholder="Name, email or student no." value={filters.student} onChange={set("student")} />
        </div>
        <div>
          <label htmlFor="ar-space" className="label">Space</label>
          <select id="ar-space" className="input" value={filters.space} onChange={set("space")}>
            <option value="">All spaces</option>
            {spaces.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="ar-status" className="label">Status</label>
          <select id="ar-status" className="input" value={filters.status} onChange={set("status")}>
            <option value="">All statuses</option>
            <option>Confirmed</option><option>Completed</option><option>Cancelled</option>
          </select>
        </div>
        <div>
          <label htmlFor="ar-from" className="label">From date</label>
          <input id="ar-from" type="date" className="input" value={filters.date_from} max={filters.date_to || undefined} onChange={set("date_from")} />
        </div>
        <div>
          <label htmlFor="ar-to" className="label">To date</label>
          <input id="ar-to" type="date" className="input" value={filters.date_to} min={filters.date_from || undefined} onChange={set("date_to")} />
        </div>
      </form>

      <div className="mb-2 flex items-center justify-between text-[13px] text-muted" aria-live="polite">
        <span className="num">{loading ? "Loading…" : `${rows.length} reservation${rows.length === 1 ? "" : "s"}`}</span>
        {filtered && <button type="button" className="link text-[13px]" onClick={() => setFilters(EMPTY)}>Clear filters</button>}
      </div>
      <Alert className="mb-3">{error}</Alert>

      <div className="table-wrap">
        <table className="table min-w-[640px]">
          <caption className="sr-only">All reservations</caption>
          <thead>
            <tr>
              <th scope="col">Student</th>
              <th scope="col">Space</th>
              <th scope="col">Date</th>
              <th scope="col">Time</th>
              <th scope="col">Status</th>
              <th scope="col"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {loading ? <SkeletonRows cols={COLS} rows={5} /> :
              rows.length === 0 ? (
                <EmptyRow cols={COLS}>{filtered ? "No reservations match these filters." : "No reservations yet."}</EmptyRow>
              ) : rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <div className="font-medium whitespace-nowrap">{r.user.full_name}</div>
                    <div className="num text-[12px] text-muted">{r.user.student_no || r.user.email}</div>
                  </td>
                  <td className="whitespace-nowrap">{r.space.name}</td>
                  <td className="num whitespace-nowrap">{fmtDate(r.date)}</td>
                  <td><TimeRange start={r.start_time} end={r.end_time} /></td>
                  <td><StatusBadge status={r.display_status} /></td>
                  <td className="text-right">
                    {r.can_cancel && (
                      <button type="button" className="btn-danger" onClick={() => { setCancelError(""); setTarget(r); }}
                        aria-label={`Cancel ${r.user.full_name}'s booking of ${r.space.name}`}>Cancel</button>
                    )}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      <ConfirmDialog open={Boolean(target)} title="Cancel this booking?" confirmLabel="Cancel booking" cancelLabel="Keep it"
        busy={cancelling} onConfirm={confirmCancel} onClose={() => !cancelling && setTarget(null)}>
        {target && (
          <>
            <p>
              <strong className="text-ink">{target.user.full_name}</strong>: {target.space.name}, {fmtDate(target.date)},{" "}
              <span className="num">{fmtRange(target.start_time, target.end_time)}</span>.
            </p>
            {cancelError && <p className="mt-3 text-bad" role="alert">{cancelError}</p>}
          </>
        )}
      </ConfirmDialog>
    </section>
  );
}
