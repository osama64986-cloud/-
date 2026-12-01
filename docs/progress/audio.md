# Audio builder progress

## Done
- Real files processed into assets/audio/{sfx,music} (+ manifest.json, CREDITS.md). ~4 MB total.
- Processing recipe (ffmpeg filter graphs, loudness targets) lived in the builder's scratch script; to redo: trim/re-pitch
  per CREDITS.md notes, normalize sfx ≈ -14 LUFS (static -20, radio -19, breath/oxygen_hiss -17), music -16 LUFS, peak ≤ -1.5 dBFS,
  sfx mono Opus 48k + MP3 64k, music stereo Opus 80k + MP3 112k, layer mono.

- js/audio.js done: SPEC §13 interface (`audio`) + `audioDebug` export (ids, state, offline render, checkFiles) for tools/tests only.
  Procedural version for every music/sfx id; file used when manifest lists it (sfx preloaded on unlock; music awaited, procedural if missing).
  Music crossfade 1.5 s; sustained nodes stopped on fade; max 10 sfx / 3 blips; visibilitychange suspends; guardian line ducks music.
- tools/audio-preview.html + tools/audio-preview.js (listening page, green border = real file).
- Verified in Playwright chromium: all ids called, 0 console errors, 40/40 manifest files fetch 200 + decode,
  offline renders of all procedural music/sfx/blips/guardian/oxygen non-silent and peak < 1.0.

## Next (optional polish)
- Listen on a real phone; tweak levels. Real recordings could be added for more ids (alarm, power_up) via manifest.

## Real files vs procedural
- REAL sfx: footsteps running door_open door_slam door_lock metal_groan water_drip heartbeat breath pod_open oxygen_hiss
  static radio typing page vote knock
- REAL music: menu (piano + water hum), ambient (rumble + drips); layer `deep` (underwater rumble bed under procedural dark/guardian/reveal)
- PROCEDURAL (always): every music except menu/ambient; sfx alarm glitch lights_off power_up beep error clue death ui_select ui_back;
  all blips; guardian line voice; oxygen layer. Procedural versions also exist for every real-file id (fallback).

## Sources/licenses: see assets/audio/CREDITS.md
