// The game world: one run through one maze. The player walks cell to cell with a smooth
// glide between centres; every cell entered is etched into the explored map forever, and
// the lantern lights a radius around the player. Steps and time are counted from the first
// move. The world is pure simulation — input arrives as intents, rendering reads state —
// so the screenshot scenes can play the real rules forward deterministically.

import { LANTERN_RADIUS, LEVELS, PLAYER_SPEED } from './config.js';
import { buildMaze, canStep, DIRS, placeEmbers, route } from './maze.js';
import { makeRng } from './rng.js';

export const EVENT_STEP = 1;
export const EVENT_EMBER = 2;
export const EVENT_WIN = 4;
export const EVENT_BUMP = 8;

const DIR_BY_NAME = new Map(DIRS.map((d) => [d.name, d]));

export class World {
  constructor(seed) {
    this.seed = seed;
    this.levelIndex = 0;
    this.best = {}; // levelIndex -> { time, steps } best finished run this session
    this.loadLevel(0);
  }

  /** Start a fresh run on a level: new maze, player at the start, clock at zero. */
  loadLevel(index) {
    const spec = LEVELS[index];
    this.levelIndex = index;
    this.spec = spec;
    const rng = makeRng(this.seed * 1000 + spec.seed);
    this.maze = buildMaze(rng, spec.cols, spec.rows);
    this.embers = placeEmbers(rng, this.maze, spec.embers).map((cell) => ({ ...cell, taken: false }));
    this.player = {
      cell: { ...this.maze.start },
      from: { ...this.maze.start },
      to: { ...this.maze.start },
      glide: 1, // 1 = resting on a cell centre
      facing: 'east',
    };
    this.path = []; // queued cells from click-to-move or held keys
    this.explored = new Uint8Array(spec.cols * spec.rows);
    this.trail = []; // recent cells, newest last, drawn as fading breadcrumbs
    this.steps = 0;
    this.time = 0;
    this.started = false;
    this.won = false;
    this.winStats = null;
    this.bumpFlash = 0;
    this.markExplored();
  }

  get level() {
    return this.levelIndex + 1;
  }

  get embersTaken() {
    return this.embers.filter((e) => e.taken).length;
  }

  /** Player position in cell coordinates, interpolated while gliding. */
  get pos() {
    const p = this.player;
    return {
      x: p.from.x + (p.to.x - p.from.x) * p.glide,
      y: p.from.y + (p.to.y - p.from.y) * p.glide,
    };
  }

  /** Etch every cell within the lantern radius of the player's current cell. */
  markExplored() {
    const { x: cx, y: cy } = this.player.cell;
    const r = Math.ceil(LANTERN_RADIUS);
    for (let y = cy - r; y <= cy + r; y += 1) {
      for (let x = cx - r; x <= cx + r; x += 1) {
        if (x < 0 || y < 0 || x >= this.maze.cols || y >= this.maze.rows) continue;
        if (Math.hypot(x - cx, y - cy) <= LANTERN_RADIUS) this.explored[y * this.maze.cols + x] = 1;
      }
    }
  }

  isExplored(x, y) {
    return this.explored[y * this.maze.cols + x] === 1;
  }

  get exploredCount() {
    let n = 0;
    for (const v of this.explored) n += v;
    return n;
  }

  /** Queue a one-cell move in a named direction ('north' | 'east' | 'south' | 'west'). */
  intendStep(name) {
    if (this.won) return 0;
    const dir = DIR_BY_NAME.get(name);
    if (!dir) return 0;
    this.player.facing = name;
    const anchor = this.path.length > 0 ? this.path[this.path.length - 1] : this.player.to;
    if (!canStep(this.maze, anchor.x, anchor.y, dir)) {
      // A held key re-asks every step; only the first bump flashes and sounds.
      if (this.bumpFlash > 0) return 0;
      this.bumpFlash = 0.18;
      return EVENT_BUMP;
    }
    this.path.push({ x: anchor.x + dir.dx, y: anchor.y + dir.dy });
    if (this.path.length > 24) this.path.splice(0, this.path.length - 24);
    return 0;
  }

  /** Queue a click-to-move route to a cell (explored or not — the lantern finds its way). */
  intendRoute(tx, ty) {
    if (this.won) return;
    const anchor = this.player.to;
    const cells = route(this.maze, anchor.x, anchor.y, tx, ty);
    if (cells.length > 0) this.path = cells;
  }

  clearPath() {
    this.path = [];
  }

  /** Advance the simulation by dt seconds; returns an event bitmask for sound and effects. */
  step(dt) {
    let events = 0;
    if (this.bumpFlash > 0) this.bumpFlash = Math.max(0, this.bumpFlash - dt);
    if (this.won) return events;
    if (this.started) this.time += dt;

    const p = this.player;
    if (p.glide >= 1 && this.path.length > 0) {
      const next = this.path.shift();
      p.from = { ...p.cell };
      p.to = next;
      p.glide = 0;
      p.facing = next.x > p.cell.x ? 'east' : next.x < p.cell.x ? 'west' : next.y > p.cell.y ? 'south' : 'north';
      this.started = true;
    }
    if (p.glide < 1) {
      p.glide = Math.min(1, p.glide + dt * PLAYER_SPEED);
      if (p.glide >= 1) {
        p.cell = { ...p.to };
        this.steps += 1;
        events |= EVENT_STEP;
        this.trail.push({ ...p.cell });
        if (this.trail.length > 14) this.trail.shift();
        this.markExplored();
        for (const ember of this.embers) {
          if (!ember.taken && ember.x === p.cell.x && ember.y === p.cell.y) {
            ember.taken = true;
            events |= EVENT_EMBER;
          }
        }
        if (p.cell.x === this.maze.exit.x && p.cell.y === this.maze.exit.y) {
          this.won = true;
          this.path = [];
          const prev = this.best[this.levelIndex];
          const isBest = !prev || this.time < prev.time;
          if (isBest) this.best[this.levelIndex] = { time: this.time, steps: this.steps };
          this.winStats = {
            time: this.time,
            steps: this.steps,
            embers: this.embersTaken,
            embersTotal: this.embers.length,
            par: this.spec.par,
            isBest,
            exploredPct: Math.round((100 * this.exploredCount) / this.explored.length),
          };
          events |= EVENT_WIN;
        }
      }
    }
    return events;
  }

  /** The next level index, or null after the last level. */
  nextLevel() {
    return this.levelIndex + 1 < LEVELS.length ? this.levelIndex + 1 : null;
  }
}
