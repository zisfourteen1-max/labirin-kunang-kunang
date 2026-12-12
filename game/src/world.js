// The rules: lantern-keeper movement, moon shards, the waking gate, the timed
// and counted run, fog-of-war memory, and the firefly guide that costs seconds.

import { LEVELS, STAGE, TUNING } from './config.js';
import { generateMaze, findPath, distances, isOpen, key, DIRS } from './maze.js';
import { mulberry32 } from './rng.js';

export class World {
  constructor(seedBase) {
    this.seedBase = seedBase >>> 0;
    this.screen = 'title'; // title | playing | paused | help | won
    this.levelIndex = 0;
    this.events = [];
    this.toasts = [];
    this.particles = [];
    this.fireflies = [];
    this.best = loadBest();
    this.totalTime = 0;
    this.totalSteps = 0;
    this.loadLevel(0);
    this.seedFireflies();
  }

  get level() {
    return LEVELS[this.levelIndex];
  }

  get shardsGot() {
    return this.maze.shards.filter((s) => s.taken).length;
  }

  get gateOpen() {
    return this.shardsGot >= this.maze.shards.length;
  }

  // Pixel geometry for the current maze inside the stage rectangle.
  layout() {
    const cell = Math.floor(Math.min(STAGE.width / this.maze.cols, STAGE.height / this.maze.rows));
    const width = cell * this.maze.cols;
    const height = cell * this.maze.rows;
    return {
      cell,
      x: STAGE.x + Math.floor((STAGE.width - width) / 2),
      y: STAGE.y + Math.floor((STAGE.height - height) / 2),
      width,
      height,
    };
  }

  loadLevel(index) {
    this.levelIndex = index;
    const seed = (this.seedBase + index * 1013904223) >>> 0;
    this.maze = generateMaze(this.level, seed);
    this.player = {
      x: this.maze.start.x,
      y: this.maze.start.y,
      fx: this.maze.start.x, // fractional cell position while gliding
      fy: this.maze.start.y,
      fromX: this.maze.start.x,
      fromY: this.maze.start.y,
      moveT: 1,
      facing: 'right',
      bob: 0,
    };
    this.pathQueue = [];
    this.heldDir = null;
    this.hoverCell = null;
    this.hoverPath = null;
    this.steps = 0;
    this.elapsed = 0;
    this.started = false;
    this.hintsUsed = 0;
    this.bumpT = 0;
    this.bumpDir = null;
    this.gateAnnounced = false;
    this.lockedToastAt = -99;
    this.hintGuide = null; // { path, t } a firefly flying the true route
    this.visited = new Set();
    this.seen = new Set();
    this.revealAround(this.player.x, this.player.y);
    this.par = this.computePar();
  }

  // Par prices the whole tour — start, every shard in the best order, then the
  // gate — at a brisk walking pace, plus a little room for one wrong turn.
  computePar() {
    const { grid, cols, rows, start, gate, shards } = this.maze;
    const stops = [start, ...shards, gate];
    const fields = stops.map((stop) => distances(grid, cols, rows, stop));
    const leg = (a, b) => fields[a].get(key(stops[b].x, stops[b].y)) ?? 999;
    const orders = [
      [1, 2, 3], [1, 3, 2], [2, 1, 3], [2, 3, 1], [3, 1, 2], [3, 2, 1],
    ].filter((order) => order.every((i) => i < stops.length - 1));
    let bestTour = Infinity;
    for (const order of orders) {
      let tour = leg(0, order[0]);
      for (let i = 0; i < order.length - 1; i++) tour += leg(order[i], order[i + 1]);
      tour += leg(order[order.length - 1], stops.length - 1);
      bestTour = Math.min(bestTour, tour);
    }
    return Math.round(bestTour * TUNING.parSecondsPerCell) + 12;
  }

  startRun() {
    this.totalTime = 0;
    this.totalSteps = 0;
    this.loadLevel(0);
    this.screen = 'playing';
    this.toast(`${this.level.name} — find ${this.maze.shards.length} moon shards`, '#ffe3a3');
  }

  nextLevel() {
    if (this.levelIndex >= LEVELS.length - 1) {
      this.startRun();
      return;
    }
    this.loadLevel(this.levelIndex + 1);
    this.screen = 'playing';
    this.toast(`${this.level.name} — the garden grows`, '#ffe3a3');
  }

