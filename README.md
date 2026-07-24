# SiteLedger — Setup & Deployment Guide

This is a working web app for logging material buy/sell, fuel usage, labor
attendance, and machine downtime across your 4 sites (Road & Bridge, Stone
Crusher, RMC, Hot Mix Plant), with a dashboard for weekly/monthly analysis.

Right now it runs in **local demo mode** — every phone that opens it keeps
its own data, nothing syncs between phones yet. Follow the steps below to
get it (1) installed like an app on every phone, and (2) syncing everyone's
entries to your phone.

---

## Step 1 — Try it right now

Just open `index.html` in any browser (double-click it, or upload the whole
folder somewhere and open the link). Add a few test entries, check the
Dashboard and History tabs. Nothing to install yet.

---

## Step 2 — Put it online for free (so workers can open a real link)

You need a place to host these 5 files: `index.html`, `app.js`,
`manifest.json`, `icon.svg`, `sw.js`.

**Easiest option — Netlify Drop (no account needed to start):**
1. Go to https://app.netlify.com/drop
2. Drag the whole `site-logger` folder onto the page
3. You instantly get a free link like `https://random-name.netlify.app`
4. Send that link to your workers on WhatsApp

**Alternative — GitHub Pages** (if you'd rather use a GitHub account):
1. Create a new repository, upload these 5 files
2. Repo Settings → Pages → set source to the main branch
3. GitHub gives you a link like `https://yourname.github.io/site-logger`

Either way is free, forever, at this scale.

---

## Step 3 — Install it like an app on each phone

On each worker's phone (Chrome/Safari):
1. Open the link
2. Tap the browser menu → **"Add to Home Screen"**
3. It now sits on their home screen with an icon, opens full-screen,
   no browser bar — behaves like an installed app.

Do the same on your own phone.

---

## Step 4 — Make data sync between everyone's phones (Firebase — free)

Right now each phone's data stays on that phone (`localStorage`). To make
entries actually reach your dashboard from every site, you need a shared
place for the data to live. Firebase Firestore's free tier easily covers
this (tens of thousands of entries/month, free).

1. Go to https://console.firebase.google.com → **Add project** (free, just
   needs a Google account)
2. In the project, go to **Build → Firestore Database → Create database**
   → start in **test mode** for now (we'll lock it down after)
3. Go to **Project settings → General → Add app → Web app**. Firebase gives
   you a config snippet that looks like:
   ```js
   const firebaseConfig = {
     apiKey: "...", authDomain: "...", projectId: "...", ...
   };
   ```
4. In `index.html`, right before `<script src="app.js"></script>`, add:
   ```html
   <script src="https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js"></script>
   <script src="https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore-compat.js"></script>
   <script>
     firebase.initializeApp({ /* paste your config here */ });
     const db = firebase.firestore();
   </script>
   ```
5. In `app.js`, replace the `DataStore` object's `getAll` and `save`
   functions with Firestore calls instead of `localStorage`. This is the
   **only place** that needs to change — every screen in the app already
   reads through `DataStore`, so nothing else needs touching. If you're
   using Claude Code, Codex, or ChatGPT to do this step, tell it:
   > "Replace the DataStore object in app.js so getAll() and save() read
   > from and write to a Firestore collection called 'entries' instead of
   > localStorage, keeping the same function signatures."
6. Once that's working, go back to Firestore → **Rules** and lock it down
   so random people on the internet can't read/write your data — a coding
   assistant can write basic rules for you once you describe who should
   have access (e.g. "anyone with the app link can read and write").

After this step, every phone's entries will show up on every other phone,
including yours — no more per-device data.

---

## What's already built

- **New Entry**: site picker, 4 entry types (material, fuel, labor,
  downtime), buy/sell and paid/pending toggles, remarks field
- **Dashboard**: week / month / all-time toggle, totals for material
  bought/sold, pending payments, fuel cost, labor man-days, downtime hours,
  a by-site comparison, and recent activity
- **History**: full log, filterable by entry type
- **Sync tab**: shows how many entries are stored, lets you export
  everything to a `.json` file any time as a backup, regardless of whether
  Firebase is connected yet

## Known limitations (be aware of these)

- No password/login — anyone with the link can enter data. Fine for a
  small trusted team; ask if you want a simple shared PIN added.
- Until Step 4 is done, data does **not** sync between phones.
- This isn't on the Play Store — it's a web app installed via "Add to
  Home Screen," which looks and behaves like an app but arrives via a link
  the first time.
