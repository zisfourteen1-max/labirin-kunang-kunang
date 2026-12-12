// Labirin Kunang-Kunang — tuning, palette and the three garden levels.
// A night-garden lantern maze: gather three moon shards, wake the gate, walk out.

export const VIEW = { width: 1280, height: 720 };

// The maze stage (left) and the keeper's panel (right: minimap, HUD, buttons).
export const STAGE = { x: 24, y: 92, width: 864, height: 604 };
export const PANEL = { x: 912, y: 24, width: 344, height: 672 };

export const LEVELS = [
  { name: 'Taman Senja', subtitle: 'The Dusk Garden', cols: 19, rows: 13, braid: 0.10, shards: 3 },
  { name: 'Jalan Kunang', subtitle: 'Firefly Lane', cols: 25, rows: 17, braid: 0.08, shards: 3 },
  { name: 'Gerbang Bulan', subtitle: 'The Moon Gate', cols: 31, rows: 21, braid: 0.06, shards: 3 },
];

export const TUNING = {
  moveMs: 118,          // one cell of travel, keyboard or click-path alike
  lanternCells: 4.6,    // how far the lantern light reaches, in cells
  hintCostSec: 5,       // a firefly guide is never free: +5s on the clock
  fireflies: 46,
  parSecondsPerCell: 0.5,
};

export const PALETTE = {
  night: '#0a1226',
  nightDeep: '#060b1a',
  panel: '#101a33',
  panelEdge: '#2b3d68',
  ink: '#eef3ff',
  inkSoft: '#a9bce0',
  inkFaint: '#6f83ad',
  hedge: '#14532d',
  hedgeLight: '#1f7a44',
  hedgeGlow: '#35b06a',
  pathA: '#2a3350',
  pathB: '#232c46',
  pathEdge: '#3a4770',
  gold: '#ffc857',
  goldSoft: '#ffe3a3',
  shard: '#7df3ff',
  shardDeep: '#1fb6d4',
  gate: '#ffd97a',
  gateLocked: '#8d7bb8',
  trail: '#ffcf6e',
  danger: '#ff7a8a',
  good: '#7be8a8',
};

export const FONT = {
  title: 'Georgia, "Times New Roman", serif',
  body: '"Segoe UI", system-ui, -apple-system, sans-serif',
  mono: '"Cascadia Mono", Consolas, "Courier New", monospace',
};

export function formatTime(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

export function formatTimeTenths(totalSeconds) {
  const t = Math.max(0, Math.floor(totalSeconds * 10));
  const m = Math.floor(t / 600);
  const s = Math.floor((t % 600) / 10);
  return `${m}:${String(s).padStart(2, '0')}.${t % 10}`;
}
