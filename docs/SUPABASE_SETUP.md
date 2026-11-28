# Supabase Setup — Destiny Gameroom

This guide wires Destiny Gameroom to a Supabase project. It is the first
step of the quick start in the [README](../README.md). Nothing here costs
money: everything uses the Supabase free tier.

> **Do not create a Supabase project, or paste real keys anywhere, until you
> are ready to go live.** Until then the app runs in demo mode with a
> "configure Supabase" panel. See the README for what demo mode means.

## 1. Create the project (free tier)

1. Go to [supabase.com](https://supabase.com) and sign in (or create an
   account).
2. Click **New project**.
3. Pick an organisation (create one if you do not have one).
4. Name the project `destiny-gameroom` (any name works; this one keeps it
   obvious).
5. Set a strong **database password** and save it somewhere safe (a password
   manager, not a chat message). You need it if you ever connect directly to
   Postgres.
6. Pick the region closest to your players (for a US audience, US East is a
   good default).
7. Click **Create new project** and wait for provisioning (usually 1–2
   minutes).

## 2. Run the schema (`supabase/schema.sql`)

The schema creates every table, function, trigger, and Row Level Security
(RLS) policy the app needs: profiles, games, promotions, payment methods
(all "Not available"), reward balances, daily spin history, chat, friends,
conversations, messages, support tickets, notifications, push subscriptions,
admin users, devices, reports, and more.

1. In the Supabase Dashboard, open **SQL Editor** (left sidebar).
2. Click **New query**.
3. Open `supabase/schema.sql` from this repo, copy the whole file, and paste
   it into the editor.
4. Click **Run** (or press `Ctrl/Cmd + Enter`).
5. The run should finish with no errors. If a statement reports "already
   exists", that is expected on a re-run: **the script is idempotent and
   safe to run twice**. It uses `create table if not exists`, `drop policy
   if exists`, and `create or replace function` throughout, so re-running it
   repairs a partial run instead of breaking anything.

### If the run fails

- **"permission denied" on a storage statement:** the storage section at
  the end of the schema is commented out on purpose (bucket creation via SQL
  needs storage-schema access, which some projects restrict). Skip it and
  create the buckets from the Dashboard instead — see step 3.
- **Any other error:** read the first error message, fix that one thing,
  and re-run the whole script. Because it is idempotent, re-running is safe.

## 3. Create the Storage buckets

Three buckets are required:

| Bucket | Visibility | Used for |
| --- | --- | --- |
| `avatars` | Public | Player profile pictures |
| `message-attachments` | Private | Photos sent in direct messages |
| `game-icons` | Public | Game artwork uploaded by admins |

### Option A — SQL (if your project allows it)

The commented-out block at the end of `supabase/schema.sql` contains the
`insert into storage.buckets ...` statements and the matching storage
policies. Uncomment that block and run it in the SQL Editor. If it fails
with a permission error, use Option B.

### Option B — Dashboard (fallback, always works)

1. In the Supabase Dashboard, open **Storage**.
2. Click **New bucket** and create each bucket:
   - `avatars` — check **Public bucket**.
   - `message-attachments` — leave **Public bucket** unchecked (private).
   - `game-icons` — check **Public bucket**.
3. Then add the storage policies. The SQL for them is in the commented-out
   block at the end of `supabase/schema.sql` (the `create policy ... on
   storage.objects` lines). Copy those lines (without the `insert into
   storage.buckets` lines) into a new SQL Editor query and run it.
   - Avatars: anyone can read; only the owner can write their own folder.
   - Message attachments: only signed-in users can read/write.
   - Game icons: anyone can read; only admins can write.

## 4. Enable Email auth

1. In the Supabase Dashboard, open **Authentication → Providers**.
2. Make sure **Email** is enabled.
3. Open **Authentication → Sign In / Providers → Email** (or
   **Authentication → Settings**, depending on the dashboard version) and
   check the confirmation setting:
   - **Confirm email: ON** is recommended for production, so accounts are
     verified before they can play or message. Players receive a confirmation
     email after signing up.
   - Turning it off makes testing faster, but do not leave it off in
     production: unverified accounts can spam sign-ups.
