# Handoff: then-now
Updated 13 Dec 2026.

## State
- Working prototype of the whole v1 path: Find (list by distance + guide with street picture, cone and arrow),
  Line up (camera + ghost, strength slider, drag/pinch), Fine-tune (4 points), Compare (option E: Slider/Side by side/Above-below,
  Old/Blink/New, snap, Save image), Saved pairs (IndexedDB "then-now-db"), About/credits, offline (service worker).
- Demo mode: add ?demo (near Am Hof) or ?demo=varna (Nezavisimost Square) to the address; tap the street picture to walk; "Use a test picture".
- Varna pack (13 Dec, user's request, to test next week): 7 photos (Fortepan 1935–1968 via Commons, CC BY-SA 3.0; one CC0 station photo).
  Spots set by hand from OSM points, least sure: Sea Garden entrance (fp62057), cathedral close-up side (fp28657), station platform (fp23263).
  Dropped: Pantheon (fp89278, not found in OSM; its cropped files photos/fp89278.jpg and photos/thumbs/fp89278.jpg are not in git, you may delete them),
  two near-copies (fp69818, fp69819), harbour view from the water (rbcustoms).
  Checked in Preview: Varna list, guide (green state), test picture → Align → Compare, credits; Vienna and old saved pairs still work.
- Checked 13 Dec in the Preview at 375x812: the whole demo path; a fake camera stream (pinch ×1.2 + drag gives the right capture);
  Back from Compare goes to the camera; Saved list; one cache "then-now-<hash>" with 56 files; 11 node tests pass.
- NOT tested: a real phone (camera, GPS, compass), GitHub Pages.
- KICKOFF.md (28 Nov) is covered by CLAUDE.md; not in git. The user may remove it.
- Compare mockup: _mockups/compare-v1.html (not in git), https://claude.ai/artifact/WG1xJPRf1M725qu4s8r8nM.

## Decisions
- 13 Dec, user: compare screen = option E. Public repo + public Pages link: yes.
- 13 Dec, Claude (decide-by-default): OSM street lines; area Innere Stadt; titles "Blick Richtung/gegen/von"; ghost drag + pinch;
  "green" at 15 m and 20°; snap at the edges; white line; year labels.
- 13 Dec, Claude: no separate look mockups for Find and Line up: the prototype is the thing to try; change the look after the phone test.
- 13 Dec, Claude: compass uses the W3C formula (direction of the back camera when the phone is held up; top edge when flat).
- 13 Dec, Claude: Back from Compare goes to the camera (so Align cannot save the same pair twice).
- 13 Dec, Claude: placeholder icon (two halves + white line); the real icon is not in v1.

## How the pack is built (PC only, once)
1. tools/get-photos.mjs → pack/originals/ (not in git).
2. pack/crops-manual.json + tools/crop-photos.ps1 → photos/<id>.jpg (≤1600 px) + photos/thumbs/.
3. tools/get-streets.mjs → data/streets.json (one Overpass query, OSM, ODbL).
4. pack/places.json (hand table) + tools/place-photos.mjs → data/photos.json (Stadt Wien geocoder, cached in pack/geocode-cache.json).
5. tools/make-sw-list.mjs → sw-files.js (offline list + version). Run after every change to the app files.
- Local test server: tools/serve.mjs (http://localhost:8642/then-now/), in .claude/launch.json.
- Tests: D:\dev\node-v24.21.0-win-x64\node.exe --test tests/math.test.mjs

## Waiting on the user
1. GitHub → repo then-now → Settings → Pages → Branch main, folder / (root) → Save (if not on yet).
2. Phone test (steps below) and feedback with screenshots.

## Next
Phone test in Varna next week (start at Nezavisimost Square: Drama Theatre and Cathedral views are closest), then fix what the walk
shows (spot positions, compass, look). Vienna test when back (Am Hof is the densest).
For each Varna photo, note: was the spot right? which way was it really? (a screenshot of the guide screen at the real spot is enough).

## Checks for the user (phone)
1. Open https://harisonbd.github.io/then-now/ → allow location → the list sorts by distance.
2. Tap a photo → walk with the arrow until it turns green → Line up → allow camera → match the ghost → shoot → Fine-tune → Align.
3. Compare: try the 3 views and Save image. Then airplane mode → reopen the app: it must still open.

## Dropped approaches
- Auto-crop of the scans (warm-pixel detection): it kept the mount card on most scans → hand-set crops in pack/crops-manual.json.
- Script search of the museum site: blocked by the safety check (their API is for their own site) → search by hand in the browser.

## Parked
- (none yet)
