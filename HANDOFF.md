# Handoff: then-now
Updated 13 Dec 2026.

## State
- No app code yet. Agreed facts: CLAUDE.md.
- KICKOFF.md (28 Nov rebuild) is now covered by CLAUDE.md; not in git. The user may remove it.
- Compare mockup: _mockups/compare-v1.html (not in git), private link https://claude.ai/artifact/WG1xJPRf1M725qu4s8r8nM.
- Git: local repo with the first commit. Not pushed: the GitHub repo harisonbd/then-now does not exist yet (checked 13 Dec).

## Decisions
- 13 Dec, user: compare screen gets all three views (slider, side by side, above/below) behind one switch (option E).
- 13 Dec, user: public repo + public Pages link: yes.
- 13 Dec, Claude (decide-by-default rule): street picture = OSM street lines, not a plain diagram;
  pack 1 only "Blick Richtung" titles; area Innere Stadt unless the user names another; ghost can be dragged and pinched;
  "green" at about 15 m and 20°; snap to edges on, white line, year labels on.

## Waiting on the user
1. Make an empty public repo "then-now" on github.com (no README, no licence), then say "done".
   (Other way: OK to install GitHub CLI in D:\dev, after Claude lists version, source and data collection.)
2. Optional: another area for pack 1; a screenshot of a look you like.

## v1 plan (in order)
1. Check the Wien Museum download terms and the geocoder rules.
2. Photo pack script on the PC (tools/), pack 1 with 20–30 photos + OSM street lines + credit lines.
3. Mockups for Find and Line up (look), then build the screens; Align; Compare (option E).
4. node tests, Preview check at phone size, push, Pages on, pre-publish-check, phone test by the user.

## Done 13 Dec
- pack/photos.json: 22 photos, all CC0 (checked on each object page): object id, image id, title, photographer, date, inventory no.
  Spiegelgasse 3-9 left out (no link found); "Am Hof allg." kept once (556542, Johann Stauda, um 1875).
- tools/get-photos.mjs downloaded all 22 to pack/originals/ (about 74 MB, not in git).
- Credit line is built from the page fields: photographer, title, date, "Wien Museum, Inv.-Nr. …, CC0"
  (the site's "copy citation" button writes to the clipboard, which Claude cannot read).

## Next
Crop each original to the photo only: the "_full.jpg" files are scans of the whole mount board
(grey card, colour chart on the left, handwriting, printed caption under the photo). Then resize to about 1600 px for the app.
Note: a script that fetched the museum's search pages was blocked by the safety check (13 Dec); search only by hand in the browser.

## Checks for the user
- Open the mockup link on the phone and try option E (switch, drag, Old/Blink/New).

## Dropped approaches
- (none yet)

## Parked
- (none yet)
