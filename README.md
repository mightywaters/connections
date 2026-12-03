# Connected

A mobile web app that maps the first year as a wheelchair user: 18 areas of life (injury, hospital, billing, family and friends, equipment, health insurance, social, psychological, church and faith, sports and fitness, body and health, pain, home, getting around, benefits, work and school, care at home, peer support), the 134 things inside them, and the 54 connections between them, each with the reason it exists.

## Using it
- **Explore (home):** the whole map. Tap any area, or its numbered chip, to light up its connections and see what's inside and why it connects. Use + and − to zoom the map.
- **Zoom in:** opens one area with every part labeled. Items marked + open into more (for example Wheelchair add-ons). Tap any label for details. The path at the top (Map › DME › Wheelchair add-ons) takes you back.
- **Injuries:** 19 injuries and diagnoses, grouped, each with what it is, how it differs and what to expect in the first year. General information only.
- **My maps:** start a blank map or copy the first-year map, then edit areas, what's inside them and how they connect. Export, import, duplicate or delete maps. Maps are saved on the device only.

## Files
All files sit at the top level: `index.html`, `app.js`, `data.js` (the first-year map), `sw.js` (works offline), `manifest.json`, `icon.svg`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`, `README.md`.

## Hosting on GitHub Pages
Upload all files to the repo (replace everything), then in Settings > Pages choose "Deploy from a branch", branch `main`, folder `/ (root)`. When you update files later, change `CACHE` in `sw.js` (for example `connected-v3`) so installed copies pick up the change.
