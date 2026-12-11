import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { errorMessage } from "../api/errors";
import { Alert, Card, Field, PasswordInput } from "../components/ui";
import { useAuth } from "../context/AuthContext";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      const user = await login(email.trim(), password);
      const from = location.state?.from?.pathname;
      navigate(from && from !== "/login" ? from : user.role === "admin" ? "/admin" : "/spaces", { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <Card>
      <div className="mb-5 flex items-center gap-3">
        <img src="/school-logo.png" alt="Dalubhasaan ng Lungsod ng Lucena seal" width="44" height="44" className="size-11" />
        <div>
          <h1 className="card-title">Login</h1>
          <p className="text-[13px] text-muted">Reserve library seats and study rooms.</p>
        </div>
      </div>
      <form onSubmit={submit} noValidate className="max-w-xs space-y-4">
        <Alert>{error}</Alert>
        <Field label="Email" type="email" autoComplete="username" required value={email}
          onChange={(e) => setEmail(e.target.value)} autoFocus />
        <PasswordInput label="Password" autoComplete="current-password" required value={password}
          onChange={(e) => setPassword(e.target.value)} />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
          <button type="submit" className="btn" disabled={busy}>
            {busy ? "Logging in…" : "Log in"}
          </button>
          <Link to="/register" className="link">Create student account</Link>
        </div>
      </form>
    </Card>
  );
}
