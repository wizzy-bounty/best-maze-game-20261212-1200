// TIDEBOUND — The Drowned Cartographer.
// Chart a sunken temple maze across five depths: recover tide-keys, dodge
// hunting eels, mind your air, and escape through the beacon gate while the
// tide periodically floods the low channels. The chart fills as you swim;
// the run is timed and every step is counted.

import { makeRng, generateMaze, tileMap, distances, findPath, farCells, tideChannels, DIRS } from "./maze.js";
import { SoundBank } from "./audio.js";
import { drawScene, drawMinimap } from "./render.js";

const DEPTHS = [
  { name: "THE SUNKEN NAVE", cols: 13, rows: 13, eels: 2, eelSpeed: 2.5 },
  { name: "THE DROWNED ARCHIVE", cols: 15, rows: 14, eels: 3, eelSpeed: 2.8 },
  { name: "THE BELL VAULT", cols: 17, rows: 15, eels: 3, eelSpeed: 3.1 },
  { name: "THE EEL GARDENS", cols: 19, rows: 16, eels: 4, eelSpeed: 3.4 },
  { name: "THE HEART OF THE TIDE", cols: 21, rows: 17, eels: 5, eelSpeed: 3.7 },
];
const KEYS_PER_DEPTH = 3;
const TIDE_PERIOD = 26;      // seconds per full tide cycle
const TIDE_FLOOD_AT = 14;    // gauge full -> channels flood
const TIDE_EBB_AT = 20;      // water drains away

const $ = (id) => document.getElementById(id);
const canvas = $("game");
const ctx = canvas.getContext("2d");
const mini = $("minimap");
const miniCtx = mini.getContext("2d");
const sound = new SoundBank();

const params = new URLSearchParams(location.search);
const seed = (parseInt(params.get("seed") || "", 10) || 20261213) >>> 0;
const shotMode = params.get("shot") || "";
$("seedVal").textContent = String(seed);

const game = {
  state: "menu",           // menu | playing | paused | depthclear | won | lost
  depth: 0,
  seed,
  maze: null, tiles: null, low: new Set(),
  startCell: null, gateCell: null,
  player: { x: 1.5, y: 1.5, vx: 0, vy: 0, face: 1, swim: 0, invuln: 0, cellKey: "" },
  eels: [], keys: [], pearls: [], bubbles: [], particles: [], floaters: [],
  explored: new Set(),
  keysHeld: 0, pearlsHeld: 0, hearts: 3, air: 100,
  score: 0, steps: 0, time: 0, depthTime: 0,
  tideT: 0, flooded: false, tideWarned: false,
  pathQueue: [], bannerT: 0, toastT: 0, shake: 0, flash: 0,
  attractPath: [], attractI: 0,
  stats: { cellsCharted: 0, depthsCleared: 0 },
};

const cellOf = (x, y) => game.maze.at(
  Math.max(0, Math.min(game.maze.cols - 1, Math.floor((x - 1) / 2))),
  Math.max(0, Math.min(game.maze.rows - 1, Math.floor((y - 1) / 2))),
);
const centre = (cell) => ({ x: cell.x * 2 + 1.5, y: cell.y * 2 + 1.5 });
const keyOf = (cell) => cell.y * game.maze.cols + cell.x;

