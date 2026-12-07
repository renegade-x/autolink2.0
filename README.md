# AutoLink 2.0

**A car rental marketplace for Pakistan.** Independent dealerships list their cars; customers find, compare and book them, with honest availability and no surprises in price.

AutoLink 2.0 is a full rebuild on **PostgreSQL, Express, React and Node (PERN)**, written in JavaScript.

> **Status:** in active development. Phases 0-16 are complete: tooling, shared rules, database, server core, auth, the client foundation (design system, layouts, login and sign-up), and dealership and vehicle management (onboarding, dealership profile, fleet table, five-step car form), and photo upload (up to 10 per car, resized to three WebP sizes, reorder, cover, iPhone HEIC converted in the browser), search and car detail (home search, filters and sorting in the URL, trip totals on every card, availability calendar and live price breakdown), and booking and checkout (instant or request bookings, simulated card or cash at pickup, no double bookings even under concurrent requests, confirmation and a printable receipt), and the booking lifecycle (dealers accept or decline requests within 24 hours, mark pickup and return with odometer readings and an extra-km charge, customers cancel free until 24 hours before pickup, unanswered requests expire automatically with the card refunded, and every booking has a timeline), and in-app notifications (a bell with an unread count that refreshes every 30 seconds, written in the same transaction as the change it reports), and favourites and compare (a heart on every card and car page with a Saved cars page, and up to three cars side by side with the best value in each row highlighted, in a link anyone can open), and reviews and trust (customers rate a completed trip overall and on four aspects within 30 days, dealers reply publicly, and every car and dealership shows its ratings, reviews and response numbers on a public dealership page), and the complete dealer dashboard (an Overview with requests, today's pickups and returns, utilisation, earnings against last month, rating and alerts; a fleet calendar where dragging across free days blocks them; and earnings by month, by car and by payment method with a CSV download), and the admin panel (search users and listings, suspend or reactivate an account, which signs it out everywhere at once, and remove a listing, which cancels its open bookings with refunds and tells the customers and the dealer), and a quality pass (load tests on 10,000 cars and 50,000 bookings with search p95 52 ms, Lighthouse accessibility 99-100, keyboard-only booking, backup and restore, and recovery after a database outage). Docker is next. See [Roadmap](#roadmap).

---

## Why AutoLink

Renting from a small dealer usually means phone calls, WhatsApp photos, prices that change on the phone and no way to know if the car is really free. Dealers, in turn, track fleets in notebooks and double-book by accident. AutoLink is built around four promises:

1. **Honest availability.** A car shown as free on your dates really is. The database makes double bookings impossible, even under concurrent requests.
2. **No surprises in price.** Trip total, deposit, included kilometres and extra-km fee are shown before you book, and the total is identical on the search card, car page, checkout and receipt.
3. **Trust you can see.** Every car shows its dealership, address, rating breakdown and the dealer's track record.
4. **One dashboard for dealers.** Listings, photos, availability, requests, bookings, earnings and reviews in one place.

## Features

**Customers**

- Search by city and dates, **self-drive or with a driver**; filter by price, category, transmission, fuel, seats, features and instant book; sort and paginate. Every filter lives in the URL, so results can be shared.
- Cards show the **trip total** for your dates, ratings, trip count, the dealership and "Great deal" / "Instant book" badges.
- Car page with gallery, specs, features, rules of the car, availability calendar, reviews and a live price breakdown.
- **Compare** up to three cars side by side, with differences highlighted.
- Book instantly or send a request; simulated checkout (card or cash at pickup) with a printable receipt.
- My Bookings with a status timeline, free cancellation until 24 hours before pickup, reviews with four aspect ratings, favourites and in-app notifications.

**Dealers**

- Dealership profile shown on every listing (logo, name, area and city).
- Five-step listing form with up to 10 photos per car (JPG, PNG, WebP, AVIF; iPhone HEIC converted in the browser), drag-to-reorder and cover selection.
- Requests to accept or decline, a full booking lifecycle with odometer readings and automatic extra-km charges, blackout dates, a fleet calendar, an earnings chart with CSV export, and review replies.

**Admins**

- Search every user and listing, suspend or reactivate accounts (a suspension ends every session at once) and remove listings (open bookings are cancelled and refunded, and everyone affected is told).

**Out of scope:** real payments, email/SMS, maps, chat, multiple currencies, native apps and hourly rentals.

## Business rules at a glance

| Rule                    | Value                                                                               |
| ----------------------- | ----------------------------------------------------------------------------------- |
| Currency                | Whole Pakistani rupees (PKR), shown as `Rs 13,300`                                  |
| Time zone for all dates | Asia/Karachi                                                                        |
| Rental length           | 1 to 30 whole days, both dates inclusive; pickup today or later                     |
| Handover                | No same-day handover: a car returned on the 10th is next bookable from the 11th     |
| Length discounts        | Weekly rate from 7 days, monthly rate from 28 days (car subtotal only)              |
| Trip total              | `price/day × days − discount + driver fee × days`; deposit shown separately         |
| Extra km                | `max(0, km driven − km/day × days) × fee per km`, charged at return                 |
| Free cancellation       | Until 24 hours before 00:00 (Karachi) on the pickup date                            |
| Requests                | Expire if the dealer does not answer within 24 hours                                |
| Booking states          | `pending → confirmed → active → completed`, plus `declined`, `cancelled`, `expired` |

## Tech stack

| Layer      | Choice                                                                            |
| ---------- | --------------------------------------------------------------------------------- |
| Runtime    | Node.js 24 LTS, ES modules, JavaScript with JSDoc (no TypeScript)                 |
| API        | Express 5, `pg` with hand-written parameterised SQL (no ORM), `node-pg-migrate`   |
| Database   | PostgreSQL 16+ (`btree_gist` exclusion constraints, `citext`)                     |
| Validation | `zod` schemas shared by client and server                                         |
| Auth       | `bcrypt`, JWT in an httpOnly cookie                                               |
| Client     | React 19, Vite, React Router, TanStack Query v5, react-hook-form, Tailwind CSS v4 |
| Dates      | `date-fns` + `@date-fns/tz`                                                       |
| Uploads    | `multer`, `sharp` (WebP at 400/800/1600 px), `file-type`                          |
| Logging    | `pino`                                                                            |
| Tests      | Vitest, Supertest, React Testing Library                                          |
| Tooling    | npm workspaces, ESLint 10, Prettier, concurrently                                 |

## How it is built

- **Modular monolith.** One Express process organised by feature module (auth, vehicles, bookings, reviews, notifications, dealer, admin, ...). Inside a module: routes → controller → service → repository. Modules talk to each other only through their `index.js` or domain events, and ESLint enforces it.
- **One source of truth for rules.** `packages/shared` holds the constants, zod schemas, the `quote()` price calculator, the booking status machine and the date and money formatters. The browser and the API import the same code, so validation and prices cannot disagree.
- **The database guards integrity.** Foreign keys, CHECK constraints and a PostgreSQL exclusion constraint on `daterange(start, end, '[]')` make overlapping bookings impossible. Booking and blackout creation lock the vehicle row, and bookings carry an idempotency key so a double click never books twice.
- **Price snapshots.** Each booking stores every price input, so later price changes never alter past bookings.
- **Runs locally first.** `npm run dev` with a local PostgreSQL is the primary workflow; Docker comes later as a secondary option.

## Repository layout

```
autolink-pern/
├── apps/
│   ├── server/        Express API (src/app.js builds the app, src/index.js starts it)
│   └── client/        React + Vite web app
├── packages/
│   └── shared/        @autolink/shared: constants, schemas, pricing, status machine, dates, formatters
├── scripts/           Helper scripts (database reset, backups, load tests as they land)
├── eslint.config.js   Lint rules, including module boundaries
├── vitest.config.js   Runs every workspace's tests
└── .env.example       All environment variables
```

## Getting started (Windows, PowerShell)

### 1. Prerequisites

- [Node.js 24 LTS](https://nodejs.org/) (includes npm 11)
- [PostgreSQL 16 or newer](https://www.postgresql.org/download/windows/) (pgAdmin is optional)
- Git

### 2. Create the database role and databases

In pgAdmin's Query Tool (connected as `postgres`), or with `psql -U postgres`:

```sql
CREATE ROLE autolink WITH LOGIN PASSWORD 'autolink';
CREATE DATABASE autolink OWNER autolink;
CREATE DATABASE autolink_test OWNER autolink;
```

Use a different password if you like; just match it in `.env`.

### 3. Configure and install

```powershell
git clone https://github.com/renegade-x/autolink2.0.git
cd autolink2.0
Copy-Item .env.example .env
npm install
```

Edit `.env` and set `JWT_SECRET` to a long random value:

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

### 4. Create the schema and demo data

```powershell
npm run db:reset
```

This drops everything in the `autolink` database, runs the migrations and loads a deterministic demo data set (6 dealerships, 40 cars, about 390 bookings in every status, reviews and notifications) with a real photo of each car model in `uploads/` (sources and licences in `db/seed/photos/CREDITS.md`). It refuses to run when `NODE_ENV=production` or when the database is not on this machine.

### 5. Run

```powershell
npm run dev
```

- Web app: <http://localhost:5173>
- API: <http://localhost:4000> (the web app proxies `/api` and `/uploads` to it)
- Health checks: `GET /api/health` (process is up) and `GET /api/ready` (database reachable, 503 otherwise)
- Accounts: `POST /api/auth/signup`, `POST /api/auth/login` (`remember` keeps you signed in for 30 days), `POST /api/auth/logout`, `GET /api/auth/me`; profile at `PATCH /api/users/me`, `PATCH /api/users/me/password`, `POST /api/users/me/avatar`. The session is an httpOnly cookie.

The API checks every variable in `.env` at start-up and exits with a list of what to fix if something is missing or invalid.

### Demo accounts (local development only)

| Role     | Email                               | Password                              |
| -------- | ----------------------------------- | ------------------------------------- |
| Admin    | `admin@autolink.test`               | `SEED_ADMIN_PASSWORD` from `.env`     |
| Dealer   | `imran@prestige-rentals.test`       | `Dealer123` (all six dealers)         |
| Customer | `ayesha.malik@mail.test` and others | `Customer123` (see `db/seed/data.js`) |

## Scripts

| Command                                   | What it does                                                                 |
| ----------------------------------------- | ---------------------------------------------------------------------------- |
| `npm run dev`                             | Web app on :5173 and API on :4000, both reloading on change                  |
| `npm run build`                           | Production build of the web app                                              |
| `npm start`                               | Production server on :4000                                                   |
| `npm test`                                | All test suites (shared, server, client)                                     |
| `npm run lint` / `npm run lint:fix`       | ESLint                                                                       |
| `npm run format` / `npm run format:check` | Prettier                                                                     |
| `npm run db:migrate`, `db:migrate:down`   | Apply all migrations, or roll back the last one                              |
| `npm run db:seed`, `db:reset`             | Demo data; reset drops, migrates and seeds, and refuses to run in production |
| `npm run db:seed:load`                    | Demo data plus a load set (10,000 cars, 50,000 bookings)                     |
| `npm run loadtest`, `lighthouse`          | API load tests (production server on :4000) and Lighthouse page audits       |
| `npm run db:backup`                       | Database dump and a copy of `uploads/` into `backups/<stamp>`                |
| `npm run db:restore -- <stamp>`           | Restores that backup (refuses to run in production)                          |
| `npm run admin:create`                    | Creates an admin account (asks on the terminal; works in production)         |

Backups use `pg_dump` and `psql`. If they are not on your PATH, set `PG_BIN` in `.env` to PostgreSQL's `bin` folder (for example `C:\Program Files\PostgreSQL\17\bin`).

## Deploying

The seed never runs in production, so set up a live server like this:

1. Use `NODE_ENV=production`, a new random `JWT_SECRET`, and `TRUST_PROXY` set to the number of proxies (load balancer, CDN) in front of the API. Without it, rate limits ignore `X-Forwarded-For`.
2. Connect to PostgreSQL over TLS. `DATABASE_SSL` defaults to `verify-full` for a remote database in production; add `DATABASE_CA_FILE` if your provider uses its own certificate authority. Do not put `sslmode` in `DATABASE_URL`.
3. Give the API a role that can only read and write rows (`DATABASE_URL`), and run `npm run db:migrate` as the schema owner (`MIGRATION_DATABASE_URL`). The SQL is in `db/roles.example.sql`.
4. Put `UPLOAD_DIR` on a persistent volume. The server refuses to start if it cannot write there. Back it up along with the database (`npm run db:backup` copies both).
5. Create the first admin with `npm run admin:create`.

## Testing

```powershell
npm test
```

- **Shared rules:** every validation limit, the 6/7/27/28-day discount thresholds, rounding, every booking status transition for every role, and date handling around Karachi midnight. These tests run with the machine time zone set to New York to prove business dates never depend on where the code runs.
- **Database:** the test run rebuilds `autolink_test` from the migrations, then checks that the constraints reject bad data: overlapping and same-day-handover bookings, overlapping blackouts, out-of-range review scores, duplicate emails in a different case, inconsistent prices, a second cover photo and more.
- **Server core:** environment validation, transactions and domain events against the test database, error responses (`{ error, code, details }`, 404 for unknown routes and malformed ids, 422 field details, 500s that never leak internals), security headers, and the module-boundary lint rule.
- **Auth and users:** every sign-up rule, duplicate emails, generic login errors, cookie flags and remember-me lifetime, forged tokens, role checks (403), suspended users, sessions ending after a password change, avatar content checks and rate limits (429).
- **Dealerships and vehicles:** a dealer cannot read or change another dealer's car (403 on every route), publishing is blocked with one clear reason per problem (incomplete profile, no photos, missing fields), price limits at each edge, the driver fee rule, status changes (archive refused while bookings are open), duplicates and fleet paging.
- **Photos:** files are checked by content (a renamed PDF is refused even with a `.jpg` name), rotated, stripped of EXIF and GPS data and saved in three sizes; the 11th photo is refused and its files removed; parallel uploads get distinct positions; reordering always leaves exactly one cover; a live car cannot lose its last photo.
- **Search and quotes:** cars with a pending, confirmed or active booking or a blackout in the range are hidden (others are not), a return on the pickup day counts as a clash, filters combine, unknown sort orders are refused, card totals and `POST /quotes` both equal the shared `quote()`, and the "Great deal" edge at 10% below the average.
- **Bookings:** 20 customers booking the same car and dates at the same moment produce exactly one booking and 19 clear 409s; the same idempotency key twice (even at once) gives one booking; past dates, 31 days, a driver on a self-drive-only car and bad card numbers are refused (422); paused cars and dates touching a booking or blackout are refused (409); instant bookings are confirmed with the card paid, requests wait with the card authorised, cash is due at pickup; only the customer and the owning dealer can read a booking, and only the customer the receipt.
- **Booking lifecycle:** every status change for every role is allowed or refused exactly as the shared status machine says; strangers, other dealers and admins get 403; free cancellation closes exactly 24 hours before 00:00 Karachi on the pickup day; pickup is refused before the start date; the extra-km charge and a return reading below the pickup reading; card refunds and cash voids; the expiry job expires only requests older than 24 hours, and three copies running at once still expire each request once.
- **Notifications:** every booking change creates exactly one notification for the right person with the right link (new requests and cancellations by customers go to the dealer; answers, trip updates and expiries to the customer; a reminder to the dealer 2 hours before a request expires); a rolled-back change leaves no notification, and a failed notification rolls the change back; users only ever see and mark their own.
- **Favourites and compare:** saving and removing a car twice changes nothing (idempotent); only live cars can be saved, and a paused car stays saved but hidden until it is live again; each customer sees only their own list, and dealers and guests are refused; compare returns the cars in link order with features and rules, reports cars that are no longer live, and refuses 1 or 4 ids, a repeated id and a malformed id (422).
- **Reviews and trust:** only the customer of a completed trip can review it, once (two at once still give one review), and only for 30 days after it was completed; scores and comment limits (422); only the owning dealer replies, and editing a reply does not notify again; public lists never show full names or booking ids; dealership averages and star counts, and the response rate and average response time worked out on fixed data (answered and expired requests in the last 90 days only, instant bookings left out).
- **Dealer dashboard:** utilisation and earnings worked out on fixed data (blackout days removed from available days, requests and cancelled trips left out, a trip across the month edge clipped, earnings dated by return date with extra-km charges); the earnings CSV columns, quoting and protection against spreadsheet formulas; a blackout over a booking or request is refused (409), as is one over another blackout; calendar and earnings range limits; only the owning dealer sees or changes their calendar and blackouts.
- **Client:** components (button loading state, input error wiring, tab keyboard navigation, modal focus trap, pagination), the login redirect rules, route guards, the login form (shared validation, server errors on fields, network failure), logout from protected pages, the 404 page, the onboarding guard, server errors on dealership fields, the car form's driver-fee rule and changed-fields-only saves, fleet status actions and table sorting, and the photo uploader (a per-file error while other files upload, retry, HEIC conversion, the 10-photo limit, replace and remove), the date picker (past and booked days, the 30-day limit, no range across a booked day), the price breakdown, search state in the URL and the results page filters, and checkout (sign-in redirect, card checks before sending, cash, a network retry reusing the idempotency key, a 409 shown as written with other dates offered, the receipt and its print button), and the booking lifecycle (which actions each side gets and why one is blocked, the late-cancel reason, a required decline reason, the live extra-km preview, API errors on the odometer field, the requests countdown, and list tabs and filters kept in the URL), and notifications (the unread badge, polling every 30 seconds and pausing in a hidden tab, opening one marks it read, mark all read), and favourites and compare (the heart fills at once and goes back with a message when saving fails, guests are sent to log in, dealers see no heart, the Saved page and its empty state, the tray refusing a 4th car with a message, picks kept for the browser tab, the best value per row with ties, "differences only" kept in the URL, removing a car from the link, and links with too few, too many or unavailable cars), and reviews (the form needs every score, sends the right body and shows server errors on the right field or as written, the closed-window note, "Show more reviews", the public dealership page and its not-found page, and the dealer's replies: post, edit, an empty reply refused, filters kept in the URL), and the dealer dashboard (stat cards and their comparisons, alert links, calendar bars and links, blocking dates by keyboard or by dragging with a 409 shown as written, removing a blackout, week and month windows, the earnings split, table and CSV link, and a backwards date range refused without a request).

Interactive elements carry stable `id`, `name` and `data-testid` attributes, ready for a browser end-to-end suite later.

## Conventions

- Conventional Commits (`feat(bookings): ...`, `fix(search): ...`, `chore: ...`).
- Money is always an integer number of rupees, formatted only with `formatPKR()`.
- "Today" and all business dates use Asia/Karachi through the shared date helpers.
- SQL is parameterised; sort columns come from a whitelist.
- Secrets live only in `.env`, which is never committed.

## Roadmap

| #   | Phase                                                   | Status  |
| --- | ------------------------------------------------------- | ------- |
| 0   | Repository and tooling                                  | ✅ Done |
| 1   | Shared package: rules, pricing, status machine, schemas | ✅ Done |
| 2   | Database: migrations, constraints, seed, reset          | ✅ Done |
| 3   | Server core: config, errors, logging, health            | ✅ Done |
| 4   | Auth and users                                          | ✅ Done |
| 5   | Client foundation and design system                     | ✅ Done |
| 6   | Dealerships and vehicle management                      | ✅ Done |
| 7   | Image upload                                            | ✅ Done |
| 8   | Search and car detail                                   | ✅ Done |
| 9   | Booking creation and checkout                           | ✅ Done |
| 10  | Booking lifecycle                                       | ✅ Done |
| 11  | Notifications                                           | ✅ Done |
| 12  | Favourites and compare                                  | ✅ Done |
| 13  | Reviews, ratings and trust                              | ✅ Done |
| 14  | Dealer dashboard                                        | ✅ Done |
| 15  | Admin panel                                             | ✅ Done |
| 16  | Quality pass: performance, accessibility, load tests    | ✅ Done |
| 17  | Docker                                                  | Next    |

## Author

Muhammad Hassan Khan
