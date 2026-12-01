# Story builder progress

## Status: COMPLETE — `node tools/validate.mjs` prints OK.

## Files
- docs/STORY_BIBLE.md (tone, characters, beats, clue table, code answers, endings)
- data/characters.json, data/clues.json
- docs/story_src/{ch1,ch2,ch3,ch4,collapse,ch5,ch6,endings}.txt → `python3 tools/story_build.py` → data/chapters/*.json, data/endings.json
  (format documented at top of tools/story_build.py; `%survivors` macro sets stage to the living).

## Checks done
- Path simulation (scratch script, not committed): careful path gets 12/12 clues and convince unlocks (layla 100, hashim 90);
  careless path (expose Layla, panel, door shut, accuse Karim, vote Layla, recoil, skip logs) → avg trust 10 → forced copy;
  careless + vote Yusuf → ally with trust.yusuf 5 → betrayed copy. No dead character speaks/stands after death; Guardian never
  speaks with Yusuf on stage before ch5.

## Next (if anyone resumes)
- Optional polish only: balance (true ending is fairly forgiving), proofreading.
