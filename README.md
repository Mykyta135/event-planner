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
- Importance filter and keyword search over title and description, kept in the URL.
- Sign-in with email and password or with Google; every user sees only their own events.
- Password guessing is throttled in Postgres, shared by every serverless instance: 5 failed sign-ins
  per email and IP and 30 per IP in 15 minutes, 5 registrations per IP an hour. The limit is never
  on the email alone, so nobody can lock another user out.
- Account deletion from the account menu, confirmed by typing the account's email; it removes the
  user's events too.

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
  app/          routes: (auth) sign-in and registration, (app) calendar and list
  features/
    auth/       schemas, server actions, user queries, forms
    events/     schemas, server actions, queries, calendar and list components
  server/       env validation, database client, auth, tRPC setup
  proxy.ts      sends guests to the sign-in page
prisma/         schema, migrations, local seed
tests/          shared test setup; tests sit next to the code they cover
```

## Design decisions

- **Writes are server actions, reads are not.** Each write is a tRPC procedure wrapped as a
  `'use server'` action. Every export of such a file is a public endpoint, so reads live in `server-only`
  modules called from server components instead.
- **Access control is in the data layer.** The proxy redirect is only a convenience. Every procedure and
  query checks the session and filters by its user id; another user's event answers `NOT_FOUND`.
- **One schema per input.** The same zod schema validates the form in the browser and the action on the
  server.
- **No auth database adapter.** Sessions are JWTs; a Google user is created or matched by verified email
  at sign-in. Google never signs in to an account that has a password: registration doesn't verify
  emails, so someone could register another person's address first and wait for them to arrive.
- **Times are stored in UTC** and shown in the browser's time zone.

## Deployment

Vercel with Neon Postgres. The `vercel-build` script applies migrations before building, using
`DATABASE_URL_UNPOOLED` when it is set. Only `main` is deployed. Production needs `DATABASE_URL`,
`AUTH_SECRET` and, for Google sign-in, `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET`, with
`https://<domain>/api/auth/callback/google` added to the OAuth client.

## Not done

- Recurring events, reminders, sharing.
- Multi-day all-day events: the form makes an all-day event one day long.
- Email verification and password reset.
- Revoking sessions: after an account is deleted, a session on another device stays valid until it
  expires, but it sees no events and cannot create any.
