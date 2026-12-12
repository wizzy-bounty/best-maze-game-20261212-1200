// Maze growing and route-finding. A garden is a grid of cells; each cell
// carries a wall bitmask (N=1, E=2, S=4, W=8). The hedge is carved by a
// randomised depth-first walk, then a few walls are braided open so a clever
// route can loop instead of always backtracking.

import { makeRng } from "./random.js";

export const WALL = { N: 1, E: 2, S: 4, W: 8 };
export const DIRS = [
  { name: "N", dx: 0, dy: -1, wall: WALL.N, opposite: WALL.S },
  { name: "E", dx: 1, dy: 0, wall: WALL.E, opposite: WALL.W },
  { name: "S", dx: 0, dy: 1, wall: WALL.S, opposite: WALL.N },
  { name: "W", dx: -1, dy: 0, wall: WALL.W, opposite: WALL.E },
];

export const cellIndex = (maze, x, y) => y * maze.cols + x;
export const insideMaze = (maze, x, y) => x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;

export function openNeighbours(maze, x, y) {
  const cell = maze.cells[cellIndex(maze, x, y)];
  const out = [];
  for (const dir of DIRS) {
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (insideMaze(maze, nx, ny) && !(cell & dir.wall)) out.push({ x: nx, y: ny, dir });
  }
  return out;
}

export function generateMaze(cols, rows, seed, braid = 0.08) {
  const rng = makeRng(seed);
  const cells = new Uint8Array(cols * rows).fill(15);
  const visited = new Uint8Array(cols * rows);
  const maze = { cols, rows, cells, seed };
  const stack = [{ x: 0, y: rows - 1 }];
  visited[cellIndex(maze, 0, rows - 1)] = 1;

  while (stack.length) {
    const here = stack[stack.length - 1];
    const options = DIRS.filter((dir) => {
      const nx = here.x + dir.dx;
      const ny = here.y + dir.dy;
      return insideMaze(maze, nx, ny) && !visited[cellIndex(maze, nx, ny)];
    });
    if (!options.length) {
      stack.pop();
      continue;
    }
    // Prefer going straight a little: long garden rows read better than jitter.
    const straight = options.find((dir) => dir === here.dir);
    const dir = straight && rng.chance(0.42) ? straight : rng.pick(options);
    const nx = here.x + dir.dx;
    const ny = here.y + dir.dy;
    cells[cellIndex(maze, here.x, here.y)] &= ~dir.wall;
    cells[cellIndex(maze, nx, ny)] &= ~dir.opposite;
    visited[cellIndex(maze, nx, ny)] = 1;
    stack.push({ x: nx, y: ny, dir });
  }

  // Braid: knock through a few extra walls so loops exist to be discovered.
  const braidCount = Math.floor(cols * rows * braid);
  for (let i = 0; i < braidCount; i++) {
    const x = rng.int(1, cols - 2);
    const y = rng.int(1, rows - 2);
    const dir = rng.pick(DIRS);
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (!insideMaze(maze, nx, ny)) continue;
    cells[cellIndex(maze, x, y)] &= ~dir.wall;
    cells[cellIndex(maze, nx, ny)] &= ~dir.opposite;
  }
  return maze;
}

// Breadth-first distances from one cell; -1 means the hedge keeps it secret.
export function distanceField(maze, from) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [from];
  dist[cellIndex(maze, from.x, from.y)] = 0;
  for (let head = 0; head < queue.length; head++) {
    const here = queue[head];
    const d = dist[cellIndex(maze, here.x, here.y)];
    for (const next of openNeighbours(maze, here.x, here.y)) {
      const i = cellIndex(maze, next.x, next.y);
      if (dist[i] === -1) {
        dist[i] = d + 1;
        queue.push(next);
      }
    }
  }
  return dist;
}

export function solvePath(maze, from, to) {
  const prev = new Int32Array(maze.cols * maze.rows).fill(-2);
  const queue = [from];
  prev[cellIndex(maze, from.x, from.y)] = -1;
  for (let head = 0; head < queue.length; head++) {
    const here = queue[head];
    if (here.x === to.x && here.y === to.y) break;
    for (const next of openNeighbours(maze, here.x, here.y)) {
      const i = cellIndex(maze, next.x, next.y);
      if (prev[i] === -2) {
        prev[i] = cellIndex(maze, here.x, here.y);
        queue.push(next);
      }
    }
  }
  const target = cellIndex(maze, to.x, to.y);
  if (prev[target] === -2) return [];
  const path = [];
  for (let at = target; at !== -1; at = prev[at]) {
    path.push({ x: at % maze.cols, y: Math.floor(at / maze.cols) });
  }
  return path.reverse();
}

export function deadEnds(maze) {
  const ends = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (openNeighbours(maze, x, y).length === 1) ends.push({ x, y });
    }
  }
  return ends;
}

// Lay out one garden: start bottom-left, gate at the farthest cell, seeds in
// far dead ends so collecting them is a real detour, thorns in other dead
// ends so a wrong turn visibly costs something.
export function layoutGarden(garden, seed) {
  const rng = makeRng(seed ^ 0x5eed);
  const maze = generateMaze(garden.cols, garden.rows, seed, garden.braid);
  const start = { x: 0, y: garden.rows - 1 };
  const fromStart = distanceField(maze, start);

  let gate = { x: garden.cols - 1, y: 0 };
  let best = -1;
  for (let y = 0; y < garden.rows; y++) {
    for (let x = 0; x < garden.cols; x++) {
      const d = fromStart[cellIndex(maze, x, y)];
      if (d > best) {
        best = d;
        gate = { x, y };
      }
    }
  }

  const ends = rng.shuffle(deadEnds(maze).filter(
    (cell) => !(cell.x === start.x && cell.y === start.y) && !(cell.x === gate.x && cell.y === gate.y),
  ));
  // Seeds belong in dead ends OFF the shortest route: collecting one must
  // change the route, not merely decorate the walk to the gate.
  const trueRoute = new Set(solvePath(maze, start, gate).map((c) => cellIndex(maze, c.x, c.y)));
  const seedScore = (cell) =>
    fromStart[cellIndex(maze, cell.x, cell.y)] + (trueRoute.has(cellIndex(maze, cell.x, cell.y)) ? 0 : 30);
  ends.sort((a, b) => seedScore(b) - seedScore(a));

  const seeds = [];
  for (const cell of ends) {
    if (seeds.length >= garden.seeds) break;
    if (seeds.some((s) => Math.abs(s.x - cell.x) + Math.abs(s.y - cell.y) < 6)) continue;
    seeds.push({ x: cell.x, y: cell.y, taken: false });
  }
  while (seeds.length < garden.seeds && ends.length) {
    const cell = ends.pop();
    if (cell && !seeds.some((s) => s.x === cell.x && s.y === cell.y)) {
      seeds.push({ x: cell.x, y: cell.y, taken: false });
    }
  }

  const seedKeys = new Set(seeds.map((s) => `${s.x},${s.y}`));
  const thorns = ends
    .filter((cell) => !seedKeys.has(`${cell.x},${cell.y}`))
    .slice(0, garden.thorns)
    .map((cell) => ({ x: cell.x, y: cell.y, sprung: false }));

  const solution = solvePath(maze, start, gate);
  return { maze, start, gate, seeds, thorns, solution, solutionSteps: Math.max(1, solution.length - 1) };
}
