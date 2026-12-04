# Connected

A mobile web app with the Wheelchair Ecosystem: 30 areas of life after becoming a wheelchair user (injury, hospital, billing, family, friends, DME, health insurance, social, psychological, faith, fitness, health, pain, home access, getting around, benefits, work, care, peer support, training, travel, leisure, volunteer, emergencies, legal, technology, parenting, pets, research and daily living), the 446 things inside them, and the 239 connections between them, each with the reason it exists.

## Using it
- **Today:** "Start here" asks three short sets of questions (your injury, where things stand, what's hard right now) and builds your first steps. Afterward, Today shows what's hard, this week's steps and your progress.
- **Ripple view:** for each area you said is hard, see the steps for it and what it is likely to affect next, with the reason for each connection.
- **Map:** the Wheelchair Ecosystem. Tap an area to light up what it affects. Pinch, double-tap or use + and − to zoom; from 3× the item names show. "Zoom in" fans out an area with every item labeled. Turn on "Color by theme" to group the 30 areas into 6 themes, and "Show later items" for things most people do after year one.
- **Items with steps:** key items show Do this, When and Who to call, with Add to my plan and a link to Onward.
- **My plan:** steps grouped by This week, First month, Months 2–6, Months 6–12 and Later. Check them off, share the plan as text, and see the progress map (handled, in progress, not started).
- **Safety:** warning signs for dysreflexia, pressure injuries, blood clots and infections, Call 911 and 988, a medical card, and deadlines (SSDI, COBRA, FMLA, appeals, Medicare, go-bag checks) that count down from dates you enter.
- **Search:** everything, including items inside items.
- **My ecosystem** (from the Map header): build your own map from scratch or from the Wheelchair Ecosystem. Export, import, duplicate or delete.
- Everything is saved on the device only. General information, not medical or legal advice.

## Files
All files sit at the top level: `index.html`, `app.js`, `data.js` (the map), `flow.js` (steps, safety and deadlines), `sw.js` (works offline), `manifest.json`, `icon.svg`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`, `README.md`.

## Hosting on GitHub Pages
Upload all files to the repo (replace everything), then in Settings > Pages choose "Deploy from a branch", branch `main`, folder `/ (root)`. When you update files later, change `CACHE` in `sw.js` (for example `connected-v16`) so installed copies pick up the change.
