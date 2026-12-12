// Lumen Maze — entry point. Wires the canvas, input, sound and the fixed-step loop.
// The simulation always advances in STEP-sized slices so a run plays identically at any
// refresh rate. With ?shot=<scene>&seed=<n> the game instead stages a deterministic
// screenshot scene and draws it once (see shots.js).

import { Sound } from './audio.js';
import { SCREEN, STEP } from './config.js';
import { Input } from './input.js';
import { cellAt, draw, SCREEN_PAUSE, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';
import { EVENT_BUMP, EVENT_EMBER, EVENT_STEP, EVENT_WIN, World } from './world.js';

const canvas = document.getElementById('game');
canvas.width = SCREEN.width;
canvas.height = SCREEN.height;
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

const params = new URLSearchParams(location.search);
const seed = Number.parseInt(params.get('seed') ?? '7', 10) || 7;
const world = new World(seed);
const sound = new Sound();
let screen = SCREEN_TITLE;

function announce(message) {
  if (status) status.textContent = message;
}

function startLevel(index) {
  world.loadLevel(index);
  screen = SCREEN_PLAY;
  sound.start();
  announce(`Level ${index + 1}. Reach the magenta exit door.`);
}

const input = new Input(canvas, { onGesture: () => sound.wake() });

function handleActions() {
  for (const action of input.takeActions()) {
    if (action === 'mute') {
      announce(sound.toggleMute() ? 'Sound off.' : 'Sound on.');
      continue;
    }
    if (screen === SCREEN_TITLE) {
      if (action === 'confirm') startLevel(world.levelIndex);
      else if (action.startsWith('level')) {
        const index = Number(action.slice(5)) - 1;
        world.loadLevel(index);
        announce(`Level ${index + 1} selected. Press Enter to start.`);
      }
    } else if (screen === SCREEN_PLAY) {
      if (action === 'restart') startLevel(world.levelIndex);
      else if (action === 'pause') screen = SCREEN_PAUSE;
    } else if (screen === SCREEN_PAUSE) {
      if (action === 'pause' || action === 'confirm') screen = SCREEN_PLAY;
      else if (action === 'restart') startLevel(world.levelIndex);
    } else if (screen === SCREEN_WIN) {
      if (action === 'confirm') startLevel(world.nextLevel() ?? 0);
      else if (action === 'restart') startLevel(world.levelIndex);
    }
  }
}

function handlePlay(dt) {
  const click = input.takeClick();
  if (click) {
    const cell = cellAt(world.maze, click.x, click.y);
    if (cell) world.intendRoute(cell.x, cell.y);
  }
  const dir = input.direction;
  if (dir) {
    world.clearPath();
    const events = world.intendStep(dir);
    if (events & EVENT_BUMP) sound.bump();
  }
  const events = world.step(dt);
  if (events & EVENT_STEP) sound.step();
  if (events & EVENT_EMBER) {
    sound.ember();
    announce(`Ember found. ${world.embersTaken} of ${world.embers.length}.`);
  }
  if (events & EVENT_WIN) {
    sound.win();
    screen = SCREEN_WIN;
    announce(`Exit reached in ${world.winStats.time.toFixed(1)} seconds, ${world.winStats.steps} steps.`);
  }
}

const shot = params.get('shot');
if (shot) {
  screen = stageShot(shot, world);
  draw(ctx, world, screen, 0.6);
  document.title = `shot-ready:${shot}`;
  window.__shotReady = true;
} else {
  let last = performance.now();
  let accumulator = 0;
  let clock = 0;
  const frame = (nowMs) => {
    const dt = Math.min(0.25, (nowMs - last) / 1000);
    last = nowMs;
    clock += dt;
    accumulator += dt;
    while (accumulator >= STEP) {
      handleActions();
      if (screen === SCREEN_PLAY) handlePlay(STEP);
      else {
        input.takeClick();
        world.step(0);
      }
      accumulator -= STEP;
    }
    draw(ctx, world, screen, clock);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