4. If you want password resets to work, confirm the SMTP settings under
   **Authentication → Settings → SMTP**. The default Supabase SMTP works for
   low volume; for production, add your own SMTP provider (SendGrid, Resend,
   or similar) so reset emails do not land in spam.

## 5. Set Site URL and redirect URLs

Auth emails (confirmation, password reset) link back to your site. If these
URLs are wrong, players click a link that goes nowhere.

1. Open **Authentication → URL Configuration**.
2. Set **Site URL** to your deployed site, for example
   `https://destiny-gameroom.vercel.app`. While developing locally, use
   `http://localhost:3000`.
3. Under **Redirect URLs**, add each of these (one per line):
   - `http://localhost:3000/**` (local development)
   - `https://YOUR-PRODUCTION-DOMAIN/**` (your real domain, once deployed)
   - `https://YOUR-PRODUCTION-DOMAIN/auth/reset-password`
   - `https://YOUR-PRODUCTION-DOMAIN/auth/login`
4. Save.

> **After every deploy to a new domain**, come back here and update the Site
> URL and Redirect URLs to match. This is the single most common cause of
> "the confirmation email link does not work".

## 6. Copy the keys into `.env.local`

1. In the Supabase Dashboard, open **Project Settings → API**.
2. Copy these three values:
   - **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
   - **anon / public key** → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - **service_role key** → `SUPABASE_SERVICE_ROLE_KEY` (**server only**)
3. In the project root, copy `.env.example` to `.env.local` and fill in the
   values. Never commit `.env.local` to git.
4. The anon key is safe to expose in the browser (RLS still protects the
   data). **The service-role key bypasses RLS entirely**: never put it in
   any `NEXT_PUBLIC_` variable, never ship it in client code, and never
   share it in chat or screenshots.

See [`.env.example`](../.env.example) for the full list of variables,
including the VAPID keys used for push notifications.

## 7. Verify the setup

1. Run the app locally: `npm install && npm run dev`, then open
   `http://localhost:3000`.
2. The "configure Supabase" panel should be gone.
3. Sign up with a test email and confirm the account (check your inbox, or
   confirm the user manually in **Authentication → Users** while testing).
4. Sign in. Your profile row should exist in **Table Editor → profiles**,
   with role `customer`.
5. Upload an avatar (tests the `avatars` bucket) and send a test message
   with a photo (tests the `message-attachments` bucket).

## Free-tier limits (approximate)

Supabase's free tier is generous for a lounge starting out, but it has
limits. The numbers below are approximate and change over time — **check
[Supabase pricing](https://supabase.com/pricing) for the current limits**
before you rely on them:

- Database: about 500 MB.
- Storage: about 1 GB.
- Monthly active users: about 50,000.
- Free projects pause after 7 days of inactivity and are deleted after
  90 days of inactivity. Keep the project active, or upgrade to Pro
  (about $25/month) when the lounge grows.

If you hit a limit, the Dashboard shows a clear warning. Upgrading is a
dashboard click; no code changes are needed.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| "Configure Supabase" panel still shows | `NEXT_PUBLIC_SUPABASE_URL` or `NEXT_PUBLIC_SUPABASE_ANON_KEY` is missing or wrong in `.env.local`. Restart `npm run dev` after editing env files. |
| Sign-up succeeds but sign-in fails | Email confirmation is on and the account is unconfirmed. Check the inbox, or confirm the user in **Authentication → Users**. |
| Confirmation/reset link goes to the wrong place | Site URL / Redirect URLs are wrong. See step 5. |
| Avatar upload fails | The `avatars` bucket does not exist, or its storage policies were not applied. See step 3. |
| "Row level security" / 401 errors on a table | The schema did not run fully. Re-run `supabase/schema.sql` (it is safe to run twice) and check for the first error. |
| Project paused | Free projects pause after 7 days of inactivity. Restore it from the Dashboard. |

Next: [Vercel Deployment](./VERCEL_DEPLOYMENT.md) · [Admin Setup](./ADMIN_SETUP.md)
