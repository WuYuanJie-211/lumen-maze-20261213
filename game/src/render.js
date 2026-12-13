// Rendering: one canvas, flat colours, thick lines. The maze board fills the middle band;
// explored corridors stay etched in teal, the lantern throws a warm pool of light around
// the player, the exit door pulses magenta and glows faintly through the dark so the goal
// is always worth hunting. HUD text sits on dark bars, never over the maze, and every
// shape is big enough to read at thumbnail size.

import { BEACON_RADIUS, COLORS, LANTERN_RADIUS, LAYOUT, SCREEN } from './config.js';
import { canStep, DIRS, WALL_E, WALL_N, WALL_S, WALL_W } from './maze.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_WIN = 'win';

const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';

/** Parse a #RRGGBB colour into an [r, g, b] triple (parsed once, blended per cell). */
function hexRgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

const FLOOR_SEEN_RGB = hexRgb(COLORS.floorSeen);
const FLOOR_GLOW_RGB = hexRgb(COLORS.floorGlow);

/** Blend two rgb triples; t=0 gives a, t=1 gives b. */
function mixRgb(a, b, t) {
  const r = Math.round(a[0] + (b[0] - a[0]) * t);
  const g = Math.round(a[1] + (b[1] - a[1]) * t);
  const bl = Math.round(a[2] + (b[2] - a[2]) * t);
  return `rgb(${r},${g},${bl})`;
}

/**
 * Board geometry for a maze: cell size and the board's top-left corner, centred.
 * Cells stretch wider than tall so the board fills the frame width instead of
 * floating in black side margins — the maze stays big and readable at thumbnail size.
 */
export function boardGeometry(maze) {
  const availW = SCREEN.width - LAYOUT.mazeMargin * 2;
  const availH = SCREEN.height - LAYOUT.hudTop - LAYOUT.hudBottom - LAYOUT.mazeMargin * 2;
  const cellW = Math.floor(availW / maze.cols);
  const cellH = Math.floor(availH / maze.rows);
  const width = cellW * maze.cols;
  const height = cellH * maze.rows;
  return {
    cellW,
    cellH,
    cell: Math.min(cellW, cellH), // round shapes (player, dots) size off the short side
    x: Math.round((SCREEN.width - width) / 2),
    y: Math.round(LAYOUT.hudTop + (SCREEN.height - LAYOUT.hudTop - LAYOUT.hudBottom - height) / 2),
    width,
    height,
  };
}

