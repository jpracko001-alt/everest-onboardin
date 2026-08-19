# Everest Agent Onboarding

A self-hosted web app for onboarding insurance agents at Everest. Agents log
in, complete their profile, and upload their four required documents (NIPR
PDB report, driver's license, bank information, SSN card). Admins get a
dashboard to track every agent's status, review and verify/reject each
document, and manage agency (company) records.

## Why zero dependencies

This app is built entirely on Node.js's built-in modules — `node:http`,
`node:sqlite`, `node:crypto` — with no `npm install` required. That was a
deliberate choice, not just a workaround for a sandboxed build environment:
a lot of the organizations that need something like this run behind
restrictive network/firewall policies where `npm install` in production is
either blocked or a security-review headache. This app runs anywhere Node.js
runs, with `git clone` (or copy the folder) + `node server.js`. It also means
there's a small, fully-auditable surface of code handling SSNs and bank
documents — nothing pulled from the npm registry to review.

**Requirement:** Node.js **v22.5.0 or newer** (needed for the built-in
`node:sqlite` module). Check with `node -v`. If you're on an older Node, see
"Upgrading Node" below.

## Quick start

```bash
cd everest-onboarding
cp .env.example .env
# Edit .env: set SESSION_SECRET and ENCRYPTION_KEY (see comments in the file
# for the one-line commands that generate secure random values), and set
# ADMIN_NAME / ADMIN_EMAIL / ADMIN_PASSWORD (or leave blank to be prompted).

npm run create-admin   # creates your first admin login
npm start               # starts the server on http://localhost:3000
```

Then:

- Admin: go to `/admin/login`
- Invite an agent from the admin dashboard ("+ Invite Agent") — it generates
  a one-time link. Since this app has no email service wired up, copy that
  link and send it to the agent yourself (email, text, etc.). See "Adding
  email" below if you want it sent automatically.
- Agent: opens the invite link, sets a password, fills out their profile,
  and uploads their four documents.
- Admin: reviews each document (Verify / Reject with a note) and moves the
  agent through Invited → Docs Submitted → Under Review → Approved/Rejected.

## What's included

- **A live, interactive dashboard, on both sides.** Admin and agent pages
  are app shells that fetch from a small JSON API (`/api/admin/*`,
  `/api/agent/*`) and update in place — filtering, sorting, searching,
  document uploads, status changes, and document verify/reject all happen
  without a page reload. Charts (pipeline funnel, document-status
  breakdown, a 30-day invite sparkline, a per-agent progress gauge, and a
  shared status stepper) are hand-built SVG/HTML — no charting library —
  following a validated, colorblind-safe palette (see
  `public/js/charts.js`). Every server-rendered page still works with
  JavaScript off (forms post normally); the JS layer is there for a fast,
  no-reload experience, not a requirement.
- **Admin dashboard** — live stat tiles, an onboarding-pipeline funnel
  chart, a document-status-by-type breakdown, an invites-over-time
  sparkline, an instant client-side searchable/sortable agent table, and a
  slide-over drill-down panel per agent (status stepper, status change,
  document verify/reject with notes, SSN reveal-on-demand — masked by
  default, every reveal logged — and full status history), plus CSV
  export and agency/company management.
- **Agent portal** — a single onboarding home showing a live status
  stepper (Invited → Profile → Docs Submitted → Under Review → Approved),
  a progress gauge, and all four document upload/replace cards with
  live status badges and reviewer notes on rejection. A separate page
  handles the full profile form (mirrors your PreciseTech Agent
  Onboarding spreadsheet: personal info, NIPR#, address, reporting agent,
  commission details).
- **Security basics** — passwords hashed with scrypt, SSNs encrypted at
  rest (AES-256-GCM), session cookies are HttpOnly + SameSite, CSRF tokens
  on every form *and* every API call (sent as an `X-CSRF-Token` header),
  login rate-limiting, uploaded files restricted to PDF/JPG/PNG at 10MB,
  and documents are only ever served through an authenticated route
  (never as static files).

## Project layout

```
server.js              Entry point — HTTP server + routing
src/
  db.js                 SQLite schema (agents, companies, documents, status_history, ...)
  queries.js              Shared data-access layer — SSR pages and the JSON API
                           call the same functions, so a status transition or a
                           document review only has one implementation to trust.
  crypto.js              Password hashing + SSN encryption
  session.js, http.js     Sessions, cookies, CSRF, response helpers
  router.js, body.js      Tiny router + multipart/form + JSON body parsing
  routes/
    authRoutes.js          Login/logout, invite-link registration
    adminRoutes.js          Admin SSR pages (dashboard shell, agent detail
                             fallback page, invite form, agency management)
    agentRoutes.js          Agent SSR pages (dashboard shell, profile form)
    fileRoutes.js            Authenticated document download/streaming
    apiRoutes.js              JSON API the dashboards run on (/api/admin/*, /api/agent/*)
  views/                  Server-rendered HTML (plain JS template functions)
public/
  css/style.css            Styling, incl. the data-viz token set
  js/
    api.js                  fetch + CSRF + toast helper shared by both dashboards
    charts.js                Dependency-free chart primitives (funnel, doc
                              breakdown, sparkline, gauge, status stepper)
    adminDashboard.js         Drives /admin: stats, charts, table, drill-down panel
    agentPortal.js             Drives /agent: stepper, gauge, document uploads
data/                    SQLite DB file + uploaded documents (gitignored)
scripts/create-admin.js  CLI to bootstrap the first admin account
```

## Deploying for real use

This runs as a single Node process, so it fits almost any host: a small VPS,
Render, Railway, Fly.io, an internal server, or a Docker container (a
`Dockerfile` is included). A few things to set up before agents are handling
live SSNs and bank documents through it:

1. **HTTPS.** Put it behind a reverse proxy (nginx, Caddy, or your host's
   built-in TLS) and set `COOKIE_SECURE=true` in `.env` once HTTPS is live.
2. **Real secrets.** Generate fresh `SESSION_SECRET` and `ENCRYPTION_KEY`
   values for production (commands are in `.env.example`) — don't reuse the
   ones from local testing.
3. **Back up `data/everest.db` and `data/uploads/`.** That's the entire
   database and document store. A nightly backup job (or your host's disk
   snapshotting) covers it.
4. **Review your data-handling obligations.** This app encrypts SSNs at
   rest and keeps uploaded documents behind authentication, but you (or
   your compliance/legal team) should confirm this setup satisfies your
   organization's policies for handling SSNs, bank account details, and
   driver's license images — e.g. data retention limits, who's allowed
   admin access, and any state/federal requirements that apply to your
   agency.
5. **Multiple admins.** Run `npm run create-admin` again (with different
   values) for each additional Everest staff member who needs admin access.

### Adding email invites

Right now invite links are generated and shown to the admin to copy/send
manually. If you want them emailed automatically, the integration point is
`src/routes/adminRoutes.js` — after `insertAgentStmt.run(...)`, send
`inviteUrl` through your mail provider's API (SendGrid, Postmark, SMTP,
etc.) instead of (or in addition to) rendering it on screen.

### Upgrading Node

If your host is on an older Node.js version, either update Node to 22.5+
(the built-in SQLite module needs it), or swap `src/db.js`'s use of
`node:sqlite` for a driver package like `better-sqlite3` — the rest of the
app talks to `db.prepare(...).run/get/all(...)`, which is the same API
`better-sqlite3` exposes, so the change is isolated to that one file.

## Data model

Mirrors your PreciseTech Agent Onboarding spreadsheet:

- **companies** — one row per agency (name, address, tax ID, contact,
  commission level/advance settings).
- **agents** — one row per agent, with all the fields from the "Agents"
  sheet (name, DOB, SSN [encrypted], NIPR#, address, agent type, reporting
  agent, commission assignment/advances, agent code) plus onboarding state
  (`status`, invite token, login credentials).
- **documents** — one row per uploaded file (PDB report, driver's license,
  bank info, SSN card), each with its own status (submitted/verified/
  rejected) and reviewer notes.
- **status_history** — full audit trail of every status change, who made
  it, and any notes.

## Local development

```bash
npm start   # node server.js — no build step, no watch mode needed for this size of app
```

The SQLite DB lives at `data/everest.db`; delete it (server stopped) to
start over from a clean slate, then re-run `npm run create-admin`.
