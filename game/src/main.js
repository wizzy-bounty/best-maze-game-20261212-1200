// Lumen Hedge — game state and rules. You are the night gardener: collect
// every moon-seed in the hedge to wake the exit gate, then reach it while
// the clock, your step count and the filling map all keep score.

import { GARDENS, TOOL_RULES, scoreForRun, starsForRun } from "./levels.js";
import { WALL, cellIndex, layoutGarden, openNeighbours, solvePath } from "./maze.js";
import { clamp, distance, hashSeed, makeRng } from "./random.js";
import { NightAudio } from "./audio.js";
import { VIEW, drawGame, formatTime } from "./render.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const stage = document.getElementById("stage");
const audio = new NightAudio();
const params = new URLSearchParams(location.search);
const baseSeed = params.has("seed") ? hashSeed(params.get("seed")) : (Math.random() * 2 ** 31) >>> 0;

const keys = new Set();
let state = null;
let lastFrame = performance.now();
let bumpCooldownUntil = 0;

function freshState(gardenIndex, totalScore = 0) {
  const garden = GARDENS[gardenIndex];
  const layout = layoutGarden(garden, baseSeed + gardenIndex * 7919);
  const next = {
    mode: "playing",
    garden,
    gardenIndex,
    layout,
    player: {
      x: layout.start.x + 0.5,
      y: layout.start.y + 0.5,
      dirX: 1,
      dirY: 0,
      moving: false,
      walkPhase: 0,
    },
    explored: new Set(),
    chalkMarks: [],
    chalkLeft: garden.chalk,
    pulsesLeft: garden.pulses,
    pulseTarget: null,
    pulseUntil: 0,
    time: 0,
    steps: 0,
    score: 0,
    totalScore,
    seedsTaken: 0,
    gateOpen: false,
    moths: [],
    autoPath: [],
    message: "",
    messageUntil: 0,
    shake: 0,
    stingFlash: 0,
    dimUntil: 0,
    invulnerableUntil: 0,
    lanternBreath: 1,
    stars: 0,
    lastRun: null,
    now: performance.now() / 1000,
    rng: makeRng(baseSeed ^ (gardenIndex * 104729)),
  };
  const rng = makeRng(baseSeed + gardenIndex * 31 + 7);
  for (let i = 0; i < garden.moths; i++) {
    const cell = layout.thorns[i % Math.max(1, layout.thorns.length)] || layout.gate;
    next.moths.push({
      x: cell.x + 0.5,
      y: cell.y + 0.5,
      target: { x: cell.x, y: cell.y },
      speed: 1.45 + gardenIndex * 0.12 + rng.range(0, 0.25),
      phase: rng.range(0, Math.PI * 2),
      lastCell: null,
    });
  }
  revealAround(next, layout.start.x, layout.start.y);
  say(next, `${garden.name} — find ${garden.seeds} moon-seeds.`, 4.5);
  return next;
}

function say(target, message, seconds = 3.2) {
  target.message = message;
  target.messageUntil = target.now + seconds;
}

function revealAround(target, cx, cy) {
  const { maze } = target.layout;
  target.explored.add(cellIndex(maze, cx, cy));
  for (const next of openNeighbours(maze, cx, cy)) {
    target.explored.add(cellIndex(maze, next.x, next.y));
  }
}

function playerCell(target = state) {
  return {
    x: clamp(Math.floor(target.player.x), 0, target.layout.maze.cols - 1),
    y: clamp(Math.floor(target.player.y), 0, target.layout.maze.rows - 1),
  };
}

