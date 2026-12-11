import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { errorMessage, fieldErrors } from "../api/errors";
import { Alert, Card, Field, PasswordInput } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

const EMPTY = { full_name: "", student_no: "", email: "", password: "", confirm_password: "" };

export default function Register() {
  const { register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    const local = {};
    if (form.password && form.confirm_password && form.password !== form.confirm_password) {
      local.confirm_password = "Passwords do not match.";
    }
    setErrors(local);
    setError("");
    if (Object.keys(local).length) return;

    setBusy(true);
    try {
      await register({ ...form, email: form.email.trim() });
      toast("Account created. Welcome!");
      navigate("/spaces", { replace: true });
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors(fe);
      if (!Object.keys(fe).length) setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <Card>
      <div className="mb-5 flex items-center gap-3">
        <img src="/school-logo.png" alt="Dalubhasaan ng Lungsod ng Lucena seal" width="44" height="44" className="size-11" />
        <div>
          <h1 className="card-title">Create student account</h1>
          <p className="text-[13px] text-muted">Use your school email and student number.</p>
        </div>
      </div>
      <form onSubmit={submit} noValidate className="max-w-sm space-y-4">
        <Alert>{error}</Alert>
        <Field label="Full name" autoComplete="name" required value={form.full_name} onChange={set("full_name")} error={errors.full_name} autoFocus />
        <Field label="Student number" required value={form.student_no} onChange={set("student_no")} error={errors.student_no} placeholder="e.g. 2024-00123" />
        <Field label="Email" type="email" autoComplete="email" required value={form.email} onChange={set("email")} error={errors.email} />
        <PasswordInput label="Password" autoComplete="new-password" required value={form.password} onChange={set("password")}
          error={errors.password} hint="At least 8 characters; not only numbers." />
        <PasswordInput label="Confirm password" autoComplete="new-password" required value={form.confirm_password}
          onChange={set("confirm_password")} error={errors.confirm_password} />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
          <button type="submit" className="btn" disabled={busy}>{busy ? "Creating account…" : "Create account"}</button>
          <Link to="/login" className="link">Back to login</Link>
        </div>
      </form>
    </Card>
  );
}
