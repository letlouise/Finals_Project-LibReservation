import { useEffect } from "react";
import { Link, Navigate, Route, Routes, useLocation } from "react-router-dom";
import Navbar from "./components/Navbar";
import { AdminRoute, GuestRoute, ProtectedRoute } from "./components/RouteGuards";
import { Card } from "./components/ui";
import { useAuth } from "./context/AuthContext";
import Account from "./pages/Account";
import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminOverview from "./pages/admin/AdminOverview";
import AdminUsers from "./pages/admin/AdminUsers";
import Login from "./pages/Login";
import MyReservations from "./pages/MyReservations";
import Register from "./pages/Register";
import Reserve from "./pages/Reserve";
import Spaces from "./pages/Spaces";

const TITLES = {
  "/login": "Login",
  "/register": "Create student account",
  "/spaces": "Check Availability",
  "/my-reservations": "My Reservations",
  "/account": "My Account",
  "/admin": "Admin Dashboard",
  "/admin/overview": "Library Overview",
  "/admin/users": "Users",
};

function Home() {
  const { user, ready, isAdmin } = useAuth();
  if (!ready) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={isAdmin ? "/admin" : "/spaces"} replace />;
}

function NotFound() {
  return (
    <Card title="Page not found" titleId="nf-title">
      <p className="text-muted">That page doesn't exist. <Link to="/" className="link">Go to the portal home</Link>.</p>
    </Card>
  );
}

export default function App() {
  const { pathname } = useLocation();
  useEffect(() => {
    const key = pathname.startsWith("/reserve") ? "Reserve a Space" : TITLES[pathname];
    document.title = key ? `${key} · Library Reservation Portal` : "Library Reservation Portal";
  }, [pathname]);

  return (
    <div className="min-h-dvh">
      <Navbar />
      <main id="main" className="px-3 py-6 sm:px-6 sm:py-10">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route element={<GuestRoute />}>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
          </Route>
          <Route element={<ProtectedRoute />}>
            <Route path="/spaces" element={<Spaces />} />
            <Route path="/reserve/:spaceId" element={<Reserve />} />
            <Route path="/my-reservations" element={<MyReservations />} />
            <Route path="/account" element={<Account />} />
          </Route>
          <Route element={<AdminRoute />}>
            <Route path="/admin" element={<AdminDashboard />} />
            <Route path="/admin/overview" element={<AdminOverview />} />
            <Route path="/admin/users" element={<AdminUsers />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
    </div>
  );
}
