import { useState } from "react";
import api, { tokens } from "../api/client";
import { errorMessage, fieldErrors } from "../api/errors";
import { Alert, Card, Field, PasswordInput } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { fmtDate } from "../utils/time";

function ProfileForm() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ full_name: user.full_name, email: user.email, student_no: user.student_no || "" });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const dirty = form.full_name !== user.full_name || form.email !== user.email || form.student_no !== (user.student_no || "");

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    setError("");
    try {
      const { data } = await api.patch("/auth/me/", { ...form, email: form.email.trim() });
      setUser(data);
      setForm({ full_name: data.full_name, email: data.email, student_no: data.student_no || "" });
      toast("Profile saved.");
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors(fe);
      if (!Object.keys(fe).length) setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="max-w-sm space-y-4" aria-labelledby="profile-h">
      <h2 id="profile-h" className="text-[16px] font-semibold">Profile</h2>
      <Alert>{error}</Alert>
      <Field label="Full name" autoComplete="name" value={form.full_name} onChange={set("full_name")} error={errors.full_name} />
      <Field label="Email" type="email" autoComplete="email" value={form.email} onChange={set("email")} error={errors.email} />
      {user.role === "student" && (
        <Field label="Student number" value={form.student_no} onChange={set("student_no")} error={errors.student_no} />
      )}
      <p className="text-[13px] text-muted">
        Role: <span className="text-ink capitalize">{user.role}</span> · Member since {fmtDate(user.date_joined?.slice(0, 10), { weekday: false })}
      </p>
      <button type="submit" className="btn" disabled={busy || !dirty}>{busy ? "Saving…" : "Save changes"}</button>
    </form>
  );
}

function PasswordForm() {
  const toast = useToast();
  const EMPTY = { current_password: "", new_password: "", confirm_password: "" };
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (form.new_password !== form.confirm_password) {
      setErrors({ confirm_password: "Passwords do not match." });
      return;
    }
    setBusy(true);
    setErrors({});
    setError("");
    try {
      const { data } = await api.post("/auth/change-password/", form);
      tokens.set(data);
      setForm(EMPTY);
      toast("Password changed.");
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors(fe);
      if (!Object.keys(fe).length) setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const ready = form.current_password && form.new_password && form.confirm_password;

  return (
    <form onSubmit={submit} noValidate className="max-w-sm space-y-4" aria-labelledby="pw-h">
      <h2 id="pw-h" className="section-title mb-0!">Change password</h2>
      <Alert>{error}</Alert>
      <PasswordInput label="Current password" autoComplete="current-password" value={form.current_password}
        onChange={set("current_password")} error={errors.current_password} />
      <PasswordInput label="New password" autoComplete="new-password" value={form.new_password}
        onChange={set("new_password")} error={errors.new_password} hint="At least 8 characters; not only numbers." />
      <PasswordInput label="Confirm new password" autoComplete="new-password" value={form.confirm_password}
        onChange={set("confirm_password")} error={errors.confirm_password} />
      <button type="submit" className="btn" disabled={busy || !ready}>{busy ? "Changing…" : "Change password"}</button>
    </form>
  );
}

export default function Account() {
  return (
    <Card title="My Account" titleId="account-title">
      <ProfileForm />
      <PasswordForm />
    </Card>
  );
}
