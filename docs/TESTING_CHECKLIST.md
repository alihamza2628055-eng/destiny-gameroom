# Testing Checklist — Destiny Gameroom

Work through this list before every release. Check each item off only when
the expected result is actually observed — never from memory. Items marked
**manual** need a real browser or phone; the rest can be checked locally.

Set up two test accounts (Player A and Player B) and one admin account
before starting. Use `http://localhost:3000` unless an item says otherwise.

## Auth flows

- [ ] Sign up with a new email → account created, confirmation email sent
  (if confirm-email is on), profile row created with role `customer`.
  **Expected:** the new player lands on the home page signed in (or on a
  "check your email" screen when confirmation is on).
- [ ] Sign up with an email that already exists → clear error, no duplicate
  account created.
- [ ] Sign in with the correct password → signed in, session persists after
  a page reload.
- [ ] Sign in with the wrong password → clear error, still signed out.
- [ ] Sign out → session cleared, protected pages redirect to sign-in.
- [ ] Password reset: request a reset, click the email link → reset form
  opens, new password works, old password stops working.
- [ ] Protected pages (messages, profile settings, admin) redirect to
  sign-in when logged out.
- [ ] Sign-up validation: weak/short password and invalid email are
  rejected with a readable message.

## Profiles and avatars

- [ ] Edit display name / full name → saved and shown everywhere (header,
  friends list, messages).
- [ ] Set a username → saved; a second player cannot take the same username
  (case-insensitive).
- [ ] Upload an avatar photo → image appears on the profile and in messages;
  the file lands in the `avatars` Storage bucket.
- [ ] Avatar upload rejects a non-image file with a readable error.
- [ ] Profile page shows points balance, daily spin state, and friend list.
- [ ] Viewing another player's profile shows their public info only (no
  email, no settings).

## Devices

- [ ] Sign in from a second browser/device → the new device appears in the
  device list with a name, browser/OS, and last-seen time.
- [ ] Presence: while Player A is signed in, Player B sees them as online;
  after ~60 seconds of inactivity / sign-out, they show as offline.
- [ ] Remove a device from the device list → that session is signed out and
  the device disappears from the list.

## Home, games, and daily spin

- [ ] Home page loads without sign-in and shows active games and active
  promotions; inactive games and promotions are hidden.
- [ ] Game cards link out to the game's URL (external link review: every
  game URL is a real destination, not a placeholder).
- [ ] Daily spin: first claim of the day awards points (1, 2, 5, 10, or 15)
  and the balance increases; a second claim the same day is refused with
  "already claimed" (one spin per player per day, enforced in the database).
- [ ] Points balance never goes below zero and only ever increases from the
  spin.
- [ ] Promotions show their title, description, and expiry; expired
  promotions do not appear.

## Friends

- [ ] Player A sends a friend request to Player B → B sees a pending
  request with Accept / Reject.
- [ ] B accepts → both players appear in each other's friend list.
- [ ] B rejects → no friendship is created, and A can send a new request.
- [ ] Cancel a pending request you sent → it disappears from B's inbox.
- [ ] Remove a friend → the friendship is gone for both players, and the
  conversation is no longer reachable from the friends list.
- [ ] Sending a friend request to yourself is rejected.
- [ ] Sending a duplicate request to someone who is already a friend (or
  already has a pending request) is rejected.

## Messaging (text, photo, voice, read receipts, block, report)

- [ ] A sends a text message to B → B receives it in the conversation, in
  order, with the correct timestamp.
- [ ] A sends a photo → the image displays in the conversation and the file
  is stored in the `message-attachments` bucket (private, not publicly
  listable).
- [ ] A sends a voice message → B can play it back in the conversation.
- [ ] Read receipts: when B opens the conversation, A's messages show as
  read; before that they show as sent/delivered.
- [ ] Messages are limited to 1–2000 characters; overlong input is refused.
- [ ] Only friends can message each other; messaging a non-friend is
  refused.
- [ ] Block: A blocks B → B can no longer message A, and A's messages from B
  stop arriving.
- [ ] Unblock: A unblocks B → messaging works again.
- [ ] Report: A reports a message or a player → a report row is created
  (status `open`) and appears in the admin reports queue.
- [ ] Message history persists across reloads and sign-out/sign-in.
- [ ] A player cannot read another player's private conversation (open the
  conversation URL directly while signed in as a third player → refused).

## Support (player and guest)

- [ ] Signed-in player opens a support ticket → ticket created (status
  `open`), visible in the player's support list and in the admin queue.
- [ ] Admin replies to a ticket → the player sees the reply; the ticket can
  move to `pending` and then `closed`.
- [ ] Guest (signed out) submits a support request → accepted with a contact
  email, and the ticket appears in the admin queue marked as a guest ticket.
- [ ] Guest support requires a valid email and a message; empty submissions
  are refused.
- [ ] A player can only see their own tickets; opening another player's
  ticket URL directly is refused.

## Push notifications

- [ ] **Manual:** on Android Chrome, allow notifications → a push
  subscription is created and stored in `push_subscriptions`.
- [ ] **Manual:** with the browser closed, an admin sends a test push →
  the notification arrives on the device, with the right title and body.
- [ ] Tapping the notification opens the app at the linked page (not just
  the home page).
- [ ] Turning notifications off in the browser removes / disables the
  subscription; no further pushes are attempted for that device.
- [ ] Push is not forced: the app never auto-prompts for notification
  permission on load; the prompt only appears when the player asks for it.
