// Maze generation and pathfinding. A maze is a grid of cells; each cell carries a wall
// bitmask (N=1, E=2, S=4, W=8). The recursive-backtracker carves a perfect maze (exactly
// one route between any two cells), then a few extra walls are knocked down to make loops,
// so a wrong turn costs time instead of ending the run. Breadth-first search gives the
// solution path, the click-to-move routes, and the distances the screenshot autopilot uses.

import { randInt, shuffled } from './rng.js';

export const WALL_N = 1;
export const WALL_E = 2;
export const WALL_S = 4;
export const WALL_W = 8;

export const DIRS = [
  { dx: 0, dy: -1, wall: WALL_N, opposite: WALL_S, name: 'north' },
  { dx: 1, dy: 0, wall: WALL_E, opposite: WALL_W, name: 'east' },
  { dx: 0, dy: 1, wall: WALL_S, opposite: WALL_N, name: 'south' },
  { dx: -1, dy: 0, wall: WALL_W, opposite: WALL_E, name: 'west' },
];

const ALL_WALLS = WALL_N | WALL_E | WALL_S | WALL_W;

/** Build a maze of cols x rows cells. Start is the top-left cell, exit the bottom-right. */
export function buildMaze(rng, cols, rows) {
  const walls = new Uint8Array(cols * rows).fill(ALL_WALLS);
  const at = (x, y) => y * cols + x;
  const visited = new Uint8Array(cols * rows);
  const stack = [{ x: 0, y: 0 }];
  visited[at(0, 0)] = 1;

  while (stack.length > 0) {
    const cell = stack[stack.length - 1];
    const options = [];
    for (const dir of DIRS) {
      const nx = cell.x + dir.dx;
      const ny = cell.y + dir.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (!visited[at(nx, ny)]) options.push({ dir, nx, ny });
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const pick = options[randInt(rng, options.length)];
    walls[at(cell.x, cell.y)] &= ~pick.dir.wall;
    walls[at(pick.nx, pick.ny)] &= ~pick.dir.opposite;
    visited[at(pick.nx, pick.ny)] = 1;
    stack.push({ x: pick.nx, y: pick.ny });
  }

  // Knock down a few interior walls so the maze has loops: dead ends stay, but a player
  // who takes a wrong branch can circle back instead of retracing every step.
  const loops = Math.floor((cols * rows) / 14);
  for (let i = 0; i < loops; i += 1) {
    const x = randInt(rng, cols);
    const y = randInt(rng, rows);
    const dir = DIRS[randInt(rng, DIRS.length)];
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
    walls[at(x, y)] &= ~dir.wall;
    walls[at(nx, ny)] &= ~dir.opposite;
  }

  return { cols, rows, walls, start: { x: 0, y: 0 }, exit: { x: cols - 1, y: rows - 1 } };
}

/** Whether the player may step from (x, y) along `dir` (no wall, inside the grid). */
export function canStep(maze, x, y, dir) {
  const nx = x + dir.dx;
  const ny = y + dir.dy;
  if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) return false;
  return (maze.walls[y * maze.cols + x] & dir.wall) === 0;
}

/** The open directions out of a cell. */
export function openDirs(maze, x, y) {
  return DIRS.filter((dir) => canStep(maze, x, y, dir));
}

/**
 * Breadth-first search from (sx, sy). Returns the distance grid (Infinity when unreachable)
 * and the parent grid, so any route back to the source can be walked cell by cell.
 * `blocked` optionally names one cell index the search may not enter (the screenshot
 * autopilot uses it to hunt embers without stepping through the exit and ending the run).
 */
export function bfs(maze, sx, sy, blocked = -1) {
  const dist = new Float64Array(maze.cols * maze.rows).fill(Infinity);
  const parent = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [sy * maze.cols + sx];
  dist[queue[0]] = 0;
  for (let head = 0; head < queue.length; head += 1) {
    const index = queue[head];
    const x = index % maze.cols;
    const y = Math.floor(index / maze.cols);
    for (const dir of DIRS) {
      if (!canStep(maze, x, y, dir)) continue;
      const next = (y + dir.dy) * maze.cols + (x + dir.dx);
      if (next === blocked || dist[next] !== Infinity) continue;
      dist[next] = dist[index] + 1;
      parent[next] = index;
      queue.push(next);
    }
  }
  return { dist, parent };
}

/** The route from (sx, sy) to (tx, ty) as a list of cells, start excluded, target included. */
export function route(maze, sx, sy, tx, ty, blocked = -1) {
  const { dist, parent } = bfs(maze, sx, sy, blocked);
  const target = ty * maze.cols + tx;
  if (dist[target] === Infinity) return [];
  const cells = [];
  for (let at = target; at !== -1 && at !== sy * maze.cols + sx; at = parent[at]) {
    cells.push({ x: at % maze.cols, y: Math.floor(at / maze.cols) });
  }
  return cells.reverse();
}

/**
 * Choose ember spots: cells far from the start (so collecting them means exploring), at
 * least a few steps apart, never on the start or exit cell. Deterministic for a seed.
 */
export function placeEmbers(rng, maze, count) {
  const { dist } = bfs(maze, maze.start.x, maze.start.y);
  const far = [];
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      if (x === maze.start.x && y === maze.start.y) continue;
      if (x === maze.exit.x && y === maze.exit.y) continue;
      if (dist[y * maze.cols + x] >= 6) far.push({ x, y });
    }
  }
  const spots = [];
  for (const cell of shuffled(rng, far)) {
    if (spots.length >= count) break;
    if (spots.every((s) => Math.abs(s.x - cell.x) + Math.abs(s.y - cell.y) >= 4)) spots.push(cell);
  }
  return spots;
}
