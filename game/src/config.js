// Lumen Maze — shared constants: the logical screen, the palette, and the level table.
// Everything is drawn on one 1280x720 canvas, scaled to fit the window, so a frame looks
// the same at any size and the screenshots are honest renders of the real game.

export const SCREEN = { width: 1280, height: 720 };

/** Layout bands inside the logical screen. */
export const LAYOUT = {
  hudTop: 68, // height of the top HUD bar
  hudBottom: 44, // height of the bottom hint bar
  mazeMargin: 24, // breathing room around the maze board
  minimap: 168, // minimap panel width in the top-right HUD
};

export const COLORS = {
  bg: '#0B0D12',
  panel: '#12161F',
  panelEdge: '#232B3D',
  floorDark: '#0E1420',
  floorSeen: '#0F3D3A',
  floorLit: '#14665C',
  wall: '#39466B',
  wallTop: '#5A6FA6',
  teal: '#00D4AA',
  gold: '#FFB800',
  goldSoft: '#FFD76A',
  exit: '#FF2D7A',
  exitSoft: '#FF7FB0',
  text: '#FFFFFF',
  textDim: '#9FB0CC',
  ember: '#FFC93C',
};

/** Fixed simulation step (seconds). Movement, timers and shots all run on this clock. */
export const STEP = 1 / 60;

/** Player speed in cells per second while walking between cell centres. */
export const PLAYER_SPEED = 5.2;

/** Lantern light radius, in cells, around the player. */
export const LANTERN_RADIUS = 3.6;

/** How far the exit beacon glows through the dark, in cells (a soft hint, not a map). */
export const BEACON_RADIUS = 2.2;

/**
 * The five levels: maze size in cells, the seed offset that shapes each maze, the par time
 * in seconds a clean run should beat, and how many embers hide in the corridors.
 */
export const LEVELS = [
  { cols: 15, rows: 11, seed: 101, par: 45, embers: 3 },
  { cols: 19, rows: 13, seed: 202, par: 70, embers: 4 },
  { cols: 23, rows: 15, seed: 303, par: 100, embers: 5 },
  { cols: 27, rows: 17, seed: 404, par: 135, embers: 6 },
  { cols: 31, rows: 19, seed: 505, par: 175, embers: 7 },
];
