# Story builder progress

## Done
- (nothing yet) — read SPEC, plans, registry, scenes.

## Method
- Chapters are written in a compact text format in `docs/story_src/<id>.txt` and converted to JSON with
  `python3 tools/story_build.py` (writes data/chapters/*.json and data/endings.json). Format documented at top of that script.
- Validate: `node tools/validate.mjs --partial`.

## Next
- docs/STORY_BIBLE.md, characters.json, clues.json, then ch1 → ch6, collapse, endings.

## Log
- STORY_BIBLE.md, characters.json, clues.json written.
- ch1 done (docs/story_src/ch1.txt → data/chapters/ch1.json). Clues 1, 11. Flags first_ally, human_answer, yusuf_self_aware=false.
