import { useCallback, useEffect, useState } from "react";
import api from "../../api/client";
import { errorMessage } from "../../api/errors";
import { Alert, Card, ConfirmDialog, EmptyRow, SkeletonRows } from "../../components/ui";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import AdminNav from "./AdminNav";

const COLS = 6;

export default function AdminUsers() {
  const { user: me } = useAuth();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [active, setActive] = useState("");
  const [query, setQuery] = useState({});
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [action, setAction] = useState(null); // { kind, user, value }
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [tempResult, setTempResult] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => setQuery(Object.fromEntries(Object.entries({ q: q.trim(), role, active }).filter(([, v]) => v))), 300);
    return () => clearTimeout(t);
  }, [q, role, active]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/admin/users/", { params: query });
      setUsers(data);
      setError("");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => { load(); }, [load]);

  const open = (kind, user, value) => {
    setActionError("");
    setNewPassword("");
    setAction({ kind, user, value });
  };

  const run = async () => {
    const { kind, user, value } = action;
    setBusy(true);
    setActionError("");
    try {
      let res;
      if (kind === "active") res = await api.post(`/admin/users/${user.id}/set-active/`, { is_active: value });
      if (kind === "role") res = await api.post(`/admin/users/${user.id}/set-role/`, { role: value });
      if (kind === "reset") {
        res = await api.post(`/admin/users/${user.id}/reset-password/`, newPassword ? { new_password: newPassword } : {});
        setTempResult(res.data.temporary_password ? { name: user.full_name, password: res.data.temporary_password } : null);
      }
      toast(res.data.detail);
      setAction(null);
      await load();
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const dialog = action && {
    active: {
      title: action.value ? `Activate ${action.user.full_name}?` : `Deactivate ${action.user.full_name}?`,
      confirm: action.value ? "Activate" : "Deactivate",
      tone: action.value ? "primary" : "danger",
      body: action.value
        ? "They will be able to log in and make reservations again."
        : action.user.upcoming_count > 0
          ? `They won't be able to log in, and their ${action.user.upcoming_count} upcoming booking${action.user.upcoming_count === 1 ? "" : "s"} will be cancelled.`
          : "They won't be able to log in. Any future bookings will be cancelled.",
    },
    role: {
      title: `Make ${action.user.full_name} ${action.value === "admin" ? "an admin" : "a student"}?`,
      confirm: "Change role",
      tone: "primary",
      body: action.value === "admin"
        ? "Admins can manage spaces, all reservations and user accounts."
        : "They will lose access to the admin pages.",
    },
    reset: {
      title: `Reset password for ${action.user.full_name}?`,
      confirm: "Reset password",
      tone: "primary",
      body: "Leave the field empty to generate a temporary password you can share with them.",
    },
  }[action.kind];

  return (
    <Card title="Admin Dashboard" titleId="users-title" wide>
      <AdminNav />
      <h2 className="mb-3 text-[16px] font-semibold">Users</h2>

      {tempResult && (
        <div role="status" className="alert alert-ok mb-4 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>Temporary password for <strong>{tempResult.name}</strong>:</span>
          <code className="rounded bg-white px-2 py-0.5 font-mono text-[14px] text-ink select-all">{tempResult.password}</code>
          <button type="button" className="link text-[13px]" onClick={() => navigator.clipboard?.writeText(tempResult.password).then(() => toast("Copied."))}>Copy</button>
          <button type="button" className="link ml-auto text-[13px]" onClick={() => setTempResult(null)}>Dismiss</button>
          <span className="w-full text-[13px]">Share it privately; it won't be shown again. Ask them to change it under My Account.</span>
        </div>
      )}

      <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-[2fr_1fr_1fr]">
        <div className="col-span-2 sm:col-span-1">
          <label htmlFor="u-q" className="label">Search</label>
          <input id="u-q" type="search" className="input" placeholder="Name, email or student no." value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div>
          <label htmlFor="u-role" className="label">Role</label>
          <select id="u-role" className="input" value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="">All roles</option><option value="student">Student</option><option value="admin">Admin</option>
          </select>
        </div>
        <div>
          <label htmlFor="u-active" className="label">Status</label>
          <select id="u-active" className="input" value={active} onChange={(e) => setActive(e.target.value)}>
            <option value="">Any status</option><option value="true">Active</option><option value="false">Inactive</option>
          </select>
        </div>
      </div>
      <p className="num mb-2 text-[13px] text-muted" aria-live="polite">{loading ? "Loading…" : `${users.length} user${users.length === 1 ? "" : "s"}`}</p>
      <Alert className="mb-3">{error}</Alert>

      <div className="table-wrap">
        <table className="table min-w-[700px]">
          <caption className="sr-only">User accounts</caption>
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Student No.</th>
              <th scope="col">Role</th>
              <th scope="col">Status</th>
              <th scope="col" className="text-right">Bookings</th>
              <th scope="col"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {loading && users.length === 0 ? <SkeletonRows cols={COLS} rows={4} /> :
              users.length === 0 ? <EmptyRow cols={COLS}>No users match this search.</EmptyRow> :
                users.map((u) => {
                  const self = u.id === me.id;
                  return (
                    <tr key={u.id} className={u.is_active ? undefined : "text-muted"}>
                      <td>
                        <div className="font-medium">{u.full_name}{self && <span className="ml-1.5 text-[12px] font-normal text-muted">(you)</span>}</div>
                        <div className="text-[12px] text-muted">{u.email}</div>
                      </td>
                      <td className="num whitespace-nowrap">{u.student_no || "—"}</td>
                      <td>
                        <select aria-label={`Role for ${u.full_name}`} className="input h-8 w-28" value={u.role} disabled={self}
                          onChange={(e) => open("role", u, e.target.value)}>
                          <option value="student">Student</option><option value="admin">Admin</option>
                        </select>
                      </td>
                      <td><span className={`font-semibold ${u.is_active ? "text-ok" : "text-off"}`}>{u.is_active ? "Active" : "Inactive"}</span></td>
                      <td className="num text-right whitespace-nowrap">
                        {u.upcoming_count} <span className="text-[12px] text-muted">upcoming / {u.total_bookings} total</span>
                      </td>
                      <td>
                        <div className="flex justify-end gap-1.5">
                          {!self && (u.is_active
                            ? <button type="button" className="btn-danger" onClick={() => open("active", u, false)}>Deactivate</button>
                            : <button type="button" className="btn btn-sm" onClick={() => open("active", u, true)}>Activate</button>)}
                          <button type="button" className="btn-ghost" onClick={() => open("reset", u)}>Reset password</button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
          </tbody>
        </table>
      </div>

      <ConfirmDialog open={Boolean(action)} title={dialog?.title} confirmLabel={dialog?.confirm} cancelLabel="Cancel"
        tone={dialog?.tone} busy={busy} onConfirm={run} onClose={() => !busy && setAction(null)}>
        {action && (
          <>
            <p>{dialog.body}</p>
            {action.kind === "reset" && (
              <div className="mt-3">
                <label htmlFor="u-newpw" className="label">New password <span className="font-normal text-muted">(optional)</span></label>
                <input id="u-newpw" type="text" className="input" autoComplete="off" value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)} placeholder="Generate one for me" />
              </div>
            )}
            {actionError && <p className="mt-3 text-bad" role="alert">{actionError}</p>}
          </>
        )}
      </ConfirmDialog>
    </Card>
  );
}