- [ ] **Manual (iOS):** on iOS 16.4+, after adding the app to the Home
  Screen from Safari, notifications work. On iOS below 16.4, the app
  explains that push is unavailable instead of failing silently.

## Admin (all sections, including suspend/restore and super-admin gating)

- [ ] Non-admin player opening any `/admin` URL is refused (redirect or
  "not authorized"), not shown the dashboard.
- [ ] Admin dashboard loads all sections: games, promotions, players,
  support, reports, notifications, admin management.
- [ ] Games: admin creates a game (inactive by default) → it does not appear
  on the home page until activated; activating it makes it appear.
- [ ] Games: admin edits a game's name/URL/description → the home page
  reflects the change; disabling it hides it again.
- [ ] Promotions: admin creates, edits, activates, and expires a promotion
  → the home page matches the active set.
- [ ] Players: admin searches/lists players and views a player's profile,
  points, and status.
- [ ] Suspend: admin suspends Player B → B cannot play, message, or use
  the lounge (clear message shown), while other players are unaffected.
- [ ] Restore: admin restores Player B → B can use the lounge again.
- [ ] Reports: admin opens a report, reviews it, and marks it `reviewed` /
  `actioned` / `dismissed`; the status and reviewer are recorded.
- [ ] Support: admin sees and replies to both player and guest tickets.
- [ ] Notifications: admin sends a push to all players, or to one player;
  delivery is recorded in `notifications`.
- [ ] Admin management (super-admin only): an `admin` opening the admin
  management section is refused; a `super_admin` can grant and revoke the
  `admin` role. See [ADMIN_SETUP.md](./ADMIN_SETUP.md).
- [ ] Admins cannot change their own role from the dashboard, and a profile
  update can never change `role` or `status` (database trigger blocks it).

## PWA (install, offline, icons)

- [ ] `/manifest.webmanifest` loads and contains name "Destiny Gameroom",
  short_name "Destiny", `display: standalone`, theme/background
  `#0A1628`, and the four icons (192, 512, maskable 512, 180).
- [ ] All four icon files exist under `/icons/` and open at the right
  dimensions (192×192, 512×512, 512×512 maskable, 180×180).
- [ ] **Manual (Android Chrome):** the gold "Install app" banner appears;
  tapping it installs the app, and the installed app opens full-screen
  with the Destiny icon.
- [ ] **Manual (Android Chrome):** after install, tapping "Install app"
  again is not offered (the app is already installed).
- [ ] **Manual (iPhone Safari):** Share → Add to Home Screen installs the
  app; the info card explains the steps when the banner cannot appear.
- [ ] **Manual (desktop Chrome/Edge):** the address-bar install icon (or
  menu → Install) installs the app into its own window.
- [ ] **Manual (offline):** with the app installed, turn on airplane mode
  and reopen the app → the cached shell loads; navigating to an unvisited
  page shows the "You are offline" page with a working **Try again**
  button (not a browser error page).
- [ ] **Manual (offline):** while offline, the manifest, icons, and
  `/_next/static/` assets load from the service-worker cache.
- [ ] Service worker registers without errors (DevTools → Application →
  Service Workers) and the cache name is `destiny-gameroom-v1`.
- [ ] After a new deploy, the app updates on the next visit (no manual cache
  clearing needed).

## Security (RLS spot checks)

- [ ] Run this from the project root and confirm the output is empty
  (no service-role key in the client bundle):

  ```bash
  npm run build
  grep -r "SUPABASE_SERVICE_ROLE_KEY\|VAPID_PRIVATE_KEY" .next/static/ || echo "clean"
  ```

  **Expected:** `clean`. Any match is a release blocker — a server-only
  secret is being shipped to browsers.

- [ ] Supabase SQL Editor, signed in as a test player (use the anon key
  context, not the service role): `select * from public.profiles` returns
  only the player's own row (and admins' rows only if the player is an
  admin). **Expected:** no other player's email or full row is visible.
- [ ] Same check for `public.messages`: a player sees only conversations
  they are part of.
- [ ] Same check for `public.push_subscriptions`: a player sees only their
  own subscriptions.
- [ ] `public.payment_methods` is readable by anyone (it only ever says
  "Not available"), and no player can update it.
- [ ] The service-role key appears nowhere in git history:
  `git log -p --all -S 'SUPABASE_SERVICE_ROLE_KEY' -- .env.local` returns
  nothing, and `.env.local` is gitignored.
- [ ] An expired / tampered session token is rejected and the player is
  signed out.

## No-money checks

Every place money could appear must show that it is **not available**.
There are no deposits, withdrawals, wagers, or cash/free-play redemptions
anywhere in the app.

- [ ] Home page payment section lists every payment method (Cash App, Chime,
  PayPal, Venmo, Bitcoin (BTC), Skrill, Bank Deposit) with status
  **"Not available"**.
- [ ] No page offers a deposit, top-up, withdrawal, cash-out, or purchase
  flow (search the UI for "deposit", "withdraw", "buy", "checkout" — none
  of these flows exist).
- [ ] Points are labelled as non-cash points everywhere they appear; no
  screen suggests points can be converted to money or prizes.
- [ ] The daily spin awards points only — no cash, no free play, no
  redeemable reward.
- [ ] Game links open external game pages; the app itself never takes a
  payment or a wager.

## Sign-off

- Tester: ____________________
- Date: ____________________
- Environment: [ ] local [ ] Vercel preview [ ] production
- Result: [ ] Pass — all boxes checked [ ] Fail — see notes below

Notes (failures, with steps to reproduce):
