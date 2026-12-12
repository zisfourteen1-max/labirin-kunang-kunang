# BUILD-REPORT — Labirin Kunang-Kunang (best-maze-game-20261212-1200)

Built 2026-12-12 evening WIB by the builder subagent. Parent bundles + submits;
nothing was submitted, bundled for upload, or pushed from this session.

## Design

Original night-garden lantern maze. You are the lantern keeper: collect 3 moon
shards scattered far apart in a seeded hedge maze to unchain the moon gate,
then walk out through its golden beacon. Three gardens grow in size and
tightness (Taman Senja 19×13 → Jalan Kunang 25×17 → Gerbang Bulan 31×21),
each seeded and replayable (`?seed=N`, seed shown in HUD).

Judge criteria, all visible in the cover screenshot and every frame:
- **Visible maze** — moonlit hedge maze with textured hedges, stone paths,
  lantern light radius, drifting fireflies, darkness that never hides the maze.
- **Marked exit** — stone moon-gate arch with chains/lock while asleep, a
  golden beacon beam, and an `EXIT — MOON GATE` / `★ EXIT — GATE OPEN` label;
  gold star on the minimap.
- **Map that fills as you explore** — fog-of-war garden map: unseen cells dark,
  seen hedges/paths revealed, walked trail glows gold, shard glints, keeper dot,
  explored %.
- **Timed and counted run** — big TIME / STEPS / SHARDS chips plus panel stats
  (time to tenths, steps, explored %, par, best per garden). Par prices the
  optimal shard tour; stars at par / 1.6×par.

Depth and feel: braided mazes (loops, route choice), shards placed by greedy
max-spread so the tour wanders, wrong turns cost clock, a firefly guide flies
the true route and reveals the map for +5s, hover route preview + click-to-path,
smooth gliding movement with bump feedback, synthesized WebAudio (crickets,
footsteps, shard chimes, gate chord, win melody — no audio files), pause/help
overlays, win screen with stars/time/steps/explored/best and next-garden flow.

## Files

```
main.ts                  kit starter, unchanged (hands in game/ + screenshots/)
serve.ts                 kit starter static server (node serve.ts)
vendor/makefun-game.ts   kit copy, verified byte-identical (diff clean)
game/index.html          one canvas, zero external references
game/src/config.js       tuning, palette, three gardens, time formatting
game/src/rng.js          mulberry32 seeded random
game/src/maze.js         backtracker+braid generation, shard spread, BFS
game/src/world.js        rules: movement, shards, gate, timer, fog, hint, par
game/src/render.js       all canvas art: hedges, lantern, minimap, HUD, screens
game/src/audio.js        synthesized sound only
game/src/input.js        WASD/arrows + hover-route + click-to-path + buttons
game/src/shots.js        ?shot= staging autopilot playing the real rules
game/src/main.js         boot, screens, button actions, loop
screenshots/1-cover.jpg  mid-run: 2/3 shards, map 58% lit, EXIT marked, HUD
screenshots/2-title.jpg  title card over explored garden + filled map
screenshots/3-gate.jpg   3/3 shards, gate open, beacon, keeper approaching
screenshots/4-win.jpg    garden cleared: stars, time/steps/explored/par/best
shots.json               the four ?shot= scenes (seed 7)
README.md                three make.fun badges (all verified HTTP 200) + bounty link
LICENSE                  MIT
.makefun/owner.json      {"wallet":"FXHJGH1W2bRFHHJXLav7J5E9mz1r59vvdvESey6Bss85"}
```

README badge URLs assume the GitHub repo will be named
`zisfourteen1-max/labirin-kunang-kunang`; if the parent creates the repo under
a different name, update the rank/reward badge URLs to match.

## Tests (headless Chromium, chrome-headless-shell via CDP, local serve.ts)

- Title → Enter starts; keyboard WASD movement verified (position, steps,
  timer, visited/seen all advance).
- Firefly guide: +5s clock cost verified; seen cells 23 → 69 (route revealed).
- Mouse click-to-path: clicked a shard 49 cells away; keeper walked the route
  and collected it (queue drained, shards 1/3).
- Pause (P) and help (H) overlays open/close correctly.
- Full win through real rules (walkTo shard→shard→shard→gate): screen `won`,
  3/3 shards, win stats + stars; Enter advances to level 2 (25×17).
- Bug found and fixed during testing: click-paths could route through the
  locked gate cell and stall; all routing (walk, hover, hint, shot staging)
  now shares `world.routeTo()`, which forbids the sleeping gate.
- Network: only same-origin game files requested; **zero external requests**,
  zero console errors across all scenes.
- Screenshots: 4 real 1280×720 JPEG renders from the running game
  (112–134 KiB each, under the 256 KiB cap), each visually inspected.
- Kit local check: `MAKEFUN_OUTPUT_DIR=/tmp/labirin-out node main.ts` exits 0;
  dossier.json built (cover 0, 4 images, 10 source files / 76,863 bytes).

## Deviations / notes

- Cover is a mid-run hero shot rather than the title screen, so the judge's
  contact-sheet cover shows maze + exit + filling map + timer/steps at once;
  title is screenshot 2.
- Headless software rendering runs the game clock slower than real time
  (dt clamp); on a desktop browser at 60 fps timing is accurate. Movement,
  routes and rules were verified regardless.
- No submission, bundle upload, GitHub push, or other entries consulted.
