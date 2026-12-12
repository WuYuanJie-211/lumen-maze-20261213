// Screenshot scenes behind ?shot=spawn|mid|fork|win. Each scene plays the real rules
// forward from a fresh world with a deterministic autopilot: it follows the solution route
// but detours into dead ends and toward embers the way a curious player would, so the
// etched map, step count and clock in every frame are what a real run produces. The same
// seed always gives the same frame.

import { STEP } from './config.js';
import { bfs, openDirs, route } from './maze.js';
import { SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

/**
 * The autopilot's next cell: mostly the solution route, but when an unexplored branch
 * (a cell with an open exit the map has not etched) lies within a few steps, wander in.
 * Deterministic: ties break by distance, then by cell index.
 */
function autopilotCell(world) {
  const { maze } = world;
  const at = world.player.cell;
  const { dist } = bfs(maze, at.x, at.y);
  let wander = null;
  let wanderDist = Infinity;
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      if (world.isExplored(x, y)) continue;
      const d = dist[y * maze.cols + x];
      if (d < wanderDist) {
        wanderDist = d;
        wander = { x, y };
      }
    }
  }
  const goal = world.steps % 17 < 7 && wander && wanderDist <= 6 ? wander : maze.exit;
  const cells = route(maze, at.x, at.y, goal.x, goal.y);
  return cells.length > 0 ? cells[0] : null;
}

/** Walk the autopilot until `done(world)` or the step budget runs out. */
function playUntil(world, done, budget) {
  for (let i = 0; i < budget; i += 1) {
    if (done(world)) return;
    if (world.player.glide >= 1 && world.path.length === 0) {
      const next = autopilotCell(world);
      if (next) {
        const dir = openDirs(world.maze, world.player.cell.x, world.player.cell.y)
          .find((d) => world.player.cell.x + d.dx === next.x && world.player.cell.y + d.dy === next.y);
        if (dir) world.intendStep(dir.name);
      }
    }
    world.step(STEP);
  }
}

/**
 * Stage a screenshot scene on `world` and return the screen to draw.
 * spawn: the title over a fresh maze. mid: half the map etched. fork: standing at a
 * junction with unexplored branches. win: the victory panel after a full run.
 */
export function stageShot(name, world) {
  world.loadLevel(0);
  if (name === 'spawn') {
    return SCREEN_TITLE;
  }
  if (name === 'win') {
    playUntil(world, (w) => w.won, 60 * 240);
    return SCREEN_WIN;
  }
  if (name === 'fork') {
    playUntil(world, (w) => {
      const at = w.player.cell;
      if (w.steps < 40 || w.player.glide < 1 || w.won) return false;
      // A real decision point: three or more ways on, part of the map still dark,
      // and the exit not yet in reach. (Neighbours are always etched by the lantern,
      // so the dark remainder is judged by the whole map, not the adjacent cells.)
      const dirs = openDirs(w.maze, at.x, at.y);
      const darkShare = 1 - w.exploredCount / w.explored.length;
      const exitDist = Math.abs(at.x - w.maze.exit.x) + Math.abs(at.y - w.maze.exit.y);
      return dirs.length >= 3 && darkShare > 0.12 && exitDist > 4;
    }, 60 * 240);
    return SCREEN_PLAY;
  }
  // mid: explore until a good share of the map is etched but the exit is still ahead.
  playUntil(world, (w) => w.steps >= 24 && w.exploredCount >= w.explored.length * 0.45, 60 * 240);
  return SCREEN_PLAY;
}
