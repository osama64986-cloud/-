# MIRROR (مرآة) — Technical contract for all builders

This file is the single contract between the four builders (story, gameplay/engine, audio, visual).
If you need something that is not here, decide, implement it, and write the decision in `DECISIONS.md`.
Never change a contract below without also updating every place that uses it.

## 0. Product
- Psychological horror, interactive narrative, 2D, single player, Arabic (RTL) only for every player-visible string.
- Runs as a static web page (GitHub Pages) on phones (touch, portrait AND landscape) and desktop (mouse + keyboard).
- No build step. Plain HTML + CSS + JavaScript ES modules. No frameworks, no CDN scripts.
- Story source of truth: `docs/plan/` (full plan + optional layer). **The optional layer IS used**:
  Yusuf does not know he is the AI until the "collapse" interlude after chapter 4; the AI is split into Yusuf (warm human face) and the Guardian (cold mind).

## 1. Security rules (mandatory)
- `index.html` keeps this CSP meta tag (no inline `<script>`, no `eval`, no `new Function`, no `'unsafe-inline'` for scripts):
  `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; media-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'`
- The player's chosen name is untrusted input: max 16 chars, strip control chars, and it is ONLY ever inserted with `textContent` (never `innerHTML`).
  All dialogue text is rendered with `textContent`. Only our own art code (`js/art.js`) produces SVG markup.
- Save data from localStorage is untrusted: validate shape/types on load, fall back to a fresh state on anything odd.

## 2. Files and owners
```
index.html                 engine   (single page, loads js/main.js as module)
css/style.css              engine   (layout, UI, dialogue box, menus)
css/art.css                visual   (scene animations, fx classes: .fx-shake .fx-flash .fx-glitch, lights modes)
js/main.js                 engine   boot, screen routing
js/state.js                engine   GameState
js/conditions.js           engine   condition evaluator + effect applier (pure, testable in node)
js/endings.js              engine   EndingResolver (pure, testable in node)
js/dialogue.js             engine   DialogueRunner
js/save.js                 engine   autosave + 3 manual slots + endings-seen registry
js/ui.js                   engine   all DOM UI
js/puzzles.js              engine   code / wires / order puzzles
js/art.js                  visual   procedural SVG scenes, portraits, guardian icon, title art
js/audio.js                audio    procedural Web Audio music, sfx, character voice blips, guardian voice
assets/fonts/              engine   self-hosted Arabic font (woff2) + license
assets/audio/              audio    OPTIONAL real files; audio.js uses them if present, procedural otherwise
data/registry.json         director ids of speakers, expressions, scenes, music, sfx, lights, fx
data/scenes.json           director scene ids, Arabic names, clickable objects with rects
data/characters.json       story
data/clues.json            story
data/chapters/index.json   director chapter order
data/chapters/<id>.json    story
data/endings.json          story
tools/validate.mjs         director  `node tools/validate.mjs` must print OK
tests/                     engine   node tests + playwright playthrough
```

## 3. Coordinates
Scenes are drawn in a fixed 1600x900 viewBox (16:9), scaled with `preserveAspectRatio="xMidYMid slice"` on screen.
Object rects in `data/scenes.json` use those coordinates. The visual builder MUST draw each listed object inside its rect
so hotspots line up. Portraits: 400x600 viewBox, character roughly centered, bottom-anchored (bust).

## 4. Chapter file format (`data/chapters/<id>.json`)
```json
{
  "id": "ch1",
  "title": "الفصل الأول",
  "subtitle": "الاستيقاظ",
  "start": "c1_001",
  "nodes": { "c1_001": { ... }, ... }
}
```
Node ids must be unique across the whole game (prefix with the chapter: `c1_`, `c2_`, … `col_`, endings `e_echo_` …).

### Node fields (all optional except that a node must lead somewhere)
| field | meaning |
|---|---|
| `if` / `else` | condition; if false, jump to node `else` immediately (no other field runs) |
| `scene` | background id (registry.scenes); persists until changed |
| `lights` | `normal` \| `alarm` \| `dark` \| `flicker`; persists |
| `music` | music id (registry.music) or `"stop"`; persists |
| `sfx` | sfx id or array of ids, played on enter |
| `stage` | array of character ids standing on stage (drawn dimmed); persists until changed; `[]` clears |
| `effects` | array of effects (section 6), applied on enter, once per visit |
| `speaker` | registry.speakers id. `narrator` = italic, no portrait. `player` = shows the player's name. `guardian` = guardian icon |
| `expr` | expression id for the speaker (default `neutral`) |
| `text` | Arabic text. `{name}` is replaced by the player name. Use `\n` sparingly |
| `next` | node id to go after the text is dismissed |
| `choices` | array of choices (below). If present, `next` is ignored |
| `timer` | `{ "seconds": 12, "default": 0 }` on a choice node: when time runs out, choice index `default` is taken |
| `puzzle` | `{ "type": "code"\|"wires"\|"order", ...params, "success": id, "skip": id }` (section 7) |
| `explore` | point-and-click exploration (section 8) |
| `back` | `true`: after this node's text, return to the most recent explore node |
| `slip` | Yusuf slip event (section 9) |
| `next_chapter` | `true`: chapter ends, go to the next id in `data/chapters/index.json` (title card shown) |
| `ending` | `"resolve"`: ask EndingResolver which ending to play, then play it |
| `end` | `true` (only inside endings): show the ending screen |

