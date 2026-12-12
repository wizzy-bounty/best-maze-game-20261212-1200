// TIDEBOUND maze core: seeded generation, tide channels, pathfinding.
// A maze is a grid of cells; walls live on cell edges. The tile map expands
// each cell to a 2x2 block so movement and collision stay simple.

export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const DIRS = [
  { x: 0, y: -1, name: "up" },
  { x: 1, y: 0, name: "right" },
  { x: 0, y: 1, name: "down" },
  { x: -1, y: 0, name: "left" },
];

// Recursive-backtracker maze with a few loops carved back in, so eels and
// the player have alternate routes instead of one perfect-tree corridor.
export function generateMaze(cols, rows, rng) {
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: [true, true, true, true], seen: false });
    }
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows ? null : cells[y * cols + x]);
  const stack = [at(0, 0)];
  stack[0].seen = true;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = [];
    DIRS.forEach((d, i) => {
      const n = at(cur.x + d.x, cur.y + d.y);
      if (n && !n.seen) options.push({ n, i });
    });
    if (!options.length) { stack.pop(); continue; }
    const { n, i } = options[Math.floor(rng() * options.length)];
    cur.walls[i] = false;
    n.walls[(i + 2) % 4] = false;
    n.seen = true;
    stack.push(n);
  }
  // Carve loops: knock down ~9% of remaining interior walls.
  for (const c of cells) {
    DIRS.forEach((d, i) => {
      const n = at(c.x + d.x, c.y + d.y);
      if (n && c.walls[i] && rng() < 0.09) {
        c.walls[i] = false;
        n.walls[(i + 2) % 4] = false;
      }
    });
  }
  return { cols, rows, cells, at };
}

// Tile map: 1 = wall, 0 = open. Cell (cx,cy) centre is tile (2cx+1, 2cy+1).
export function tileMap(maze) {
  const w = maze.cols * 2 + 1;
  const h = maze.rows * 2 + 1;
  const tiles = new Uint8Array(w * h).fill(1);
  for (const c of maze.cells) {
    const tx = c.x * 2 + 1;
    const ty = c.y * 2 + 1;
    tiles[ty * w + tx] = 0;
    DIRS.forEach((d, i) => {
      if (!c.walls[i]) tiles[(ty + d.y) * w + (tx + d.x)] = 0;
    });
  }
  return { w, h, tiles };
}

export function openNeighbours(maze, cell) {
  const out = [];
  DIRS.forEach((d, i) => {
    if (cell.walls[i]) return;
    const n = maze.at(cell.x + d.x, cell.y + d.y);
    if (n) out.push(n);
  });
  return out;
}

// BFS distances over cells from a start cell; -1 = unreachable.
export function distances(maze, start) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [start];
  dist[start.y * maze.cols + start.x] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (const n of openNeighbours(maze, cur)) {
      const k = n.y * maze.cols + n.x;
      if (dist[k] === -1) {
        dist[k] = dist[cur.y * maze.cols + cur.x] + 1;
        queue.push(n);
      }
    }
  }
  return dist;
}

// Shortest cell path start -> goal (inclusive), or [] when unreachable.
export function findPath(maze, start, goal) {
  if (start === goal) return [start];
  const prev = new Map([[start, null]]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (const n of openNeighbours(maze, cur)) {
      if (prev.has(n)) continue;
      prev.set(n, cur);
      if (n === goal) {
        const path = [n];
        let p = cur;
        while (p) { path.push(p); p = prev.get(p); }
        return path.reverse();
      }
      queue.push(n);
    }
  }
  return [];
}

// Pick spread-out far cells for keys / pickups: greedy farthest-point sample
// over BFS distance from the start, with jitter so seeds feel different.
export function farCells(maze, start, count, rng, minDist) {
  const dist = distances(maze, start);
  const pool = maze.cells
    .filter((c) => dist[c.y * maze.cols + c.x] >= minDist)
    .map((c) => ({ c, d: dist[c.y * maze.cols + c.x] + rng() * 6 }))
    .sort((a, b) => b.d - a.d);
  const picked = [];
  for (const { c } of pool) {
    if (picked.length >= count) break;
    if (picked.every((p) => Math.abs(p.x - c.x) + Math.abs(p.y - c.y) >= 4)) picked.push(c);
  }
  for (const { c } of pool) {
    if (picked.length >= count) break;
    if (!picked.includes(c)) picked.push(c);
  }
  return picked;
}

// Tide channels: connected low corridors that flood at high tide. Grown as
// random walks from a few seeds so they read as channels, not confetti.
export function tideChannels(maze, rng, fraction) {
  const low = new Set();
  const target = Math.floor(maze.cols * maze.rows * fraction);
  let guard = 0;
  while (low.size < target && guard++ < 400) {
    let cur = maze.cells[Math.floor(rng() * maze.cells.length)];
    const walk = 4 + Math.floor(rng() * 9);
    for (let i = 0; i < walk && low.size < target; i++) {
      low.add(cur.y * maze.cols + cur.x);
      const next = openNeighbours(maze, cur);
      if (!next.length) break;
      cur = next[Math.floor(rng() * next.length)];
    }
  }
  return low;
}