function buildDepth(depthIndex) {
  const spec = DEPTHS[depthIndex];
  const rng = makeRng(seed + depthIndex * 7919);
  game.depth = depthIndex;
  game.maze = generateMaze(spec.cols, spec.rows, rng);
  game.tiles = tileMap(game.maze);
  game.low = tideChannels(game.maze, rng, 0.3);
  game.startCell = game.maze.at(0, spec.rows - 1);
  const dist = distances(game.maze, game.startCell);
  let far = game.startCell;
  for (const c of game.maze.cells) if (dist[keyOf(c)] > dist[keyOf(far)]) far = c;
  game.gateCell = far;

  const reserved = new Set([keyOf(game.startCell), keyOf(game.gateCell)]);
  const take = (cells) => cells.filter((c) => !reserved.has(keyOf(c)))
    .map((c) => { reserved.add(keyOf(c)); return c; });

  game.keys = take(farCells(game.maze, game.startCell, KEYS_PER_DEPTH + 2, rng, 6))
    .slice(0, KEYS_PER_DEPTH)
    .map((cell) => ({ cell, taken: false, bob: rng() * 6.28 }));
  game.bubbles = take(farCells(game.maze, game.startCell, 7, rng, 4))
    .slice(0, 5)
    .map((cell) => ({ cell, taken: false, bob: rng() * 6.28 }));
  const pearlCells = [];
  for (const c of game.maze.cells) {
    if (!reserved.has(keyOf(c)) && dist[keyOf(c)] >= 3 && rng() < 0.09) pearlCells.push(c);
  }
  game.pearls = pearlCells.slice(0, 16).map((cell) => ({ cell, taken: false, bob: rng() * 6.28 }));

  const eelStarts = take(farCells(game.maze, game.startCell, spec.eels + 2, rng, 8)).slice(0, spec.eels);
  game.eels = eelStarts.map((cell, i) => ({
    x: centre(cell).x, y: centre(cell).y, cell, path: [], repath: i * 0.2,
    phase: rng() * 6.28, speed: spec.eelSpeed * (0.9 + rng() * 0.25), patrol: null,
  }));

  const s = centre(game.startCell);
  Object.assign(game.player, { x: s.x, y: s.y, vx: 0, vy: 0, invuln: 0, cellKey: keyOf(game.startCell) });
  game.explored = new Set();
  game.keysHeld = 0;
  game.air = 100;
  game.depthTime = 0;
  game.tideT = 0;
  game.flooded = false;
  game.tideWarned = false;
  game.pathQueue = [];
  game.particles = [];
  game.floaters = [];
  revealAround(game.player.x, game.player.y, 2.4);
  $("depthLine").textContent = `DEPTH ${depthIndex + 1} · ${spec.name}`;
  setObjective();
}

function setObjective() {
  const left = KEYS_PER_DEPTH - game.keysHeld;
  $("objectiveText").textContent = left > 0
    ? `Recover ${left} more tide-key${left === 1 ? "" : "s"}, then escape through the beacon gate.`
    : "The beacon gate is open — swim for the light!";
}

function revealAround(x, y, radius) {
  const c = cellOf(x, y);
  const r = Math.ceil(radius);
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > radius * radius + 1) continue;
      const cell = game.maze.at(c.x + dx, c.y + dy);
      if (!cell) continue;
      const k = keyOf(cell);
      if (!game.explored.has(k)) {
        game.explored.add(k);
        if (game.state === "playing") { game.score += 5; game.stats.cellsCharted++; }
      }
    }
  }
}

function isWall(tx, ty) {
  if (tx < 0 || ty < 0 || tx >= game.tiles.w || ty >= game.tiles.h) return true;
  return game.tiles.tiles[ty * game.tiles.w + tx] === 1;
}

// Circle-vs-tile collision, axis separated so the diver slides along walls.
function moveBody(body, dx, dy, radius) {
  const tryAxis = (nx, ny) => {
    const minTx = Math.floor(nx - radius), maxTx = Math.floor(nx + radius);
    const minTy = Math.floor(ny - radius), maxTy = Math.floor(ny + radius);
    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (!isWall(tx, ty)) continue;
        const cx = Math.max(tx, Math.min(nx, tx + 1));
        const cy = Math.max(ty, Math.min(ny, ty + 1));
        if ((nx - cx) ** 2 + (ny - cy) ** 2 < radius * radius) return false;
      }
    }
    body.x = nx; body.y = ny;
    return true;
  };
  const movedX = dx !== 0 && tryAxis(body.x + dx, body.y);
  const movedY = dy !== 0 && tryAxis(body.x, body.y + dy);
  return movedX || movedY;
}

function burst(x, y, colour, n, speed = 2.2, life = 0.7, size = 0.09) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.7);
    game.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.6,
      life: life * (0.5 + Math.random() * 0.8), maxLife: life, colour, size: size * (0.6 + Math.random()),
    });
  }
}

function floater(x, y, text, colour = "#ffc857") {
  game.floaters.push({ x, y, text, colour, life: 1.4 });
}