### Choice
```json
{ "text": "...", "next": "c1_020", "if": {cond}, "locked_hint": "...", "effects": [ ... ] }
```
- `if` false and no `locked_hint` → hidden. `if` false with `locked_hint` → shown disabled with the hint (used for the "convince" option).

## 5. Conditions
```json
{ "var": "trust.layla", "op": ">=", "value": 70 }
{ "all": [cond, cond] }   { "any": [cond, cond] }   { "not": cond }
```
`op`: `==` `!=` `>=` `<=` `>` `<`. Variables:
- `trust.<char>`, `suspicion.<char>` (char ∈ layla, karim, hashim, yusuf), 0–100
- `alive.<char>` boolean
- `flags.<name>` (missing flag = `false`)
- `clues` (count found), `clue.<n>` (boolean, n = 1..12)
- `avg_trust` (mean trust of layla, karim, hashim, yusuf)
- `chapter` (current chapter id string)

## 6. Effects
```json
{ "do": "trust", "who": "layla", "by": 10 }        clamp 0..100
{ "do": "suspicion", "who": "karim", "by": 5 }
{ "do": "clue", "id": 4 }                          shows a "clue found" toast + sfx "clue"
{ "do": "flag", "name": "door_opened", "value": true }
{ "do": "kill", "who": "karim" }                   alive.karim = false
{ "do": "oxygen", "seconds": 150, "expire": "c2_090" }  start visible oxygen timer; at 0 jump to expire
{ "do": "oxygen_stop" }
{ "do": "fx", "name": "shake" | "flash" | "glitch" | "fade" }
```

## 7. Puzzles (max ~2 minutes, skippable after 3 failed attempts → `skip` node)
- `code`: `{ "type":"code", "answer":"4719", "prompt":"...", "hint":"..." }` keypad of 0–9.
- `wires`: `{ "type":"wires", "pairs": 4, "prompt":"..." }` connect same-colored terminals left↔right (colors drawn by engine).
- `order`: `{ "type":"order", "items":["...","...","..."], "prompt":"..." }` `items` is given in the CORRECT order; engine shuffles; player arranges.
Answers to code puzzles must be findable in the story (a note, a line of dialogue, a scene object).

## 8. Explore
```json
"explore": {
  "prompt": "ابحث في الغرفة",
  "spots": [ { "obj": "terminal", "next": "c1_030", "if": {cond}, "once": true } ],
  "exit": { "label": "اخرج إلى الممر", "next": "c1_040", "min_seen": 2 }
}
```
- `obj` refers to an object of the current scene in `data/scenes.json`; the label shown is that object's Arabic `name`.
- Spot sub-branches end with a node that has `"back": true`.
- `exit` appears once `min_seen` distinct spots were visited (default: all spots).

- An explore node MUST set `scene` itself (the validator checks spot objects against it).

## 8b. Other story data files
- `data/clues.json`: array of exactly 12: `{ "id": 1, "title": "...", "text": "full clue as written in the journal", "hint": "vague hint shown while unfound" }`.
  Layer version: clue 3 = Yusuf freezes when he hears the Guardian; clue 9 = Yusuf blacks out and wakes elsewhere. The other 10 follow the plan.
- `data/characters.json`: `{ "layla": { "name": "د. ليلى الحداد", "role": "طبيبة المحطة", "bio": "...", "color": "#hex" }, ... }` for the 4 characters
  plus `"guardian": { "name": "الحارس", ... }`. `color` tints the speaker name in the dialogue box.

## 8c. Validation
`node tools/validate.mjs --partial` while writing, `node tools/validate.mjs` when everything exists. It must print `OK`.

## 9. Slip (Yusuf's small mistakes)
```json
"slip": { "clue": 4, "window": 2.5, "caught": "c2_051", "missed": "c2_052" }
```
On a node with `speaker: "yusuf"`, the text shows and during `window` seconds his portrait does a tiny uncanny glitch with a
tappable area over it. Tap in time → clue granted + `caught`. Otherwise → `missed`. (The player is taught this in chapter 1.)