function tryMoveAxis(dx, dy) {
  const p = state.player;
  const { maze } = state.layout;
  const radius = 0.3;
  let bumped = false;
  if (dx !== 0) {
    let nx = p.x + dx;
    const cy = clamp(Math.floor(p.y), 0, maze.rows - 1);
    const cx = clamp(Math.floor(p.x), 0, maze.cols - 1);
    const walls = maze.cells[cellIndex(maze, cx, cy)];
    if (dx > 0 && nx + radius > cx + 1 && (walls & WALL.E)) {
      nx = cx + 1 - radius - 0.001;
      bumped = true;
    }
    if (dx < 0 && nx - radius < cx && (walls & WALL.W)) {
      nx = cx + radius + 0.001;
      bumped = true;
    }
    p.x = clamp(nx, radius, maze.cols - radius);
  }
  if (dy !== 0) {
    let ny = p.y + dy;
    const cx = clamp(Math.floor(p.x), 0, maze.cols - 1);
    const cy = clamp(Math.floor(p.y), 0, maze.rows - 1);
    const walls = maze.cells[cellIndex(maze, cx, cy)];
    if (dy > 0 && ny + radius > cy + 1 && (walls & WALL.S)) {
      ny = cy + 1 - radius - 0.001;
      bumped = true;
    }
    if (dy < 0 && ny - radius < cy && (walls & WALL.N)) {
      ny = cy + radius + 0.001;
      bumped = true;
    }
    p.y = clamp(ny, radius, maze.rows - radius);
  }
  if (bumped && state.now > bumpCooldownUntil) {
    bumpCooldownUntil = state.now + 0.35;
    audio.bump();
    state.shake = Math.max(state.shake, 0.18);
  }
  return bumped;
}

function onEnterCell(cell) {
  state.steps++;
  revealAround(state, cell.x, cell.y);
  audio.step(keys.has("shift"));

  for (const seed of state.layout.seeds) {
    if (!seed.taken && seed.x === cell.x && seed.y === cell.y) {
      seed.taken = true;
      state.seedsTaken++;
      state.score += TOOL_RULES.seedScore;
      state.chalkLeft = Math.min(state.garden.chalk + 4, state.chalkLeft + 2);
      audio.seed(state.seedsTaken);
      if (state.seedsTaken >= state.layout.seeds.length) {
        state.gateOpen = true;
        audio.gateOpen();
        say(state, "☾ Every moon-seed lit — the EXIT gate is open!", 4.5);
      } else {
        say(state, `☾ Moon-seed ${state.seedsTaken} of ${state.layout.seeds.length} — the hedge hums.`, 3.4);
      }
    }
  }

  for (const thorn of state.layout.thorns) {
    if (!thorn.sprung && thorn.x === cell.x && thorn.y === cell.y) {
      thorn.sprung = true;
      state.time += TOOL_RULES.thornPenaltySeconds;
      state.shake = 0.7;
      state.stingFlash = 1;
      audio.sting();
      say(state, `Thorns! A dead end bites: +${TOOL_RULES.thornPenaltySeconds}s.`, 3);
    }
  }

  const gate = state.layout.gate;
  if (cell.x === gate.x && cell.y === gate.y) {
    if (state.gateOpen) finishGarden();
    else say(state, `🔒 Sealed. ${state.layout.seeds.length - state.seedsTaken} moon-seed(s) still sleeping.`, 3.2);
  }
}

function finishGarden() {
  const run = {
    seconds: state.time,
    steps: state.steps,
    score: scoreForRun({
      seconds: state.time,
      parSeconds: state.garden.parSeconds,
      steps: state.steps,
      solutionSteps: state.layout.solutionSteps + state.layout.seeds.length * 6,
      seeds: state.layout.seeds.length,
    }),
  };
  state.stars = starsForRun(
    state.time,
    state.garden.parSeconds,
    state.steps,
    state.layout.solutionSteps + state.layout.seeds.length * 6,
  );
  state.lastRun = run;
  state.totalScore += run.score;
  state.score = 0;
  state.autoPath = [];
  state.mode = state.gardenIndex >= GARDENS.length - 1 ? "won" : "complete";
  audio.finish(state.stars);
}

function dropChalk() {
  if (state.mode !== "playing") return;
  const cell = playerCell();
  if (state.chalkMarks.some((m) => m.x === cell.x && m.y === cell.y)) {
    say(state, "Already chalked here, gardener.", 2);
    return;
  }
  if (state.chalkLeft <= 0) {
    say(state, "No chalk left — moon-seeds refill your pouch.", 2.6);
    return;
  }
  state.chalkLeft--;
  state.chalkMarks.push(cell);
  audio.chalk();
  say(state, `✕ Chalked. ${state.chalkLeft} marks left.`, 1.8);
}