let bannerTimer = null;
function banner(text, ms = 1900) {
  const el = $("banner");
  el.textContent = text;
  el.classList.add("show");
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => el.classList.remove("show"), ms);
}
let toastTimer = null;
function toast(text, ms = 2200) {
  const el = $("toast");
  el.textContent = text;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), ms);
}

function startRun() {
  sound.ensure();
  sound.startPad();
  game.score = 0; game.steps = 0; game.time = 0;
  game.hearts = 3; game.pearlsHeld = 0;
  game.stats = { cellsCharted: 0, depthsCleared: 0 };
  buildDepth(0);
  game.state = "playing";
  $("overlay").classList.remove("show");
  banner("DEPTH 1 — THE SUNKEN NAVE");
  toast("Find 3 tide-keys. Watch the tide gauge.");
}

function endCard(title, lines, button) {
  $("card").innerHTML = `
    <p id="kicker">TIDEBOUND · THE DROWNED CARTOGRAPHER</p>
    <h1 style="font-size:58px">${title}</h1>
    <p id="story">${lines}</p>
    <button id="startBtn" type="button">${button}</button>
    <p id="seedLine">chart seed ${seed} · ${fmtTime(game.time)} · ${game.steps} steps · score ${game.score}</p>`;
  $("overlay").classList.add("show");
  $("startBtn").addEventListener("click", startRun);
}

