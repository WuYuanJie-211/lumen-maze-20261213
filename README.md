# Lumen Maze

[![make.fun](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/WuYuanJie-211/lumen-maze-20261213/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/WuYuanJie-211/lumen-maze-20261213/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

Carry the lantern. Etch the map. Reach the magenta door.

Lumen Maze is a top-down maze explorer. Your lantern lights the corridors around you,
and every step etches the explored map in teal — on the board and on the minimap. The
exit door pulses magenta and glows faintly through the dark, gold embers hide in the
side passages, and every run is timed and step-counted against a par time.

## How to play

- **Arrows / WASD** — walk (hold to keep walking)
- **Click a cell** — walk there
- **R** — restart the level · **P** — pause · **M** — sound on/off
- **Enter** — start / next level · **1–5** — pick a level on the title screen

Five levels of growing mazes (15×11 up to 31×19), each with its own par time and a
handful of embers to hunt. Finish a level to see your time, steps, embers and how much
of the map you etched; beat your best time for the NEW BEST badge.

## Running it

The game is static files with no build step and no network requests:

```
node serve.ts        # then open http://localhost:8080
```

Or open `game/index.html` in a desktop browser. `node main.ts` performs the make.fun
hand-in: it copies `game/` and `screenshots/` to `/output` (or `$MAKEFUN_OUTPUT_DIR`)
and writes `dossier.json` with the vendored library in `vendor/makefun-game.ts`.

## How it works

- Mazes are carved by a seeded recursive backtracker with a few loops knocked in, so
  the same seed always builds the same maze (`game/src/maze.js`, `game/src/rng.js`).
- The simulation runs on a fixed 60 Hz clock; rendering is one canvas with flat colours
  and thick lines, readable at thumbnail size (`game/src/world.js`, `game/src/render.js`).
- Sound is WebAudio synth only — no audio files (`game/src/audio.js`).
- Screenshots are real renders: `?shot=spawn|mid|fork|win&seed=7` stages deterministic
  scenes played forward by an autopilot on the real rules (`game/src/shots.js`).

## Screenshots

`screenshots/` holds four renders of the game itself, in run order: the title over a
fresh maze, a half-etched map mid-run, a fork with unexplored branches, and the victory
panel after reaching the door.

Entered in [Make the best maze game](https://make.fun/bounty/best-maze-game-20261212-1200)
on make.fun. MIT licensed.
