import { useCallback, useEffect, useState } from "react";
import api from "../../api/client";
import { errorMessage } from "../../api/errors";
import { Alert, Card, EmptyRow, SkeletonRows, StatusBadge, TimeRange } from "../../components/ui";
import { fmtDate } from "../../utils/time";
import AdminNav from "./AdminNav";

function Stat({ label, value, note }) {
  return (
    <div className="px-4 py-3">
      <dt className="text-[13px] text-muted">{label}</dt>
      <dd className="num mt-0.5 text-[22px] font-semibold text-ink">
        {value ?? <span className="skeleton inline-block h-5 w-8 align-middle" />}
        {note && <span className="ml-1 text-[13px] font-normal text-muted">{note}</span>}
      </dd>
    </div>
  );
}

export default function AdminOverview() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const { data } = await api.get("/admin/stats/");
      setStats(data);
      setError("");
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 60000); // the desk screen stays current
    return () => clearInterval(t);
  }, [load]);

  const updated = stats && new Date(stats.generated_at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

  return (
    <Card title="Admin Dashboard" titleId="overview-title" wide>
      <AdminNav />
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[16px] font-semibold">Today at the library</h2>
        <span className="text-[13px] text-muted">
          {updated ? `Updated ${updated}` : "Loading…"} ·{" "}
          <button type="button" className="link text-[13px]" onClick={load}>Refresh</button>
        </span>
      </div>
      <Alert className="mb-3">{error}</Alert>

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded border border-line bg-line sm:grid-cols-4 [&>div]:bg-white">
        <Stat label="Bookings today" value={stats?.bookings_today} />
        <Stat label="In use right now" value={stats?.in_use_now} />
        <Stat label="Upcoming bookings" value={stats?.upcoming} />
        <Stat label="Spaces open" value={stats?.spaces_open} note={stats ? `of ${stats.spaces_total}` : null} />
      </dl>

      <h2 className="section-title">Today's schedule</h2>
      <div className="table-wrap">
        <table className="table min-w-[560px]">
          <caption className="sr-only">Today's confirmed bookings</caption>
          <thead>
            <tr><th scope="col">Time</th><th scope="col">Space</th><th scope="col">Student</th><th scope="col">Status</th></tr>
          </thead>
          <tbody>
            {!stats ? <SkeletonRows cols={4} rows={3} /> :
              stats.today_schedule.length === 0 ? <EmptyRow cols={4}>No bookings for today.</EmptyRow> :
                stats.today_schedule.map((r) => (
                  <tr key={r.id} className={r.state === "In progress" ? "bg-navy-soft/50" : undefined}>
                    <td><TimeRange start={r.start_time} end={r.end_time} /></td>
                    <td>{r.space.name}<div className="text-[12px] text-muted">{r.space.type}</div></td>
                    <td>{r.student.full_name}<div className="text-[12px] text-muted">{r.student.student_no}</div></td>
                    <td><StatusBadge status={r.state === "Upcoming" ? "Confirmed" : r.state} /></td>
                  </tr>
                ))}
          </tbody>
        </table>
      </div>

      <h2 className="section-title">Most booked spaces</h2>
      <p className="-mt-2 mb-3 text-[13px] text-muted">
        Confirmed bookings{stats ? ` from ${fmtDate(stats.most_booked_since, { weekday: false })} to today` : " in the last 30 days"}.
      </p>
      <div className="table-wrap">
        <table className="table min-w-[420px]">
          <caption className="sr-only">Most booked spaces in the last 30 days</caption>
          <thead><tr><th scope="col">Space</th><th scope="col">Type</th><th scope="col" className="text-right">Bookings</th></tr></thead>
          <tbody>
            {!stats ? <SkeletonRows cols={3} rows={3} /> :
              stats.most_booked.length === 0 ? <EmptyRow cols={3}>No bookings in the last 30 days.</EmptyRow> :
                stats.most_booked.map((s) => (
                  <tr key={s.id}><td className="font-medium">{s.name}</td><td>{s.type}</td><td className="num text-right">{s.bookings}</td></tr>
                ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
