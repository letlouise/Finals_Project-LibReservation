import { NavLink } from "react-router-dom";

const item = ({ isActive }) =>
  `rounded px-2.5 py-1 text-[13px] font-medium no-underline ${
    isActive ? "bg-navy-soft text-navy" : "text-muted hover:bg-page hover:text-ink"
  }`;

/** Small in-card navigation shared by the admin pages. */
export default function AdminNav() {
  return (
    <nav aria-label="Admin sections" className="-mt-1 mb-6 flex flex-wrap gap-1 border-b border-line pb-3">
      <NavLink to="/admin" end className={item}>Spaces &amp; Reservations</NavLink>
      <NavLink to="/admin/overview" className={item}>Overview</NavLink>
      <NavLink to="/admin/users" className={item}>Users</NavLink>
    </nav>
  );
}