  restartLevel() {
    const keepTotal = { t: this.totalTime, s: this.totalSteps };
    this.loadLevel(this.levelIndex);
    this.totalTime = keepTotal.t;
    this.totalSteps = keepTotal.s;
    this.screen = 'playing';
  }

  seedFireflies() {
    const rng = mulberry32(this.seedBase ^ 0x9e3779b9);
    this.fireflies = Array.from({ length: TUNING.fireflies }, () => ({
      x: rng(), y: rng(), phase: rng() * Math.PI * 2, speed: 0.25 + rng() * 0.7, drift: rng() * Math.PI * 2,
    }));
  }

  revealAround(cx, cy) {
    for (let y = cy - 2; y <= cy + 2; y++) {
      for (let x = cx - 2; x <= cx + 2; x++) {
        if (x < 0 || y < 0 || x >= this.maze.cols || y >= this.maze.rows) continue;
        if (Math.abs(x - cx) + Math.abs(y - cy) <= 3) this.seen.add(key(x, y));
      }
    }
    this.visited.add(key(cx, cy));
    this.seen.add(key(cx, cy));
  }

  get exploredPct() {
    let open = 0;
    for (const row of this.maze.grid) for (const c of row) if (c === 0) open++;
    return Math.min(100, Math.round((this.visited.size / Math.max(1, open)) * 100));
  }

  // ---- movement -----------------------------------------------------------

  // One keyboard step. Returns true when the keeper actually sets off.
  stepDirection(dir) {
    if (this.screen !== 'playing' || this.player.moveT < 1) return false;
    this.pathQueue = [];
    return this.beginMove(dir);
  }

  // The one true route helper: paths never slip through the sleeping gate.
  routeTo(cell, from = this.player) {
    const gate = this.maze.gate;
    const blocked = (x, y) => x === gate.x && y === gate.y && !this.gateOpen;
    return findPath(this.maze.grid, this.maze.cols, this.maze.rows, from, cell, blocked);
  }

  // Mouse: walk the true shortest path to a clicked open cell.
  walkTo(cell) {
    if (this.screen !== 'playing' || !cell) return false;
    if (!isOpen(this.maze, cell.x, cell.y)) return false;
    const path = this.routeTo(cell);
    if (!path || path.length < 2) return false;
    this.pathQueue = path.slice(1);
    this.events.push('path');
    return true;
  }

  beginMove(dir) {
    const nx = this.player.x + dir.x;
    const ny = this.player.y + dir.y;
    this.player.facing = dir.name;
    if (!isOpen(this.maze, nx, ny)) {
      this.bumpT = 0.16;
      this.bumpDir = dir;
      this.events.push('bump');
      return false;
    }
    // The gate cell itself is enterable only once every shard is gathered.
    if (nx === this.maze.gate.x && ny === this.maze.gate.y && !this.gateOpen) {
      this.bumpT = 0.16;
      this.bumpDir = dir;
      if (this.elapsed - this.lockedToastAt > 2.5) {
        this.lockedToastAt = this.elapsed;
        const left = this.maze.shards.length - this.shardsGot;
        this.toast(`The moon gate sleeps — ${left} shard${left === 1 ? '' : 's'} still missing`, '#c9b8ff');
      }
      this.events.push('locked');
      return false;
    }
    this.player.fromX = this.player.x;
    this.player.fromY = this.player.y;
    this.player.x = nx;
    this.player.y = ny;
    this.player.moveT = 0;
    this.started = true;
    return true;
  }

  arrive() {
    this.steps++;
    this.revealAround(this.player.x, this.player.y);
    this.events.push('step');
    for (const shard of this.maze.shards) {
      if (!shard.taken && shard.x === this.player.x && shard.y === this.player.y) {
        shard.taken = true;
        this.burst(shard.x, shard.y, '#7df3ff', 26);
        this.events.push('shard');
        if (this.gateOpen && !this.gateAnnounced) {
          this.gateAnnounced = true;
          this.toast('The moon gate wakes! Follow the golden beam', '#ffd97a');
          this.burst(this.maze.gate.x, this.maze.gate.y, '#ffd97a', 40);
          this.events.push('unlock');
        } else {
          this.toast(`Moon shard ${this.shardsGot} of ${this.maze.shards.length}`, '#7df3ff');
        }
      }
    }
    if (this.player.x === this.maze.gate.x && this.player.y === this.maze.gate.y && this.gateOpen) {
      this.winLevel();
    }
  }

