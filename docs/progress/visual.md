# Visual builder progress

## Done
- js/art.js: core helpers, lights/fx overlays, `pods` + `black` scenes, all 4 portraits x 6 expressions, guardian (idle/speaking).
- css/art.css: ambient anims, lights-*, fx-*, reduced motion.
- tools/art-preview.html + .js (rect toggle, portraits grid, guardian, title, lights/fx demos).
- Screenshot script lives in the visual builder's scratchpad (not in repo): it opens tools/art-preview.html via `python3 -m http.server 8765`.

## Next
- Scenes: hall, corridor, lab, control, oxygen, door, dark, mirror_room, tunnel, surface, city (SCENE_FN.<id> in js/art.js), title art (TITLE_FN).
- Verify every object inside its rect (preview `#rects`).

## Known issues
- none yet