/** The maze cell under a logical canvas point, or null outside the board. */
export function cellAt(maze, px, py) {
  const g = boardGeometry(maze);
  const cx = Math.floor((px - g.x) / g.cellW);
  const cy = Math.floor((py - g.y) / g.cellH);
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

  // Board backdrop, so the maze's full extent reads against the page background even
  // before a single corridor is explored. Everything maze-shaped is clipped to this
  // backdrop rect: the lantern pool, the exit beacon and the door's pulse glow all stop
  // at the board frame instead of bleeding into the margins. The bright footprint
  // outline is stroked after the clip is released, so the frame stays crisp on top.
  ctx.fillStyle = COLORS.floorDark;
  ctx.fillRect(g.x - 6, g.y - 6, g.width + 12, g.height + 12);
  ctx.save();
  ctx.beginPath();
  ctx.rect(g.x - 6, g.y - 6, g.width + 12, g.height + 12);
  ctx.clip();

  // Lantern brightness at a cell: radial falloff from the player's pixel position,
  // smoothstepped so the lit pool fades out round instead of ending in a hard
  // rectangular block. 1 at the lantern's heart, 0 at the radius edge — where the
  // colour lands exactly on the etched-teal of explored cells beyond it.
  const radiusPx = LANTERN_RADIUS * g.cell;
  const lightAt = (x, y) => {
    const d = Math.hypot((x - pos.x) * g.cellW, (y - pos.y) * g.cellH) / radiusPx;
    const fall = Math.max(0, 1 - d);
    return fall * fall * (3 - 2 * fall);
  };

  // Floors: brightness follows the lantern falloff, etched teal where explored,
  // dark elsewhere. Unexplored cells get a faint centre dot so the dark board
  // still separates from the black page around it.
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      const px = g.x + x * g.cellW;
      const py = g.y + y * g.cellH;
      const light = lightAt(x, y);
      if (light > 0) {
        ctx.fillStyle = mixRgb(FLOOR_SEEN_RGB, FLOOR_GLOW_RGB, light);
        ctx.fillRect(px, py, g.cellW, g.cellH);
      } else if (world.isExplored(x, y)) {
        ctx.fillStyle = COLORS.floorSeen;
        ctx.fillRect(px, py, g.cellW, g.cellH);
      } else {
        ctx.fillStyle = 'rgba(160,180,230,0.10)';
        ctx.beginPath();
        ctx.arc(px + g.cellW / 2, py + g.cellH / 2, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Exit beacon: a soft magenta glow that bleeds through unexplored dark.
  const ex = g.x + (maze.exit.x + 0.5) * g.cellW;
  const ey = g.y + (maze.exit.y + 0.5) * g.cellH;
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
    ctx.arc(g.x + (cell.x + 0.5) * g.cellW, g.y + (cell.y + 0.5) * g.cellH, Math.max(2, g.cell * 0.09), 0, Math.PI * 2);
    ctx.fill();
  });

  // Embers: gold diamonds, pulsing, only where the map is known.
  for (const ember of world.embers) {
    if (ember.taken || !world.isExplored(ember.x, ember.y)) continue;
    const cx = g.x + (ember.x + 0.5) * g.cellW;
    const cy = g.y + (ember.y + 0.5) * g.cellH;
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

  // Walls: thick pale lines with a near-white core, drawn where the map is known
  // (explored or lit) so the dark stays dark. The wall colour is far lighter than
  // the corridor fill, so channels stay separate even at thumbnail size.
  // Segments are collected into three brightness buckets (etched-dim, lantern edge,
  // lantern heart) and each bucket is stroked as ONE path: a single stroke paints
  // its overlaps once, so joints no longer show the bright alpha ticks that
  // per-segment stroking left at every grid crossing. Dim buckets paint first.
  ctx.lineCap = 'square';
  const buckets = [[], [], []];
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      const light = lightAt(x, y);
      if (light === 0 && !world.isExplored(x, y)) continue;
      const bucket = buckets[light >= 0.45 ? 2 : light > 0 ? 1 : 0];
      const walls = maze.walls[y * maze.cols + x];
      const px = g.x + x * g.cellW;
      const py = g.y + y * g.cellH;
      if (walls & WALL_N) bucket.push([px, py, px + g.cellW, py]);
      if (walls & WALL_W) bucket.push([px, py, px, py + g.cellH]);
      if (x === maze.cols - 1 && walls & WALL_E) bucket.push([px + g.cellW, py, px + g.cellW, py + g.cellH]);
      if (y === maze.rows - 1 && walls & WALL_S) bucket.push([px, py + g.cellH, px + g.cellW, py + g.cellH]);
    }
  }
  const bucketAlpha = [0.7, 0.85, 1];
  buckets.forEach((segments, i) => {
    if (segments.length === 0) return;
    ctx.globalAlpha = bucketAlpha[i];
    ctx.strokeStyle = COLORS.wall;
    ctx.lineWidth = Math.max(4, g.cell * 0.18);
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of segments) { ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); }
    ctx.stroke();
    ctx.strokeStyle = COLORS.wallTop;
    ctx.lineWidth = Math.max(1.5, g.cell * 0.07);
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of segments) { ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); }
    ctx.stroke();
    ctx.globalAlpha = 1;
  });

  // Exit door: a glowing magenta door frame — the single most visible shape on the
  // board. Dark door slab, bright frame, pulsing outer glow, white chevron and a
  // knob dot, so it reads as a door (not a play button) at any size.
  const pulse = 0.5 + 0.5 * Math.sin(now * 3.2);
  const dw = g.cellW * 0.66;
  const dh = g.cellH * 0.86;
  const dx = ex - dw / 2;
  const dy = ey - dh / 2;
  ctx.strokeStyle = `rgba(255,45,122,${(0.35 + 0.3 * pulse).toFixed(3)})`;
  ctx.lineWidth = Math.max(5, g.cell * 0.16);
  ctx.strokeRect(dx - 3, dy - 3, dw + 6, dh + 6);
  ctx.fillStyle = '#3D0A22';
  ctx.fillRect(dx, dy, dw, dh);
  ctx.strokeStyle = COLORS.exit;
  ctx.lineWidth = Math.max(3, g.cell * 0.09);
  ctx.strokeRect(dx, dy, dw, dh);
  ctx.strokeStyle = COLORS.exitSoft;
  ctx.lineWidth = Math.max(1.5, g.cell * 0.04);
  ctx.strokeRect(dx + dw * 0.16, dy + dh * 0.12, dw * 0.68, dh * 0.76);
  ctx.fillStyle = '#FFFFFF';
  const cw = dw * 0.2;
  const ch = dh * 0.24;
  ctx.beginPath();
  ctx.moveTo(ex - cw, ey - ch);
  ctx.lineTo(ex + cw * 0.7, ey);
  ctx.lineTo(ex - cw, ey + ch);
  ctx.lineTo(ex - cw * 0.1, ey);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = COLORS.exitSoft;
  ctx.beginPath();
  ctx.arc(dx + dw * 0.82, ey, Math.max(2, g.cell * 0.06), 0, Math.PI * 2);
  ctx.fill();

  // Lantern light pool over everything near the player.
  const lx = g.x + (pos.x + 0.5) * g.cellW;
  const ly = g.y + (pos.y + 0.5) * g.cellH;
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

  // Release the board clip and stroke the footprint outline over the clipped glows.
  ctx.restore();
  ctx.strokeStyle = COLORS.boardEdge;
  ctx.lineWidth = 3;
  ctx.strokeRect(g.x - 6, g.y - 6, g.width + 12, g.height + 12);

  return g;
}

