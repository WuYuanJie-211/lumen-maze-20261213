// Rendering: one canvas, flat colours, thick lines. The maze board fills the middle band;
// explored corridors stay etched in teal, the lantern throws a warm pool of light around
// the player, the exit door pulses magenta and glows faintly through the dark so the goal
// is always worth hunting. HUD text sits on dark bars, never over the maze, and every
// shape is big enough to read at thumbnail size.

import { BEACON_RADIUS, COLORS, LANTERN_RADIUS, LAYOUT, SCREEN } from './config.js';
import { WALL_E, WALL_N, WALL_S, WALL_W } from './maze.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_WIN = 'win';

const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';

/** Board geometry for a maze: cell size and the board's top-left corner, centred. */
export function boardGeometry(maze) {
  const availW = SCREEN.width - LAYOUT.mazeMargin * 2;
  const availH = SCREEN.height - LAYOUT.hudTop - LAYOUT.hudBottom - LAYOUT.mazeMargin * 2;
  const cell = Math.floor(Math.min(availW / maze.cols, availH / maze.rows));
  const width = cell * maze.cols;
  const height = cell * maze.rows;
  return {
    cell,
    x: Math.round((SCREEN.width - width) / 2),
    y: Math.round(LAYOUT.hudTop + (SCREEN.height - LAYOUT.hudTop - LAYOUT.hudBottom - height) / 2),
    width,
    height,
  };
}

/** The maze cell under a logical canvas point, or null outside the board. */
export function cellAt(maze, px, py) {
  const g = boardGeometry(maze);
  const cx = Math.floor((px - g.x) / g.cell);
  const cy = Math.floor((py - g.y) / g.cell);
  if (cx < 0 || cy < 0 || cx >= maze.cols || cy >= maze.rows) return null;
  return { x: cx, y: cy };
}

function fmtTime(seconds) {
  const total = Math.max(0, seconds);
  const m = Math.floor(total / 60);
  const s = total - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = COLORS.panel;
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
}

function text(ctx, value, x, y, size, color, align = 'left', weight = 600) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y);
}

