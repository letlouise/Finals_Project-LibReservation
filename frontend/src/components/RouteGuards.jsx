import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

function Booting() {
  return (
    <div className="card" aria-busy="true">
      <div className="skeleton mb-4 h-5 w-48" />
      <div className="skeleton mb-2 h-3.5 w-full" />
      <div className="skeleton h-3.5 w-3/4" />
      <span className="sr-only">Loading…</span>
    </div>
  );
}

/** Signed-in users only. */
export function ProtectedRoute() {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) return <Booting />;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />;
}

/** Admins only; students are sent to the spaces page. */
export function AdminRoute() {
  const { user, ready, isAdmin } = useAuth();
  const location = useLocation();
  if (!ready) return <Booting />;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  if (!isAdmin) return <Navigate to="/spaces" replace />;
  return <Outlet />;
}

/** Login/register: signed-in users skip straight to the app. */
export function GuestRoute() {
  const { user, ready, isAdmin } = useAuth();
  if (!ready) return <Booting />;
  if (user) return <Navigate to={isAdmin ? "/admin" : "/spaces"} replace />;
  return <Outlet />;
}