function drawMinimap(ctx, world) {
  const { maze } = world;
  const w = LAYOUT.minimap;
  const h = LAYOUT.hudTop - 10;
  const x0 = SCREEN.width - w - 16;
  const y0 = 5;
  panel(ctx, x0, y0, w, h);
  // Map area leaves a legend strip along the panel's bottom edge.
  const legendH = 15;
  const cw = (w - 12) / maze.cols;
  const ch = (h - 12 - legendH) / maze.rows;
  const ox = x0 + 6;
  const oy = y0 + 6;
  // Fog of war: only explored cells are drawn, so the minimap fills in as the
  // lantern etches the maze and the dark remainder stays blank. Explored corridors
  // get a teal fill; wall strokes sit on top so it reads as a maze map, not a bar.
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      if (!world.isExplored(x, y)) continue;
      ctx.fillStyle = COLORS.floorLit;
      ctx.fillRect(ox + x * cw, oy + y * ch, cw, ch);
    }
  }
  // A wall segment is drawn only where both cells sharing it are explored (or on
  // the maze's outer boundary): boundary walls of the etched region would otherwise
  // sketch the shape of cells still in the dark and make the map look pre-drawn.
  ctx.strokeStyle = COLORS.wall;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      if (!world.isExplored(x, y)) continue;
      const walls = maze.walls[y * maze.cols + x];
      const px = ox + x * cw;
      const py = oy + y * ch;
      if ((walls & WALL_N) && (y === 0 || world.isExplored(x, y - 1))) { ctx.moveTo(px, py); ctx.lineTo(px + cw, py); }
      if ((walls & WALL_W) && (x === 0 || world.isExplored(x - 1, y))) { ctx.moveTo(px, py); ctx.lineTo(px, py + ch); }
      if (x === maze.cols - 1 && walls & WALL_E) { ctx.moveTo(px + cw, py); ctx.lineTo(px + cw, py + ch); }
      if (y === maze.rows - 1 && walls & WALL_S) { ctx.moveTo(px, py + ch); ctx.lineTo(px + cw, py + ch); }
    }
  }
  ctx.stroke();
  // Exit marker (magenta square) only once the door is truly found: its cell etched
  // AND at least one corridor into it known, so lantern light bleeding through a
  // wall never gives the exit away early. The player dot is gold, matching the
  // lantern-bearer on the main board, with a dark rim so it pops on the teal fill.
  const exitFound = world.isExplored(maze.exit.x, maze.exit.y)
    && DIRS.some((dir) => canStep(maze, maze.exit.x, maze.exit.y, dir)
      && world.isExplored(maze.exit.x + dir.dx, maze.exit.y + dir.dy));
  if (exitFound) {
    ctx.fillStyle = COLORS.exit;
    ctx.fillRect(ox + maze.exit.x * cw - 1, oy + maze.exit.y * ch - 1, cw + 2, ch + 2);
  }
  const drawPlayerDot = (cx, cy) => {
    ctx.fillStyle = COLORS.gold;
    ctx.strokeStyle = '#14100A';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  };
  drawPlayerDot(ox + (world.pos.x + 0.5) * cw, oy + (world.pos.y + 0.5) * ch);
  // Legend: gold dot = you (the lantern-bearer), magenta square = exit door.
  const ly = y0 + h - legendH / 2 - 1;
  drawPlayerDot(ox + 4, ly);
  text(ctx, 'YOU', ox + 12, ly, 10, COLORS.textDim, 'left', 700);
  ctx.fillStyle = COLORS.exit;
  ctx.fillRect(ox + 52, ly - 4, 8, 8);
  text(ctx, 'EXIT DOOR', ox + 64, ly, 10, COLORS.textDim, 'left', 700);
}

