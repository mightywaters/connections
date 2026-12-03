# Connected

A mobile web app for making maps of how everything connects, drawn in a network-graph style: square hubs, starburst lines, small tiles for what's inside each area, typewriter labels and a numbered index.

## Using it
- **Open a map** from the home screen. Tap any hub, label or number in the index to light up its connections and see what's inside.
- **Edit** (top right): rename the map, change the center label, add areas, list what's inside each one (one per line), tap other areas to connect or disconnect them, reorder or delete areas.
- **New map**, **Duplicate**, **Export** (saves a .json file) and **Import a map** (opens a .json file).
- Maps are saved on the device only. Nothing is sent anywhere.

## Files
All files sit at the top level of the repo: `index.html`, `app.js`, `data.js` (the sample map), `sw.js` (works offline), `manifest.json`, `icon-192.png`, `icon-512.png`, `README.md`.

## Hosting on GitHub Pages
Upload all files to a repo, then in Settings > Pages choose "Deploy from a branch", branch `main`, folder `/ (root)`. When you update files, change `CACHE` in `sw.js` (for example `connected-v2`) so installed copies pick up the change.
