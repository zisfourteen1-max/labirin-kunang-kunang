// Maze generation: a recursive-backtracker hedge maze, lightly braided so a wrong
// turn can loop back instead of always dead-ending, plus BFS for paths and distances.

import { mulberry32, shuffle } from './rng.js';

export const DIRS = [
  { x: 1, y: 0, name: 'right' },
  { x: -1, y: 0, name: 'left' },
  { x: 0, y: 1, name: 'down' },
  { x: 0, y: -1, name: 'up' },
];

export function key(x, y) {
  return `${x},${y}`;
}

// Build one level. Grid cells: 1 = hedge wall, 0 = open path. Start is bottom-left,
// the moon gate top-right, and the shards sit far apart so the route must wander.
export function generateMaze(level, seed) {
  const { cols, rows } = level;
  const rng = mulberry32(seed);
  const grid = Array.from({ length: rows }, () => Array(cols).fill(1));

  // Carve passages on the odd lattice.
  const stack = [{ x: 1, y: 1 }];
  grid[1][1] = 0;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = shuffle(rng, DIRS)
      .map((d) => ({ x: cur.x + d.x * 2, y: cur.y + d.y * 2, wx: cur.x + d.x, wy: cur.y + d.y }))
      .filter((n) => n.x > 0 && n.y > 0 && n.x < cols - 1 && n.y < rows - 1 && grid[n.y][n.x] === 1);
    if (!options.length) {
      stack.pop();
      continue;
    }
    const next = options[0];
    grid[next.wy][next.wx] = 0;
    grid[next.y][next.x] = 0;
    stack.push({ x: next.x, y: next.y });
  }

  // Braid: knock through a few hedges to make loops — route choice, not just backtracking.
  const braidWalls = [];
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      if (grid[y][x] !== 1) continue;
      const horizontal = grid[y][x - 1] === 0 && grid[y][x + 1] === 0;
      const vertical = grid[y - 1][x] === 0 && grid[y + 1][x] === 0;
      if (horizontal !== vertical) braidWalls.push({ x, y });
    }
  }
  for (const wall of shuffle(rng, braidWalls)) {
    if (rng() < level.braid) grid[wall.y][wall.x] = 0;
  }

  const start = { x: 1, y: rows - 2 };
  const gate = { x: cols - 2, y: 1 };
  grid[start.y][start.x] = 0;
  grid[gate.y][gate.x] = 0;

  const shards = placeShards(grid, cols, rows, start, gate, level.shards, rng);
  const solution = findPath(grid, cols, rows, start, gate) || [];
  return { grid, cols, rows, start, gate, shards, solution, seed };
}

// Shards go to far, spread-out cells (dead ends preferred): collecting all three
// forces a real tour of the garden instead of one straight line to the gate.
function placeShards(grid, cols, rows, start, gate, count, rng) {
  const fromStart = distances(grid, cols, rows, start);
  const candidates = [];
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      if (grid[y][x] !== 0) continue;
      if ((x === start.x && y === start.y) || (x === gate.x && y === gate.y)) continue;
      const d = fromStart.get(key(x, y)) ?? 0;
      if (d < 6) continue;
      const open = DIRS.filter((dir) => grid[y + dir.y]?.[x + dir.x] === 0).length;
      candidates.push({ x, y, d, deadEnd: open === 1, jitter: rng() * 4 });
    }
  }
  candidates.sort((a, b) => (b.d + (b.deadEnd ? 6 : 0) + b.jitter) - (a.d + (a.deadEnd ? 6 : 0) + a.jitter));
  // Greedy spread: first the farthest cell, then whichever candidate sits
  // farthest from every shard already placed (dead ends still preferred).
  const chosen = [];
  const pool = candidates.slice(0, 60);
  while (chosen.length < count && pool.length) {
    let best = null;
    let bestScore = -Infinity;
    for (const cand of pool) {
      if (chosen.some((c) => c.x === cand.x && c.y === cand.y)) continue;
      const nearest = chosen.length
        ? Math.min(...chosen.map((c) => Math.abs(c.x - cand.x) + Math.abs(c.y - cand.y)))
        : cand.d;
      const score = nearest * 2 + cand.d * 0.35 + (cand.deadEnd ? 5 : 0) + cand.jitter;
      if (score > bestScore) {
        bestScore = score;
        best = cand;
      }
    }
    if (!best) break;
    chosen.push({ x: best.x, y: best.y, taken: false });
  }
  return chosen;
}

export function isOpen(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows && maze.grid[y][x] === 0;
}

// Breadth-first distances from one cell over open paths.
export function distances(grid, cols, rows, from) {
  const dist = new Map([[key(from.x, from.y), 0]]);
  const queue = [from];
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i];
    const d = dist.get(key(cur.x, cur.y));
    for (const dir of DIRS) {
      const nx = cur.x + dir.x;
      const ny = cur.y + dir.y;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (grid[ny][nx] !== 0 || dist.has(key(nx, ny))) continue;
      dist.set(key(nx, ny), d + 1);
      queue.push({ x: nx, y: ny });
    }
  }
  return dist;
}

// Shortest open path from -> to (inclusive), or null when unreachable.
// `blocked(x, y)` may forbid cells (the sleeping gate) except as the target.
export function findPath(grid, cols, rows, from, to, blocked = null) {
  if (grid[to.y]?.[to.x] !== 0) return null;
  const prev = new Map([[key(from.x, from.y), null]]);
  const queue = [from];
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i];
    if (cur.x === to.x && cur.y === to.y) break;
    for (const dir of DIRS) {
      const nx = cur.x + dir.x;
      const ny = cur.y + dir.y;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (grid[ny][nx] !== 0 || prev.has(key(nx, ny))) continue;
      if (blocked && blocked(nx, ny) && !(nx === to.x && ny === to.y)) continue;
      prev.set(key(nx, ny), cur);
      queue.push({ x: nx, y: ny });
    }
  }
  if (!prev.has(key(to.x, to.y))) return null;
  const path = [];
  let cur = { x: to.x, y: to.y };
  while (cur) {
    path.push(cur);
    cur = prev.get(key(cur.x, cur.y));
  }
  return path.reverse();
}
