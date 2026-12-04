# Event Planner

Plan your events on a calendar or as a list, filter them by importance and search by keyword.

**Live demo:** https://event-planner-one-zeta.vercel.app — register with an email or sign in with Google.

![Month calendar with important and critical events highlighted](docs/screenshots/calendar.png)

|                                                              |                                                                                        |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| ![Upcoming events grouped by day](docs/screenshots/list.png) | ![Editing an event](docs/screenshots/event-dialog.png)                                 |
| ![Sign-in page](docs/screenshots/login.png)                  | <img src="docs/screenshots/calendar-mobile.png" alt="Calendar on a phone" width="260"> |

## Features

- Create, edit and delete events: title, start and optional end, or all day, description, importance
  (normal, important, critical). An event in progress stays among the upcoming ones until it ends.
- Month, week and day calendar views, and a day-grouped, paginated list of upcoming and past events.
  The view and the shown date are in the URL, so a reload or a shared link opens the same period.
- Drag an event in the calendar to move it, or its edge to change its length; if saving fails, it
  goes back.
- Repeating events: daily, weekly, monthly or yearly, every 1 to 30 periods, until a chosen day, up
  to 366 events per series. Times are counted in the browser's time zone, so 10:00 stays 10:00
  across DST changes; a monthly series on the 31st falls on the last day of shorter months. Editing
  or deleting a repeating event asks whether it is this event or all of them; dragging moves only
  the one event. A repeat icon marks them in the calendar and the list.
- Importance filter and keyword search over title and description, kept in the URL.
- Sign-in with email and password or with Google; every user sees only their own events, except
  those someone chose to share with them.
- Read-only sharing by email, opt-in per event or for a whole series. The recipient sees the event
  in the calendar and the list, marked "Shared by <owner>", once they sign in with that email and
  verify it; they can't change or move it, only remove it from their own calendar. The owner sees
  who has it and can revoke each address. The answer is the same whether the address has an
  account, nothing is emailed, an event goes to at most 20 addresses, and sharing is limited to 30
  times an hour. Editing all events of a series keeps its series-wide shares.
- Password guessing is throttled in Postgres, shared by every serverless instance: 5 failed sign-ins
  per email and IP and 30 per IP in 15 minutes, 5 registrations per IP an hour. The limit is never
  on the email alone, so nobody can lock another user out.
- Account deletion from the account menu, confirmed by typing the account's email; it removes the
  user's events too.
- Password reset by email (when email is configured): a single-use link that works for 30 minutes.
  The answer is the same whether or not the account exists, and requests are limited to 3 per email
  and IP and 5 per IP an hour. A reset signs the account out on every device.
- Email verification (when email is configured): registration sends a single-use link valid for 24
  hours, and a password reset verifies the address too. Unverified users can use the app; a banner
  offers to resend the link, 3 times an hour.
- Email reminders (when email and the scheduler are configured): 10 minutes, 1 hour or 1 day before
  an event, also for each event of a series. Moving an event or changing its reminder sends it
  again; a reminder that couldn't go out by an hour after the start is dropped. A failed send is
  retried on the next two runs.

## Security

- **Access control in the data layer.** Every action goes through a session check, and every query
  filters by the session's user id, never by an id from the client. Another user's event answers
  `NOT_FOUND`, so its existence isn't revealed. Shared events are readable only; every write stays
  owner-only.
- **Passwords** are hashed with argon2id and never leave the server: queries select explicit fields,
  and `passwordHash` is never among them. Sign-in for an unknown email still runs a hash check, so
  the response time doesn't tell which emails are registered.
- **Brute force and abuse.** Sign-in, registration, password reset, verification links and sharing
  are rate-limited in Postgres, shared by every serverless instance, and never keyed on an email
  alone, so nobody can lock another user out. Each user can hold up to 1000 events.
- **No account enumeration.** Password reset and sharing give the same answer whether the address
  has an account.
