# Labirin Kunang-Kunang — a night-garden lantern maze

[![make.fun](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/c/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/zisfourteen1-max/labirin-kunang-kunang/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/zisfourteen1-max/labirin-kunang-kunang/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

An original maze game for the make.fun bounty
[Make the best maze game](https://make.fun/bounty/best-maze-game-20261212-1200).

You are the lantern keeper of a moonlit hedge garden. Three **moon shards**
sleep somewhere in the hedges — gather them all to wake the chained **moon
gate**, then follow its golden beacon and walk out. Fireflies drift through
the dark, your lantern light flickers, and the **garden map fills in as you
explore**: unseen paths stay dark, walked paths glow gold. Every run is
**timed and counted** — clock, steps, explored %, par time and your best
finish are always on screen.

## How to play

Serve `game/` with any static server and open `game/index.html` in a desktop
browser. No network requests, no build step, no external assets — all art is
drawn in code and all sound is synthesized with WebAudio.

```
node serve.ts   # then open http://localhost:8080
```

- **Move:** WASD or arrow keys (hold to keep walking). Hedges bump softly.
- **Mouse:** hover any open path to preview the route; click to stroll there.
  Every panel button is clickable too.
- **Firefly guide (`F`):** a glowing scout flies the true route to the next
  shard and reveals the map along the way — for **+5 seconds** on your clock.
  A wrong turn costs time; a hint costs more, on purpose.
- **Gardens:** three seeded mazes grow larger and tighter —
  Taman Senja (19×13) → Jalan Kunang (25×17) → Gerbang Bulan (31×21).
  Beat par for three stars; best times are kept per garden.
- **Keys:** `P`/`Esc` pause · `H` help · `R` restart · `M` mute ·
  `Enter` confirm.
- `?seed=N` fixes the garden. `?shot=cover|title|gate|win&seed=N` stages a
  screenshot scene from the real rules (see `shots.json`).

## Structure

```
game/
  index.html        the page: one canvas, no external references
  src/
    config.js       tuning, palette, the three gardens, time formatting
    rng.js          seeded random (mulberry32) — one seed, one garden
    maze.js         hedge-maze generation, shard placement, BFS paths
    world.js        the rules: movement, shards, gate, timer, fog-of-war
    render.js       canvas art: hedges, lantern light, minimap, HUD, screens
    audio.js        synthesized crickets, footsteps, chimes, gate chord
    input.js        keyboard + mouse: walk, hover-route, click-to-path
    shots.js        screenshot staging: an autopilot that plays the real rules
    main.js         boot, screens, button actions, the game loop
main.ts             hands game/ + screenshots/ in with the dossier builder
vendor/makefun-game.ts   the kit library, copied unchanged
screenshots/        four real renders of the game (first by name is the cover)
```

## License

MIT — see [LICENSE](LICENSE).
