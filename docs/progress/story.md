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
- ch2 done: clues 1(backup),10,4,2; flags layla_secret_public, oxygen_for_layla, saw_code_note, read_report. Codes 1103, wires.
- ch3 done: clues 6 (order puzzle), 3 (slip), 5 (slip); flags door_opened, accused_karim, observer6_seen, saw_karim_card. Code 0612.
- ch4 done: clues 11(backup), 9, 8 (code 1402), 4/5 backups; vote flags voted, wrong_vote_death, kill; yusuf_locked_out, vote_failed.
- converter: `%survivors extra` macro (may follow a `= label` line) sets stage to living layla/karim/hashim.
- collapse done: clue 7, yusuf_self_aware=true; helper scene by who is alive.
- ch5 done: clue 12 (plaque + backup at mirror door), read_all_logs true/false, code 1771.
- ch6 done: memory callbacks to every decision, wires(5), final_choice + convince lock, resolve node c6_resolve.
- NEXT: docs/story_src/endings.txt (5 endings), then full validate, then path simulation check.
