# Then & now camera

PWA for my Pixel (Chrome, Android). I stand on a street in Vienna, find an old photo of that spot,
walk to where the photographer stood, line up with a see-through "ghost", shoot, align, and compare.
Deliverable: https://harisonbd.github.io/then-now/ from the public repo harisonbd/then-now (public: my OK, 13 Dec 2026). noindex meta tag.
Done for v1 = on my phone I do the whole path (find, walk, line up, shoot, align, compare); works offline after the first load.

## v1 screens
1. Find: old photos near me, by distance. Card: year, address, view direction, credit line.
   Small street picture: grey OpenStreetMap street lines stored in the app (no map tiles), me, the photographer's spot + view cone.
   Arrow from GPS + compass ("walk 18 m, turn right"); green within about 15 m and 20° (city GPS is off 10–20 m).
2. Line up: live back camera + old photo as ghost; slider for ghost strength; drag and pinch the ghost
   (old lens and Pixel lens see different amounts; zoom does not change perspective). Shoot.
3. Align: tap 4 matching points in both photos; homography in plain JS, no library.
4. Compare: three views behind one switch, the last view remembered (mockup option E, 13 Dec):
   Slider (old left, new right; drag; Old/New move the line fully; snaps at the edges; Blink flips the whole picture),
   Side by side, Above/below. Year labels, white line. "Save image" downloads the picture. Saved pairs in IndexedDB.
   Mockup: _mockups/compare-v1.html.

Not in v1: a full map; AI align (v1.1: OpenCV.js feature matching, library files inside the project);
share as GIF; more cities and sources (Smapshot); app icon (style B icon family); link from Sun Launcher.
Added 13 Dec on my request: a small Varna pack (7 photos), so I can test in Varna before I am back in Vienna.

## Photos
- Wien Museum online collection (sammlung.wienmuseum.at), CC0 only. Their API is for their own site:
  the app never calls their site. A photo pack is built once on the PC (few images, slow, polite);
  if downloads are blocked, I download by hand and Claude sorts.
- Pack 1: only photos whose title names a view direction ("Blick Richtung", "Blick gegen", "Blick von X gegen/Richtung Y"; widened 13 Dec,
  because "Blick von X" also gives the photographer's spot). August Stauda often photographed houses just before demolition,
  so some spots have newer buildings: line up on the street and the houses that still stand. Candidates: pack/candidates.md. Area: Innere Stadt (Freyung, Am Hof, Judenplatz) unless I name another. 20–30 photos.
- Credit line on every photo: photographer, date, "Wien Museum, CC0".
- Photographer spot: on the street near the geocoded address (the title address is often the building in the photo);
  view direction: bearing toward the named street, from the OSM street lines. The ghost fixes the last metres.
- Checked 13 Dec: robots.txt allows all; CC0 = any use; they ask for the "suggested citation" on the object page.
  Search results load through their API, so find photos in a normal browser (the built-in browser or by hand), never by script.
  Image file: /images/objects/{objectId}/{imageId}_full.jpg, one at a time, a few seconds apart.
- Geocoder: Stadt Wien address service (data.wien.gv.at/daten/OGDAddressService.svc/GetAddressInfo?Address=...&crs=EPSG:4326,
  GeoJSON [lon, lat]); credit "Datenquelle: Stadt Wien – data.wien.gv.at" (exact licence not yet confirmed).
- Street lines: one small Overpass query (overpass-api.de), saved in the pack. Credit "© OpenStreetMap contributors" (ODbL) with a link.
- Varna (13 Dec): photos from Wikimedia Commons: Fortepan (CC BY-SA 3.0, credit "Fortepan / donor") and Regional Library
  Pencho Slaveykov via Europeana (CC0). List: pack/varna.json; spots by hand from OSM points: pack/places-varna.json.
  Commons blocks fast script requests: browse it in the built-in browser; download with tools/get-commons.mjs (5 s apart).
  The credit line always shows the licence; About links to CC BY-SA 3.0.

## Tech
- Plain HTML/CSS/JS, no framework, no outside scripts. getUserMedia (back camera), Geolocation, deviceorientationabsolute.
- Shared address harisonbd.github.io (label-check, Pocket Docs, Offer Search): service worker scope /then-now/,
  cache names start "then-now-", it deletes only its own caches; IndexedDB/localStorage names start "then-now";
  never "Clear site data". Camera and location permissions are shared by all apps on the address.
  Ask navigator.storage.persist(); "Save image" is the real backup.
- Data leaving the phone: none. The PC pack build sends public addresses to a geocoder and OSM street queries.
- Cost 0 EUR. Upkeep: the photo pack.
- Git: commit identity harisonbd@users.noreply.github.com (set for this repo only). _mockups/ stays out of git and out of the service worker file list.
  GitHub CLI is not installed: I make new repos on github.com myself.

## Checks
- node unit tests for distance, bearing, homography: D:\dev\node-v24.21.0-win-x64\node.exe (not on PATH).
- The page in the Preview at phone size (camera, GPS, compass mocked). Then I test on the phone (Claude lists the steps).
- pre-publish-check before I share the link. Say "not tested" for anything not checked.
- Ideas that come up during v1 go to "Parked" in HANDOFF.md.

## Traps
- 13 Dec: after edits the Preview showed old code (the service worker serves its cache). When you change an app file, run tools/make-sw-list.mjs, then reload the page twice.
