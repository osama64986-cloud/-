# Engine builder progress

## Done
- Font: assets/fonts/noto-naskh-arabic-arabic-{400,700}-normal.woff2 + OFL.txt.
- Pure logic: js/state.js, js/conditions.js, js/endings.js, js/save.js, js/dialogue.js (buildData/enterNode/transition + DialogueRunner).
- DOM: index.html, css/style.css, js/ui.js, js/puzzles.js, js/main.js. art.js/audio.js are optional dynamic imports.
- Fixtures: tests/fixtures. `index.html?data=tests/fixtures` loads them (only allowed alternative to `data`).
- Tests:
  - `node --test tests/` (engine.test.mjs + save.test.mjs, loaded by tests/index.js because Node 22 cannot take a directory)
  - `node tests/sim.mjs [data|tests/fixtures]` — proves all 5 endings (+ copy forced/betrayed) reachable, prints paths
  - `node tests/playthrough.mjs [data|tests/fixtures] [--quick]` — Playwright, 4 viewports, screenshots in scratchpad/shots (override with SHOTS=dir)
- Test hooks: body[data-step], body[data-wait], body[data-node], body[data-ready] (read by playthrough).

## Next / ideas
- Run playthrough on real data after each story change.

## Decisions
- DECISIONS.md items 8–17.

## Status (23:30)
- All green: node tests 15/15, sim OK on fixtures and real data (5 endings + copy forced/betrayed), playthrough OK on fixtures and real data (4 viewports, ~13 min full on real data; use --quick for ~1 min).
- Known: sim on real data is heuristic (state space too big for exhaustive) — a few nodes reported "NEVER VISITED" are only not proven reachable.
