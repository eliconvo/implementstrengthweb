# Implement Strength

A standalone, mobile-first web port of the Kotlin training log. HTML, CSS and JavaScript are served directly from public/. No build or account is required.

## Local use

From the extracted project root, run `python3 -m http.server 8080 --directory public` and open http://localhost:8080. Use localhost or HTTPS for offline caching, sharing and UUID generation. Opening index.html directly will not enable all features.

## Publish

Create an empty GitHub repository. Upload public/ and vercel.json alongside this README at its root. Alternatively, from this directory with GitHub CLI signed in, run the following commands.

```sh
git init -b main
git add .
git commit -m "Initial Implement Strength web app"
gh repo create implement-strength-web --private --source=. --remote=origin --push
```

Import that repository at https://vercel.com/new. Use the repository root, Other framework and public as the output directory, with no build command. Deploy. Check the dashboard and save a test lift on the production domain. Open the site online once before using offline. For releases that change cached assets, increment the version in public/sw.js and close old tabs after updating.

## Data and differences from Android

- Profile, avatar and workouts live in local browser storage per origin. Preview deployments and different browsers have separate data. Clearing site data can erase all entries.
- Export JSON from the Android app, then use Profile → Restore on the web. Version 1 imports replace the profile and workouts after confirmation. Save a backup first. Avatar images are browser-only. There is no automatic backup to an Android folder or cloud sync.
- Profile → Enable Pro preview unlocks custom catalog entries, grouped events and charts locally. This switch is for testing only. There is no billing or entitlement server.
- PRs group by implement and lift. Measurements use normalized units, then reps, sets, date and creation time for ties. Estimated 1RM uses Epley. Fastest time uses the shortest duration as in the original.
- Share exports a portrait PNG or a silent video up to 60 seconds in a browser-supported format. Keep the tab active during rendering. Download the file if native file sharing is unavailable.
- Keep backups, .env files, signing keys and Android build files outside the repository. The source ZIP is unnecessary for deployment.

## Optional smoke test

Start the local server as above. In a second terminal, install Python Playwright and its Chromium browser with `python3 -m pip install playwright` and `python3 -m playwright install chromium`. Run `python3 tests/smoke.py` from the project root on macOS or Linux. This uses a temporary browser profile and saves test artifacts in /tmp.
