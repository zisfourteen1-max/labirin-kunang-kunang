// Keyboard and mouse: WASD/arrows to walk, hover to preview the route,
// click any open path to stroll there, and every panel button is clickable.

import { VIEW } from './config.js';
import { DIRS, isOpen } from './maze.js';

const KEY_DIRS = {
  ArrowRight: DIRS[0], KeyD: DIRS[0],
  ArrowLeft: DIRS[1], KeyA: DIRS[1],
  ArrowDown: DIRS[2], KeyS: DIRS[2],
  ArrowUp: DIRS[3], KeyW: DIRS[3],
};

export function attachInput(canvas, world, ui, actions) {
  const held = new Set();

  function toView(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * VIEW.width,
      y: ((event.clientY - rect.top) / rect.height) * VIEW.height,
    };
  }

  function cellAt(point) {
    const lay = world.layout();
    const x = Math.floor((point.x - lay.x) / lay.cell);
    const y = Math.floor((point.y - lay.y) / lay.cell);
    if (x < 0 || y < 0 || x >= world.maze.cols || y >= world.maze.rows) return null;
    return { x, y };
  }

  function refreshHover(point) {
    ui.hover = point;
    const cell = cellAt(point);
    if (!cell || world.screen !== 'playing' || !isOpen(world.maze, cell.x, cell.y)) {
      world.hoverCell = null;
      world.hoverPath = null;
      canvas.style.cursor = buttonAt(point) ? 'pointer' : 'default';
      return;
    }
    canvas.style.cursor = 'pointer';
    if (world.hoverCell && world.hoverCell.x === cell.x && world.hoverCell.y === cell.y) return;
    world.hoverCell = cell;
    const path = world.routeTo(cell);
    world.hoverPath = path && path.length > 1 ? path.slice(1) : null;
  }

  function buttonAt(point) {
    return ui.buttons.find((b) => point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h);
  }

  canvas.addEventListener('pointermove', (event) => refreshHover(toView(event)));
  canvas.addEventListener('pointerleave', () => {
    ui.hover = null;
    world.hoverCell = null;
    world.hoverPath = null;
  });

  canvas.addEventListener('pointerdown', (event) => {
    actions.onAnyInput();
    const point = toView(event);
    const button = buttonAt(point);
    if (button) {
      actions.onButton(button.id);
      return;
    }
    if (world.screen === 'playing') {
      const cell = cellAt(point);
      if (cell) world.walkTo(cell);
    }
  });

  window.addEventListener('keydown', (event) => {
    actions.onAnyInput();
    const dir = KEY_DIRS[event.code];
    if (dir) {
      event.preventDefault();
      if (!held.has(event.code)) {
        held.add(event.code);
        world.heldDir = dir;
        world.stepDirection(dir);
      }
      return;
    }
    switch (event.code) {
      case 'Enter':
      case 'Space':
        event.preventDefault();
        actions.onConfirm();
        break;
      case 'KeyP':
      case 'Escape':
        actions.onButton(world.screen === 'paused' ? 'resume' : 'pause');
        break;
      case 'KeyH':
        actions.onButton(world.screen === 'help' ? 'close-help' : 'help');
        break;
      case 'KeyR':
        actions.onButton('restart');
        break;
      case 'KeyM':
        actions.onButton('mute');
        break;
      case 'KeyF':
        actions.onButton('hint');
        break;
      default:
        break;
    }
  });

  window.addEventListener('keyup', (event) => {
    if (!KEY_DIRS[event.code]) return;
    held.delete(event.code);
    const stillHeld = [...held].map((code) => KEY_DIRS[code]).filter(Boolean);
    world.heldDir = stillHeld.length ? stillHeld[stillHeld.length - 1] : null;
  });

  window.addEventListener('blur', () => {
    held.clear();
    world.heldDir = null;
  });
}