function drawHud(ctx, world) {
  ctx.fillStyle = COLORS.panel;
  ctx.fillRect(0, 0, SCREEN.width, LAYOUT.hudTop);
  ctx.fillRect(0, SCREEN.height - LAYOUT.hudBottom, SCREEN.width, LAYOUT.hudBottom);
  ctx.fillStyle = COLORS.panelEdge;
  ctx.fillRect(0, LAYOUT.hudTop - 2, SCREEN.width, 2);
  ctx.fillRect(0, SCREEN.height - LAYOUT.hudBottom, SCREEN.width, 2);

  text(ctx, 'TIME', 24, 26, 14, COLORS.textDim, 'left', 700);
  text(ctx, fmtTime(world.time), 24, 58, 30, COLORS.text, 'left', 700);
  text(ctx, 'STEPS', 160, 26, 14, COLORS.textDim, 'left', 700);
  text(ctx, String(world.steps), 160, 58, 30, COLORS.text, 'left', 700);
  text(ctx, 'EMBERS', 282, 26, 14, COLORS.textDim, 'left', 700);
  text(ctx, `${world.embersTaken} / ${world.embers.length}`, 282, 58, 30, COLORS.goldSoft, 'left', 700);

  text(ctx, 'LUMEN MAZE', SCREEN.width / 2, 34, 28, COLORS.teal, 'center', 800);
  text(ctx, `LEVEL ${world.level} OF 5   ·   PAR ${fmtTime(world.spec.par)}`, SCREEN.width / 2, 66, 15, COLORS.textDim, 'center', 600);

  const best = world.best[world.levelIndex];
  text(ctx, best ? `BEST ${fmtTime(best.time)}` : 'NO BEST YET', SCREEN.width - LAYOUT.minimap - 32, 58, 16, COLORS.textDim, 'right', 600);
  drawMinimap(ctx, world);

  text(ctx, 'ARROWS / WASD  walk      CLICK  walk there      R  restart      P  pause      M  sound', SCREEN.width / 2, SCREEN.height - LAYOUT.hudBottom / 2, 14, COLORS.textDim, 'center', 600);
}

function drawTitle(ctx, world, now) {
  drawMaze(ctx, world, now);
  ctx.fillStyle = 'rgba(5,7,11,0.6)';
  ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);
  const w = 700;
  const h = 400;
  const x = (SCREEN.width - w) / 2;
  const y = (SCREEN.height - h) / 2;
  panel(ctx, x, y, w, h);
  text(ctx, 'LUMEN MAZE', SCREEN.width / 2, y + 64, 58, COLORS.teal, 'center', 800);
  text(ctx, 'Carry the lantern. Etch the map. Reach the magenta door.', SCREEN.width / 2, y + 112, 20, COLORS.text, 'center', 700);
  const lines = [
    'Your lantern lights the corridors around you, and every',
    'step etches the map in teal. Step through the exit door',
    'to finish — gold embers are bonus score on the way.',
  ];
  lines.forEach((line, i) => text(ctx, line, SCREEN.width / 2, y + 154 + i * 28, 18, COLORS.textBody, 'center', 600));
  text(ctx, 'ARROWS / WASD — walk        CLICK — walk there', SCREEN.width / 2, y + 262, 18, COLORS.goldSoft, 'center', 700);
  text(ctx, 'ENTER — start        1–5 — choose level', SCREEN.width / 2, y + 294, 18, COLORS.goldSoft, 'center', 700);
  const blink = Math.sin(now * 3) > -0.2;
  if (blink) text(ctx, 'PRESS ENTER', SCREEN.width / 2, y + 350, 22, COLORS.text, 'center', 800);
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
    // The HUD bars draw over the title's dimmed maze too, so the frame's top and
    // bottom bands carry the same time/steps/minimap/controls furniture as play
    // instead of sitting as dead black margins around the title panel.
    drawTitle(ctx, world, now);
    drawHud(ctx, world);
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