## 10. Endings (`data/endings.json`)
```json
{ "echo": { "title":"الصدى", "subtitle":"...", "start":"e_echo_001", "nodes": { ... } }, "guest": {...}, "silence": {...}, "last_human": {...}, "copy": {...} }
```
Final choice in chapter 6 sets `flags.final_choice` to `destroy` | `ally` | `escape` | `convince`, then a node with `"ending":"resolve"`.
EndingResolver (implemented literally):
1. Before entering ch6 (on `next_chapter` from ch5): if `flags.wrong_vote_death == true` and `avg_trust < 30` → play `copy` immediately.
2. `destroy` → `echo`.
3. `ally` → `guest` if `trust.yusuf >= 40`, else `copy` (set `flags.betrayed = true` so `copy` can open with the betrayal).
4. `escape` → `silence`.
5. `convince` → `last_human`. The choice is only enabled when: `clues == 12` and `alive.layla` and `alive.hashim` and `trust.layla >= 70` and `trust.hashim >= 60` and `flags.read_all_logs == true`.

The ending screen shows the ending title, and "وصلت إلى X من 5 نهايات" from a separate localStorage registry.

## 11. The 8 big decisions (flags)
1. ch1 `first_ally` = `"yusuf"` | `"karim"` (string flag; conditions compare with `==`)
2. ch2 `layla_secret_public` bool
3. ch2 `oxygen_for_layla` bool (true: saved Layla with remaining oxygen; false: used it to open the control panel)
4. ch3 `door_opened` bool
5. ch3 `accused_karim` bool
6. ch4 vote: `voted` = `"layla"|"karim"|"hashim"|"yusuf"`; innocent → `kill` + `wrong_vote_death = true`.
   Voting Yusuf only succeeds if `clues >= 8`; otherwise the vote fails and every suspicion rises.
   (Story decision: if the vote on Yusuf succeeds, he is locked out of the hall, not killed — he returns in the collapse.)
7. ch5 `read_all_logs` bool
8. ch6 `final_choice`
Layer flag: `yusuf_self_aware` false until the collapse interlude sets it true.

## 12. Registry ids (`data/registry.json`) — every builder must support all of them
See the JSON file. Visual implements every scene + every (character × expression) portrait.
Audio implements every music id (looping) and every sfx id, plus `voice(speaker)` blips.

## 13. JS module interfaces (so builders can work in parallel)
```js
// js/art.js  (visual)
export function sceneSVG(sceneId)                 // -> string: full <svg viewBox="0 0 1600 900" ...> markup
export function portraitSVG(charId, expr, opts)   // -> string: <svg viewBox="0 0 400 600">; opts {dim:bool}
export function guardianSVG(state)                // -> string: speaker grille / eye; state 'idle'|'speaking'
export function titleSVG()                        // -> string: main-menu key art
export const SCENES, CHARACTERS, EXPRESSIONS      // arrays of supported ids
// js/audio.js (audio)
export const audio = {
  unlock(),                       // call on first user gesture (mobile autoplay rules)
  music(id),                      // crossfade to looping music id, 'stop' to fade out
  sfx(id),                        // one-shot
  blip(speaker),                  // tiny per-character voice tick, called every few typed letters
  line(speaker, text, expr),      // called once when a line starts (guardian: synthetic low voice/drone texture)
  setVolumes({master, music, sfx, voice}),   // 0..1
  oxygen(level01),                // continuous oxygen-pressure layer, 1 = full, 0 = empty, null = off
};
```
Missing assets must never crash: unknown ids log a console warning and do nothing.

### 13b. Real audio files (hybrid audio)
- Real recordings live in `assets/audio/` as `.ogg` (Opus or Vorbis) + `.mp3` twin (Safari/iOS), listed in `assets/audio/manifest.json`:
  `{ "sfx": { "door_slam": ["sfx/door_slam.ogg", "sfx/door_slam.mp3"] }, "music": { ... }, "layers": { ... } }`.
- `audio.js` loads the manifest; for an id with a file it plays the file, otherwise it falls back to the procedural version.
- ONLY sounds with a license that allows use in a game without asking: CC0 / public domain preferred, CC-BY OK with credit.
  No "non-commercial", no "no derivatives", no unknown licenses, no ripped game/movie audio. Every file gets a line in
  `assets/audio/CREDITS.md` (file, source URL, author, license). Total audio budget ≈ 12 MB; loudness-normalize with ffmpeg.
- Reachable sources from this container: opengameart.org, kenney.nl (may refuse), GitHub/npm public CC0 packs.

## 14. UI (engine)
Main menu (new game / continue / load / settings / endings gallery), name entry, dialogue box at the bottom with typewriter
text (tap = complete line, tap again = next), choice buttons (big, touch friendly), HUD: oxygen bar when active, journal
(clues: unfound ones shown as `؟` with a vague hint), dialogue log, settings (master/music/sfx/voice volume, text size,
text speed), save/load (3 slots + autosave on every node), chapter title cards, ending screen.
Keyboard: Space/Enter advance, 1–4 choose, J journal, L log, Esc menu. Colors: dark blue / faded green, rare warning red.
Font: Noto Naskh Arabic (or Cairo) self-hosted woff2.