function compassPulse() {
  if (state.mode !== "playing") return;
  if (state.pulsesLeft <= 0) {
    say(state, "The compass is spent for this garden.", 2.6);
    return;
  }
  const cell = playerCell();
  const targets = state.layout.seeds.filter((s) => !s.taken);
  const pool = targets.length ? targets : [state.layout.gate];
  pool.sort((a, b) => distance(cell.x, cell.y, a.x, a.y) - distance(cell.x, cell.y, b.x, b.y));
  state.pulsesLeft--;
  state.time += TOOL_RULES.pulsePenaltySeconds;
  state.pulseTarget = pool[0];
  state.pulseUntil = state.now + 3.6;
  audio.pulse();
  say(state, `➤ The compass points true (+${TOOL_RULES.pulsePenaltySeconds}s).`, 3);
}

function updateMoths(dt) {
  const cell = playerCell();
  for (const moth of state.moths) {
    const tx = moth.target.x + 0.5;
    const ty = moth.target.y + 0.5;
    const dist = distance(moth.x, moth.y, tx, ty);
    if (dist < 0.06) {
      const here = { x: moth.target.x, y: moth.target.y };
      const options = openNeighbours(state.layout.maze, here.x, here.y)
        .filter((n) => !moth.lastCell || n.x !== moth.lastCell.x || n.y !== moth.lastCell.y);
      const choices = options.length ? options : openNeighbours(state.layout.maze, here.x, here.y);
      let next = choices[Math.floor(state.rng() * choices.length)] || here;
      // Near the lantern, a moth stops wandering and starts hunting.
      if (distance(here.x, here.y, cell.x, cell.y) <= 6 && state.rng.chance(0.72)) {
        const path = solvePath(state.layout.maze, here, cell);
        if (path.length > 1) next = path[1];
      }
      moth.lastCell = here;
      moth.target = { x: next.x, y: next.y };
    } else {
      const step = Math.min(dist, moth.speed * dt);
      moth.x += ((tx - moth.x) / dist) * step;
      moth.y += ((ty - moth.y) / dist) * step;
    }
    if (
      state.now > state.invulnerableUntil
      && distance(moth.x, moth.y, state.player.x, state.player.y) < 0.46
    ) {
      state.time += TOOL_RULES.mothPenaltySeconds;
      state.invulnerableUntil = state.now + 2.4;
      state.dimUntil = state.now + 3;
      state.shake = 0.85;
      state.stingFlash = 0.8;
      audio.mothTouch();
      say(state, `A moth smothers the lantern: +${TOOL_RULES.mothPenaltySeconds}s, light dimmed!`, 3.4);
      const far = state.layout.thorns[state.rng.int(0, Math.max(0, state.layout.thorns.length - 1))] || state.layout.gate;
      moth.x = far.x + 0.5;
      moth.y = far.y + 0.5;
      moth.target = { x: far.x, y: far.y };
    }
  }
}

function update(dt) {
  state.now = performance.now() / 1000;
  state.shake = Math.max(0, state.shake - dt * 2.6);
  state.stingFlash = Math.max(0, state.stingFlash - dt * 2.2);
  if (state.mode !== "playing") return;
  state.time += dt;

  let vx = (keys.has("right") ? 1 : 0) - (keys.has("left") ? 1 : 0);
  let vy = (keys.has("down") ? 1 : 0) - (keys.has("up") ? 1 : 0);
  if (vx || vy) state.autoPath = [];

  if (!vx && !vy && state.autoPath.length) {
    const target = state.autoPath[0];
    const dx = target.x + 0.5 - state.player.x;
    const dy = target.y + 0.5 - state.player.y;
    if (Math.hypot(dx, dy) < 0.09) state.autoPath.shift();
    else {
      vx = Math.abs(dx) > 0.04 ? Math.sign(dx) : 0;
      vy = Math.abs(dy) > 0.04 ? Math.sign(dy) : 0;
      if (vx && vy) {
        if (Math.abs(dx) > Math.abs(dy)) vy = 0;
        else vx = 0;
      }
    }
  }

  const sprinting = keys.has("shift") && state.lanternBreath > 0.02 && (vx || vy);
  state.lanternBreath = clamp(state.lanternBreath + (sprinting ? -dt * 0.42 : dt * 0.3), 0, 1);
  const speed = sprinting ? 6.1 : 4.15;
  const before = playerCell();
  state.player.moving = Boolean(vx || vy);
  if (vx || vy) {
    const norm = Math.hypot(vx, vy);
    state.player.dirX = vx / norm;
    state.player.dirY = vy / norm;
    state.player.walkPhase += dt * (sprinting ? 13 : 9.5);
    tryMoveAxis((vx / norm) * speed * dt, 0);
    tryMoveAxis(0, (vy / norm) * speed * dt);
  }
  const after = playerCell();
  if (after.x !== before.x || after.y !== before.y) onEnterCell(after);
  else revealAround(state, after.x, after.y);
  updateMoths(dt);
}