function drawMaze(ctx, world, now) {
  const { maze } = world;
  const g = boardGeometry(maze);
  const pos = world.pos;

  // Board backdrop.
  ctx.fillStyle = COLORS.floorDark;
  ctx.fillRect(g.x - 6, g.y - 6, g.width + 12, g.height + 12);

  // Floors: lit near the lantern, etched teal where explored, dark elsewhere.
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      const px = g.x + x * g.cell;
      const py = g.y + y * g.cell;
      const dist = Math.hypot(x - pos.x, y - pos.y);
      if (dist <= LANTERN_RADIUS) {
        const t = 1 - dist / LANTERN_RADIUS;
        ctx.fillStyle = t > 0.55 ? COLORS.floorLit : COLORS.floorSeen;
        ctx.fillRect(px, py, g.cell, g.cell);
      } else if (world.isExplored(x, y)) {
        ctx.fillStyle = COLORS.floorSeen;
        ctx.fillRect(px, py, g.cell, g.cell);
      }
    }
  }

  // Exit beacon: a soft magenta glow that bleeds through unexplored dark.
  const ex = g.x + (maze.exit.x + 0.5) * g.cell;
  const ey = g.y + (maze.exit.y + 0.5) * g.cell;
  const beacon = ctx.createRadialGradient(ex, ey, 2, ex, ey, BEACON_RADIUS * g.cell);
  beacon.addColorStop(0, 'rgba(255,45,122,0.35)');
  beacon.addColorStop(1, 'rgba(255,45,122,0)');
  ctx.fillStyle = beacon;
  ctx.fillRect(ex - BEACON_RADIUS * g.cell, ey - BEACON_RADIUS * g.cell, BEACON_RADIUS * g.cell * 2, BEACON_RADIUS * g.cell * 2);

  // Breadcrumb trail behind the player.
  world.trail.forEach((cell, i) => {
    const alpha = 0.12 + (0.5 * (i + 1)) / world.trail.length;
    ctx.fillStyle = `rgba(255,184,0,${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(g.x + (cell.x + 0.5) * g.cell, g.y + (cell.y + 0.5) * g.cell, Math.max(2, g.cell * 0.09), 0, Math.PI * 2);
    ctx.fill();
  });

  // Embers: gold diamonds, pulsing, only where the map is known.
  for (const ember of world.embers) {
    if (ember.taken || !world.isExplored(ember.x, ember.y)) continue;
    const cx = g.x + (ember.x + 0.5) * g.cell;
    const cy = g.y + (ember.y + 0.5) * g.cell;
    const r = g.cell * (0.2 + 0.04 * Math.sin(now * 4 + ember.x));
    ctx.fillStyle = COLORS.ember;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r, cy);
    ctx.closePath();
    ctx.fill();
  }

  // Walls: thick slate lines with a lighter top edge, drawn where the map is known
  // (explored or lit) so the dark stays dark. Explored-but-unlit walls sit dimmer than
  // lit ones, so the lantern pool reads as the bright heart of the board.
  ctx.lineCap = 'square';
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      const dist = Math.hypot(x - pos.x, y - pos.y);
      if (dist > LANTERN_RADIUS && !world.isExplored(x, y)) continue;
      const lit = dist <= LANTERN_RADIUS;
      const walls = maze.walls[y * maze.cols + x];
      const px = g.x + x * g.cell;
      const py = g.y + y * g.cell;
      const draw = (x1, y1, x2, y2) => {
        ctx.globalAlpha = lit ? 1 : 0.55;
        ctx.strokeStyle = COLORS.wall;
        ctx.lineWidth = Math.max(3, g.cell * 0.14);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.strokeStyle = COLORS.wallTop;
        ctx.lineWidth = Math.max(1, g.cell * 0.045);
        ctx.beginPath();
        ctx.moveTo(x1, y1 - ctx.lineWidth);
        ctx.lineTo(x2, y2 - ctx.lineWidth);
        ctx.stroke();
        ctx.globalAlpha = 1;
      };
      if (walls & WALL_N) draw(px, py, px + g.cell, py);
      if (walls & WALL_W) draw(px, py, px, py + g.cell);
      if (x === maze.cols - 1 && walls & WALL_E) draw(px + g.cell, py, px + g.cell, py + g.cell);
      if (y === maze.rows - 1 && walls & WALL_S) draw(px, py + g.cell, px + g.cell, py + g.cell);
    }
  }

  // Exit door: magenta chevron in a frame, pulsing ring.
  const pulse = 0.5 + 0.5 * Math.sin(now * 3.2);
  ctx.strokeStyle = COLORS.exit;
  ctx.lineWidth = Math.max(2, g.cell * 0.08);
  ctx.beginPath();
  ctx.arc(ex, ey, g.cell * (0.3 + 0.1 * pulse), 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = COLORS.exit;
  const cw = g.cell * 0.22;
  const ch = g.cell * 0.3;
  ctx.beginPath();
  ctx.moveTo(ex - cw, ey - ch);
  ctx.lineTo(ex + cw * 0.4, ey);
  ctx.lineTo(ex - cw, ey + ch);
  ctx.lineTo(ex - cw * 0.2, ey);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = COLORS.exitSoft;
  ctx.beginPath();
  ctx.arc(ex + cw * 0.9, ey, Math.max(2, g.cell * 0.06), 0, Math.PI * 2);
  ctx.fill();

  // Lantern light pool over everything near the player.
  const lx = g.x + (pos.x + 0.5) * g.cell;
  const ly = g.y + (pos.y + 0.5) * g.cell;
  const light = ctx.createRadialGradient(lx, ly, g.cell * 0.3, lx, ly, LANTERN_RADIUS * g.cell);
  light.addColorStop(0, 'rgba(255,214,120,0.20)');
  light.addColorStop(0.7, 'rgba(255,184,0,0.07)');
  light.addColorStop(1, 'rgba(255,184,0,0)');
  ctx.fillStyle = light;
  ctx.fillRect(lx - LANTERN_RADIUS * g.cell, ly - LANTERN_RADIUS * g.cell, LANTERN_RADIUS * g.cell * 2, LANTERN_RADIUS * g.cell * 2);

  // Player: gold lantern-bearer with a white core and a facing notch; red flash on bump.
  const bump = world.bumpFlash > 0;
  ctx.fillStyle = bump ? '#FF5A5A' : COLORS.gold;
  ctx.beginPath();
  ctx.arc(lx, ly, g.cell * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(lx, ly, g.cell * 0.16, 0, Math.PI * 2);
  ctx.fill();
  const notch = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] }[world.player.facing];
  ctx.fillStyle = COLORS.gold;
  ctx.beginPath();
  ctx.arc(lx + notch[0] * g.cell * 0.3, ly + notch[1] * g.cell * 0.3, g.cell * 0.09, 0, Math.PI * 2);
  ctx.fill();

  return g;
}

function drawMinimap(ctx, world) {
  const { maze } = world;
  const w = LAYOUT.minimap;
  const h = LAYOUT.hudTop - 12;
  const x0 = SCREEN.width - w - 16;
  const y0 = 6;
  panel(ctx, x0, y0, w, h);
  const cw = (w - 12) / maze.cols;
  const ch = (h - 12) / maze.rows;
  const ox = x0 + 6;
  const oy = y0 + 6;
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      if (!world.isExplored(x, y)) continue;
      ctx.fillStyle = COLORS.teal;
      ctx.fillRect(ox + x * cw, oy + y * ch, Math.max(1, cw - 0.5), Math.max(1, ch - 0.5));
    }
  }
  // Exit marker once its cell is known; player dot always.
  if (world.isExplored(maze.exit.x, maze.exit.y)) {
    ctx.fillStyle = COLORS.exit;
    ctx.fillRect(ox + maze.exit.x * cw - 1, oy + maze.exit.y * ch - 1, cw + 2, ch + 2);
  }
  ctx.fillStyle = COLORS.gold;
  ctx.beginPath();
  ctx.arc(ox + (world.pos.x + 0.5) * cw, oy + (world.pos.y + 0.5) * ch, 3, 0, Math.PI * 2);
  ctx.fill();
}

function drawHud(ctx, world) {
  ctx.fillStyle = COLORS.panel;
  ctx.fillRect(0, 0, SCREEN.width, LAYOUT.hudTop);
  ctx.fillRect(0, SCREEN.height - LAYOUT.hudBottom, SCREEN.width, LAYOUT.hudBottom);
  ctx.fillStyle = COLORS.panelEdge;
  ctx.fillRect(0, LAYOUT.hudTop - 2, SCREEN.width, 2);
  ctx.fillRect(0, SCREEN.height - LAYOUT.hudBottom, SCREEN.width, 2);

  text(ctx, 'TIME', 24, 18, 13, COLORS.textDim, 'left', 700);
  text(ctx, fmtTime(world.time), 24, 44, 26, COLORS.text, 'left', 700);
  text(ctx, 'STEPS', 150, 18, 13, COLORS.textDim, 'left', 700);
  text(ctx, String(world.steps), 150, 44, 26, COLORS.text, 'left', 700);
  text(ctx, 'EMBERS', 262, 18, 13, COLORS.textDim, 'left', 700);
  text(ctx, `${world.embersTaken} / ${world.embers.length}`, 262, 44, 26, COLORS.goldSoft, 'left', 700);

  text(ctx, 'LUMEN MAZE', SCREEN.width / 2, 24, 24, COLORS.teal, 'center', 800);
  text(ctx, `LEVEL ${world.level} OF 5   ·   PAR ${fmtTime(world.spec.par)}`, SCREEN.width / 2, 50, 14, COLORS.textDim, 'center', 600);

  const best = world.best[world.levelIndex];
  text(ctx, best ? `BEST ${fmtTime(best.time)}` : 'NO BEST YET', SCREEN.width - LAYOUT.minimap - 32, 44, 15, COLORS.textDim, 'right', 600);
  drawMinimap(ctx, world);

  text(ctx, 'ARROWS / WASD  walk      CLICK  walk there      R  restart      P  pause      M  sound', SCREEN.width / 2, SCREEN.height - LAYOUT.hudBottom / 2, 14, COLORS.textDim, 'center', 600);
}

function drawTitle(ctx, world, now) {
  drawMaze(ctx, world, now);
  ctx.fillStyle = 'rgba(5,7,11,0.6)';
  ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);
  const w = 640;
  const h = 380;
  const x = (SCREEN.width - w) / 2;
  const y = (SCREEN.height - h) / 2;
  panel(ctx, x, y, w, h);
  text(ctx, 'LUMEN MAZE', SCREEN.width / 2, y + 62, 52, COLORS.teal, 'center', 800);
  text(ctx, 'Carry the lantern. Etch the map. Reach the magenta door.', SCREEN.width / 2, y + 106, 17, COLORS.text, 'center', 600);
  const lines = [
    'Your lantern lights the corridors around you, and every',
    'step etches the map in teal. Hunt the gold embers, beat',
    'the par time, and step through the exit door.',
  ];
  lines.forEach((line, i) => text(ctx, line, SCREEN.width / 2, y + 148 + i * 24, 15, COLORS.textDim, 'center', 500));
  text(ctx, 'ARROWS / WASD — walk        CLICK — walk there', SCREEN.width / 2, y + 248, 16, COLORS.goldSoft, 'center', 700);
  text(ctx, 'ENTER — start        1–5 — choose level', SCREEN.width / 2, y + 278, 16, COLORS.goldSoft, 'center', 700);
  const blink = Math.sin(now * 3) > -0.2;
  if (blink) text(ctx, 'PRESS ENTER', SCREEN.width / 2, y + 332, 20, COLORS.text, 'center', 800);
}

function drawWin(ctx, world, now) {
  drawMaze(ctx, world, now);
  ctx.fillStyle = 'rgba(5,7,11,0.62)';
  ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);
  const s = world.winStats;
  const w = 560;
  const h = 360;
  const x = (SCREEN.width - w) / 2;
  const y = (SCREEN.height - h) / 2;
  panel(ctx, x, y, w, h);
  text(ctx, 'EXIT REACHED', SCREEN.width / 2, y + 52, 40, COLORS.exitSoft, 'center', 800);
  if (s.isBest) {
    ctx.fillStyle = COLORS.gold;
    ctx.beginPath();
    ctx.roundRect(SCREEN.width / 2 - 74, y + 76, 148, 30, 15);
    ctx.fill();
    text(ctx, 'NEW BEST', SCREEN.width / 2, y + 92, 16, '#14100A', 'center', 800);
  }
  const rows = [
    ['TIME', fmtTime(s.time), s.time <= s.par ? COLORS.teal : COLORS.text],
    ['PAR', fmtTime(s.par), COLORS.textDim],
    ['STEPS', String(s.steps), COLORS.text],
    ['EMBERS', `${s.embers} / ${s.embersTotal}`, COLORS.goldSoft],
    ['MAP ETCHED', `${s.exploredPct}%`, COLORS.teal],
  ];
  rows.forEach(([label, value, color], i) => {
    const ry = y + 138 + i * 32;
    text(ctx, label, SCREEN.width / 2 - 130, ry, 16, COLORS.textDim, 'left', 700);
    text(ctx, value, SCREEN.width / 2 + 130, ry, 20, color, 'right', 700);
  });
  const next = world.nextLevel();
  text(ctx, next === null ? 'ENTER — play again from level 1' : `ENTER — level ${next + 1}`, SCREEN.width / 2, y + 322, 17, COLORS.text, 'center', 700);
}

function drawPause(ctx, world, now) {
  drawMaze(ctx, world, now);
  ctx.fillStyle = 'rgba(5,7,11,0.6)';
  ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);
  text(ctx, 'PAUSED', SCREEN.width / 2, SCREEN.height / 2 - 16, 44, COLORS.text, 'center', 800);
  text(ctx, 'P — resume        R — restart level', SCREEN.width / 2, SCREEN.height / 2 + 28, 16, COLORS.textDim, 'center', 600);
}

/** Draw one frame. `now` is seconds on the render clock (pulses and blinks only). */
export function draw(ctx, world, screen, now) {
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);
  if (screen === SCREEN_TITLE) {
    drawTitle(ctx, world, now);
    return;
  }
  if (screen === SCREEN_WIN) {
    drawWin(ctx, world, now);
    drawHud(ctx, world);
    return;
  }
  if (screen === SCREEN_PAUSE) {
    drawPause(ctx, world, now);
    drawHud(ctx, world);
    return;
  }
  drawMaze(ctx, world, now);
  drawHud(ctx, world);
}
