# Implement Strength Web

Serve the static files in public/ over HTTPS. The app uses Supabase email/password accounts, private cloud saves and a per-account browser cache. No build is required.

## Existing athletes

Choose **Continue on this device** or **Open existing browser log** to train without signing in. These logs stay in the browser until you choose **Profile → Sign in to sync**. Clearing browser data before syncing erases local logs.

Open the updated app on the same domain, browser and device that held your log. Create an account, confirm your email and sign in. Accept the prompt to move your profile, photo, units, catalog, events and workouts. The app stores the log under the signed-in account on this device before it removes the old browser keys. Wait for **Saved to your account** in Profile before clearing site data or switching devices.

Cancel leaves the old data in place. Use **Profile → Move old browser data** later on that browser. If the account already has data, moving the old log replaces the whole account log after confirmation. **Profile → Import an older backup** also accepts version 1 Android or web files. There is no automatic sync with the native Android app.

## Sync

Sign in online at least once. Subsequent offline edits are queued locally. The app retries on reconnect and checks for changes when reopened or refocused on a browsing screen. Use **Profile → Check for updates** to refresh manually. If both devices changed, choose which complete log to keep. There is no automatic merge. Sign out on shared devices after sync completes.

The Pro preview switch is for testing. There is no billing or server-side entitlement check. Story sharing renders 1080 × 1920 PNG or video locally. MP4 is preferred with WebM fallback. Original audio is included when Web Audio is supported. Keep the tab open during real-time rendering. Use Save for a download or Share on devices with native file sharing. Attached story media is not uploaded.

## Setup and release

- The dedicated implement-strength-web project already has supabase/schema.sql applied. For a fresh project run it once in SQL Editor and replace the URL and publishable key in public/account.js. Never ship a secret or service role key.
- Enable email/password and email confirmation. In Supabase Authentication → URL Configuration, set Site URL to https://implementstrengthweb.vercel.app and allow that origin with a trailing slash plus http://127.0.0.1:8080/ for development. Verify signup and password reset on the deployed domain. Configure production SMTP before public registration.
- Run `python3 -m http.server 8080 --bind 127.0.0.1 --directory public` and visit http://127.0.0.1:8080/. For Vercel select Other, public as output directory and no build command. Keep the existing deployment domain for browser migration.
- Increment the cache version in public/sw.js for asset changes. Close old tabs after deployment and reopen online.
- The vendored SDK is the unmodified dist/umd/supabase.js from @supabase/supabase-js 2.121.0. Its license is in public/vendor/.

## Regression test

With the local server running, Chrome installed and Playwright available to Node, run `node tests/accounts.cjs`. The browser uses the real SDK with simulated Auth and REST responses. It exercises the account transition, offline queue, conflicts, backup import, lift tracking, chart, media downloads and mobile/desktop layout without touching live accounts.