function startNight() {
  audio.wake();
  state = freshState(0, 0);
}

function advance() {
  audio.wake();
  if (state.mode === "title") state = freshState(0, 0);
  else if (state.mode === "complete") state = freshState(state.gardenIndex + 1, state.totalScore);
  else if (state.mode === "won") state = freshState(0, 0);
}

const KEYMAP = {
  ArrowLeft: "left", KeyA: "left",
  ArrowRight: "right", KeyD: "right",
  ArrowUp: "up", KeyW: "up",
  ArrowDown: "down", KeyS: "down",
  ShiftLeft: "shift", ShiftRight: "shift",
};

addEventListener("keydown", (event) => {
  audio.wake();
  if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].includes(event.code)) event.preventDefault();
  if (KEYMAP[event.code]) keys.add(KEYMAP[event.code]);
  if (event.repeat) return;
  if (event.code === "Enter" && ["title", "complete", "won"].includes(state.mode)) advance();
  else if (event.code === "KeyC") dropChalk();
  else if (event.code === "Space" || event.code === "KeyX") compassPulse();
  else if (event.code === "KeyR" && state.mode === "playing") {
    const total = state.totalScore;
    const index = state.gardenIndex;
    state = freshState(index, total);
    say(state, "The garden regrows. Fresh lantern, fresh clock.", 3);
  } else if (event.code === "KeyP" || event.code === "Escape") {
    if (state.mode === "playing") state.mode = "paused";
    else if (state.mode === "paused") state.mode = "playing";
  } else if (event.code === "KeyM") {
    say(state, audio.toggleMute() ? "Sound off. The hedge keeps its counsel." : "Sound on.", 2);
  }
});

addEventListener("keyup", (event) => {
  if (KEYMAP[event.code]) keys.delete(KEYMAP[event.code]);
});

canvas.addEventListener("pointerdown", (event) => {
  audio.wake();
  const rect = canvas.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * VIEW.width;
  const y = ((event.clientY - rect.top) / rect.height) * VIEW.height;
  if (["title", "complete", "won"].includes(state.mode)) {
    advance();
    return;
  }
  if (state.mode !== "playing") return;
  // Tool cards in the side panel are buttons too.
  if (y >= 510 && y <= 572 && x >= VIEW.panelX + 24 && x <= VIEW.panelX + 184) return dropChalk();
  if (y >= 510 && y <= 572 && x >= VIEW.panelX + 196 && x <= VIEW.panelX + 356) return compassPulse();
  if (x >= VIEW.worldWidth) return;
  // Click a corridor and stroll there along the true hedge path.
  const cellPx = clamp(Math.floor(Math.min(VIEW.worldWidth / state.layout.maze.cols, VIEW.height / state.layout.maze.rows)), 46, 64);
  const mazeW = state.layout.maze.cols * cellPx;
  const mazeH = state.layout.maze.rows * cellPx;
  let camX = state.player.x * cellPx - VIEW.worldWidth / 2;
  let camY = state.player.y * cellPx - VIEW.height / 2;
  camX = mazeW <= VIEW.worldWidth ? (mazeW - VIEW.worldWidth) / 2 : clamp(camX, 0, mazeW - VIEW.worldWidth);
  camY = mazeH <= VIEW.height ? (mazeH - VIEW.height) / 2 : clamp(camY, 0, mazeH - VIEW.height);
  const target = {
    x: clamp(Math.floor((x + camX) / cellPx), 0, state.layout.maze.cols - 1),
    y: clamp(Math.floor((y + camY) / cellPx), 0, state.layout.maze.rows - 1),
  };
  const path = solvePath(state.layout.maze, playerCell(), target);
  if (path.length > 1) {
    state.autoPath = path.slice(1);
    say(state, "Strolling there — any key takes the lantern back.", 2.2);
  }
});

