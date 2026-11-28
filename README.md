# Destiny Gameroom

A premium gaming lounge — play, connect, and get support. Players browse
games, earn non-cash points from a daily spin, add friends, message each
other (text, photo, voice), and reach support. Admins manage games,
promotions, players, tickets, reports, and push notifications from an admin
dashboard. The app is also installable as a PWA with offline support.

## Scope and hard limits

Read this first. These limits are part of the product, not missing features:

- **No real-money features. Ever.** No deposits, withdrawals, wagers,
  purchases, cash-outs, or cash/free-play redemption. Every payment method
  in the app is listed as **"Not available"** (Cash App, Chime, PayPal,
  Venmo, Bitcoin (BTC), Skrill, Bank Deposit) and the database enforces that
  status. Points are non-cash points only and can never be converted to
  money or prizes.
- **Demo mode until Supabase is wired.** Without `NEXT_PUBLIC_SUPABASE_URL`
  and `NEXT_PUBLIC_SUPABASE_ANON_KEY`, the app shows a "configure Supabase"
  panel and no data is loaded. Follow
  [docs/SUPABASE_SETUP.md](./docs/SUPABASE_SETUP.md) to go live.
- **No live deploy yet.** The first deploy is a deliberate step — see
  [docs/VERCEL_DEPLOYMENT.md](./docs/VERCEL_DEPLOYMENT.md). Nothing in this
  repo deploys or publishes itself.
- **Game links are external.** Games open on their own sites. Review every
  game URL before activating it (see the testing checklist).
- **Age and jurisdiction.** This is a gaming lounge, not a gambling site,
  but check the laws where your players live before promoting it, and keep
  the audience adults-only unless you have taken legal advice.

## Tech stack

- **Next.js 15** (App Router) + **React 19** + **TypeScript**
- **Tailwind CSS v4** (theme: navy `#0A1628`, charcoal, gold `#D6B35B`)
- **Supabase** (Postgres + Auth + Storage + Row Level Security) — the only
  backend. The service-role key is server-only; the anon key is public.
- **Web Push (VAPID)** for push notifications via `web-push`
- **PWA:** `public/manifest.webmanifest` + `public/sw.js` (dependency-free
  service worker: push handling, runtime caching, offline fallback page)

## Project structure

```text
app/
  layout.tsx          Root layout (metadata, manifest, PWA components)
  page.tsx            Home: games, promotions, daily spin, payment status
  offline/            Offline fallback page (shown by the service worker)
  api/push/           Push subscribe / send API routes
components/
  ui.tsx              Shared Button, Card, Modal, Avatar, Badge, Tabs, ...
  InstallPrompt.tsx   PWA install banner, iOS instructions, how-to modal
  PushInit.tsx        Registers /sw.js (does not auto-prompt for notifications)
  PresenceHeartbeat.tsx  Updates profiles.last_seen_at every 60s when signed in
lib/
  supabase.ts         Browser client (getBrowserSupabase, isSupabaseConfigured)
  supabase-server.ts  Server client (service-role, server only)
  push.ts             Push subscription helpers
  types.ts            Shared TypeScript types
public/
  manifest.webmanifest
  icons/              PWA icons (192, 512, maskable 512, Apple touch 180)
  sw.js               Service worker: push, caching, offline fallback
supabase/
  schema.sql          Full database schema (idempotent, safe to run twice)
docs/
  SUPABASE_SETUP.md
  VERCEL_DEPLOYMENT.md
  ADMIN_SETUP.md
  PWA_INSTALL.md
  TESTING_CHECKLIST.md
```

## Quick start

1. **Supabase setup** — create a free project, run `supabase/schema.sql`,
   create the Storage buckets, enable Email auth, set the Site URL.
   Full steps: [docs/SUPABASE_SETUP.md](./docs/SUPABASE_SETUP.md).
2. **Environment** — copy `.env.example` to `.env.local` and fill in the
   values (Supabase URL + anon key + service-role key, VAPID keys).
