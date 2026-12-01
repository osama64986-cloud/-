# Visual builder progress

## Done (all deliverables exist and render)
- `js/art.js`: sceneSVG (13 scenes, objects drawn inside data/scenes.json rects), portraitSVG (4 chars x 6 expr, opts.dim),
  guardianSVG('idle'|'speaking'), titleSVG (station above a mirror-like brine pool; upper-right left empty for the RTL title),
  SCENES / CHARACTERS / EXPRESSIONS. Unique id prefix per SVG (`m<kind><seq>_`), checked: no duplicate / missing ids.
- Lights + fx overlays live INSIDE each scene SVG (`.art-l-alarm/.art-l-dark/.art-l-flicker`, `.art-fx-flash`, glitch `<use>` copies);
  css/art.css shows them when the container has `.lights-*` / `.fx-*`. Portraits also support `.fx-glitch` (slip).
- `css/art.css`: ambient classes (art-flick, art-caustic, art-drift, art-bubbles, art-glow, art-blink, art-tremble, art-waves...),
  reduced-motion rules.
- `tools/art-preview.html` + `tools/art-preview.js` (rect toggle; open with `#rects` to start with rects on).
- Verified with Playwright (desktop + 412x915): no console errors, no horizontal scroll, rects line up.

## Next (optional polish)
- More painterly detail on city/surface; more expression nuance.

## Known issues
- Yusuf's "almost right": eyes don't smile when he smiles; faint smile stays under sad/fear; blank = symmetric, pale cyan irises, pinpoint pupils.
- fx classes are finite animations; the engine should remove and re-add the class to replay.