// Screenshot staging: ?shot=cover|deep|complete|title puts the real game in
// a mid-run state so the maker's screenshots show a run being timed, counted
// and mapped, exactly as a player would meet it.
function stageShot(name) {
  const plans = {
    title: { garden: 0, progress: 0.22, seeds: 0, time: 0, steps: 0, mode: "title" },
    cover: { garden: 1, progress: 0.58, seeds: 2, time: 64, steps: 87, mode: "playing" },
    deep: { garden: 3, progress: 0.66, seeds: 3, time: 121, steps: 154, mode: "playing" },
    complete: { garden: 1, progress: 1, seeds: 3, time: 58, steps: 148, mode: "complete" },
  };
  const plan = plans[name] || plans.cover;
  state = freshState(plan.garden, plan.garden * 1450);
  const path = state.layout.solution;
  const at = Math.min(path.length - 1, Math.floor(path.length * plan.progress));
  for (let i = 0; i <= at; i++) revealAround(state, path[i].x, path[i].y);
  // A few honest wrong turns explored off the true route.
  for (let i = 4; i < at; i += 7) {
    for (const next of openNeighbours(state.layout.maze, path[i].x, path[i].y)) {
      revealAround(state, next.x, next.y);
    }
  }
  state.player.x = path[at].x + 0.5;
  state.player.y = path[at].y + 0.5;
  const ahead = path[Math.min(path.length - 1, at + 1)];
  state.player.dirX = Math.sign(ahead.x - path[at].x) || 1;
  state.player.dirY = Math.sign(ahead.y - path[at].y);
  state.player.moving = plan.mode === "playing";
  state.chalkMarks = path.filter((_, i) => i > 0 && i < at && i % 6 === 0).map((c) => ({ x: c.x, y: c.y }));
  state.chalkLeft = Math.max(3, state.garden.chalk - state.chalkMarks.length);
  state.layout.seeds.forEach((seed, i) => {
    seed.taken = i < plan.seeds;
    if (seed.taken) revealAround(state, seed.x, seed.y);
  });
  state.seedsTaken = plan.seeds;
  state.gateOpen = plan.seeds >= state.layout.seeds.length;
  state.score = plan.mode === "complete" ? 0 : plan.seeds * TOOL_RULES.seedScore;
  state.time = plan.time;
  state.steps = plan.steps;
  state.mode = plan.mode;
  if (name === "deep") {
    state.moths.slice(0, 2).forEach((moth, i) => {
      const cell = path[Math.max(0, at - 3 - i * 4)];
      moth.x = cell.x + 0.5;
      moth.y = cell.y + 0.5;
      moth.target = { x: cell.x, y: cell.y };
    });
    const thorn = state.layout.thorns[0];
    if (thorn) {
      thorn.sprung = true;
      revealAround(state, thorn.x, thorn.y);
    }
    say(state, "Moths in the rows — keep the lantern moving!", 30);
  } else if (name === "cover") {
    const remaining = state.layout.seeds.find((seed) => !seed.taken);
    state.pulseTarget = remaining || state.layout.gate;
    state.pulseUntil = state.now + 30;
    state.pulsesLeft = Math.max(1, state.garden.pulses - 1);
    state.chalkLeft = 8;
    say(state, "☾ Two moon-seeds lit — the compass points to the last.", 30);
  }
  if (plan.mode === "complete") {
    state.stars = 3;
    state.lastRun = { seconds: plan.time, steps: plan.steps, score: 1680 };
    state.totalScore += 1680;
    state.player.x = state.layout.gate.x + 0.5;
    state.player.y = state.layout.gate.y + 0.5;
    revealAround(state, state.layout.gate.x, state.layout.gate.y);
  }
}

const shot = params.get("shot");
if (shot) {
  stageShot({ start: "title", play: "cover", end: "complete" }[shot] || shot);
} else {
  state = freshState(0, 0);
  state.mode = "title";
}
stage.classList.add("playing");
window.__lumenHedge = { get state() { return state; }, formatTime };

function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - lastFrame) / 1000);
  lastFrame = nowMs;
  update(dt);
  drawGame(ctx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
