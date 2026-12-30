# Ramadan Journey 2027 — Standalone Plain HTML/JS Folder

A **zero-build, drop-in** version of Ramadan Journey 2027 built with plain HTML, CSS, and vanilla JavaScript — ready to upload straight into `quranworldview.com` (cPanel, WordPress static folder, GitHub Pages, Netlify, S3, or opened locally).

## Files Inside
- `index.html` — Complete page structure (Sign-In / Niyyah gate, Mushaf, audio player, drills, lanterns, community voices, preview dock)
- `styles.css` — Full Twilight Heirloom theme (no Tailwind or build step required)
- `data/constants.js` — Weekly themes, sky palettes, reciters, Arabic scripts, preset cities, and test account credentials
- `data/ramadan-days.js` — All 30 complete, verbatim Qur'anic ayats (Day 1 includes test YouTube video `YmPa0XuYqwY`) + curated community voices
- `js/atmosphere.js` — Living sky canvas, palms/olive/cypress horizon, astronomical crescent moon, and fanous lanterns
- `js/app.js` — All interactive logic (localStorage persistence, prayer countdown, audio player, wire matching drill, ember ignition, constellation finale)
- `ramadan-2027-ayahs-sheet.csv` — 30-day ayah & theme tally sheet (UTF-8, Excel/Google Sheets ready)

## How to Use on Your Website
1. Upload the entire `standalone-ramadan-2027/` folder to any directory on your server (e.g., `quranworldview.com/ramadan-2027/`).
2. Open `index.html` in a browser — no `npm`, React, or bundler needed.

## Test Account
- **Email:** `test@quranworldview.com`
- **Password:** `Ramadan2027`
- Quick buttons on the Sign-In card let you either **Enter as test user** (skips registration) or **Try registration** (walks through the Day 1 niyyah gate, which disappears permanently once completed).

## Customizing Content
- **Add YouTube Video IDs (Days 2–30):** Edit `data/ramadan-days.js` and add `"youtubeId": "YOUR_ID"` to any day object.
- **Swap Auth / Database to your own backend:** Replace the `localStorage` helpers (`loadState`, `saveState`, `loadSession`, `saveSession`, `saveUserVoices`) at the top of `js/app.js` with your site's own API or Firebase calls.
- **Remove test account credentials before public launch:** Delete the `.test-creds-box` block in `index.html` and wire your site's real login inside `loginForm.onsubmit` in `js/app.js`.
