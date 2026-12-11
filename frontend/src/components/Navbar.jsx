import { useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const linkClass = ({ isActive }) =>
  `block rounded px-2 py-1.5 text-[14px] md:py-1 ${
    isActive ? "bg-white/12 text-white" : "text-[#d3deec] hover:bg-white/8 hover:text-white"
  }`;

export default function Navbar() {
  const { user, isAdmin, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => setOpen(false), [location.pathname]);

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <header className="bg-navy text-white">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2 focus:text-navy">
        Skip to content
      </a>
      <nav aria-label="Main" className="mx-auto flex min-h-13 max-w-[1280px] flex-wrap items-center gap-x-4 px-4 sm:px-6">
        <Link to={user ? "/spaces" : "/login"} className="flex items-center gap-2.5 py-2 text-[15px] font-bold whitespace-nowrap text-white no-underline">
          <img src="/school-logo.png" alt="" width="30" height="30" className="size-[30px] rounded-full bg-white" />
          Library Reservation Portal
        </Link>

        {user && (
          <>
            <button
              type="button"
              className="ml-auto inline-flex size-10 items-center justify-center rounded text-white hover:bg-white/10 md:hidden"
              aria-expanded={open}
              aria-controls="main-menu"
              onClick={() => setOpen((o) => !o)}
            >
              <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
              <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
                {open ? (
                  <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                ) : (
                  <path d="M3 6h14M3 10h14M3 14h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                )}
              </svg>
            </button>

            <div
              id="main-menu"
              className={`${open ? "flex" : "hidden"} w-full flex-col gap-1 border-t border-white/15 py-2 md:flex md:w-auto md:flex-1 md:flex-row md:items-center md:border-0 md:py-0`}
            >
              <NavLink to="/spaces" className={linkClass}>Spaces</NavLink>
              <NavLink to="/my-reservations" className={linkClass}>My Reservations</NavLink>
              {isAdmin && <NavLink to="/admin" className={linkClass}>Admin</NavLink>}

              <div className="flex flex-col gap-1 border-t border-white/15 pt-2 md:ml-auto md:flex-row md:items-center md:gap-3 md:border-0 md:pt-0">
                <NavLink to="/account" className={linkClass} title="My account">
                  {user.full_name} <span className="text-[#b9c8dc]">({user.role})</span>
                </NavLink>
                <button type="button" onClick={handleLogout} className="rounded px-2 py-1.5 text-left text-[14px] text-[#d3deec] underline underline-offset-2 hover:text-white md:py-1">
                  Logout
                </button>
              </div>
            </div>
          </>
        )}
      </nav>
    </header>
  );
}
