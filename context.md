# LibReserve: Project Context

This is our onboarding doc. If you just cloned the repo, read this first; it explains what we built, how it fits together and where things live, so you don't have to read all the code. Setup steps are in the [README](README.md).

## 1. What LibReserve is

LibReserve (shown in the app as **Library Reservation Portal**) is our Group 2 project: an online portal for the campus library of Dalubhasaan ng Lungsod ng Lucena. Students check which study seats and rooms are free for a date and time and reserve them. Library staff use the same portal to manage the spaces and keep track of bookings.

**Who it's for**
- **Students:** check availability, reserve, view and cancel their bookings. Most will use it on their phones.
- **Library staff (admins):** usually at the circulation desk PC. They manage spaces, monitor all reservations and manage accounts.

**In scope** (from our Project Charter)
- Student registration and login
- Viewing available seats and study rooms, by date and time slot
- Making, viewing and cancelling reservations
- Admin access to manage seats, rooms and bookings
- Availability updating after a booking or cancellation
- Reservation validation to prevent double bookings

**Out of scope**
- Online payments or reservation fees
- Booking facilities outside the library
- A separate mobile app (the website is responsive instead)
- Biometric or facial-recognition attendance
- Integration with other library systems
- Advanced analytics or automated recommendations

Project team: Peñaredonda, Kim David D. (PM), Capuno, Marianne Mae S., Ancaja, John Louise J. Sponsor: Ms. Jean Clydee L. Cabaddu. The charter and our Week 2 submission are the two PDFs in the repo root.

## 2. Architecture

```
 Browser (React app, :5173)  ──HTTP/JSON + JWT──▶  Django REST API (:8000/api)  ──▶  MySQL / SQLite
```

- **`backend/`: Django + Django REST Framework.** One Django project (`config`) and three apps: `accounts`, `spaces`, `reservations`. Every endpoint is under `/api/`. Auth uses **JWT** (`djangorestframework-simplejwt`): login returns an access token (30 min) and a refresh token (1 day).
- **`frontend/`: React + Vite + Tailwind.** A single-page app with React Router. `src/api/client.js` is an axios instance that adds `Authorization: Bearer <access>` to every request. On a 401 it refreshes the access token once with the refresh token and retries; if that fails it logs the user out. Tokens are kept in `localStorage`.
- **How they talk:** the frontend reads `VITE_API_URL` (default `http://localhost:8000/api`). The backend allows the Vite dev server through CORS (`CORS_ALLOWED_ORIGINS` in `backend/.env`).
- **Config:** `backend/config/settings.py` loads `backend/.env`. `DB_ENGINE=mysql` uses MySQL/MariaDB (through PyMySQL, so no C compiler is needed on Windows); anything else falls back to SQLite.

## 3. Data models