- **Sessions** are JWTs that last 7 days. Each request checks the account in the database, so
  deleting it or resetting its password signs it out on every device.
- **Email links** carry a random 32-byte token. Only its sha256 is stored, and each link works once
  and expires (30 minutes for a reset, 24 hours for verification). Links are built on `APP_URL`,
  never on the request's Host header. Google signs in to a password account only after its email is
  verified, which closes pre-registration takeover.
- **Input** is validated with zod on the server, with the same schema the form uses. Every string
  has a maximum length, lists are paginated (20 per page), and a calendar range is capped.
- **Browser hardening.** Each page gets a Content Security Policy with a per-request nonce, so an
  injected `<script>` doesn't run. `frame-ancestors 'none'` stops clickjacking. The app also sends
  `nosniff`, a strict referrer policy and a permissions policy. Next.js server actions reject
  cross-origin posts.
- **Secrets and config.** The environment is validated by a zod schema at startup, and the app won't
  start with a partial config. No secrets are in the repository. Server-action logging is off, so
  passwords don't reach the dev logs. The cron endpoint compares its bearer token in constant time.
- **Supply chain.** `pnpm audit` is clean, and CI must pass (format, lint, typecheck, tests, build)
  before anything merges to the protected `main`.

## Stack

Next.js 16 (App Router) · TypeScript · MUI 9 and MUI X date pickers · FullCalendar 7 · tRPC 11 ·
Auth.js v5 (JWT sessions) · Prisma 7 · PostgreSQL 17 · zod · react-hook-form · nuqs · Vitest

## Run locally

Needs Node 22, pnpm and Docker.

```bash
pnpm install
cp .env.example .env          # then set AUTH_SECRET: openssl rand -base64 33
docker compose up -d          # Postgres on port 5441
pnpm db:deploy                # apply migrations
pnpm db:seed                  # optional: demo account with sample events
pnpm dev                      # http://localhost:3000
```

The seed creates `demo@example.com` with the password `demo-password` and events around today's date.
Running it again resets that account. It refuses to run against any database that is not on localhost.

### Google sign-in

Optional: without credentials the Google button is hidden. Create an OAuth client of type "Web
application" in Google Cloud, add the redirect URI `http://localhost:3000/api/auth/callback/google` and
set `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` in `.env`.

### Email

