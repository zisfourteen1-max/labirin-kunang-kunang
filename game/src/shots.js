// Screenshot staging (?shot=cover|title|gate|win&seed=N): an autopilot that
// plays the real rules — same maze, same BFS routes, same shard and gate
// logic — so every screenshot is a genuine moment of the game.


// Walk the keeper cell by cell along the true shortest route, collecting
// shards and filling the map exactly as live play would.
function walkInstant(world, target, stopBefore = 0) {
  const path = world.routeTo(target);
  if (!path) return;
  const cells = path.slice(1, path.length - stopBefore);
  for (const cell of cells) {
    world.player.x = cell.x;
    world.player.y = cell.y;
    world.player.fx = cell.x;
    world.player.fy = cell.y;
    world.player.fromX = cell.x;
    world.player.fromY = cell.y;
    world.player.moveT = 1;
    world.steps++;
    world.started = true;
    world.revealAround(cell.x, cell.y);
    for (const shard of world.maze.shards) {
      if (!shard.taken && shard.x === cell.x && shard.y === cell.y) shard.taken = true;
    }
  }
  if (cells.length >= 2) {
    const a = cells[cells.length - 2];
    const b = cells[cells.length - 1];
    world.player.facing = b.x > a.x ? 'right' : b.x < a.x ? 'left' : b.y > a.y ? 'down' : 'up';
  }
}

function nearestShard(world) {
  return world.maze.shards
    .filter((s) => !s.taken)
    .map((s) => ({ shard: s, path: world.routeTo(s) }))
    .filter((entry) => entry.path)
    .sort((a, b) => a.path.length - b.path.length)[0];
}

// A believable clock for the staged run: brisk walking plus a few wrong turns.
function settleClock(world, extraSeconds = 6) {
  world.elapsed = Math.round((world.steps * 0.58 + extraSeconds) * 10) / 10;
}

export function stageShot(world, name) {
  world.startRun();
  world.toasts = [];
  if (name === 'title') {
    // Explore a little first so the garden and map glow behind the title card.
    const first = nearestShard(world);
    if (first) walkInstant(world, first.shard);
    const second = nearestShard(world);
    if (second) {
      const path = second.path;
      walkInstant(world, path[Math.floor(path.length * 0.55)]);
    }
    settleClock(world);
    world.screen = 'title';
    return;
  }
  if (name === 'cover') {
    // Mid-run hero moment: two shards gathered, third in sight, map half lit.
    for (let i = 0; i < 2; i++) {
      const next = nearestShard(world);
      if (next) walkInstant(world, next.shard);
    }
    const last = nearestShard(world);
    if (last) walkInstant(world, last.path[Math.max(1, last.path.length - 5)]);
    settleClock(world, 9);
    world.toast(`Moon shard ${world.shardsGot} of ${world.maze.shards.length}`, '#7df3ff');
    world.screen = 'playing';
    return;
  }
  if (name === 'gate') {
    // All shards in hand, approaching the waking gate down its beacon.
    while (nearestShard(world)) walkInstant(world, nearestShard(world).shard);
    world.gateAnnounced = true;
    walkInstant(world, world.maze.gate, 9);
    settleClock(world, 11);
    world.toast('The moon gate wakes! Follow the golden beam', '#ffd97a');
    world.screen = 'playing';
    return;
  }
  if (name === 'win') {
    while (nearestShard(world)) walkInstant(world, nearestShard(world).shard);
    walkInstant(world, world.maze.gate, 1);
    settleClock(world, 4);
    // Final step through the gate uses the live arrive() rule, win and all.
    const gate = world.maze.gate;
    world.player.x = gate.x;
    world.player.y = gate.y;
    world.player.fx = gate.x;
    world.player.fy = gate.y;
    world.arrive();
    world.toasts = [];
    return;
  }
  world.screen = 'title';
}
