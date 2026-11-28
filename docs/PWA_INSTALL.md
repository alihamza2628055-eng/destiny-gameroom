# Installing Destiny Gameroom (PWA)

Destiny Gameroom is a Progressive Web App (PWA). You can install it on your
phone or computer like a regular app — home-screen icon, full-screen
opening, and it keeps working when your connection drops. No app store
download is needed.

## Android (Chrome)

1. Open Destiny Gameroom in Chrome.
2. A gold **Install app** banner appears at the bottom of the screen. Tap
   it, then confirm.
3. If the banner does not appear, tap the browser menu (three dots, top
   right) and choose **Install app** (or **Add to Home screen**).
4. The Destiny icon (gold spade on navy) appears on your home screen. Tap
   it to open the lounge full-screen.

## iPhone / iPad (Safari)

Safari does not show an install banner, so installation is manual:

1. Open Destiny Gameroom in **Safari** (it must be Safari, not Chrome or
   another browser).
2. Tap the **Share** button — the square with an arrow pointing up, at the
   bottom of the screen (iPhone) or the top (iPad).
3. Scroll down the share sheet and tap **Add to Home Screen**.
4. Tap **Add** (top right). The Destiny icon appears on your home screen.

### iOS limitations (worth knowing before you install)

- **Push notifications need iOS 16.4 or later**, and they only work after
  the app has been added to the Home Screen. On iOS 16.3 or older, there are
  no push notifications at all — you will still get in-app notifications
  when you open the lounge.
- **No floating chat bubbles** on iOS. Messages arrive as normal
  notifications (iOS 16.4+) or in the app.
- Safari must be the browser used for the install. Installing from Chrome
  on iOS does not create a real PWA.
- Storage on iOS is more limited than on Android; the app caches the shell
  and recent pages, not the whole site.

## Desktop (Chrome / Edge)

1. Open Destiny Gameroom in Chrome or Edge.
2. Click the **install icon** in the address bar (a small monitor with a
   down arrow), or open the browser menu (three dots) and choose **Install
   Destiny Gameroom** / **Apps → Install**.
3. Confirm. The app opens in its own window and appears in your Start menu
   / Applications, like any desktop app.

Firefox and Safari on desktop do not offer a full install prompt; you can
still bookmark the site.

## Offline behavior

- **What works offline:** opening the installed app, the offline page, and
  any page you have already visited while online (the service worker caches
  visited pages and all static assets).
- **What does not work offline:** signing in, loading games, sending
  messages, or anything that needs the server. You will see the "You are
  offline" page with a **Try again** button instead of a blank error.
- The first visit must happen **while online** — the service worker can only
  cache the app after it has loaded once.

## Updating the app

There is nothing to update manually:

- Every time you open the app, the service worker checks for a new version
  in the background. When one is ready, it takes over on your next visit.
- If you think you are seeing an old version, close the app completely and
  reopen it. On a browser tab, a hard refresh (`Ctrl/Cmd + Shift + R`) also
  works.
- Uninstalling removes the icon and the cached data. Your account, points,
  friends, and messages live on the server and are unaffected — sign in
  again after reinstalling and everything is still there.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| No install banner on Android | The site must be served over HTTPS, and you must have visited it at least once. Use the browser menu → **Install app** instead. If that is also missing, the browser may already consider the app installed. |
| "Add to Home Screen" is missing on iPhone | You are not in Safari, or the phone is in Private Browsing. Open the site in normal Safari and try again. |
| The app opens but shows "You are offline" | The device has no connection, or the first visit never completed while online. Reconnect and reload once. |
| Notifications never arrive on iPhone | Check iOS is 16.4+, the app was added to the Home Screen from Safari, and notifications are allowed in iOS Settings → Destiny Gameroom → Notifications. |
| The icon is the wrong image after an update | iOS and Android cache the icon. Remove the app from the Home Screen and reinstall it. |

Related: [Testing Checklist](./TESTING_CHECKLIST.md) (PWA section) ·
[README](../README.md)