**User** (`backend/accounts/models.py`): custom user; people log in with their **email** (there's no username).

| Field | Notes |
|---|---|
| `email` | unique, used to log in, stored in lowercase |
| `full_name` | |
| `student_no` | unique, optional (admins don't need one) |
| `role` | `student` or `admin` |
| `is_active` | inactive users can't log in |
| `password`, `date_joined`, `last_login` | from Django |

**Space** (`backend/spaces/models.py`)

| Field | Notes |
|---|---|
| `name` | unique (e.g. "Seat A1", "Study Room 2") |
| `type` | `Seat` or `Study Room` |
| `location` | e.g. "2nd Floor - East Wing" |
| `capacity` | 1–100 |
| `status` | `Available` or `Unavailable` (closed by staff) |
| `created_at`, `updated_at` | |

**Reservation** (`backend/reservations/models.py`)

| Field | Notes |
|---|---|
| `user`, `space` | foreign keys |
| `date`, `start_time`, `end_time` | database check: end > start |
| `purpose` | optional |
| `status` | `Confirmed` or `Cancelled` |
| `created_at`, `cancelled_at` | |

**Completed** isn't stored. It's computed (`display_status`): a Confirmed booking whose end time has already passed shows as Completed. `can_cancel` is true while a Confirmed booking hasn't started yet.

## 4. Reservation rules and where they live

The limits are settings, so they're easy to change: `LIBRESERVE` in `backend/config/settings.py`.

| Rule | Value | Where it's enforced |
|---|---|---|
| End time must be after start time | — | `validate_window()` in `reservations/services.py`, the serializer, a DB check constraint, and the frontend end-time dropdown |
| Library hours | 8:00 AM – 8:00 PM | `validate_window()` |
| Max length of one booking | 4 hours | `validate_window()`; the frontend also disables longer end times |
| No past dates/times | — | `validate_window()` |
| How far ahead | 14 days | `validate_window()`; date pickers use `min`/`max` |
| No overlapping bookings for the same space | back-to-back allowed | `overlap_q()` + check in `create_reservation()` |
| A student can't be in two places at once | — | `create_reservation()` |
| Max upcoming bookings per student | 3 | `create_reservation()` using `upcoming_q()` |
| Unavailable spaces can't be booked | — | `create_reservation()` |
| Cancel only before the start time (students) | — | `cancel_reservation()` |
| Admins can cancel anything not yet finished | — | `cancel_reservation(by_admin=True)` |
| Deactivating a user cancels their future bookings | — | `cancel_future_bookings_for()`, called from `accounts/views.py` |
| Spaces with upcoming bookings can't be deleted | — | `SpaceViewSet.destroy()` in `spaces/views.py` (returns 409) |

**Overlap logic:** two bookings overlap when `existing.start < new.end` and `existing.end > new.start`. A booking ending at 11:00 and another starting at 11:00 don't overlap.

**Row locking:** `create_reservation()` runs inside `transaction.atomic()` and locks the space row (and the student's row) with `select_for_update()` before checking for clashes. If two people try to book the same slot at the same moment, the second request waits for the first to finish and then sees its booking, so it gets rejected instead of double-booking. (SQLite doesn't support row locks, but it serializes writes anyway; the real locking matters on MySQL.)

All rule errors come back as `400` with a plain-language `detail` message, which the frontend shows as-is.

## 5. API endpoints (all under `/api/`)

| Method | Path | Who | What |
|---|---|---|---|
| POST | `auth/register/` | anyone | create a student account, returns tokens + user |
| POST | `auth/login/` | anyone | email + password, returns tokens + user |
| POST | `auth/refresh/` | anyone | new access token from a refresh token |
| GET / PATCH | `auth/me/` | signed in | view / edit own profile |
| POST | `auth/change-password/` | signed in | needs the current password |
| GET | `rules/` | anyone | library hours and limits (the frontend uses these) |
| GET | `spaces/` | signed in | list spaces (`?type=`, `?status=`, `?q=`) |
| GET | `spaces/availability?date=&start=&end=&type=&min_capacity=` | signed in | each space with `state` (Available / Booked / Unavailable) and that day's `taken_slots` |
| POST / PATCH / DELETE | `spaces/`, `spaces/{id}/` | admin | add, edit, open/close, delete |
| GET / POST | `reservations/?scope=upcoming\|history\|all` | signed in | own bookings / make a booking |
| POST | `reservations/{id}/cancel/` | owner | cancel before start |
| GET | `admin/reservations/?student=&space=&type=&status=&date_from=&date_to=` | admin | all bookings, filtered |
| GET | `admin/reservations/export/` | admin | same filters, as CSV |
| POST | `admin/reservations/{id}/cancel/` | admin | cancel any unfinished booking |
| GET | `admin/users/?q=&role=&active=` | admin | list/search users |
| POST | `admin/users/{id}/set-active/`, `set-role/`, `reset-password/` | admin | manage an account (not your own role/status) |
| GET | `admin/stats/` | admin | numbers and today's schedule for the Overview page |

Admins can also book for themselves (like in our Week 2 prototype); the same rules apply.

## 6. Frontend pages and routes

| Route | Page (`frontend/src/pages/`) | Access |
|---|---|---|
| `/login` | `Login.jsx` | guests |
| `/register` | `Register.jsx` | guests |
| `/spaces` | `Spaces.jsx`: Check Availability (filter row + table) | signed in |
| `/reserve/:spaceId?date=&start=&end=` | `Reserve.jsx`: Reserve form | signed in |
| `/my-reservations` | `MyReservations.jsx` (`?new=<id>` shows "Reservation confirmed!" and highlights it) | signed in |
| `/account` | `Account.jsx`: profile + change password (opened from the name in the navbar) | signed in |
| `/admin` | `admin/AdminDashboard.jsx`: Manage Spaces + All Reservations | admin |
| `/admin/overview` | `admin/AdminOverview.jsx`: stats + today's schedule | admin |
| `/admin/users` | `admin/AdminUsers.jsx` | admin |

Route guards are in `components/RouteGuards.jsx` (`ProtectedRoute`, `AdminRoute`, `GuestRoute`). Login state lives in `context/AuthContext.jsx`; pop-up messages in `context/ToastContext.jsx`.

## 7. Design direction

The UI deliberately matches our **Week 2 prototype** (see `Group2_Week2_Build.pdf`, Figures 6–12) so it lines up with our documentation:

- full-width **navy navbar** (`#1e3a5f`) with the school seal and **"Library Reservation Portal"**, plain links (Spaces · My Reservations · Admin for admins), and "Full Name (role)" + Logout on the right; it collapses into a menu on phones
- light gray page (`#f3f4f6`) with one **centered white card** per page (800px wide; admin pages get 920px because their tables have more columns)
- simple sans-serif font, small and clean, no gradients or illustrations
- lists are **tables** with a light header row; on phones, less important columns fold under the first column so the status and buttons stay visible
- small navy buttons; red outlined buttons for cancel/delete; confirmation dialogs for anything destructive
- **status colours, always with the word:** Available = green, Booked = red, Unavailable = gray, Completed = blue, Confirmed = green badge, Cancelled = gray struck-through badge

Colours and shared styles (`.card`, `.btn`, `.table`, `.input`, ...) are defined once in `frontend/src/index.css`. Reuse those classes instead of making new styles.

This also covers the Week 2 sketch feedback: different colours for Available/Booked, a date/time filter at the top, a confirmation after booking, a clear Cancel button, the password show/hide toggle, visible capacity, end time can't be ≤ start, and distinct reservation statuses.

## 8. How to add a feature

Example: adding a "notes" field that admins can put on a space.

1. **Model:** add the field in `backend/spaces/models.py`, then run `python manage.py makemigrations` and `python manage.py migrate`. Commit the new migration file.
2. **Rules/logic:** anything about booking rules goes in `backend/reservations/services.py`, not in views, so every endpoint uses the same checks. New limits go in `LIBRESERVE` in `settings.py`.
3. **Serializer:** add the field to the serializer in that app's `serializers.py`.
4. **View + permission:** add or update the view in `views.py`. Use `IsAdmin` (`accounts/permissions.py`) for staff-only actions; everything else needs a signed-in user by default.
5. **Route:** ViewSets are registered on the router in `backend/config/urls.py`; auth URLs are in `accounts/urls.py`.
6. **Test:** add a test in that app's `tests.py` and run `python manage.py test`.
7. **Frontend page:** create it in `frontend/src/pages/` (or `pages/admin/`), call the API with `api` from `src/api/client.js`, show errors with `errorMessage()` from `src/api/errors.js`, and use the shared components in `src/components/ui.jsx` (`Card`, `Field`, `Alert`, `StatusBadge`, `ConfirmDialog`, ...).
8. **Route + nav:** add the `<Route>` in `frontend/src/App.jsx` inside the right guard, and a link in `Navbar.jsx` or `pages/admin/AdminNav.jsx` if needed.
9. **Seed data:** if the feature needs sample data, update `backend/reservations/management/commands/seed.py`.

## 9. Current status

**Done**
- Full backend: auth (JWT), spaces, availability, reservations with all booking rules, admin reservations (filters, CSV, cancel), user management, stats, seed command
- 22 automated backend tests, all passing (booking rules, overlaps, limits, permissions, cancel rules, CSV export, deactivation, auth)
- Full frontend: all student and admin pages, responsive layout, loading/empty/error states, confirmation dialogs
- Checked at desktop (1280px) and phone (390px) widths

**Not tested yet**
- **MySQL:** everything so far was tested on SQLite. XAMPP's bundled MariaDB 10.4 is too old for our Django version (it needs MariaDB 10.6+ or MySQL 8), so we still need to run `migrate` + `seed` on a newer MySQL/MariaDB and click through the app once.
- No automated frontend tests; the frontend has only been checked by hand.
- Not tested on real phones yet, only in a phone-sized browser window.

**Known limitations**
- No email notifications (confirmations, reminders, password reset by email). Password resets are done by an admin, who gets a temporary password to share.
- Lists aren't paginated; fine for one library, but very large histories would get slow.
- Tokens are stored in `localStorage`, and changing a password doesn't log out other devices until their tokens expire (refresh tokens last 1 day).
- Times are in 30-minute steps in the UI and the server uses the `TIME_ZONE` setting (Asia/Manila).
- The sample passwords are weak on purpose; never use them on a real deployment.

**Next steps**
- **Week 3: Risk & User Testing.** Run UAT with 3–5 campus users (students + library staff), record bugs and risks, and fix what comes up. Also test MySQL properly.
- **Week 4: Deployment & Closure.** Deploy (set `DJANGO_DEBUG=False`, a real `DJANGO_SECRET_KEY`, `ALLOWED_HOSTS`, MySQL, and serve the built frontend from `npm run build`), replace the sample accounts with real ones, hand the system over to the library, write the user documentation and present the retrospective.
