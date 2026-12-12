# TIDEBOUND — The Drowned Cartographer

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/wizzy-bounty/best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/wizzy-bounty/best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

A maze game that drowns on a timer. You are the last chart-maker of a temple
the sea reclaimed: swim its flooded halls across **five depths**, recover the
**tide-keys**, and escape through the **beacon gate** before your air — or the
rising tide — runs out.

## How it plays

- **The maze is visible, the way out is marked.** The beacon gate throws a
  light beam you can spot across the hall; it stays sealed until you hold all
  three tide-keys of the depth.
- **The map fills as you swim.** Every corridor you enter is inked onto the
  fog-of-war chart in the side panel, with a live "percent charted" readout.
  Keys and eels appear on the chart once you have charted their cell.
- **The run is timed and counted.** A big run clock, a step counter and a
  score (pearls, keys, charted cells, depth bonuses) track the whole dive.
- **The tide is the twist.** Blue-rune channels are low ground: when the tide
  gauge fills they flood — movement slows and air drains fast until the ebb.
  Plan routes around the gauge, or gamble through the water.
- **Eels hunt by scent** with real pathfinding; **bubble vents** refill air;
  **pearls** are pure score. Three hearts, then the tide keeps you.

## Controls

WASD / arrow keys / swipe / on-screen pad to swim · click a corridor to
pathfind there · **P** pause · **R** restart depth · **M** mute.
Seeded charts via `?seed=`; the same seed always drowns the same way.

## Running it

Static files, no build step, no network: open `game/index.html`, or
`node serve.ts` and visit http://localhost:8080. All art is drawn in canvas,
all sound is synthesised with WebAudio. `main.ts` hands `game/` and
`screenshots/` to the grader with the make.fun dossier.

## Layout

- `game/index.html` + `game/style.css` — shell, menu, HUD panel, chart
- `game/src/main.js` — game state, tide cycle, eels, pickups, input
- `game/src/render.js` — temple rendering, flood water, fog-of-war chart
- `game/src/maze.js` — seeded generation, tide channels, BFS pathfinding
- `game/src/audio.js` — WebAudio sonar, bubbles, tide rush, underwater pad
- `screenshots/` — four real renders (menu, charting, high tide, chart complete)

MIT licensed. An original game: idea, art, sounds and names are its own.