3. **Install and run:**

   ```bash
   npm install
   npm run dev
   ```

   Open `http://localhost:3000`. If the "configure Supabase" panel shows,
   a variable is missing — check step 2 and restart the dev server.
4. **Admin setup** — sign up, then promote the first account to
   `super_admin` with the SQL in [docs/ADMIN_SETUP.md](./docs/ADMIN_SETUP.md).
5. **Deploy** — push to GitHub and import in Vercel (dashboard, not CLI):
   [docs/VERCEL_DEPLOYMENT.md](./docs/VERCEL_DEPLOYMENT.md).

## Documentation

| Doc | What it covers |
| --- | --- |
| [docs/SUPABASE_SETUP.md](./docs/SUPABASE_SETUP.md) | Project, schema, buckets, Email auth, Site URL, keys, free-tier limits |
| [docs/VERCEL_DEPLOYMENT.md](./docs/VERCEL_DEPLOYMENT.md) | GitHub push, Vercel import, env vars, domain, post-deploy Supabase update |
| [docs/ADMIN_SETUP.md](./docs/ADMIN_SETUP.md) | First super_admin, granting/revoking admins, permissions table, security |
| [docs/PWA_INSTALL.md](./docs/PWA_INSTALL.md) | Installing on Android, iPhone, desktop; offline behavior; iOS limits |
| [docs/TESTING_CHECKLIST.md](./docs/TESTING_CHECKLIST.md) | Full pre-release checklist by phase, incl. security and no-money checks |

## Admin setup (summary)

1. Sign up on the site.
2. In Supabase SQL Editor, run:
   `update public.profiles set role = 'super_admin' where username = 'yourname';`
   and insert the matching row into `public.admin_users` (see
   [docs/ADMIN_SETUP.md](./docs/ADMIN_SETUP.md) for the exact SQL).
3. Sign out and back in. Further admins are granted from the dashboard by a
   super_admin — never share the service-role key to "make someone admin".

## PWA notes

- Installable on Android (Chrome install banner), iPhone (Safari → Share →
  Add to Home Screen), and desktop (Chrome/Edge install icon).
- Works offline after the first online visit: static assets are cached
  cache-first, visited pages are cached, and anything else falls back to
  the `/offline` page.
- Push notifications work on Android and desktop, and on iOS 16.4+ only
  after the app is added to the Home Screen. The app never auto-prompts for
  notification permission.
- The service worker is dependency-free (no Workbox). To force every player
  onto a new cache after a big change, bump `CACHE_NAME` in `public/sw.js`.

## Testing

Run through [docs/TESTING_CHECKLIST.md](./docs/TESTING_CHECKLIST.md)
before every release. It covers auth, profiles, devices, games, friends,
messaging (text/photo/voice/read receipts/block/report), support (player and
guest), push (including closed-browser delivery), admin (including
suspend/restore and super-admin gating), PWA, security (RLS spot checks and
a grep that proves no service-role key ships in the client bundle), and the
no-money checks.

Type-check without building:

```bash
npx tsc --noEmit
```

## Safety and legal notes

- **Age/jurisdiction:** confirm the lounge is lawful for your audience and
  location before promoting it. Keep it adults-only unless you have taken
  legal advice.
- **Link review:** every game URL is an external destination. Review each
  one before activating it, and re-check links regularly — a game site can
  change hands.
- **Promotions are display-only.** A promotion is a banner with a title,
  description, and expiry. It never grants money, credit, or a redeemable
  reward.
- **Reports and blocking exist for a reason.** Players can block and report
  each other; admins review reports and can suspend accounts. Use those
  tools — an unmoderated lounge does not stay a good one.
- **Secrets:** the service-role key and VAPID private key are server-only.
  If either leaks, rotate it immediately (see
  [docs/ADMIN_SETUP.md](./docs/ADMIN_SETUP.md)).
