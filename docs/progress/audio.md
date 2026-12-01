# Audio builder progress

## Done
- Real files processed into assets/audio/{sfx,music} (+ manifest.json, CREDITS.md). ~4 MB total.
- Processing recipe (ffmpeg filter graphs, loudness targets) lived in the builder's scratch script; to redo: trim/re-pitch
  per CREDITS.md notes, normalize sfx ≈ -14 LUFS (static -20, radio -19, breath/oxygen_hiss -17), music -16 LUFS, peak ≤ -1.5 dBFS,
  sfx mono Opus 48k + MP3 64k, music stereo Opus 80k + MP3 112k, layer mono.

## Next
1. js/audio.js (procedural for every id; uses manifest files when present).
2. tools/audio-preview.html + .js; Playwright test.

## Real files vs procedural
- REAL sfx: footsteps running door_open door_slam door_lock metal_groan water_drip heartbeat breath pod_open oxygen_hiss
  static radio typing page vote knock
- REAL music: menu (piano + water hum), ambient (rumble + drips); layer `deep` (underwater rumble bed under procedural dark/guardian/reveal)
- PROCEDURAL (always): every music except menu/ambient; sfx alarm glitch lights_off power_up beep error clue death ui_select ui_back;
  all blips; guardian line voice; oxygen layer. Procedural versions also exist for every real-file id (fallback).

## Sources/licenses: see assets/audio/CREDITS.md
