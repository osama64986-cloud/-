# Engine builder progress

## Done
- Font: assets/fonts/noto-naskh-arabic-arabic-{400,700}-normal.woff2 + OFL.txt.
- Pure logic: js/state.js, js/conditions.js, js/endings.js, js/save.js, js/dialogue.js (buildData/enterNode/transition + DialogueRunner).
- DOM: index.html, css/style.css, js/ui.js, js/puzzles.js, js/main.js.
- Fixtures: tests/fixtures (ch1, ch5, ch6, endings, clues, characters). `?data=tests/fixtures` loads them.
- Tests: `node --test tests/` (engine.test.mjs, save.test.mjs via tests/index.js), `node tests/sim.mjs [data|tests/fixtures]`.

## Next
- tests/playthrough.mjs (Playwright), screenshots, layout fixes.

## Decisions
- see DECISIONS.md (engine section).