Optional: set `RESEND_API_KEY`, `EMAIL_FROM` and `APP_URL` together, or none of them; the app refuses
to start with only some. Email goes through Resend's HTTP API. `EMAIL_FROM` must be on a domain
verified in Resend (without one, Resend delivers only to the account owner's address). Links in emails
are built on `APP_URL`, never on the request's Host header, which a client can forge.

### Reminders

Optional, and needs email: set `CRON_SECRET` (at least 32 characters, `openssl rand -base64 33`).
Without it, or without email, the "Remind me" field is hidden and `/api/cron/reminders` answers 404.
The endpoint sends the reminders that are due when it is called with
`Authorization: Bearer <CRON_SECRET>`, and answers with counts (`sent`, `failed`, `deferred`).
Locally, call it by hand:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/reminders
```

Each run claims up to 100 due reminders in one conditional `UPDATE`, so overlapping runs never send
one twice. A run that stops before sending loses its claimed reminders rather than sending them
twice; a failed send goes back to the queue, three attempts in all.

## Scripts

| Command          | What it does                                      |
| ---------------- | ------------------------------------------------- |
| `pnpm lint`      | ESLint with type-aware rules, no warnings allowed |
| `pnpm typecheck` | `tsc --noEmit`                                    |
| `pnpm test`      | Vitest against a real Postgres (`planner_test`)   |
| `pnpm build`     | Production build                                  |
| `pnpm format`    | Prettier                                          |

CI runs the format check, lint, typecheck, tests and build on every pull request.

## Structure

```
src/
  app/          routes: (auth) sign-in, registration, forgot and reset password; (app) calendar and
                list; verify-email, privacy; api/auth (Auth.js), api/cron/reminders
  features/
    auth/       schemas, server actions, users, password reset, email verification, forms
    events/     schemas, server actions, queries, repeat rules, sharing, reminders, calendar and
                list components
  server/       env validation, database client, auth, tRPC setup, rate limits, email, single-use
                tokens
  proxy.ts      per-request CSP nonce on every page; sends guests to the sign-in page
prisma/         schema, migrations, local seed
tests/          shared test setup; tests sit next to the code they cover
```

## Design decisions

- **Writes are server actions, reads are not.** Each write is a tRPC procedure wrapped as a
  `'use server'` action. Every export of such a file is a public endpoint, so reads live in `server-only`
  modules called from server components instead.
- **Access control is in the data layer.** The proxy redirect is only a convenience. Every procedure and
  query checks the session and filters by its user id; another user's event answers `NOT_FOUND`.
  Reads also take events shared with the user's verified email, in the same query; writes stay
  owner-only, so a recipient's edit finds no event. A share follows the address, not an account,
  so an unverified account with someone else's email never sees it.
- **One schema per input.** The same zod schema validates the form in the browser and the action on the
  server.
- **No auth database adapter.** Sessions are JWTs that last a week. Each request checks that the
  account still exists and that its password wasn't reset after the token was issued, so deleting
  the account or resetting its password signs it out on every device. A Google user is created or matched by verified email
  at sign-in. Google signs in to a password account only once that account has verified its email:
  until then, someone could have registered another person's address first to wait for them to arrive.
- **Times are stored in UTC** and shown in the browser's time zone.
- **A series is stored as plain events.** Each occurrence is its own row linked to its series, so
  search, the importance filter, paging and drag-and-drop work on them unchanged, and one event can
  be edited alone. The cost is a cap on series length. Editing all events makes the series again from
  the edited one, which undoes earlier single-event changes; the dialog says so.

## Deployment

Vercel with Neon Postgres. The `vercel-build` script applies migrations before building, using
`DATABASE_URL_UNPOOLED` when it is set. Only `main` is deployed. Production needs `DATABASE_URL`,
`AUTH_SECRET` and, for Google sign-in, `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET`, with
`https://<domain>/api/auth/callback/google` added to the OAuth client. Email needs `RESEND_API_KEY`,
`EMAIL_FROM` and `APP_URL=https://<domain>`.

Reminders run from the GitHub Actions workflow `.github/workflows/reminders.yml` every 10 minutes
(Vercel's Hobby plan allows a cron job once a day). Set `CRON_SECRET` in the Vercel project's
environment variables and, with the same value, as the repository's Actions secret `CRON_SECRET`;
set the repository variable `APP_URL=https://<domain>`. Run the workflow by hand from the Actions
tab to check it. GitHub can start scheduled runs some minutes late, so a reminder may arrive late too.

## Not done

- Reminders by email only, one per event, and they give the time in UTC: the server doesn't know
  the user's time zone. Resend's rate limit isn't paced, so a run with many due reminders can see
  sends refused and retried.
- Shared editing, sharing with groups or by link, and telling the recipient by email. Reminders go
  to the owner only, never to recipients. The owner's calendar doesn't mark which of their events
  are shared; the share dialog lists it. A recipient removing an event shared for a whole series
  removes only that one occurrence.
- The live demo has no verified email domain in Resend, so its emails (reset, verification,
  reminders) reach only the Resend account owner's address.
- The interface is in English only.
- Two-factor sign-in, and cleanup of accounts that never verify their email.
- Open-ended series, rules like "every second Tuesday" or "weekdays only", and "this and following
  events" edits.
- Multi-day all-day events: the form makes an all-day event one day long.
- Changing the password while signed in: only the reset by email sets a new one.
- Without email configured, password accounts can't be verified, so Google can't sign in to them.
