// Canvas rendering: the moonlit hedge garden, lantern light, fireflies, the
// fog-of-war minimap that fills as you explore, HUD, and every overlay screen.

import { FONT, LEVELS, PALETTE, PANEL, STAGE, TUNING, VIEW, formatTime, formatTimeTenths } from './config.js';
import { key } from './maze.js';
import { mulberry32 } from './rng.js';

let staticCache = { id: null, canvas: null };

export function drawScene(ctx, world, now, ui) {
  ui.buttons = [];
  drawNightSky(ctx, now);
  drawStageFrame(ctx, world);
  drawMaze(ctx, world, now);
  drawTopBar(ctx, world);
  drawPanel(ctx, world, now, ui);
  drawToasts(ctx, world);
  if (world.screen === 'title') drawTitle(ctx, world, now, ui);
  if (world.screen === 'paused') drawPause(ctx, world, ui);
  if (world.screen === 'help') drawHelp(ctx, world, ui);
  if (world.screen === 'won') drawWin(ctx, world, now, ui);
}

// ---- backdrop -------------------------------------------------------------

function drawNightSky(ctx, now) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, '#0d1734');
  grad.addColorStop(0.55, PALETTE.night);
  grad.addColorStop(1, PALETTE.nightDeep);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const rng = mulberry32(4242);
  for (let i = 0; i < 150; i++) {
    const x = rng() * VIEW.width;
    const y = rng() * VIEW.height;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(now / 900 + i * 1.7));
    ctx.fillStyle = `rgba(220,232,255,${(0.16 + rng() * 0.5) * tw})`;
    ctx.beginPath();
    ctx.arc(x, y, rng() * 1.4 + 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // A crescent moon keeping watch over the panel corner.
  ctx.save();
  ctx.shadowColor = 'rgba(255,233,180,0.8)';
  ctx.shadowBlur = 26;
  ctx.fillStyle = '#f7e8bd';
  ctx.beginPath();
  ctx.arc(1218, 52, 21, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#0d1734';
  ctx.beginPath();
  ctx.arc(1229, 45, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawStageFrame(ctx, world) {
  const lay = world.layout();
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  rr(ctx, lay.x - 10, lay.y - 10, lay.width + 20, lay.height + 20, 18);
  ctx.fillStyle = '#1b2748';
  ctx.fill();
  ctx.restore();
  rr(ctx, lay.x - 10, lay.y - 10, lay.width + 20, lay.height + 20, 18);
  ctx.strokeStyle = '#46588c';
  ctx.lineWidth = 2;
  ctx.stroke();
  rr(ctx, lay.x - 4, lay.y - 4, lay.width + 8, lay.height + 8, 13);
  ctx.strokeStyle = 'rgba(255,200,87,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

// ---- the maze itself --------------------------------------------------------

function drawMaze(ctx, world, now) {
  const lay = world.layout();
  ctx.save();
  rr(ctx, lay.x, lay.y, lay.width, lay.height, 10);
  ctx.clip();
  ctx.drawImage(staticLayer(world, lay), lay.x, lay.y);
  drawTrail(ctx, world, lay);
  drawPlannedPath(ctx, world, lay, now);
  drawHintGuide(ctx, world, lay, now);
  for (const shard of world.maze.shards) {
    if (!shard.taken) drawShard(ctx, lay, shard, now);
  }
  drawGate(ctx, world, lay, now, false);
  drawPlayer(ctx, world, lay, now);
  drawFireflies(ctx, world, lay, now);
  drawLanternDarkness(ctx, world, lay, now);
  // Things that must stay findable through the dark: beacon, shard glints, keeper.
  drawGate(ctx, world, lay, now, true);
  for (const shard of world.maze.shards) {
    if (!shard.taken) drawShardGlint(ctx, lay, shard, now);
  }
  drawPlayer(ctx, world, lay, now);
  drawParticles(ctx, world, lay);
  ctx.restore();
}

// Hedges and stone paths never change during a level: paint once, blit each frame.
function staticLayer(world, lay) {
  const id = `${world.maze.seed}:${world.maze.cols}x${world.maze.rows}:${lay.cell}`;
  if (staticCache.id === id) return staticCache.canvas;
  const canvas = document.createElement('canvas');
  canvas.width = lay.width;
  canvas.height = lay.height;
  const ctx = canvas.getContext('2d');
  const { grid, cols, rows } = world.maze;
  const c = lay.cell;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const px = x * c;
      const py = y * c;
      const rng = mulberry32(world.maze.seed ^ (x * 73856093) ^ (y * 19349663));
      if (grid[y][x] === 0) drawPathTile(ctx, px, py, c, x, y, rng);
      else drawHedge(ctx, px, py, c, rng, grid[y - 1]?.[x] === 0);
    }
  }
  // A soft inner vignette so the garden feels enclosed.
  const vg = ctx.createRadialGradient(lay.width / 2, lay.height / 2, lay.height * 0.35, lay.width / 2, lay.height / 2, lay.width * 0.72);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(2,6,16,0.42)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, lay.width, lay.height);
  staticCache = { id, canvas };
  return canvas;
}

function drawPathTile(ctx, px, py, c, x, y, rng) {
  ctx.fillStyle = (x + y) % 2 === 0 ? PALETTE.pathA : PALETTE.pathB;
  ctx.fillRect(px, py, c, c);
  ctx.strokeStyle = 'rgba(120,140,190,0.14)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, c - 1, c - 1);
  // Pebbles and the odd moon-pale flower at the tile's edge.
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = `rgba(170,188,226,${0.10 + rng() * 0.16})`;
    ctx.beginPath();
    ctx.ellipse(px + rng() * c, py + rng() * c, 1.5 + rng() * 2.6, 1 + rng() * 1.6, rng() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  if (rng() < 0.16) {
    const fx = px + c * (0.2 + rng() * 0.6);
    const fy = py + c * (0.2 + rng() * 0.6);
    ctx.fillStyle = rng() < 0.5 ? '#e8b7ff' : '#ffd9ec';
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(fx + Math.cos(a) * c * 0.07, fy + Math.sin(a) * c * 0.07, c * 0.055, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.arc(fx, fy, c * 0.045, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHedge(ctx, px, py, c, rng, litTop) {
  const grad = ctx.createLinearGradient(px, py, px, py + c);
  grad.addColorStop(0, '#1c6b3c');
  grad.addColorStop(0.45, PALETTE.hedge);
  grad.addColorStop(1, '#0b3520');
  ctx.fillStyle = grad;
  rr(ctx, px + 1, py + 1, c - 2, c - 2, Math.min(9, c * 0.24));
  ctx.fill();
  // Leaf clusters: little overlapping arcs in three greens.
  const greens = ['rgba(53,176,106,0.55)', 'rgba(31,122,68,0.65)', 'rgba(120,220,150,0.35)'];
  for (let i = 0; i < 9; i++) {
    ctx.fillStyle = greens[Math.floor(rng() * greens.length)];
    ctx.beginPath();
    ctx.arc(px + c * (0.14 + rng() * 0.72), py + c * (0.16 + rng() * 0.68), c * (0.09 + rng() * 0.13), 0, Math.PI * 2);
    ctx.fill();
  }
  if (litTop) {
    ctx.fillStyle = 'rgba(190,255,205,0.20)';
    rr(ctx, px + 3, py + 2, c - 6, Math.max(3, c * 0.14), 4);
    ctx.fill();
  }
  if (rng() < 0.10) {
    ctx.fillStyle = '#ffb7d9';
    ctx.beginPath();
    ctx.arc(px + c * (0.25 + rng() * 0.5), py + c * (0.25 + rng() * 0.5), Math.max(1.6, c * 0.05), 0, Math.PI * 2);
    ctx.fill();
  }
}

function cellCenter(lay, x, y) {
  return { x: lay.x + (x + 0.5) * lay.cell, y: lay.y + (y + 0.5) * lay.cell };
}

function drawTrail(ctx, world, lay) {
  ctx.fillStyle = 'rgba(255,207,110,0.30)';
  for (const visitedKey of world.visited) {
    const [x, y] = visitedKey.split(',').map(Number);
    const c = cellCenter(lay, x, y);
    ctx.beginPath();
    ctx.arc(c.x, c.y, Math.max(2, lay.cell * 0.09), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlannedPath(ctx, world, lay, now) {
  const path = world.pathQueue.length ? world.pathQueue : world.hoverPath;
  if (!path || world.screen !== 'playing') return;
  const pulse = 0.55 + 0.35 * Math.sin(now / 160);
  path.forEach((cell, i) => {
    const c = cellCenter(lay, cell.x, cell.y);
    ctx.fillStyle = `rgba(125,243,255,${pulse * (1 - i / (path.length + 4))})`;
    ctx.beginPath();
    ctx.arc(c.x, c.y, Math.max(2.4, lay.cell * 0.13), 0, Math.PI * 2);
    ctx.fill();
  });
  const end = cellCenter(lay, path[path.length - 1].x, path[path.length - 1].y);
  ctx.strokeStyle = `rgba(125,243,255,${pulse})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(end.x, end.y, lay.cell * 0.34, 0, Math.PI * 2);
  ctx.stroke();
}

function drawHintGuide(ctx, world, lay, now) {
  const guide = world.hintGuide;
  if (!guide) return;
  guide.path.forEach((cell, i) => {
    if (i > guide.t) return;
    const c = cellCenter(lay, cell.x, cell.y);
    ctx.fillStyle = 'rgba(168,255,176,0.5)';
    ctx.beginPath();
    ctx.arc(c.x, c.y, Math.max(2, lay.cell * 0.1), 0, Math.PI * 2);
    ctx.fill();
  });
  const idx = Math.min(guide.path.length - 1, Math.floor(guide.t));
  const cell = guide.path[idx];
  const c = cellCenter(lay, cell.x, cell.y);
  const glow = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, lay.cell * 0.9);
  glow.addColorStop(0, 'rgba(190,255,190,0.95)');
  glow.addColorStop(0.35, 'rgba(120,255,150,0.45)');
  glow.addColorStop(1, 'rgba(120,255,150,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(c.x, c.y, lay.cell * 0.9, 0, Math.PI * 2);
  ctx.fill();
  void now;
}

function drawShard(ctx, lay, shard, now) {
  const c = cellCenter(lay, shard.x, shard.y);
  const bob = Math.sin(now / 420 + shard.x * 1.3 + shard.y) * lay.cell * 0.07;
  const r = lay.cell * 0.30;
  const glow = ctx.createRadialGradient(c.x, c.y + bob, 0, c.x, c.y + bob, r * 2.6);
  glow.addColorStop(0, 'rgba(125,243,255,0.75)');
  glow.addColorStop(1, 'rgba(125,243,255,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(c.x, c.y + bob, r * 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(c.x, c.y + bob);
  ctx.rotate(Math.sin(now / 700 + shard.x) * 0.22);
  const grad = ctx.createLinearGradient(0, -r, 0, r);
  grad.addColorStop(0, '#eaffff');
  grad.addColorStop(0.5, PALETTE.shard);
  grad.addColorStop(1, PALETTE.shardDeep);
  ctx.fillStyle = grad;
  ctx.strokeStyle = '#d9fbff';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r * 0.62, 0);
  ctx.lineTo(0, r);
  ctx.lineTo(-r * 0.62, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.moveTo(-r * 0.62, 0);
  ctx.lineTo(r * 0.62, 0);
  ctx.moveTo(0, -r);
  ctx.lineTo(0, r);
  ctx.stroke();
  ctx.restore();
}

function drawShardGlint(ctx, lay, shard, now) {
  const c = cellCenter(lay, shard.x, shard.y);
  const tw = 0.5 + 0.5 * Math.sin(now / 300 + shard.x * 2 + shard.y);
  ctx.save();
  ctx.strokeStyle = `rgba(190,250,255,${0.35 + tw * 0.55})`;
  ctx.lineWidth = 2;
  const r = lay.cell * (0.34 + tw * 0.1);
  for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
    ctx.beginPath();
    ctx.moveTo(c.x + dx * r * 0.45, c.y + dy * r * 0.45);
    ctx.lineTo(c.x + dx * r, c.y + dy * r);
    ctx.stroke();
  }
  ctx.restore();
}

// The moon gate: stone arch, portal mist, chains while it sleeps, and a golden
// beacon beam so the way out is always marked — faint asleep, blazing awake.
function drawGate(ctx, world, lay, now, beaconOnly) {
  const gate = world.maze.gate;
  const c = cellCenter(lay, gate.x, gate.y);
  const cell = lay.cell;
  const open = world.gateOpen;
  if (beaconOnly) {
    const strength = open ? 0.5 + 0.16 * Math.sin(now / 260) : 0.16;
    const beam = ctx.createLinearGradient(c.x, lay.y, c.x, c.y);
    beam.addColorStop(0, `rgba(255,217,122,0)`);
    beam.addColorStop(1, `rgba(255,217,122,${strength})`);
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(c.x - cell * 0.10, lay.y);
    ctx.lineTo(c.x + cell * 0.10, lay.y);
    ctx.lineTo(c.x + cell * 0.52, c.y);
    ctx.lineTo(c.x - cell * 0.52, c.y);
    ctx.closePath();
    ctx.fill();
    drawPillLabel(ctx, Math.min(c.x, lay.x + lay.width - 92), Math.max(lay.y + 16, c.y - cell * 1.05),
      open ? '★ EXIT — GATE OPEN' : 'EXIT — MOON GATE', open ? '#ffd97a' : '#c9b8ff');
    return;
  }
  const w = cell * 0.94;
  const h = cell * 1.12;
  const x = c.x - w / 2;
  const y = c.y - h / 2;
  // Portal mist inside the arch.
  const portal = ctx.createRadialGradient(c.x, c.y, 2, c.x, c.y, cell * 0.62);
  if (open) {
    portal.addColorStop(0, '#fff6d8');
    portal.addColorStop(0.55, '#ffd97a');
    portal.addColorStop(1, 'rgba(255,170,60,0.15)');
  } else {
    portal.addColorStop(0, '#6d5aa8');
    portal.addColorStop(0.6, '#3d2f66');
    portal.addColorStop(1, 'rgba(40,28,80,0.2)');
  }
  ctx.fillStyle = portal;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.16, y + h);
  ctx.lineTo(x + w * 0.16, y + h * 0.34);
  ctx.quadraticCurveTo(c.x, y - h * 0.08, x + w * 0.84, y + h * 0.34);
  ctx.lineTo(x + w * 0.84, y + h);
  ctx.closePath();
  ctx.fill();
  // Stone pillars and arch stones.
  ctx.fillStyle = '#5a6b96';
  rr(ctx, x, y + h * 0.3, w * 0.2, h * 0.7, 4); ctx.fill();
  rr(ctx, x + w * 0.8, y + h * 0.3, w * 0.2, h * 0.7, 4); ctx.fill();
  ctx.strokeStyle = '#7d90bd';
  ctx.lineWidth = Math.max(4, cell * 0.14);
  ctx.beginPath();
  ctx.arc(c.x, y + h * 0.34, w * 0.42, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = open ? PALETTE.gold : PALETTE.gateLocked;
  for (let i = 0; i < 5; i++) {
    const a = Math.PI + (i / 4) * Math.PI;
    ctx.beginPath();
    ctx.arc(c.x + Math.cos(a) * w * 0.42, y + h * 0.34 + Math.sin(a) * w * 0.42, Math.max(2, cell * 0.055), 0, Math.PI * 2);
    ctx.fill();
  }
  if (!open) {
    // Crossed chains and a lock while shards are missing.
    ctx.strokeStyle = 'rgba(210,200,240,0.85)';
    ctx.lineWidth = Math.max(2, cell * 0.05);
    ctx.beginPath();
    ctx.moveTo(x + w * 0.18, y + h * 0.38);
    ctx.lineTo(x + w * 0.82, y + h * 0.92);
    ctx.moveTo(x + w * 0.82, y + h * 0.38);
    ctx.lineTo(x + w * 0.18, y + h * 0.92);
    ctx.stroke();
    ctx.fillStyle = '#2c2350';
    rr(ctx, c.x - cell * 0.13, c.y - cell * 0.1, cell * 0.26, cell * 0.24, 4);
    ctx.fill();
    ctx.strokeStyle = '#c9b8ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(c.x, c.y - cell * 0.1, cell * 0.09, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = '#ffd97a';
    ctx.beginPath();
    ctx.arc(c.x, c.y + cell * 0.02, Math.max(2, cell * 0.045), 0, Math.PI * 2);
    ctx.fill();
  } else {
    const swirl = 0.5 + 0.5 * Math.sin(now / 240);
    ctx.strokeStyle = `rgba(255,255,255,${0.35 + swirl * 0.4})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, cell * 0.2, cell * 0.34, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawPillLabel(ctx, cx, cy, text, color) {
  ctx.save();
  ctx.font = `700 13px ${FONT.body}`;
  const w = ctx.measureText(text).width + 22;
  rr(ctx, cx - w / 2, cy - 13, w, 26, 13);
  ctx.fillStyle = 'rgba(8,13,30,0.82)';
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, cy + 1);
  ctx.restore();
}

// The lantern keeper: teal cloak, gold scarf, warm face, swinging lantern.
function drawPlayer(ctx, world, lay, now) {
  const p = world.player;
  const bump = world.bumpT > 0 && world.bumpDir
    ? Math.sin((world.bumpT / 0.16) * Math.PI) * 0.14
    : 0;
  const bx = world.bumpDir ? world.bumpDir.x * bump : 0;
  const by = world.bumpDir ? world.bumpDir.y * bump : 0;
  const c = cellCenter(lay, p.fx + bx, p.fy + by);
  const cell = lay.cell;
  const moving = p.moveT < 1;
  const bob = moving ? Math.abs(Math.sin(p.bob)) * cell * 0.06 : Math.sin(now / 600) * cell * 0.02;
  const flip = p.facing === 'left' ? -1 : 1;

  ctx.save();
  ctx.translate(c.x, c.y - bob);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(0, cell * 0.42 + bob, cell * 0.3, cell * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  // Lantern glow halo.
  const lx = flip * cell * 0.42;
  const ly = cell * 0.08 + Math.sin(now / 380) * cell * 0.03;
  const halo = ctx.createRadialGradient(lx, ly, 0, lx, ly, cell * 1.15);
  halo.addColorStop(0, 'rgba(255,214,120,0.85)');
  halo.addColorStop(0.4, 'rgba(255,190,90,0.30)');
  halo.addColorStop(1, 'rgba(255,190,90,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(lx, ly, cell * 1.15, 0, Math.PI * 2);
  ctx.fill();
  // Cloak body.
  const cloak = ctx.createLinearGradient(0, -cell * 0.42, 0, cell * 0.44);
  cloak.addColorStop(0, '#2dd4bf');
  cloak.addColorStop(0.55, '#0f766e');
  cloak.addColorStop(1, '#0a4a44');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(0, -cell * 0.44);
  ctx.quadraticCurveTo(cell * 0.34, -cell * 0.3, cell * 0.3, cell * 0.42);
  ctx.quadraticCurveTo(0, cell * 0.52, -cell * 0.3, cell * 0.42);
  ctx.quadraticCurveTo(-cell * 0.34, -cell * 0.3, 0, -cell * 0.44);
  ctx.fill();
  ctx.strokeStyle = 'rgba(190,255,240,0.5)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Hood and face.
  ctx.fillStyle = '#115e59';
  ctx.beginPath();
  ctx.arc(0, -cell * 0.24, cell * 0.27, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd9b3';
  ctx.beginPath();
  ctx.arc(flip * cell * 0.03, -cell * 0.2, cell * 0.19, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#26304d';
  const lookX = p.facing === 'left' ? -cell * 0.05 : p.facing === 'right' ? cell * 0.05 : 0;
  const lookY = p.facing === 'down' ? cell * 0.04 : p.facing === 'up' ? -cell * 0.04 : 0;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(flip * cell * 0.03 + side * cell * 0.075 + lookX, -cell * 0.21 + lookY, Math.max(1.6, cell * 0.032), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#b96a4a';
  ctx.lineWidth = Math.max(1.4, cell * 0.03);
  ctx.beginPath();
  ctx.arc(flip * cell * 0.03 + lookX, -cell * 0.13 + lookY, cell * 0.06, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  // Gold scarf.
  ctx.fillStyle = PALETTE.gold;
  rr(ctx, -cell * 0.2, -cell * 0.045, cell * 0.4, cell * 0.11, cell * 0.05);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-flip * cell * 0.16, cell * 0.05);
  ctx.lineTo(-flip * cell * 0.3, cell * 0.3 + Math.sin(now / 300) * cell * 0.03);
  ctx.lineTo(-flip * cell * 0.06, cell * 0.16);
  ctx.closePath();
  ctx.fill();
  // Arm + lantern.
  ctx.strokeStyle = '#0f766e';
  ctx.lineWidth = Math.max(3, cell * 0.1);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(flip * cell * 0.18, cell * 0.02);
  ctx.lineTo(lx, ly - cell * 0.14);
  ctx.stroke();
  ctx.fillStyle = '#3a2c14';
  rr(ctx, lx - cell * 0.11, ly - cell * 0.15, cell * 0.22, cell * 0.3, 4);
  ctx.fill();
  const flame = 0.85 + 0.15 * Math.sin(now / 90);
  ctx.fillStyle = `rgba(255,${Math.floor(200 * flame)},110,1)`;
  rr(ctx, lx - cell * 0.07, ly - cell * 0.1, cell * 0.14, cell * 0.2, 3);
  ctx.fill();
  ctx.strokeStyle = '#ffd97a';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(lx, ly - cell * 0.16, cell * 0.07, Math.PI, 0);
  ctx.stroke();
  ctx.restore();
}

function drawFireflies(ctx, world, lay, now) {
  for (const fly of world.fireflies) {
    const x = lay.x + ((fly.x + Math.sin(now / 5200 * fly.speed + fly.drift) * 0.03 + 1) % 1) * lay.width;
    const y = lay.y + ((fly.y + Math.cos(now / 6100 * fly.speed + fly.phase) * 0.03 + 1) % 1) * lay.height;
    const glow = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(now / 620 * fly.speed + fly.phase * 3), 2);
    ctx.fillStyle = `rgba(255,236,160,${glow * 0.9})`;
    ctx.beginPath();
    ctx.arc(x, y, 1.8 + glow * 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(255,220,130,${glow * 0.18})`;
    ctx.beginPath();
    ctx.arc(x, y, 7 + glow * 6, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Night darkness with a warm hole where the lantern burns.
function drawLanternDarkness(ctx, world, lay, now) {
  const p = world.player;
  const c = cellCenter(lay, p.fx, p.fy);
  const flicker = 1 + Math.sin(now / 170) * 0.02 + Math.sin(now / 47) * 0.012;
  const radius = lay.cell * TUNING.lanternCells * flicker;
  const grad = ctx.createRadialGradient(c.x, c.y, radius * 0.12, c.x, c.y, radius);
  grad.addColorStop(0, 'rgba(255,196,96,0.10)');
  grad.addColorStop(0.45, 'rgba(10,16,38,0.08)');
  grad.addColorStop(0.78, 'rgba(6,10,28,0.30)');
  grad.addColorStop(1, 'rgba(4,7,20,0.52)');
  ctx.fillStyle = grad;
  ctx.fillRect(lay.x, lay.y, lay.width, lay.height);
}

function drawParticles(ctx, world, lay) {
  for (const p of world.particles) {
    const alpha = 1 - p.t / p.life;
    ctx.fillStyle = hexWithAlpha(p.color, alpha);
    ctx.beginPath();
    ctx.arc(lay.x + p.x * lay.cell, lay.y + p.y * lay.cell, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---- top bar + side panel ---------------------------------------------------

function drawTopBar(ctx, world) {
  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.goldSoft;
  ctx.font = `700 30px ${FONT.title}`;
  ctx.textAlign = 'left';
  ctx.fillText('✦ Labirin Kunang-Kunang', STAGE.x, 38);
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.font = `600 15px ${FONT.body}`;
  ctx.fillText(`Level ${world.levelIndex + 1}/${LEVELS.length} · ${world.level.name} — ${world.level.subtitle} · seed ${world.maze.seed % 100000}`, STAGE.x + 2, 68);
  // Big readable run chips over the stage corner: timed and counted at a glance.
  const chips = [
    { label: '⏱ TIME', value: formatTimeTenths(world.elapsed), color: PALETTE.goldSoft },
    { label: '👣 STEPS', value: String(world.steps), color: '#bfe9ff' },
    { label: '◆ SHARDS', value: `${world.shardsGot}/${world.maze.shards.length}`, color: PALETTE.shard },
  ];
  let cx = STAGE.x + STAGE.width;
  ctx.textAlign = 'center';
  for (const chip of chips.reverse()) {
    const w = 118;
    cx -= w + 10;
    rr(ctx, cx, 16, w, 58, 14);
    ctx.fillStyle = 'rgba(13,22,46,0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,150,220,0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = PALETTE.inkFaint;
    ctx.font = `700 11px ${FONT.body}`;
    ctx.fillText(chip.label, cx + w / 2, 33);
    ctx.fillStyle = chip.color;
    ctx.font = `800 25px ${FONT.mono}`;
    ctx.fillText(chip.value, cx + w / 2, 57);
  }
  ctx.restore();
}

function drawPanel(ctx, world, now, ui) {
  const { x, y, width, height } = PANEL;
  ctx.save();
  rr(ctx, x, y, width, height, 20);
  const grad = ctx.createLinearGradient(x, y, x, y + height);
  grad.addColorStop(0, '#14203f');
  grad.addColorStop(1, '#0c152e');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `800 19px ${FONT.body}`;
  ctx.fillText('✦  GARDEN MAP', x + 20, y + 34);
  ctx.fillStyle = PALETTE.inkFaint;
  ctx.font = `600 12.5px ${FONT.body}`;
  ctx.fillText('fills in as you explore', x + 196, y + 35);

  drawMinimap(ctx, world, x + 18, y + 56, width - 36, now);

  // Objective line under the map.
  const objY = y + 56 + (width - 36) * (world.maze.rows / world.maze.cols) + 26;
  ctx.textAlign = 'center';
  ctx.font = `700 16.5px ${FONT.body}`;
  if (world.gateOpen) {
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText('★ Gate open — walk out the EXIT!', x + width / 2, objY);
  } else {
    ctx.fillStyle = PALETTE.shard;
    const left = world.maze.shards.length - world.shardsGot;
    ctx.fillText(`◆ ${left} moon shard${left === 1 ? '' : 's'} left to wake the gate`, x + width / 2, objY);
  }

  // Stat grid: the timed, counted run in full.
  const stats = [
    ['TIME', formatTimeTenths(world.elapsed), PALETTE.goldSoft],
    ['STEPS', String(world.steps), '#bfe9ff'],
    ['EXPLORED', `${world.exploredPct}%`, PALETTE.good],
    ['PAR', formatTime(world.par), PALETTE.inkSoft],
  ];
  const gridY = objY + 22;
  const cellW = (width - 36 - 10) / 2;
  stats.forEach(([label, value, color], i) => {
    const sx = x + 18 + (i % 2) * (cellW + 10);
    const sy = gridY + Math.floor(i / 2) * 62;
    rr(ctx, sx, sy, cellW, 54, 12);
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,150,220,0.28)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = PALETTE.inkFaint;
    ctx.font = `700 11px ${FONT.body}`;
    ctx.fillText(label, sx + cellW / 2, sy + 15);
    ctx.fillStyle = color;
    ctx.font = `800 23px ${FONT.mono}`;
    ctx.fillText(value, sx + cellW / 2, sy + 38);
  });

  const best = world.best[world.levelIndex];
  ctx.fillStyle = PALETTE.inkFaint;
  ctx.font = `600 13px ${FONT.body}`;
  ctx.fillText(best != null ? `Best on this garden: ${formatTimeTenths(best)}` : 'No finish yet on this garden — set the best!', x + width / 2, gridY + 142);

  // Buttons: mouse does everything the keyboard does.
  const btnY = gridY + 162;
  const buttons = [
    { id: 'hint', label: `✦ Firefly guide (+5s)`, wide: true, accent: '#a8ffb0' },
    { id: 'pause', label: '❚❚ Pause (P)' },
    { id: 'help', label: '? Help (H)' },
    { id: 'restart', label: '↺ Restart (R)' },
    { id: 'mute', label: ui.muted ? '♪ Sound off (M)' : '♪ Sound on (M)' },
  ];
  let by = btnY;
  for (let i = 0; i < buttons.length; i++) {
    const b = buttons[i];
    if (b.wide) {
      drawButton(ctx, ui, b.id, x + 18, by, width - 36, 42, b.label, b.accent);
      by += 52;
    } else {
      const bw = (width - 36 - 10) / 2;
      drawButton(ctx, ui, b.id, x + 18, by, bw, 40, b.label);
      const next = buttons[i + 1];
      if (next && !next.wide) {
        drawButton(ctx, ui, next.id, x + 18 + bw + 10, by, bw, 40, next.label);
        i++;
      }
      by += 50;
    }
  }

  ctx.fillStyle = PALETTE.inkFaint;
  ctx.font = `600 13px ${FONT.body}`;
  ctx.fillText('WASD / arrows move · click a path to walk there', x + width / 2, y + height - 22);
  ctx.restore();
}

// Fog-of-war minimap: unseen garden stays dark; seen hedges and paths appear,
// your walked trail glows gold, shards glint, the gate is always marked.
function drawMinimap(ctx, world, x, y, width, now) {
  const { cols, rows, grid } = world.maze;
  const cell = width / cols;
  const height = cell * rows;
  ctx.save();
  rr(ctx, x - 4, y - 4, width + 8, height + 8, 12);
  ctx.fillStyle = '#070d1f';
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,150,220,0.4)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  rr(ctx, x, y, width, height, 8);
  ctx.clip();
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      const k = key(cx, cy);
      const px = x + cx * cell;
      const py = y + cy * cell;
      if (!world.seen.has(k)) {
        ctx.fillStyle = (cx + cy) % 2 ? '#0b1329' : '#0a1124';
        ctx.fillRect(px, py, cell + 0.5, cell + 0.5);
        continue;
      }
      if (grid[cy][cx] === 1) {
        ctx.fillStyle = '#1d5c38';
        ctx.fillRect(px, py, cell + 0.5, cell + 0.5);
        ctx.fillStyle = 'rgba(120,230,160,0.35)';
        ctx.fillRect(px, py, cell + 0.5, Math.max(1.5, cell * 0.22));
      } else if (world.visited.has(k)) {
        ctx.fillStyle = '#8a6a2f';
        ctx.fillRect(px, py, cell + 0.5, cell + 0.5);
        ctx.fillStyle = PALETTE.trail;
        ctx.beginPath();
        ctx.arc(px + cell / 2, py + cell / 2, Math.max(1.8, cell * 0.2), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#33436e';
        ctx.fillRect(px, py, cell + 0.5, cell + 0.5);
      }
    }
  }
  // Start flag, shard glints (once seen), gate marker, keeper dot.
  const start = world.maze.start;
  ctx.fillStyle = '#bfe9ff';
  ctx.font = `800 ${Math.max(10, cell * 0.8)}px ${FONT.body}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('⚑', x + (start.x + 0.5) * cell, y + (start.y + 0.5) * cell);
  for (const shard of world.maze.shards) {
    if (shard.taken || !world.seen.has(key(shard.x, shard.y))) continue;
    ctx.fillStyle = PALETTE.shard;
    ctx.save();
    ctx.translate(x + (shard.x + 0.5) * cell, y + (shard.y + 0.5) * cell);
    ctx.rotate(Math.PI / 4);
    const r = Math.max(3, cell * 0.3);
    ctx.fillRect(-r / 1.4, -r / 1.4, r * 1.4, r * 1.4);
    ctx.restore();
  }
  const gate = world.maze.gate;
  const gx = x + (gate.x + 0.5) * cell;
  const gy = y + (gate.y + 0.5) * cell;
  const pulse = 0.6 + 0.4 * Math.sin(now / 280);
  ctx.fillStyle = world.gateOpen ? PALETTE.gold : '#c9b8ff';
  ctx.beginPath();
  ctx.arc(gx, gy, Math.max(5, cell * 0.42) * pulse + 2, 0, Math.PI * 2);
  ctx.globalAlpha = 0.3;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.font = `900 ${Math.max(11, cell * 0.95)}px ${FONT.body}`;
  ctx.fillText('★', gx, gy + 1);
  const p = world.player;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#0f766e';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(x + (p.fx + 0.5) * cell, y + (p.fy + 0.5) * cell, Math.max(4.5, cell * 0.34), 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawButton(ctx, ui, id, x, y, w, h, label, accent = PALETTE.ink) {
  const hovered = ui.hover && ui.hover.x >= x && ui.hover.x <= x + w && ui.hover.y >= y && ui.hover.y <= y + h;
  ui.buttons.push({ id, x, y, w, h });
  rr(ctx, x, y, w, h, 12);
  ctx.fillStyle = hovered ? 'rgba(90,130,220,0.35)' : 'rgba(255,255,255,0.06)';
  ctx.fill();
  ctx.strokeStyle = hovered ? accent : 'rgba(120,150,220,0.45)';
  ctx.lineWidth = hovered ? 2 : 1.5;
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.font = `700 15px ${FONT.body}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
}

function drawToasts(ctx, world) {
  const lay = world.layout();
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  world.toasts.forEach((toast, i) => {
    const alpha = Math.min(1, toast.t * 5, (toast.life - toast.t) * 2.5);
    ctx.font = `800 21px ${FONT.body}`;
    const w = ctx.measureText(toast.text).width + 44;
    const cx = lay.x + lay.width / 2;
    const cy = lay.y + lay.height - 42 - i * 46 + (1 - Math.min(1, toast.t * 4)) * 10;
    ctx.globalAlpha = Math.max(0, alpha);
    rr(ctx, cx - w / 2, cy - 22, w, 44, 22);
    ctx.fillStyle = 'rgba(8,13,30,0.88)';
    ctx.fill();
    ctx.strokeStyle = toast.color;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = toast.color;
    ctx.fillText(toast.text, cx, cy + 1);
  });
  ctx.restore();
}

// ---- overlays -----------------------------------------------------------------

function overlayCard(ctx, w, h) {
  const x = STAGE.x + (STAGE.width - w) / 2;
  const y = STAGE.y + (STAGE.height - h) / 2 + 6;
  ctx.save();
  ctx.fillStyle = 'rgba(4,7,18,0.45)';
  ctx.fillRect(STAGE.x - 10, STAGE.y - 10, STAGE.width + 20, STAGE.height + 20);
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 10;
  rr(ctx, x, y, w, h, 24);
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, 'rgba(24,36,70,0.97)');
  grad.addColorStop(1, 'rgba(12,20,44,0.97)');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,200,87,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
  return { x, y, w, h };
}

function drawTitle(ctx, world, now, ui) {
  const card = overlayCard(ctx, 620, 520);
  const cx = card.x + card.w / 2;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.shard;
  ctx.font = `700 15px ${FONT.body}`;
  ctx.fillText('✦  A  N I G H T - G A R D E N  M A Z E  ✦', cx, card.y + 44);
  ctx.fillStyle = PALETTE.goldSoft;
  ctx.font = `700 52px ${FONT.title}`;
  ctx.fillText('Labirin', cx, card.y + 96);
  ctx.fillText('Kunang-Kunang', cx, card.y + 150);
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.font = `500 17.5px ${FONT.body}`;
  wrapText(ctx, 'You are the lantern keeper. Three moon shards sleep in the hedges — gather them to wake the golden gate, then walk out before the fireflies go home.', cx, card.y + 196, 520, 25);
  // The three gardens.
  LEVELS.forEach((level, i) => {
    const lx = card.x + 62 + i * 172;
    rr(ctx, lx, card.y + 262, 156, 76, 14);
    ctx.fillStyle = i === 0 ? 'rgba(255,200,87,0.14)' : 'rgba(255,255,255,0.05)';
    ctx.fill();
    ctx.strokeStyle = i === 0 ? PALETTE.gold : 'rgba(120,150,220,0.4)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = PALETTE.ink;
    ctx.font = `800 15px ${FONT.body}`;
    ctx.fillText(`${i + 1}. ${level.name}`, lx + 78, card.y + 288);
    ctx.fillStyle = PALETTE.inkFaint;
    ctx.font = `600 13px ${FONT.body}`;
    ctx.fillText(level.subtitle, lx + 78, card.y + 310);
    ctx.fillText(`${level.cols}×${level.rows} hedges`, lx + 78, card.y + 328);
  });
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.font = `600 15.5px ${FONT.body}`;
  ctx.fillText('WASD / arrows to walk · click any path to stroll there', cx, card.y + 372);
  ctx.fillText('Your map fills as you explore · every run is timed & counted', cx, card.y + 396);
  const pulse = 0.5 + 0.5 * Math.sin(now / 320);
  drawButton(ctx, ui, 'start', cx - 150, card.y + 422, 300, 56, '✦  Light the lantern — Start', pulse > 0.5 ? PALETTE.goldSoft : PALETTE.gold);
  ctx.fillStyle = PALETTE.inkFaint;
  ctx.font = `600 13px ${FONT.body}`;
  ctx.fillText(`seed ${world.seedBase % 100000} · press Enter to start · H for help`, cx, card.y + 498);
  ctx.restore();
}

function drawPause(ctx, world, ui) {
  const card = overlayCard(ctx, 440, 330);
  const cx = card.x + card.w / 2;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.goldSoft;
  ctx.font = `700 40px ${FONT.title}`;
  ctx.fillText('Paused', cx, card.y + 58);
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.font = `600 16px ${FONT.body}`;
  ctx.fillText(`⏱ ${formatTimeTenths(world.elapsed)} · 👣 ${world.steps} steps · ◆ ${world.shardsGot}/${world.maze.shards.length} shards`, cx, card.y + 102);
  drawButton(ctx, ui, 'resume', cx - 140, card.y + 132, 280, 50, '▶ Resume (P / Esc)', PALETTE.good);
  drawButton(ctx, ui, 'restart', cx - 140, card.y + 196, 280, 50, '↺ Restart garden (R)');
  drawButton(ctx, ui, 'title', cx - 140, card.y + 260, 280, 50, '✦ Back to title');
  ctx.restore();
}

function drawHelp(ctx, world, ui) {
  const card = overlayCard(ctx, 640, 520);
  const cx = card.x + card.w / 2;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.goldSoft;
  ctx.font = `700 38px ${FONT.title}`;
  ctx.fillText('How to keep the lantern', cx, card.y + 52);
  const lines = [
    ['✦ Goal', 'Collect all 3 ◆ moon shards, then leave through the ★ EXIT gate.'],
    ['➜ Move', 'WASD or arrow keys. Hold to keep walking; hedges bump softly.'],
    ['➜ Mouse', 'Hover shows the route; click any open path and stroll there.'],
    ['✦ Map', 'The garden map fills in as you explore — gold is where you walked.'],
    ['⏱ Run', 'Timer starts on your first step. Steps and explored % are counted.'],
    ['✦ Guide', 'A firefly flies the true route and reveals the map — for +5 seconds.'],
    ['☾ Gardens', 'Three mazes grow larger and tighter. Beat par for three stars.'],
    ['➜ Keys', 'P pause · H help · R restart · M mute · Enter confirm.'],
  ];
  ctx.textAlign = 'left';
  lines.forEach(([head, body], i) => {
    const ly = card.y + 104 + i * 42;
    ctx.fillStyle = PALETTE.goldSoft;
    ctx.font = `800 16px ${FONT.body}`;
    ctx.fillText(head, card.x + 48, ly);
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.font = `500 15.5px ${FONT.body}`;
    ctx.fillText(body, card.x + 168, ly);
  });
  drawButton(ctx, ui, 'close-help', cx - 130, card.y + 452, 260, 48, 'Back to the garden (H)', PALETTE.good);
  ctx.restore();
  void world;
}

function drawWin(ctx, world, now, ui) {
  const stats = world.winStats;
  const card = overlayCard(ctx, 580, 520);
  const cx = card.x + card.w / 2;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.shard;
  ctx.font = `700 15px ${FONT.body}`;
  ctx.fillText(stats.final ? '✦  T H E  W H O L E  G A R D E N  I S  L I T  ✦' : '✦  G A R D E N  C L E A R E D  ✦', cx, card.y + 42);
  ctx.fillStyle = PALETTE.goldSoft;
  ctx.font = `700 44px ${FONT.title}`;
  ctx.fillText(stats.final ? 'You walked out under the moon!' : `${world.level.name} — out!`, cx, card.y + 88);
  // Stars pop in one by one.
  for (let i = 0; i < 3; i++) {
    const sx = cx + (i - 1) * 74;
    const sy = card.y + 148;
    const earned = i < stats.stars;
    const pop = earned ? Math.min(1, Math.max(0, (now % 100000) / 100000)) : 0;
    void pop;
    ctx.font = `${earned ? 54 : 44}px ${FONT.body}`;
    ctx.fillStyle = earned ? PALETTE.gold : 'rgba(140,155,195,0.35)';
    ctx.shadowColor = earned ? 'rgba(255,200,87,0.8)' : 'transparent';
    ctx.shadowBlur = earned ? 18 : 0;
    ctx.fillText('★', sx, sy);
  }
  ctx.shadowBlur = 0;
  const rows = [
    ['⏱ Time', formatTimeTenths(stats.time), stats.isBest ? '★ new best!' : `best ${formatTimeTenths(stats.best)}`],
    ['👣 Steps', String(stats.steps), `${stats.explored}% explored`],
    ['◆ Shards', `${world.maze.shards.length}/${world.maze.shards.length}`, stats.hints ? `${stats.hints} firefly guide${stats.hints === 1 ? '' : 's'}` : 'no guides used'],
    ['◎ Par', formatTime(stats.par), stats.time <= stats.par ? 'under par!' : 'par is beatable…'],
  ];
  rows.forEach(([label, value, note], i) => {
    const ry = card.y + 196 + i * 52;
    rr(ctx, card.x + 70, ry - 23, card.w - 140, 46, 12);
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,150,220,0.3)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.font = `700 16px ${FONT.body}`;
    ctx.fillText(label, card.x + 94, ry);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.ink;
    ctx.font = `800 22px ${FONT.mono}`;
    ctx.fillText(value, cx, ry);
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.good;
    ctx.font = `600 14px ${FONT.body}`;
    ctx.fillText(note, card.x + card.w - 94, ry);
    ctx.textAlign = 'center';
  });
  if (stats.final) {
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.font = `700 16px ${FONT.body}`;
    ctx.fillText(`Whole night: ⏱ ${formatTimeTenths(stats.totalTime)} · 👣 ${stats.totalSteps} steps`, cx, card.y + 416);
  }
  drawButton(ctx, ui, 'next', cx - 170, card.y + 438, 340, 56,
    stats.final ? '✦ Walk the garden again (Enter)' : `Next garden: ${LEVELS[world.levelIndex + 1].name} →`, PALETTE.goldSoft);
  ctx.restore();
}

// ---- small helpers -------------------------------------------------------------

function rr(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapText(ctx, text, cx, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = trial;
    }
  }
  if (line) lines.push(line);
  lines.forEach((l, i) => ctx.fillText(l, cx, y + i * lineHeight));
}

function hexWithAlpha(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, alpha))})`;
}