function fmtTime(t) {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${String(m).padStart(2, "0")}:${s.toFixed(1).padStart(4, "0")}`;
}

function clearDepth() {
  const airBonus = Math.round(game.air) * 4;
  const timeBonus = Math.max(0, 600 - Math.floor(game.depthTime) * 2);
  game.score += 1000 + airBonus + timeBonus;
  game.stats.depthsCleared++;
  sound.unlock();
  burst(game.player.x, game.player.y, "#ffc857", 60, 3.4, 1.1, 0.12);
  if (game.depth >= DEPTHS.length - 1) {
    game.state = "won";
    sound.win();
    endCard("CHART COMPLETE",
      `All five depths inked and the beacon lit behind you. The temple keeps
       its secrets a little longer — but your chart will outlive the tide.<br><br>
       <b>Final score ${game.score}</b> · ${game.pearlsHeld} pearls · ${game.stats.cellsCharted} cells charted`,
      "DIVE AGAIN");
  } else {
    game.state = "depthclear";
    banner(`DEPTH ${game.depth + 1} CHARTED  +${1000 + airBonus + timeBonus}`);
    setTimeout(() => {
      if (game.state !== "depthclear") return;
      buildDepth(game.depth + 1);
      game.state = "playing";
      banner(`DEPTH ${game.depth + 1} — ${DEPTHS[game.depth].name}`);
      toast("Deeper water. Faster eels. Same held breath.");
    }, 2100);
  }
}

function loseRun(reason) {
  game.state = "lost";
  sound.lose();
  endCard("THE TIDE KEEPS YOU",
    `${reason}<br><br>You reached <b>depth ${game.depth + 1}</b> and charted
     ${game.stats.cellsCharted} cells before the water closed over the page.`,
    "TRY THE CHART AGAIN");
}

function hurtPlayer(fromX, fromY) {
  if (game.player.invuln > 0 || game.state !== "playing") return;
  game.hearts--;
  game.player.invuln = 1.6;
  game.shake = 0.45;
  game.flash = 0.5;
  sound.hurt();
  burst(game.player.x, game.player.y, "#ff7a59", 26, 3, 0.7, 0.11);
  const dx = game.player.x - fromX, dy = game.player.y - fromY;
  const len = Math.hypot(dx, dy) || 1;
  moveBody(game.player, (dx / len) * 0.9, (dy / len) * 0.9, 0.32);
  if (game.hearts <= 0) loseRun("The eels found you in the dark between one breath and the next.");
  else toast(`Bitten! ${game.hearts} heart${game.hearts === 1 ? "" : "s"} left.`);
}

// ---------------- input ----------------
const held = new Set();
const KEYMAP = {
  arrowup: "up", w: "up", arrowdown: "down", s: "down",
  arrowleft: "left", a: "left", arrowright: "right", d: "right",
};
addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (KEYMAP[k]) { held.add(KEYMAP[k]); game.pathQueue = []; e.preventDefault(); }
  if (k === "p" || k === "escape") togglePause();
  if (k === "r" && (game.state === "playing" || game.state === "paused")) restartDepth();
  if (k === "m") toggleMute();
  if ((k === " " || k === "enter") && game.state !== "playing") startRun();
});
addEventListener("keyup", (e) => { const k = e.key.toLowerCase(); if (KEYMAP[k]) held.delete(KEYMAP[k]); });

function togglePause() {
  if (game.state === "playing") { game.state = "paused"; banner("PAUSED — the tide waits", 1200); }
  else if (game.state === "paused") { game.state = "playing"; banner("SWIM", 700); }
  $("pauseBtn").textContent = game.state === "paused" ? "Resume" : "Pause";
}
function restartDepth() {
  buildDepth(game.depth);
  game.state = "playing";
  $("overlay").classList.remove("show");
  banner(`DEPTH ${game.depth + 1} — AGAIN`);
}
function toggleMute() {
  sound.ensure();
  sound.setMuted(!sound.muted);
  $("muteBtn").textContent = sound.muted ? "Sound off" : "Sound on";
}
$("startBtn").addEventListener("click", startRun);
$("pauseBtn").addEventListener("click", () => { sound.ensure(); togglePause(); });
$("restartBtn").addEventListener("click", () => { sound.ensure(); if (game.state !== "menu") restartDepth(); });
$("muteBtn").addEventListener("click", toggleMute);

document.querySelectorAll("#touchpad button").forEach((btn) => {
  const dir = btn.dataset.dir;
  const on = (e) => { e.preventDefault(); held.add(dir); game.pathQueue = []; };
  const off = () => held.delete(dir);
  btn.addEventListener("pointerdown", on);
  btn.addEventListener("pointerup", off);
  btn.addEventListener("pointerleave", off);
  btn.addEventListener("pointercancel", off);
});

let swipeStart = null;
canvas.addEventListener("pointerdown", (e) => { swipeStart = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener("pointerup", (e) => {
  if (!swipeStart || game.state !== "playing") return;
  const dx = e.clientX - swipeStart.x, dy = e.clientY - swipeStart.y;
  swipeStart = null;
  if (Math.hypot(dx, dy) > 42) {
    const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up");
    held.add(dir);
    setTimeout(() => held.delete(dir), 260);
    game.pathQueue = [];
    return;
  }
  // Click-to-swim: pathfind to the clicked cell.
  const rect = canvas.getBoundingClientRect();
  const px = (e.clientX - rect.left) * (canvas.width / rect.width);
  const py = (e.clientY - rect.top) * (canvas.height / rect.height);
  const view = game.view;
  if (!view) return;
  const tx = view.camX + px / view.tile;
  const ty = view.camY + (py - view.top) / view.tile;
  const goal = cellOf(tx, ty);
  const path = findPath(game.maze, cellOf(game.player.x, game.player.y), goal);
  if (path.length > 1) {
    game.pathQueue = path.slice(1).map(centre);
    sound.sonar();
    burst(tx, ty, "#37e0d4", 10, 1.4, 0.5, 0.07);
  }
});

// ---------------- simulation ----------------
function updateTide(dt) {
  game.tideT = (game.tideT + dt) % TIDE_PERIOD;
  const wasFlooded = game.flooded;
  game.flooded = game.tideT >= TIDE_FLOOD_AT && game.tideT < TIDE_EBB_AT;
  if (game.tideT > TIDE_FLOOD_AT - 1.6 && game.tideT < TIDE_FLOOD_AT && !game.tideWarned) {
    game.tideWarned = true;
    sound.tideWarn();
    toast("Tide cresting — blue channels are about to flood!");
  }
  if (game.flooded && !wasFlooded) {
    sound.tideRush();
    banner("🌊 HIGH TIDE — CHANNELS FLOODED", 1600);
    game.shake = Math.max(game.shake, 0.25);
  }
  if (!game.flooded && wasFlooded) {
    game.tideWarned = false;
    toast("The tide ebbs. Channels are safe again.");
  }
}

function tideGauge() {
  const t = game.tideT;
  if (t < TIDE_FLOOD_AT) return { pct: t / TIDE_FLOOD_AT, label: "TIDE RISING" };
  if (t < TIDE_EBB_AT) return { pct: 1, label: "HIGH TIDE — FLOODED" };
  return { pct: 1 - (t - TIDE_EBB_AT) / (TIDE_PERIOD - TIDE_EBB_AT), label: "TIDE EBBING" };
}

function updatePlayer(dt) {
  const p = game.player;
  p.invuln = Math.max(0, p.invuln - dt);
  let mx = 0, my = 0;
  if (held.has("left")) mx -= 1;
  if (held.has("right")) mx += 1;
  if (held.has("up")) my -= 1;
  if (held.has("down")) my += 1;
  if (mx === 0 && my === 0 && game.pathQueue.length) {
    const target = game.pathQueue[0];
    const dx = target.x - p.x, dy = target.y - p.y;
    if (Math.hypot(dx, dy) < 0.12) game.pathQueue.shift();
    else { mx = dx; my = dy; }
  }
  const cell = cellOf(p.x, p.y);
  const inFlood = game.flooded && game.low.has(keyOf(cell));
  const speed = inFlood ? 2.3 : 4.7;
  if (mx !== 0 || my !== 0) {
    const len = Math.hypot(mx, my);
    const beforeX = p.x, beforeY = p.y;
    const moved = moveBody(p, (mx / len) * speed * dt, (my / len) * speed * dt, 0.32);
    if (!moved && Math.random() < 0.06) sound.bump();
    if (mx !== 0) p.face = mx > 0 ? 1 : -1;
    p.swim += dt * (inFlood ? 7 : 11);
    if (Math.hypot(p.x - beforeX, p.y - beforeY) > 0.001 && Math.random() < dt * 6) {
      game.particles.push({
        x: p.x - mx / len * 0.3, y: p.y - my / len * 0.3,
        vx: (Math.random() - 0.5) * 0.5, vy: -0.9 - Math.random(),
        life: 0.8, maxLife: 0.8, colour: "#bfeaff", size: 0.06 + Math.random() * 0.05,
      });
      if (Math.random() < 0.3) sound.step();
    }
  }
  const nowCell = cellOf(p.x, p.y);
  const k = keyOf(nowCell);
  if (k !== p.cellKey) {
    p.cellKey = k;
    game.steps++;
    revealAround(p.x, p.y, 2.4);
  }
  // Air: slow drain, fast in flooded channels.
  game.air -= dt * (inFlood ? 3.4 : 0.62);
  if (game.air <= 25 && game.air + dt * 3.4 > 25) toast("Air low — find a bubble vent!");
  if (game.air <= 0) {
    game.air = 0;
    loseRun("Your air gave out in a corridor no chart had named yet.");
    return;
  }
  checkPickups(nowCell);
}

function checkPickups(cell) {
  const p = game.player;
  const near = (item) => !item.taken && item.cell === cell &&
    Math.hypot(centre(item.cell).x - p.x, centre(item.cell).y - p.y) < 0.62;
  for (const key of game.keys) {
    if (!near(key)) continue;
    key.taken = true;
    game.keysHeld++;
    game.score += 250;
    sound.key();
    burst(p.x, p.y, "#ffe27a", 30, 2.6, 0.8, 0.1);
    floater(p.x, p.y - 0.7, `TIDE-KEY ${game.keysHeld}/${KEYS_PER_DEPTH}`);
    setObjective();
    if (game.keysHeld >= KEYS_PER_DEPTH) {
      sound.unlock();
      banner("🔓 BEACON GATE OPEN — SWIM FOR THE LIGHT");
    } else toast(`${KEYS_PER_DEPTH - game.keysHeld} tide-key(s) still in the dark.`);
  }
  for (const pearl of game.pearls) {
    if (!near(pearl)) continue;
    pearl.taken = true;
    game.pearlsHeld++;
    game.score += 50;
    sound.pearl();
    burst(p.x, p.y, "#ffeef7", 12, 1.8, 0.55, 0.07);
    floater(p.x, p.y - 0.6, "+50", "#ffeef7");
  }
  for (const bubble of game.bubbles) {
    if (!near(bubble)) continue;
    bubble.taken = true;
    game.air = Math.min(100, game.air + 38);
    sound.bubble();
    burst(p.x, p.y, "#8be9ff", 34, 2, 0.9, 0.09);
    floater(p.x, p.y - 0.7, "+AIR", "#8be9ff");
  }
  if (cell === game.gateCell && Math.hypot(centre(cell).x - p.x, centre(cell).y - p.y) < 0.7) {
    if (game.keysHeld >= KEYS_PER_DEPTH) clearDepth();
    else if (!game.gateToastAt || game.time - game.gateToastAt > 3) {
      game.gateToastAt = game.time;
      toast(`The beacon gate is sealed — ${KEYS_PER_DEPTH - game.keysHeld} tide-key(s) missing.`);
      sound.bump();
    }
  }
}

function updateEels(dt) {
  const playerCell = cellOf(game.player.x, game.player.y);
  for (const eel of game.eels) {
    eel.phase += dt * 6;
    eel.repath -= dt;
    eel.cell = cellOf(eel.x, eel.y);
    if (eel.repath <= 0) {
      eel.repath = 0.55 + Math.random() * 0.3;
      const dist = distances(game.maze, eel.cell);
      const pd = dist[keyOf(playerCell)];
      let goal = null;
      if (pd >= 0 && pd <= 9) {
        goal = playerCell;
        if (pd <= 4 && Math.random() < 0.4) sound.eelNear();
      } else {
        if (!eel.patrol || eel.patrol === eel.cell) {
          const rng = Math.random;
          eel.patrol = game.maze.cells[Math.floor(rng() * game.maze.cells.length)];
        }
        goal = eel.patrol;
      }
      eel.path = findPath(game.maze, eel.cell, goal).slice(1).map(centre);
    }
    if (eel.path.length) {
      const target = eel.path[0];
      const dx = target.x - eel.x, dy = target.y - eel.y;
      const d = Math.hypot(dx, dy);
      if (d < 0.1) eel.path.shift();
      else {
        const step = Math.min(d, eel.speed * dt);
        eel.x += (dx / d) * step;
        eel.y += (dy / d) * step;
        eel.heading = Math.atan2(dy, dx);
      }
    }
    if (Math.hypot(eel.x - game.player.x, eel.y - game.player.y) < 0.58) {
      hurtPlayer(eel.x, eel.y);
    }
  }
}

function updateFx(dt) {
  for (const p of game.particles) {
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= 0.92; p.vy = p.vy * 0.92 - 0.4 * dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
  for (const f of game.floaters) { f.life -= dt; f.y -= dt * 0.8; }
  game.floaters = game.floaters.filter((f) => f.life > 0);
  game.shake = Math.max(0, game.shake - dt);
  game.flash = Math.max(0, game.flash - dt * 1.6);
}

// Attract mode behind the menu: the diver swims a charted route on its own.
function updateAttract(dt) {
  if (!game.attractPath.length) {
    const route = findPath(game.maze, game.startCell, game.gateCell);
    game.attractPath = route.map(centre);
    game.attractI = 0;
  }
  const target = game.attractPath[game.attractI];
  if (!target) { game.attractPath = []; const s = centre(game.startCell); game.player.x = s.x; game.player.y = s.y; return; }
  const p = game.player;
  const dx = target.x - p.x, dy = target.y - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 0.12) { game.attractI++; return; }
  p.x += (dx / d) * 3.4 * dt;
  p.y += (dy / d) * 3.4 * dt;
  p.face = dx >= 0 ? 1 : -1;
  p.swim += dt * 10;
  revealAround(p.x, p.y, 2.4);
  game.tideT = (game.tideT + dt) % TIDE_PERIOD;
  game.flooded = game.tideT >= TIDE_FLOOD_AT && game.tideT < TIDE_EBB_AT;
}

function updateHud() {
  $("clock").textContent = fmtTime(game.time);
  $("steps").textContent = String(game.steps);
  $("score").textContent = String(game.score);
  const air = Math.max(0, Math.round(game.air));
  $("airVal").textContent = `${air}%`;
  const airBar = $("airBar");
  airBar.style.width = `${air}%`;
  airBar.classList.toggle("low", air <= 25);
  const gauge = tideGauge();
  $("tideBar").style.width = `${Math.round(gauge.pct * 100)}%`;
  $("tideVal").textContent = `${Math.round(gauge.pct * 100)}%`;
  $("tideLabel").textContent = gauge.label;
  document.querySelector(".meter.tide").classList.toggle("flooded", game.flooded);
  $("hearts").innerHTML = "♥".repeat(game.hearts) +
    `<span class="lost">${"♥".repeat(Math.max(0, 3 - game.hearts))}</span>`;
  $("keys").textContent = `🗝 ${game.keysHeld}/${KEYS_PER_DEPTH}`;
  $("pearls").textContent = `● ${game.pearlsHeld}`;
  const total = game.maze.cols * game.maze.rows;
  $("chartPct").textContent = `${Math.round((game.explored.size / total) * 100)}% charted`;
}

// ---------------- staged screenshot states (real renders, seeded) ----------------
function stageShot() {
  if (!shotMode) return;
  if (shotMode === "menu") {
    buildDepth(0);
    game.state = "menu";
    for (let i = 0; i < 260; i++) updateAttract(1 / 30);
    return;
  }
  game.score = 0; game.steps = 0; game.time = 0; game.hearts = 3; game.pearlsHeld = 0;
  game.stats = { cellsCharted: 0, depthsCleared: 0 };
  buildDepth(shotMode === "win" ? 4 : 1);
  game.state = "playing";
  $("overlay").classList.remove("show");
  // Swim a real route toward the first key so the chart fills honestly.
  const route = findPath(game.maze, game.startCell, game.keys[0].cell);
  const stopAt = shotMode === "win" ? route.length - 1 : Math.floor(route.length * 0.72);
  for (let i = 0; i <= stopAt && i < route.length; i++) {
    const c = centre(route[i]);
    game.player.x = c.x; game.player.y = c.y;
    game.steps += 2;
    revealAround(c.x, c.y, 2.4);
  }
  game.player.face = 1;
  game.time = shotMode === "win" ? 612.4 : 83.4;
  game.depthTime = 83.4;
  game.score = shotMode === "win" ? 8450 : 1875;
  game.pearlsHeld = shotMode === "win" ? 21 : 6;
  game.air = shotMode === "tide" ? 58 : 76;
  if (shotMode === "play") {
    game.keysHeld = 1;
    game.keys[0].taken = true;
    game.tideT = 9.5;
    banner("DEPTH 2 — THE DROWNED ARCHIVE", 60000);
    toast("Tide-key recovered — 2 still in the dark.", 60000);
  }
  if (shotMode === "tide") {
    game.keysHeld = 2;
    game.keys[0].taken = true; game.keys[1].taken = true;
    game.tideT = 16.5;
    game.flooded = true;
    // Park an eel two cells away so the danger reads in frame.
    const pc = cellOf(game.player.x, game.player.y);
    const nearCell = game.maze.at(Math.min(game.maze.cols - 1, pc.x + 3), pc.y) || pc;
    if (game.eels[0]) { const c = centre(nearCell); game.eels[0].x = c.x; game.eels[0].y = c.y; }
    banner("🌊 HIGH TIDE — CHANNELS FLOODED", 60000);
    toast("Flooded channels drain air fast — get to high stone!", 60000);
  }
  if (shotMode === "win") {
    game.keysHeld = KEYS_PER_DEPTH;
    game.keys.forEach((k) => { k.taken = true; });
    game.steps = 486;
    game.stats = { cellsCharted: 812, depthsCleared: 5 };
    game.state = "won";
    endCard("CHART COMPLETE",
      `All five depths inked and the beacon lit behind you. The temple keeps
       its secrets a little longer — but your chart will outlive the tide.<br><br>
       <b>Final score ${game.score}</b> · ${game.pearlsHeld} pearls · ${game.stats.cellsCharted} cells charted`,
      "DIVE AGAIN");
  }
  setObjective();
  updateHud();
}

// ---------------- main loop ----------------
buildDepth(0);
stageShot();
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (game.state === "playing") {
    game.time += dt;
    game.depthTime += dt;
    updateTide(dt);
    updatePlayer(dt);
    if (game.state === "playing") updateEels(dt);
  } else if (game.state === "menu" && !shotMode) {
    updateAttract(dt);
  }
  updateFx(dt);
  game.view = drawScene(ctx, canvas, game, now / 1000, fmtTime);
  drawMinimap(miniCtx, mini, game, now / 1000);
  updateHud();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
