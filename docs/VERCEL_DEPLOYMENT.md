# Vercel Deployment — Destiny Gameroom

Deploy Destiny Gameroom to Vercel from GitHub, using the Vercel dashboard.
This guide does **not** use the Vercel CLI or API. Do not deploy until
Supabase is set up ([SUPABASE_SETUP.md](./SUPABASE_SETUP.md)) and you have
the keys ready.

> **No live deploy exists yet.** The first deploy is a deliberate step, not
> something that happens automatically by pushing to GitHub.

## 1. Push the code to GitHub

From the project root:

```bash
git init
git add .
git commit -m "Destiny Gameroom — initial deploy"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/destiny-gameroom.git
git push -u origin main
```

Notes:

- `.env.local` is gitignored. Check `git status` before committing and make
  sure no `.env.local` or key file is listed. If one is, stop and fix
  `.gitignore` before pushing.
- If the repository already exists, skip `git init` and `git remote add` and
  just commit and push.

## 2. Import the project in Vercel

1. Go to [vercel.com](https://vercel.com) and sign in.
2. Click **Add New → Project**.
3. Click **Import** next to the `destiny-gameroom` GitHub repository. If it
   is not listed, click **Adjust GitHub App Permissions** and grant Vercel
   access to the repo.
4. Vercel auto-detects Next.js. Leave the defaults:
   - Framework Preset: **Next.js**
   - Root Directory: `./` (the project root)
   - Build Command: `next build`
   - Output Directory: (leave blank, Next.js default)
5. **Do not click Deploy yet.** Set the environment variables first (step 3).

## 3. Set the environment variables

On the same import screen, expand **Environment Variables** and add each
variable below. Copy the values from your local `.env.local` (or from the
Supabase Dashboard and your VAPID key pair). Select **Production** for all
of them; also tick **Preview** and **Development** if you want preview
deployments to work.

| Variable | Server-only? | Where it comes from |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | No (public) | Supabase → Project Settings → API → Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | No (public) | Supabase → Project Settings → API → anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | **Yes — server only** | Supabase → Project Settings → API → service_role key |
| `VAPID_PUBLIC_KEY` | No (public, used by the server to identify itself) | `npx web-push generate-vapid-keys` |
| `VAPID_PRIVATE_KEY` | **Yes — server only** | Same key pair as above |
| `VAPID_SUBJECT` | No (an identifier, e.g. `mailto:admin@example.com`) | Your contact email |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | No (public) | **Same value as `VAPID_PUBLIC_KEY`** — the browser needs the public key to subscribe to push |

Rules:

- Anything marked **server-only** must never be a `NEXT_PUBLIC_` variable.
  `SUPABASE_SERVICE_ROLE_KEY` and `VAPID_PRIVATE_KEY` bypass security
  controls; if they leak into the client bundle, rotate them immediately.
- `NEXT_PUBLIC_VAPID_PUBLIC_KEY` and `VAPID_PUBLIC_KEY` are the **same
  public key**, in two variables, because one is read by server code and
  one by browser code. If they differ, push subscriptions fail.
- After changing any variable, you must **redeploy** (Deployments → ⋯ →
  Redeploy) for it to take effect.

## 4. Deploy

1. Click **Deploy**.
2. Wait for the build. A first build takes 1–3 minutes.
3. When it finishes, Vercel shows a live URL such as
   `https://destiny-gameroom.vercel.app`. Open it and check:
   - The home page loads (no "configure Supabase" panel).
   - You can sign up and sign in.
   - The PWA manifest loads at `/manifest.webmanifest`.
   - The service worker registers (DevTools → Application → Service Workers).

## 5. Set the production domain

1. In the Vercel Dashboard, open the project → **Settings → Domains**.
2. Add your domain (for example `destiny-gameroom.com`) and follow Vercel's
   DNS instructions (add the `A` / `CNAME` records at your registrar).
3. Vercel provisions HTTPS automatically. Wait for the domain to show
   **Valid Configuration**.

If you do not have a custom domain yet, the default
`https://destiny-gameroom.vercel.app` URL works fine. HTTPS is required for
the PWA install prompt and for push notifications; Vercel provides it by
default.

## 6. Update Supabase after deploy (do not skip)

The moment the production URL exists, update Supabase to trust it:

1. Supabase Dashboard → **Authentication → URL Configuration**.
2. Set **Site URL** to the production URL (your custom domain, or the
   `.vercel.app` URL).
3. Add the production URLs to **Redirect URLs** (see
   [SUPABASE_SETUP.md](./SUPABASE_SETUP.md), step 5):
   - `https://YOUR-PRODUCTION-DOMAIN/**`
   - `https://YOUR-PRODUCTION-DOMAIN/auth/reset-password`
   - `https://YOUR-PRODUCTION-DOMAIN/auth/login`
4. Save. Test a password reset end-to-end: the email link must land on the
   production site, not `localhost`.

## 7. Troubleshooting

| Problem | Fix |
| --- | --- |
| "Configure Supabase" panel on the live site | An env var is missing or wrong in Vercel. Check **Settings → Environment Variables**, fix the value, then **Redeploy**. Env changes never apply to an existing deployment. |
| Build fails with a TypeScript / lint error | Check the build log for the first error and its file. Fix it locally, verify with `npx tsc --noEmit`, commit, and push — Vercel rebuilds automatically. |
| Build fails with "Module not found" | A dependency is missing from `package.json`, or an import points at a file that does not exist. Fix locally and push. |
| Sign-up / sign-in fails on the live site only | Supabase Site URL / Redirect URLs still point at `localhost`. See step 6. |
| Push notifications do not work on the live site | Check that `NEXT_PUBLIC_VAPID_PUBLIC_KEY` equals `VAPID_PUBLIC_KEY`, and that the site is served over HTTPS. See [PWA_INSTALL.md](./PWA_INSTALL.md). |
| The app shows a stale version after a deploy | The service worker caches the app shell. See the next section. |

### Service worker caching after a deploy

`public/sw.js` caches `/_next/static/` assets, the manifest, and icons
(cache-first), and caches visited pages for offline use. Two things follow:

1. **Old assets are safe.** Next.js fingerprints `/_next/static/` files, so
   a new deploy gets new file names; the old cached files are never served
   for the new version.
2. **A stale app shell is possible for a few minutes.** The service worker
   updates in the background and the new version takes over on the next
   visit (the worker calls `skipWaiting()` and `clients.claim()`). If a
   player reports seeing the old version, tell them to close the tab
   completely and reopen the app, or hard-refresh once. Do **not** tell
   players to "clear site data" unless nothing else works — that also wipes
   their push subscription.

When the app changes in a way that must reach every player immediately,
bump `CACHE_NAME` in `public/sw.js` (for example `destiny-gameroom-v2`).
The new worker deletes all old caches on activation.

### Rollback

If a deploy breaks the site, open **Deployments** in the Vercel Dashboard,
find the last good deployment, click **⋯ → Promote to Production**. No code
changes are needed.

Next: [Admin Setup](./ADMIN_SETUP.md) · [Testing Checklist](./TESTING_CHECKLIST.md)
