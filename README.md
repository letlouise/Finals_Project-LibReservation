# LibReserve

**Library Seat & Study Room Reservation Portal**: a web portal where students of Dalubhasaan ng Lungsod ng Lucena can check which library seats and study rooms are free and reserve them, and where library staff can manage spaces, bookings and accounts.

Group 2 project.

## Group members

- **Peñaredonda, Kim David D.** (Project Manager)
- **Capuno, Marianne Mae S.**
- **Ancaja, John Louise J.**

## Features

**Students**
- Register and log in (with a show/hide password toggle)
- Check availability by date and time, filtered by type (seat or study room) and minimum capacity
- Colour-coded status for every space: Available (green), Booked (red), Unavailable (gray), with capacity and the day's taken time slots
- Reserve a space; the end time can't be at or before the start time
- Confirmation message after booking, with the new booking highlighted
- My Reservations: upcoming and history, status badges (Confirmed / Completed / Cancelled) and a Cancel button with a confirmation dialog
- My Account: edit profile and change password

**Admin (library staff)**
- Dashboard: add, edit, open/close (toggle) and delete spaces
- All reservations with filters (student, space, status, date range), CSV export and cancel
- Overview: bookings today, upcoming bookings, spaces open, spaces in use right now, most booked spaces (30 days) and today's schedule
- Users: search, activate/deactivate (deactivating cancels their future bookings), change role, reset password

**Booking rules** (checked by the server): no overlapping bookings for the same space (back-to-back is fine), a student can't book two places at the same time, library hours 8:00 AM–8:00 PM, max 4 hours per booking, up to 14 days ahead, no past times, max 3 upcoming bookings per student, and closed spaces can't be booked.

## Tech stack

| Part | Tools |
|---|---|
| Backend | Python, Django, Django REST Framework, Simple JWT, django-cors-headers |
| Database | MySQL / MariaDB (via `.env`), or SQLite for quick local testing |
| Frontend | React, Vite, Tailwind CSS, React Router, axios |

## Setup

You need **Python 3.11+** and **Node.js 20+**. Open two terminals: one for the backend, one for the frontend.

### 1. Backend (`backend/`)

```bash
cd backend

python -m venv venv
venv\Scripts\activate            # Windows
# source venv/bin/activate       # macOS / Linux

pip install -r requirements.txt

copy .env.example .env           # Windows
# cp .env.example .env           # macOS / Linux
```

Then pick a database in `backend/.env`.

**Option A: SQLite (easiest, nothing to install).** Set `DB_ENGINE=sqlite`. A `db.sqlite3` file is created in `backend/` automatically.

**Option B: MySQL / MariaDB (XAMPP).**
1. You need **MySQL 8.0.11+ or MariaDB 10.6+**. The MariaDB that comes with XAMPP 8.2 is **10.4, which is too old**: `migrate` stops with *"MariaDB 10.6 or later is required"*. Either install MySQL 8 / MariaDB 10.11 separately, or replace XAMPP's `mysql` folder with a newer MariaDB.
2. Start the database server and create the database once (phpMyAdmin → *New*, or the MySQL console):
   ```sql
   CREATE DATABASE libreserve CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```
3. In `backend/.env` keep `DB_ENGINE=mysql` and set `DB_USER`, `DB_PASSWORD`, `DB_HOST` and `DB_PORT` (XAMPP defaults: `root`, empty password, `127.0.0.1`, `3306`).

Create the tables, load the sample data and start the API:

```bash
python manage.py migrate
python manage.py seed            # sample accounts, 8 spaces, bookings around today's date
python manage.py runserver       # http://localhost:8000
```

You can run `seed` again any time. It resets the sample accounts and rebuilds their bookings so the dates stay current.

### 2. Frontend (`frontend/`)

```bash
cd frontend
npm install
copy .env.example .env           # Windows  (cp on macOS / Linux)
npm run dev                      # http://localhost:5173
```

`VITE_API_URL` in `frontend/.env` should point to the API (default `http://localhost:8000/api`). If the frontend runs on a different address, add it to `CORS_ALLOWED_ORIGINS` in `backend/.env`.

### Tests

```bash
cd backend
python manage.py test
```

## Sample accounts

| Role | Email | Password |
|---|---|---|
| Admin | admin@library.edu | admin123 |
| Student | marianne@student.edu | student123 |
| Student | john@student.edu | student123 |
| Student | kim@student.edu | student123 |

These are for local testing only. New student accounts need a stronger password (at least 8 characters, not only numbers).

## Folder structure

```
libreserve/
├── backend/                  Django + DRF API
│   ├── config/               settings, URLs, booking rule settings
│   ├── accounts/             custom user model, login/register, user management
│   ├── spaces/               Space model, space CRUD, availability
│   └── reservations/         Reservation model, booking rules, admin API, seed command
├── frontend/                 React + Vite + Tailwind app
│   ├── public/               school seal
│   └── src/
│       ├── api/              axios client (JWT + auto refresh), error helpers
│       ├── components/       navbar, route guards, form controls, dialogs
│       ├── context/          auth and toast providers
│       ├── pages/            student pages
│       └── pages/admin/      admin pages
├── context.md                full project details for the group
└── *.pdf                     project charter and Week 2 submission
```

See **[context.md](context.md)** for the full project details: scope, architecture, data models, booking rules, API, design and status.
"# Finals_Project-LibReservation" 