  winLevel() {
    this.screen = 'won';
    this.pathQueue = [];
    this.totalTime += this.elapsed;
    this.totalSteps += this.steps;
    const prevBest = this.best[this.levelIndex];
    const isBest = prevBest == null || this.elapsed < prevBest;
    if (isBest) {
      this.best[this.levelIndex] = Math.round(this.elapsed * 10) / 10;
      saveBest(this.best);
    }
    this.winStats = {
      time: this.elapsed,
      steps: this.steps,
      hints: this.hintsUsed,
      explored: this.exploredPct,
      par: this.par,
      best: this.best[this.levelIndex],
      isBest,
      final: this.levelIndex >= LEVELS.length - 1,
      totalTime: this.totalTime,
      totalSteps: this.totalSteps,
      stars: this.elapsed <= this.par ? 3 : this.elapsed <= this.par * 1.6 ? 2 : 1,
    };
    this.burst(this.player.x, this.player.y, '#ffd97a', 70);
    this.events.push('win');
  }

  // Firefly guide: a glowing scout flies the true route to the nearest shard
  // (or the gate). It reveals the minimap along the way — and costs +5 seconds.
  useHint() {
    if (this.screen !== 'playing') return false;
    const targets = this.maze.shards.filter((s) => !s.taken);
    const goal = targets.length
      ? targets
          .map((s) => this.routeTo(s))
          .filter(Boolean)
          .sort((a, b) => a.length - b.length)[0]
      : this.routeTo(this.maze.gate);
    if (!goal || goal.length < 2) return false;
    this.hintsUsed++;
    this.elapsed += TUNING.hintCostSec;
    this.hintGuide = { path: goal, t: 0 };
    for (const cell of goal) this.seen.add(key(cell.x, cell.y));
    this.toast(`A firefly shows the way (+${TUNING.hintCostSec}s)`, '#a8ffb0');
    this.events.push('hint');
    return true;
  }

  toast(text, color = '#eef3ff') {
    this.toasts.push({ text, color, t: 0, life: 2.6 });
    if (this.toasts.length > 3) this.toasts.shift();
  }

  burst(cx, cy, color, count) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.6 + Math.random() * 2.4;
      this.particles.push({
        x: cx + 0.5, y: cy + 0.5,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 0.8,
        t: 0, life: 0.7 + Math.random() * 0.8, color, size: 1.5 + Math.random() * 2.5,
      });
    }
  }

  // ---- per-frame update ---------------------------------------------------

  update(dt, now) {
    // Toasts and particles always breathe, even behind overlays.
    for (const toast of this.toasts) toast.t += dt;
    this.toasts = this.toasts.filter((t) => t.t < t.life);
    for (const p of this.particles) {
      p.t += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 2.2 * dt;
    }
    this.particles = this.particles.filter((p) => p.t < p.life);
    if (this.bumpT > 0) this.bumpT = Math.max(0, this.bumpT - dt);

    if (this.hintGuide) {
      this.hintGuide.t += dt * 7; // cells per second along the route
      if (this.hintGuide.t >= this.hintGuide.path.length) this.hintGuide = null;
    }

    if (this.screen !== 'playing') return;
    if (this.started) this.elapsed += dt;

    const player = this.player;
    if (player.moveT < 1) {
      player.moveT = Math.min(1, player.moveT + (dt * 1000) / TUNING.moveMs);
      const e = easeInOut(player.moveT);
      player.fx = player.fromX + (player.x - player.fromX) * e;
      player.fy = player.fromY + (player.y - player.fromY) * e;
      player.bob += dt * 14;
      if (player.moveT >= 1) {
        player.fx = player.x;
        player.fy = player.y;
        this.arrive();
      }
    }
    if (this.screen === 'playing' && player.moveT >= 1) {
      if (this.pathQueue.length) {
        const next = this.pathQueue.shift();
        const dir = DIRS.find((d) => player.x + d.x === next.x && player.y + d.y === next.y);
        if (!dir || !this.beginMove(dir)) this.pathQueue = [];
      } else if (this.heldDir) {
        this.beginMove(this.heldDir);
      }
    }
    void now;
  }
}

function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function loadBest() {
  try {
    const raw = localStorage.getItem('labirin-kunang-best');
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveBest(best) {
  try {
    localStorage.setItem('labirin-kunang-best', JSON.stringify(best));
  } catch {
    /* offline file play may refuse storage; the run still counts */
  }
}
