import { useEffect, useId, useRef, useState } from "react";
import { fmtRange } from "../utils/time";

/** Page shell: one centered white card. */
export function Card({ title, subtitle, children, actions, titleId, wide = false }) {
  return (
    <section className={`card ${wide ? "card-wide" : ""}`} aria-labelledby={titleId}>
      {(title || actions) && (
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div>
            {title && <h1 id={titleId} className="card-title">{title}</h1>}
            {subtitle && <p className="mt-1 text-[14px] text-muted">{subtitle}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function Alert({ tone = "bad", children, className = "" }) {
  if (!children) return null;
  return (
    <div role={tone === "bad" ? "alert" : "status"} className={`alert alert-${tone} ${className}`}>
      {children}
    </div>
  );
}

/** Availability state as colored text (prototype style), label always shown. */
const STATE_STYLE = {
  Available: "text-ok",
  Booked: "text-bad",
  Unavailable: "text-off",
};
export function StateText({ state }) {
  return <span className={`font-semibold ${STATE_STYLE[state] || ""}`}>{state}</span>;
}

/** Reservation status badge: Confirmed / Completed / Cancelled. */
const BADGE_STYLE = {
  Confirmed: "bg-ok-soft text-ok border-[#bbe5c8]",
  Completed: "bg-done-soft text-done border-[#c3d5f7]",
  Cancelled: "bg-page text-muted border-line line-through decoration-1",
  "In progress": "bg-navy-soft text-navy border-[#c7d6ea]",
  Upcoming: "bg-ok-soft text-ok border-[#bbe5c8]",
};
export function StatusBadge({ status }) {
  return (
    <span className={`inline-block rounded border px-2 py-0.5 text-[12px] font-semibold whitespace-nowrap ${BADGE_STYLE[status] || ""}`}>
      {status}
    </span>
  );
}

export function TimeRange({ start, end }) {
  return <span className="num whitespace-nowrap">{fmtRange(start, end)}</span>;
}

/** Loading placeholder rows for a table. */
export function SkeletonRows({ cols, rows = 4 }) {
  return Array.from({ length: rows }, (_, r) => (
    <tr key={r} aria-hidden="true">
      {Array.from({ length: cols }, (_, c) => (
        <td key={c}><div className="skeleton h-3.5" style={{ width: `${55 + ((r * 7 + c * 13) % 40)}%` }} /></td>
      ))}
    </tr>
  ));
}

export function EmptyRow({ cols, children }) {
  return (
    <tr>
      <td colSpan={cols} className="py-8 text-center text-muted">{children}</td>
    </tr>
  );
}

/** Password field with a show/hide toggle. */
export function PasswordInput({ id, label, error, hint, ...props }) {
  const [shown, setShown] = useState(false);
  const autoId = useId();
  const inputId = id || autoId;
  return (
    <div>
      <label htmlFor={inputId} className="label">{label}</label>
      <div className="relative">
        <input
          id={inputId}
          type={shown ? "text" : "password"}
          className="input pr-16"
          aria-invalid={error ? "true" : undefined}
          aria-describedby={error ? `${inputId}-err` : hint ? `${inputId}-hint` : undefined}
          {...props}
        />
        <button
          type="button"
          onClick={() => setShown((s) => !s)}
          className="absolute inset-y-0 right-0 my-1 mr-1 rounded px-2 text-[13px] font-medium text-navy hover:bg-navy-soft"
          aria-pressed={shown}
          aria-controls={inputId}
          aria-label={shown ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
        >
          {shown ? "Hide" : "Show"}
        </button>
      </div>
      {error ? <p id={`${inputId}-err`} className="field-error">{error}</p>
        : hint ? <p id={`${inputId}-hint`} className="hint">{hint}</p> : null}
    </div>
  );
}

/** Labelled text input with error message. */
export function Field({ label, error, hint, id, as = "input", children, ...props }) {
  const autoId = useId();
  const inputId = id || autoId;
  const Tag = as;
  return (
    <div>
      <label htmlFor={inputId} className="label">{label}</label>
      <Tag
        id={inputId}
        className="input"
        aria-invalid={error ? "true" : undefined}
        aria-describedby={error ? `${inputId}-err` : hint ? `${inputId}-hint` : undefined}
        {...props}
      >
        {children}
      </Tag>
      {error ? <p id={`${inputId}-err`} className="field-error">{error}</p>
        : hint ? <p id={`${inputId}-hint`} className="hint">{hint}</p> : null}
    </div>
  );
}

/**
 * Confirmation dialog on the native <dialog> element (focus trap, Esc to close).
 * Renders children as the body; `onConfirm` may be async.
 */
export function ConfirmDialog({ open, title, children, confirmLabel = "Confirm", cancelLabel = "Keep it",
  tone = "danger", busy = false, onConfirm, onClose }) {
  const ref = useRef(null);
  const titleId = useId();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(e) => { if (busy) e.preventDefault(); }}
      className="m-auto w-[min(92vw,420px)] rounded-lg border border-line bg-white p-0 text-ink shadow-xl"
    >
      {open && (
        <div className="p-5 sm:p-6">
          <h2 id={titleId} className="text-[17px] font-semibold">{title}</h2>
          <div className="mt-2 text-[14px] text-muted">{children}</div>
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <button type="button" className="btn-ghost h-9 px-4 text-[14px]" onClick={onClose} disabled={busy} autoFocus>
              {cancelLabel}
            </button>
            <button type="button" className={tone === "danger" ? "btn-danger-solid" : "btn"} onClick={onConfirm} disabled={busy}>
              {busy ? "Working…" : confirmLabel}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
