# Project notes for Claude

«مرآة» (Mirror): an Arabic (RTL) psychological-horror narrative web game, inspired in spirit only by
"I Have No Mouth, and I Must Scream" (original story, characters and world). The owner is not technical:
explain in simple Iraqi/Gulf Arabic. Claude is the "director": decide, record decisions in `DECISIONS.md`, keep going.

- Contract between all parts: `SPEC.md`. Story/plan source: `docs/plan/*.pdf` (optional layer IS used).
- Static site, no build step, ES modules, no CDN scripts. Keep the CSP meta tag in `index.html`; no inline scripts, no eval.
- All dialogue and the player name are rendered with `textContent` only. Only `js/art.js` emits SVG markup (our own code).
- Before every push: `node tools/validate.mjs` prints OK, `node --test tests/` passes, and the Playwright
  playthrough (`node tests/playthrough.mjs`) reaches all 5 endings with no console errors.
- Never copy names, characters, text or art from the original story (no "AM", no original characters).
