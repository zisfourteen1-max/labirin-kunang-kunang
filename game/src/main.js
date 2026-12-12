// Boot and the game loop: canvas sizing, screens, button actions, sound events.

import { VIEW } from './config.js';
import { World } from './world.js';
import { drawScene } from './render.js';
import { attachInput } from './input.js';
import { GardenAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const seedParam = Number(params.get('seed'));
const seedBase = Number.isFinite(seedParam) && params.has('seed')
  ? seedParam >>> 0
  : (Math.random() * 0xffffffff) >>> 0;

const world = new World(seedBase);
const audio = new GardenAudio();
const ui = { buttons: [], hover: null, muted: false };

const shot = params.get('shot');
if (shot) stageShot(world, shot);

function fitCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = VIEW.width * dpr;
  canvas.height = VIEW.height * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
fitCanvas();
window.addEventListener('resize', fitCanvas);

let helpReturn = 'title';

const actions = {
  onAnyInput() {
    audio.unlock();
  },
  onConfirm() {
    if (world.screen === 'title') startGame();
    else if (world.screen === 'won') world.nextLevel();
    else if (world.screen === 'paused') world.screen = 'playing';
    else if (world.screen === 'help') world.screen = helpReturn;
  },
  onButton(id) {
    audio.unlock();
    switch (id) {
      case 'start':
        startGame();
        break;
      case 'next':
        audio.play('click');
        world.nextLevel();
        break;
      case 'pause':
        if (world.screen === 'playing') {
          world.screen = 'paused';
          audio.play('click');
        }
        break;
      case 'resume':
        if (world.screen === 'paused') {
          world.screen = 'playing';
          audio.play('click');
        }
        break;
      case 'help':
        if (world.screen !== 'help') {
          helpReturn = world.screen === 'won' ? 'won' : world.screen;
          world.screen = 'help';
          audio.play('click');
        }
        break;
      case 'close-help':
        world.screen = helpReturn;
        audio.play('click');
        break;
      case 'restart':
        audio.play('click');
        world.restartLevel();
        break;
      case 'title':
        audio.play('click');
        world.loadLevel(0);
        world.screen = 'title';
        break;
      case 'hint':
        world.useHint();
        break;
      case 'mute':
        ui.muted = audio.toggleMute();
        break;
      default:
        break;
    }
  },
};

function startGame() {
  audio.play('click');
  world.startRun();
}

attachInput(canvas, world, ui, actions);

let last = performance.now();
let statusAt = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  world.update(dt, now);
  for (const event of world.events.splice(0)) audio.play(event);
  drawScene(ctx, world, now, ui);
  if (now - statusAt > 900) {
    statusAt = now;
    status.textContent = `${world.level.name}. Shards ${world.shardsGot} of ${world.maze.shards.length}. `
      + `Time ${Math.floor(world.elapsed)} seconds, ${world.steps} steps. Screen ${world.screen}.`;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A small handle for local play-testing and screenshot automation.
window.__labirin = { world, audio, ui };
