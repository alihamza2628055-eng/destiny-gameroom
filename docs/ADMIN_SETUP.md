# Admin Setup — Destiny Gameroom

Admins manage games, promotions, players, support tickets, reports, and
push notifications from the admin dashboard. The first admin must be created
by hand in Supabase; after that, admins are managed from the dashboard.

## 1. Sign up the first account on the site

1. Open the site (locally `http://localhost:3000`, or the production URL).
2. Sign up with the email address that will own the lounge. Use a strong,
   unique password and an email you control.
3. Confirm the email if confirmation is on (see
   [SUPABASE_SETUP.md](./SUPABASE_SETUP.md)).
4. Sign in. The account starts with role `customer`.

## 2. Promote the first account to super_admin

There is no "make me admin" button on the site, by design. Promote the
account directly in Supabase. Replace `yourname` with the account's username
(usernames are set at sign-up; if you did not set one, Supabase generated
one like `player_ab12cd34` — find it in **Table Editor → profiles**).

### Step A — set the profile role

In the Supabase Dashboard, open **SQL Editor** and run:

```sql
update public.profiles
set role = 'super_admin'
where username = 'yourname';
```

Check the result: it should say `1 row updated`. If it says `0 rows`, the
username is wrong — look it up in **Table Editor → profiles**.

### Step B — add the admin record

```sql
insert into public.admin_users (user_id, role)
select id, 'super_admin' from public.profiles
where username = 'yourname'
on conflict (user_id) do update set role = 'super_admin';
```

Both rows matter: `profiles.role` is what the app checks for admin access
(`is_admin()` / `is_super_admin()`), and `admin_users` is the admin roster
the dashboard lists and manages. A super_admin needs both.

> **Do it by user id, not by email, if you prefer.** Find the user's id in
> **Authentication → Users**, then use `where id = 'the-uuid-here'` in Step
> A and `values ('the-uuid-here', 'super_admin')` in Step B.

## 3. Verify

1. Sign out and sign in again (the session token needs to refresh to pick up
   the new role).
2. Open the admin dashboard. You should see the admin sections: games,
   promotions, players, support, reports, notifications, and admin
   management.
3. If the dashboard still says you are not an admin, re-check that both SQL
   statements updated a row, then sign out and in again.

## 4. Granting and revoking admins (from the dashboard)

Once the first super_admin exists, all further admin management happens in
the admin dashboard — no more SQL.

- **Grant admin:** a super_admin opens the admin management section, picks a
  player, and sets their role to `admin`. The player gets admin access on
  their next sign-in.
- **Grant super_admin:** only an existing super_admin can do this. Treat it
  as handing over the keys: a super_admin can promote, demote, and remove
  other admins.
- **Revoke admin:** a super_admin sets the admin's role back to `customer`
  (or removes them from the admin roster). The change applies on their next
  sign-in; if they are signed in right now, ask them to sign out and back in.
- **Demote a super_admin:** only another super_admin can do this. There
  should always be at least one active super_admin — never demote the last
  one, or nobody can manage admins afterwards. If that happens, the only fix
  is the SQL in step 2, run by someone with Supabase Dashboard access.

## 5. Admin vs super-admin permissions

| Capability | Admin | Super admin |
| --- | --- | --- |
| View dashboard, players, games, promotions | Yes | Yes |
| Create / edit / disable games and promotions | Yes | Yes |
| View and reply to support tickets | Yes | Yes |
| Suspend and restore player accounts | Yes | Yes |
| Review reports and take action | Yes | Yes |
| Send push notifications to players | Yes | Yes |
| View the admin roster | Yes | Yes |
| Grant or revoke the `admin` role | No | Yes |
| Grant or revoke the `super_admin` role | No | Yes |
| Add or remove admins from `admin_users` | No | Yes |

Notes:

- "Suspend" sets a player's `profiles.status` to `suspended`. A suspended
  player cannot play, message, or use the lounge until an admin restores
  them. Suspending is reversible; deleting an account is not offered from
  the dashboard.
- Admins can never change their own role from the dashboard, and a normal
  profile update can never change `role` or `status` — the database blocks
  it with a trigger. Role changes only happen through the super-admin flow
  above.
- RLS policies enforce all of this in the database, not just in the UI. An
  admin who opens the browser console cannot do anything their role does
  not allow.

## 6. Security notes

- **Change the first admin's password** to a strong, unique one, and turn
  on a second factor wherever the email account supports it. The admin
  account is the most valuable target in the system.
- **Never share the service-role key.** `SUPABASE_SERVICE_ROLE_KEY` bypasses
  all RLS. It lives only in `.env.local` (local) and in Vercel environment
  variables (production). If it is ever pasted into chat, a screenshot, a
  ticket, or a public repo, rotate it immediately in Supabase → Project
  Settings → API → **Rotate service_role key**, then update the env vars
  and redeploy.
- **Rotate VAPID keys if they leak.** Generate a new pair with
  `npx web-push generate-vapid-keys`, update `VAPID_PUBLIC_KEY`,
  `VAPID_PRIVATE_KEY`, and `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (the two public
  values must match), and redeploy. Existing push subscriptions stop
  working and players re-subscribe automatically on their next visit.
- **Least privilege for admins.** Give the `admin` role only to people who
  need it, and `super_admin` only to the owner and one trusted backup.
- **Audit after an incident.** If an admin account is compromised, revoke
  the role, force a password reset, check the support tickets and player
  list for changes made while it was compromised, and rotate the VAPID keys
  if any push was sent.
- **Keep the Supabase Dashboard access tight.** Anyone with dashboard
  access can run the SQL in step 2 and make themselves super_admin. Only
  the owner should have it.

Next: [PWA Install](./PWA_INSTALL.md) · [Testing Checklist](./TESTING_CHECKLIST.md)
