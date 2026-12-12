// Painting the night garden: hedge walls with leaves, stone paths, lantern
// light, the gate, moths, and the side panel whose map fills in as you walk.
// Everything is drawn from the game state; there are no image assets.

import { WALL, cellIndex } from "./maze.js";
import { clamp, featureNoise } from "./random.js";

export const VIEW = { width: 1280, height: 720, worldWidth: 880, panelX: 880 };

export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function cellPixels(state) {
  const { cols, rows } = state.layout.maze;
  const fit = Math.min(VIEW.worldWidth / cols, VIEW.height / rows);
  return clamp(Math.floor(fit), 46, 64);
}

function cameraFor(state, cell) {
  const { cols, rows } = state.layout.maze;
  const mazeW = cols * cell;
  const mazeH = rows * cell;
  let x = state.player.x * cell - VIEW.worldWidth / 2;
  let y = state.player.y * cell - VIEW.height / 2;
  x = mazeW <= VIEW.worldWidth ? (mazeW - VIEW.worldWidth) / 2 : clamp(x, 0, mazeW - VIEW.worldWidth);
  y = mazeH <= VIEW.height ? (mazeH - VIEW.height) / 2 : clamp(y, 0, mazeH - VIEW.height);
  if (state.shake > 0) {
    const s = state.shake * 7;
    x += Math.sin(state.now * 71) * s;
    y += Math.cos(state.now * 83) * s;
  }
  return { x, y };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawFloor(ctx, state, cell, cam) {
  const { maze } = state.layout;
  const palette = state.garden.palette;
  ctx.fillStyle = "#081820";
  ctx.fillRect(0, 0, VIEW.worldWidth, VIEW.height);
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const px = x * cell - cam.x;
      const py = y * cell - cam.y;
      if (px < -cell || py < -cell || px > VIEW.worldWidth || py > VIEW.height) continue;
      const explored = state.explored.has(cellIndex(maze, x, y));
      ctx.fillStyle = explored
        ? ((x + y) % 2 ? palette.floor : palette.floorAlt)
        : ((x + y) % 2 ? "#101f29" : "#12242e");
      ctx.fillRect(px, py, cell, cell);
      // Stone joints and moss flecks, fixed per cell so they never crawl.
      ctx.strokeStyle = "rgba(0,0,0,0.22)";
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
      for (let i = 0; i < 3; i++) {
        const fx = px + 6 + featureNoise(x, y, i) * (cell - 12);
        const fy = py + 6 + featureNoise(y, x, i + 9) * (cell - 12);
        ctx.fillStyle = explored ? "rgba(120,190,130,0.20)" : "rgba(90,140,120,0.10)";
        ctx.beginPath();
        ctx.ellipse(fx, fy, 3.5, 2, featureNoise(x, y, i + 20) * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawHedgeSegment(ctx, state, x1, y1, x2, y2, seedA, seedB, explored) {
  const palette = state.garden.palette;
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(0,0,0,0.45)";
  ctx.lineWidth = 17;
  ctx.beginPath();
  ctx.moveTo(x1, y1 + 3);
  ctx.lineTo(x2, y2 + 3);
  ctx.stroke();
  ctx.strokeStyle = explored ? palette.hedge : "#173b2e";
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  // Leaves: deterministic blobs along the segment, lit on the lantern side.
  const length = Math.hypot(x2 - x1, y2 - y1);
  const blobs = Math.max(3, Math.floor(length / 11));
  for (let i = 0; i <= blobs; i++) {
    const t = i / blobs;
    const bx = x1 + (x2 - x1) * t + (featureNoise(seedA, seedB, i) - 0.5) * 7;
    const by = y1 + (y2 - y1) * t + (featureNoise(seedB, seedA, i + 4) - 0.5) * 7;
    const r = 5.5 + featureNoise(seedA + i, seedB, 2) * 4.5;
    ctx.fillStyle = explored
      ? (i % 3 ? palette.hedge : palette.hedgeLight)
      : (i % 3 ? "#1a4634" : "#256048");
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = explored ? "rgba(190,255,190,0.20)" : "rgba(160,220,180,0.10)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x1, y1 - 4);
  ctx.lineTo(x2, y2 - 4);
  ctx.stroke();
}

function drawHedges(ctx, state, cell, cam) {
  const { maze } = state.layout;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const walls = maze.cells[cellIndex(maze, x, y)];
      const px = x * cell - cam.x;
      const py = y * cell - cam.y;
      if (px < -cell * 1.5 || py < -cell * 1.5 || px > VIEW.worldWidth + cell || py > VIEW.height + cell) continue;
      const explored = state.explored.has(cellIndex(maze, x, y));
      if (walls & WALL.N) drawHedgeSegment(ctx, state, px, py, px + cell, py, x * 3 + 1, y * 5, explored);
      if (walls & WALL.W) drawHedgeSegment(ctx, state, px, py, px, py + cell, x * 7, y * 3 + 2, explored);
      if (y === maze.rows - 1 && (walls & WALL.S)) {
        drawHedgeSegment(ctx, state, px, py + cell, px + cell, py + cell, x * 3 + 9, y * 5 + 4, explored);
      }
      if (x === maze.cols - 1 && (walls & WALL.E)) {
        drawHedgeSegment(ctx, state, px + cell, py, px + cell, py + cell, x * 7 + 6, y * 3 + 8, explored);
      }
    }
  }
}

function drawChalkTrail(ctx, state, cell, cam) {
  ctx.fillStyle = "rgba(243,229,195,0.92)";
  ctx.font = `bold ${Math.max(13, cell * 0.3)}px Georgia, serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  state.chalkMarks.forEach((mark, i) => {
    const px = (mark.x + 0.5) * cell - cam.x;
    const py = (mark.y + 0.5) * cell - cam.y;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate((featureNoise(mark.x, mark.y, 31) - 0.5) * 0.7);
    ctx.fillText("✕", 0, 1);
    ctx.restore();
    if (i === state.chalkMarks.length - 1) {
      ctx.strokeStyle = "rgba(255,217,138,0.55)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px, py, cell * 0.3, 0, Math.PI * 2);
      ctx.stroke();
    }
  });
}

function drawThorns(ctx, state, cell, cam) {
  for (const thorn of state.layout.thorns) {
    const px = (thorn.x + 0.5) * cell - cam.x;
    const py = (thorn.y + 0.5) * cell - cam.y;
    if (px < -cell || py < -cell || px > VIEW.worldWidth + cell || py > VIEW.height + cell) continue;
    ctx.strokeStyle = thorn.sprung ? "rgba(120,90,70,0.55)" : "#7a4a2b";
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    for (let i = 0; i < 7; i++) {
      const angle = (i / 7) * Math.PI * 2 + featureNoise(thorn.x, thorn.y, i) * 0.5;
      const r = cell * (0.2 + featureNoise(thorn.y, thorn.x, i) * 0.16);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.quadraticCurveTo(
        px + Math.cos(angle + 0.5) * r * 0.6,
        py + Math.sin(angle + 0.5) * r * 0.6,
        px + Math.cos(angle) * r,
        py + Math.sin(angle) * r,
      );
      ctx.stroke();
      if (!thorn.sprung) {
        ctx.fillStyle = "#c94f4f";
        ctx.beginPath();
        ctx.arc(px + Math.cos(angle) * r, py + Math.sin(angle) * r, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawMoonSeed(ctx, x, y, r, now, phase) {
  const bob = Math.sin(now * 2.6 + phase) * 3;
  const glow = ctx.createRadialGradient(x, y + bob, 1, x, y + bob, r * 3.2);
  glow.addColorStop(0, "rgba(255,232,160,0.75)");
  glow.addColorStop(1, "rgba(255,232,160,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y + bob, r * 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffe9b0";
  ctx.beginPath();
  ctx.arc(x, y + bob, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#20343a";
  ctx.beginPath();
  ctx.arc(x + r * 0.45, y + bob - r * 0.25, r * 0.82, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff6d8";
  ctx.beginPath();
  ctx.arc(x - r * 0.55, y + bob - r * 1.15, 1.8, 0, Math.PI * 2);
  ctx.fill();
}

function drawGate(ctx, state, cell, cam) {
  const gate = state.layout.gate;
  const px = (gate.x + 0.5) * cell - cam.x;
  const py = (gate.y + 0.5) * cell - cam.y;
  const open = state.gateOpen;
  const pulse = 0.5 + Math.sin(state.now * 3.2) * 0.5;
  // Beacon: the way out is worth finding, and it advertises itself.
  const beam = ctx.createLinearGradient(px, py - cell * 2.6, px, py);
  beam.addColorStop(0, open ? "rgba(255,217,138,0)" : "rgba(255,120,110,0)");
  beam.addColorStop(1, open ? `rgba(255,217,138,${0.24 + pulse * 0.16})` : "rgba(255,120,110,0.16)");
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(px - cell * 0.34, py);
  ctx.lineTo(px, py - cell * 2.6);
  ctx.lineTo(px + cell * 0.34, py);
  ctx.closePath();
  ctx.fill();
  const glow = ctx.createRadialGradient(px, py, 2, px, py, cell * 1.15);
  glow.addColorStop(0, open ? "rgba(255,220,140,0.8)" : "rgba(255,130,120,0.45)");
  glow.addColorStop(1, "rgba(255,220,140,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(px, py, cell * 1.15, 0, Math.PI * 2);
  ctx.fill();
  // Stone arch with two lantern posts.
  ctx.strokeStyle = open ? "#ffe3a1" : "#d8c9a3";
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(px - cell * 0.32, py + cell * 0.36);
  ctx.lineTo(px - cell * 0.32, py - cell * 0.08);
  ctx.quadraticCurveTo(px, py - cell * 0.52, px + cell * 0.32, py - cell * 0.08);
  ctx.lineTo(px + cell * 0.32, py + cell * 0.36);
  ctx.stroke();
  ctx.fillStyle = open ? "rgba(255,236,180,0.92)" : "rgba(70,40,44,0.88)";
  ctx.beginPath();
  ctx.moveTo(px - cell * 0.24, py + cell * 0.36);
  ctx.lineTo(px - cell * 0.24, py - cell * 0.04);
  ctx.quadraticCurveTo(px, py - cell * 0.4, px + cell * 0.24, py - cell * 0.04);
  ctx.lineTo(px + cell * 0.24, py + cell * 0.36);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = open ? "#8a5a12" : "#ffb3a7";
  ctx.font = `bold ${Math.max(11, cell * 0.24)}px Georgia, serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(open ? "EXIT" : "🔒", px, py + cell * 0.08);
  for (const side of [-1, 1]) {
    const lx = px + side * cell * 0.42;
    ctx.fillStyle = "#2b2118";
    ctx.fillRect(lx - 2, py - cell * 0.18, 4, cell * 0.54);
    ctx.fillStyle = open ? "#ffd98a" : "#ff9d8a";
    ctx.beginPath();
    ctx.arc(lx, py - cell * 0.24, 4.5 + pulse * 1.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawKeeper(ctx, state, cell, cam) {
  const p = state.player;
  const px = p.x * cell - cam.x;
  const py = p.y * cell - cam.y;
  const bob = p.moving ? Math.sin(p.walkPhase * 2) * 2.2 : Math.sin(state.now * 2) * 0.8;
  const sway = Math.sin(state.now * 3.1) * 4 + (p.moving ? Math.sin(p.walkPhase) * 5 : 0);
  // Lantern light first, so the keeper stands inside it.
  const radius = cell * (state.dimUntil > state.now ? 2.1 : 3.4);
  const light = ctx.createRadialGradient(px, py, 4, px, py, radius);
  light.addColorStop(0, "rgba(255,220,150,0.42)");
  light.addColorStop(0.55, "rgba(255,200,110,0.16)");
  light.addColorStop(1, "rgba(255,200,110,0)");
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.arc(px, py, radius, 0, Math.PI * 2);
  ctx.fill();
  // Shadow, cloak, hood, face.
  ctx.fillStyle = "rgba(0,0,0,0.4)";
  ctx.beginPath();
  ctx.ellipse(px, py + cell * 0.3, cell * 0.24, cell * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  const lean = clamp(p.dirX, -1, 1) * 3;
  ctx.fillStyle = "#274b73";
  ctx.beginPath();
  ctx.moveTo(px + lean, py - cell * 0.34 + bob);
  ctx.quadraticCurveTo(px + cell * 0.3, py + cell * 0.05 + bob, px + cell * 0.22, py + cell * 0.32);
  ctx.quadraticCurveTo(px, py + cell * 0.4, px - cell * 0.22, py + cell * 0.32);
  ctx.quadraticCurveTo(px - cell * 0.3, py + cell * 0.05 + bob, px + lean, py - cell * 0.34 + bob);
  ctx.fill();
  ctx.fillStyle = "#35648f";
  ctx.beginPath();
  ctx.arc(px + lean, py - cell * 0.24 + bob, cell * 0.19, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f2c99a";
  ctx.beginPath();
  ctx.arc(px + lean + p.dirX * 3, py - cell * 0.2 + bob + p.dirY * 2, cell * 0.115, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#20303c";
  ctx.beginPath();
  ctx.arc(px + lean + p.dirX * 5 - 3, py - cell * 0.21 + bob, 1.6, 0, Math.PI * 2);
  ctx.arc(px + lean + p.dirX * 5 + 3, py - cell * 0.21 + bob, 1.6, 0, Math.PI * 2);
  ctx.fill();
  // The lantern itself, swinging from one hand.
  const lx = px + cell * 0.3 + sway * 0.4;
  const ly = py + cell * 0.08 + bob + Math.abs(sway) * 0.25;
  ctx.strokeStyle = "#d8c9a3";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px + cell * 0.16, py - cell * 0.02 + bob);
  ctx.lineTo(lx, ly - 8);
  ctx.stroke();
  ctx.fillStyle = "#3a2c1a";
  roundRect(ctx, lx - 6, ly - 8, 12, 16, 3);
  ctx.fill();
  ctx.fillStyle = "#ffe9b0";
  roundRect(ctx, lx - 3.5, ly - 5, 7, 10, 2);
  ctx.fill();
}

function drawMoths(ctx, state, cell, cam) {
  for (const moth of state.moths) {
    const px = moth.x * cell - cam.x;
    const py = moth.y * cell - cam.y + Math.sin(state.now * 6 + moth.phase) * 3;
    const flap = Math.sin(state.now * 26 + moth.phase) * 0.75;
    ctx.save();
    ctx.translate(px, py);
    ctx.fillStyle = "rgba(230,220,255,0.88)";
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.rotate(side * (0.55 + flap * 0.45));
      ctx.beginPath();
      ctx.ellipse(side * 10, -2, 12, 5.5, side * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = "#4b3a63";
    ctx.beginPath();
    ctx.ellipse(0, 0, 4.5, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ff8f7d";
    ctx.beginPath();
    ctx.arc(-2, -6, 1.7, 0, Math.PI * 2);
    ctx.arc(2, -6, 1.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawFireflies(ctx, state, cell, cam) {
  for (let i = 0; i < 42; i++) {
    const baseX = featureNoise(i, 77, 3) * state.layout.maze.cols * cell;
    const baseY = featureNoise(77, i, 5) * state.layout.maze.rows * cell;
    const x = baseX + Math.sin(state.now * 0.7 + i * 1.7) * 16 - cam.x;
    const y = baseY + Math.cos(state.now * 0.55 + i * 2.3) * 12 - cam.y;
    if (x < 0 || y < 0 || x > VIEW.worldWidth || y > VIEW.height) continue;
    const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(state.now * 1.8 + i));
    ctx.fillStyle = `rgba(255,240,170,${0.5 * twinkle})`;
    ctx.beginPath();
    ctx.arc(x, y, 1.9, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPulseArrow(ctx, state, cell, cam) {
  if (!state.pulseTarget || state.pulseUntil <= state.now) return;
  const px = state.player.x * cell - cam.x;
  const py = state.player.y * cell - cam.y;
  const tx = (state.pulseTarget.x + 0.5) * cell - cam.x;
  const ty = (state.pulseTarget.y + 0.5) * cell - cam.y;
  const angle = Math.atan2(ty - py, tx - px);
  const fade = clamp((state.pulseUntil - state.now) / 1.2, 0, 1);
  ctx.save();
  ctx.translate(px + Math.cos(angle) * cell * 0.85, py + Math.sin(angle) * cell * 0.85);
  ctx.rotate(angle);
  ctx.fillStyle = `rgba(255,217,138,${0.95 * fade})`;
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(-8, -9);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-8, 9);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = `rgba(255,217,138,${0.35 * fade})`;
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 8]);
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.lineTo(tx, ty);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawWorld(ctx, state) {
  const cell = cellPixels(state);
  const cam = cameraFor(state, cell);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, VIEW.worldWidth, VIEW.height);
  ctx.clip();
  drawFloor(ctx, state, cell, cam);
  drawChalkTrail(ctx, state, cell, cam);
  drawThorns(ctx, state, cell, cam);
  for (const [i, seed] of state.layout.seeds.entries()) {
    if (!seed.taken) drawMoonSeed(ctx, (seed.x + 0.5) * cell - cam.x, (seed.y + 0.5) * cell - cam.y, cell * 0.21, state.now, i * 1.9);
  }
  drawGate(ctx, state, cell, cam);
  drawHedges(ctx, state, cell, cam);
  drawMoths(ctx, state, cell, cam);
  drawKeeper(ctx, state, cell, cam);
  drawPulseArrow(ctx, state, cell, cam);
  drawFireflies(ctx, state, cell, cam);
  // Night vignette: the hedge stays readable, the edges fall to dark.
  const vignette = ctx.createRadialGradient(440, 360, 240, 440, 360, 640);
  vignette.addColorStop(0, "rgba(4,12,20,0)");
  vignette.addColorStop(1, "rgba(4,12,20,0.52)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, VIEW.worldWidth, VIEW.height);
  if (state.stingFlash > 0) {
    ctx.fillStyle = `rgba(200,60,50,${state.stingFlash * 0.22})`;
    ctx.fillRect(0, 0, VIEW.worldWidth, VIEW.height);
  }
  ctx.restore();
  return { cell, cam };
}

function drawMinimap(ctx, state, x, y, w, h) {
  const { maze, gate, seeds } = state.layout;
  ctx.fillStyle = "#0d212b";
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = "rgba(243,229,195,0.35)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  const scale = Math.min((w - 18) / maze.cols, (h - 18) / maze.rows);
  const ox = x + (w - maze.cols * scale) / 2;
  const oy = y + (h - maze.rows * scale) / 2;
  // Unexplored hedge: only a whisper of the grid. Explored: parchment paths.
  for (let cy = 0; cy < maze.rows; cy++) {
    for (let cx = 0; cx < maze.cols; cx++) {
      const explored = state.explored.has(cellIndex(maze, cx, cy));
      ctx.fillStyle = explored ? "#e8d9ae" : "rgba(120,160,150,0.13)";
      ctx.fillRect(ox + cx * scale + 0.5, oy + cy * scale + 0.5, scale - 1, scale - 1);
    }
  }
  ctx.strokeStyle = "#1d5c3a";
  ctx.lineWidth = Math.max(1.4, scale * 0.22);
  ctx.lineCap = "round";
  for (let cy = 0; cy < maze.rows; cy++) {
    for (let cx = 0; cx < maze.cols; cx++) {
      if (!state.explored.has(cellIndex(maze, cx, cy))) continue;
      const walls = maze.cells[cellIndex(maze, cx, cy)];
      const px = ox + cx * scale;
      const py = oy + cy * scale;
      ctx.beginPath();
      if (walls & WALL.N) { ctx.moveTo(px, py); ctx.lineTo(px + scale, py); }
      if (walls & WALL.W) { ctx.moveTo(px, py); ctx.lineTo(px, py + scale); }
      if (walls & WALL.S) { ctx.moveTo(px, py + scale); ctx.lineTo(px + scale, py + scale); }
      if (walls & WALL.E) { ctx.moveTo(px + scale, py); ctx.lineTo(px + scale, py + scale); }
      ctx.stroke();
    }
  }
  for (const mark of state.chalkMarks) {
    ctx.fillStyle = "#8a5a12";
    ctx.beginPath();
    ctx.arc(ox + (mark.x + 0.5) * scale, oy + (mark.y + 0.5) * scale, Math.max(1.6, scale * 0.14), 0, Math.PI * 2);
    ctx.fill();
  }
  for (const seed of seeds) {
    if (seed.taken || !state.explored.has(cellIndex(maze, seed.x, seed.y))) continue;
    drawMoonSeed(ctx, ox + (seed.x + 0.5) * scale, oy + (seed.y + 0.5) * scale, Math.max(3, scale * 0.3), state.now, seed.x);
  }
  const gateKnown = state.gateOpen || state.pulseUntil > state.now
    || state.explored.has(cellIndex(maze, gate.x, gate.y));
  if (gateKnown) {
    const gx = ox + (gate.x + 0.5) * scale;
    const gy = oy + (gate.y + 0.5) * scale;
    ctx.fillStyle = state.gateOpen ? "#ffd98a" : "#ff9d8a";
    ctx.beginPath();
    ctx.moveTo(gx, gy - scale * 0.42);
    ctx.lineTo(gx + scale * 0.42, gy);
    ctx.lineTo(gx, gy + scale * 0.42);
    ctx.lineTo(gx - scale * 0.42, gy);
    ctx.closePath();
    ctx.fill();
    ctx.font = "bold 10px Georgia, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("EXIT", gx, gy - scale * 0.72);
    ctx.strokeStyle = state.gateOpen ? "rgba(255,217,138,0.8)" : "rgba(255,157,138,0.7)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(gx, gy, scale * (0.55 + Math.sin(state.now * 3.2) * 0.1), 0, Math.PI * 2);
    ctx.stroke();
  }
  const px = ox + state.player.x * scale;
  const py = oy + state.player.y * scale;
  ctx.fillStyle = "#fff3cf";
  ctx.strokeStyle = "#8a5a12";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(px, py, Math.max(3.4, scale * 0.3), 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  return { ox, oy, scale };
}

function statBox(ctx, x, y, w, label, value, accent = "#f3e5c3") {
  ctx.fillStyle = "rgba(255,255,255,0.055)";
  roundRect(ctx, x, y, w, 58, 10);
  ctx.fill();
  ctx.strokeStyle = "rgba(243,229,195,0.18)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = "rgba(243,229,195,0.66)";
  ctx.font = "bold 11px Georgia, serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(label, x + 12, y + 19);
  ctx.fillStyle = accent;
  ctx.font = "bold 25px Georgia, serif";
  ctx.fillText(value, x + 12, y + 48);
}

function drawSidePanel(ctx, state) {
  const x = VIEW.panelX;
  const gradient = ctx.createLinearGradient(x, 0, VIEW.width, VIEW.height);
  gradient.addColorStop(0, "#102a33");
  gradient.addColorStop(1, "#0a1c26");
  ctx.fillStyle = gradient;
  ctx.fillRect(x, 0, VIEW.width - x, VIEW.height);
  ctx.strokeStyle = "rgba(243,229,195,0.28)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + 1, 0);
  ctx.lineTo(x + 1, VIEW.height);
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.fillStyle = "#ffd98a";
  ctx.font = "bold 30px Georgia, serif";
  ctx.fillText("LUMEN HEDGE", x + 24, 42);
  ctx.fillStyle = "rgba(243,229,195,0.82)";
  ctx.font = "italic 15px Georgia, serif";
  ctx.fillText(state.garden.name, x + 24, 66);
  ctx.font = "13px Georgia, serif";
  ctx.fillStyle = "rgba(243,229,195,0.62)";
  ctx.fillText(state.garden.note, x + 24, 86);

  const overPar = state.time > state.garden.parSeconds;
  statBox(ctx, x + 24, 100, 164, "⏱ TIME · PAR " + formatTime(state.garden.parSeconds), formatTime(state.time), overPar ? "#ff9d8a" : "#f3e5c3");
  statBox(ctx, x + 200, 100, 156, "👣 STEPS", String(state.steps));
  statBox(ctx, x + 24, 166, 164, "★ SCORE", String(state.totalScore + state.score), "#ffd98a");
  statBox(ctx, x + 200, 166, 156, "☾ MOON-SEEDS", `${state.seedsTaken} / ${state.layout.seeds.length}`, state.gateOpen ? "#b7f0b1" : "#f3e5c3");

  ctx.fillStyle = "rgba(243,229,195,0.78)";
  ctx.font = "bold 12px Georgia, serif";
  ctx.fillText("MAP — FILLS AS YOU WALK", x + 24, 248);
  const exploredPct = Math.round((state.explored.size / (state.layout.maze.cols * state.layout.maze.rows)) * 100);
  ctx.textAlign = "right";
  ctx.fillStyle = "#ffd98a";
  ctx.fillText(`${exploredPct}% EXPLORED`, x + 356, 248);
  ctx.textAlign = "left";
  drawMinimap(ctx, state, x + 24, 258, 332, 238);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  // Tools: chalk changes the route home, the pulse buys certainty with time.
  const toolY = 510;
  for (const [i, tool] of [
    { icon: "✕", name: "Chalk mark", key: "C", left: state.chalkLeft },
    { icon: "➤", name: "Compass pulse +5s", key: "SPACE", left: state.pulsesLeft },
  ].entries()) {
    const tx = x + 24 + i * 172;
    ctx.fillStyle = tool.left > 0 ? "rgba(255,217,138,0.12)" : "rgba(255,255,255,0.04)";
    roundRect(ctx, tx, toolY, 160, 62, 10);
    ctx.fill();
    ctx.strokeStyle = tool.left > 0 ? "rgba(255,217,138,0.45)" : "rgba(243,229,195,0.16)";
    ctx.stroke();
    ctx.fillStyle = "#ffd98a";
    ctx.font = "bold 20px Georgia, serif";
    ctx.fillText(tool.icon, tx + 12, toolY + 30);
    ctx.fillStyle = "#f3e5c3";
    ctx.font = "bold 14px Georgia, serif";
    ctx.fillText(tool.name, tx + 38, toolY + 26);
    ctx.font = "12px Georgia, serif";
    ctx.fillStyle = "rgba(243,229,195,0.66)";
    ctx.fillText(`${tool.key} · ${tool.left} left`, tx + 38, toolY + 46);
  }

  ctx.fillStyle = "rgba(243,229,195,0.66)";
  ctx.font = "bold 11px Georgia, serif";
  ctx.fillText("STAMINA — HOLD SHIFT TO SPRINT", x + 24, 596);
  ctx.fillStyle = "rgba(255,255,255,0.09)";
  roundRect(ctx, x + 24, 604, 332, 12, 6);
  ctx.fill();
  ctx.fillStyle = state.lanternBreath > 0.25 ? "#7fd08a" : "#ff9d8a";
  roundRect(ctx, x + 24, 604, 332 * clamp(state.lanternBreath, 0, 1), 12, 6);
  ctx.fill();

  ctx.fillStyle = "rgba(243,229,195,0.72)";
  ctx.font = "13.5px Georgia, serif";
  ctx.fillText("WASD / arrows walk · click a path to stroll there", x + 24, 646);
  ctx.fillText("C chalk · Space pulse · R restart · P pause · M mute", x + 24, 668);
  ctx.fillStyle = state.gateOpen ? "#b7f0b1" : "#ffb3a7";
  ctx.font = "bold 15px Georgia, serif";
  ctx.fillText(
    state.gateOpen ? "⌂ The gate is open — follow the light home." : `🔒 Gate sealed: ${state.layout.seeds.length - state.seedsTaken} moon-seed(s) still sleeping.`,
    x + 24, 698,
  );
}

function drawMessage(ctx, state) {
  if (!state.message || state.messageUntil <= state.now) return;
  ctx.font = "bold 19px Georgia, serif";
  const w = Math.min(800, ctx.measureText(state.message).width + 44);
  const x = (VIEW.worldWidth - w) / 2;
  ctx.fillStyle = "rgba(7,19,28,0.86)";
  roundRect(ctx, x, 18, w, 44, 12);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,217,138,0.55)";
  ctx.stroke();
  ctx.fillStyle = "#ffe9b0";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(state.message, VIEW.worldWidth / 2, 41);
  ctx.textBaseline = "alphabetic";
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = "rgba(7,22,30,0.92)";
  roundRect(ctx, x, y, w, h, 20);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,217,138,0.6)";
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawTitle(ctx, state) {
  ctx.fillStyle = "rgba(4,12,20,0.42)";
  ctx.fillRect(0, 0, VIEW.worldWidth, VIEW.height);
  panel(ctx, 70, 74, 740, 572);
  ctx.textAlign = "center";
  drawMoonSeed(ctx, 440, 138, 24, state.now, 0);
  ctx.fillStyle = "#ffd98a";
  ctx.font = "bold 64px Georgia, serif";
  ctx.fillText("LUMEN HEDGE", 440, 226);
  ctx.fillStyle = "#f3e5c3";
  ctx.font = "italic 21px Georgia, serif";
  ctx.fillText("the Night Gardener's maze", 440, 258);
  ctx.font = "17.5px Georgia, serif";
  ctx.fillStyle = "rgba(243,229,195,0.9)";
  const lines = [
    "You keep the lantern for five sleeping gardens.",
    "Find every ☾ moon-seed to wake the EXIT gate,",
    "then bring the light home against the par time.",
    "",
    "✕ Chalk marks your turns — wrong turns cost the walk back.",
    "➤ A compass pulse points true, but adds 5 seconds.",
    "Thorned dead ends sting (+2s). Moths hunt your light (+5s).",
    "Your map fills in as you walk; steps and seconds are counted.",
  ];
  lines.forEach((line, i) => ctx.fillText(line, 440, 304 + i * 27));
  const blink = 0.65 + Math.sin(state.now * 3.4) * 0.35;
  ctx.fillStyle = `rgba(255,217,138,${blink})`;
  ctx.font = "bold 24px Georgia, serif";
  ctx.fillText("Press ENTER or click to enter Garden I", 440, 566);
  ctx.fillStyle = "rgba(243,229,195,0.66)";
  ctx.font = "14px Georgia, serif";
  ctx.fillText("WASD / arrows · mouse click to stroll · Shift sprint · C chalk · Space pulse", 440, 600);
}

function drawComplete(ctx, state, won) {
  ctx.fillStyle = "rgba(4,12,20,0.5)";
  ctx.fillRect(0, 0, VIEW.worldWidth, VIEW.height);
  panel(ctx, 150, 120, 580, 470);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd98a";
  ctx.font = "bold 44px Georgia, serif";
  ctx.fillText(won ? "☀ DAWN, DELIVERED" : "⌂ GATE REACHED", 440, 196);
  ctx.font = "52px Georgia, serif";
  ctx.fillStyle = "#ffe9b0";
  ctx.fillText("★".repeat(state.stars) + "☆".repeat(3 - state.stars), 440, 262);
  ctx.fillStyle = "#f3e5c3";
  ctx.font = "19px Georgia, serif";
  const run = state.lastRun || { seconds: state.time, steps: state.steps, score: state.score };
  const rows = [
    `${state.garden.name}`,
    `Time ${formatTime(run.seconds)}  ·  par ${formatTime(state.garden.parSeconds)}`,
    `Steps ${run.steps}  ·  shortest route ${state.layout.solutionSteps}`,
    `Moon-seeds ${state.seedsTaken}/${state.layout.seeds.length}  ·  map ${Math.round((state.explored.size / (state.layout.maze.cols * state.layout.maze.rows)) * 100)}% explored`,
    `Garden score ${run.score}  ·  night total ${state.totalScore}`,
  ];
  rows.forEach((line, i) => ctx.fillText(line, 440, 316 + i * 34));
  const blink = 0.65 + Math.sin(state.now * 3.4) * 0.35;
  ctx.fillStyle = `rgba(255,217,138,${blink})`;
  ctx.font = "bold 23px Georgia, serif";
  ctx.fillText(won ? "Press ENTER to walk the night again" : "Press ENTER for the next garden", 440, 536);
}

function drawPaused(ctx) {
  ctx.fillStyle = "rgba(4,12,20,0.55)";
  ctx.fillRect(0, 0, VIEW.worldWidth, VIEW.height);
  panel(ctx, 290, 270, 300, 150);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd98a";
  ctx.font = "bold 36px Georgia, serif";
  ctx.fillText("PAUSED", 440, 338);
  ctx.fillStyle = "#f3e5c3";
  ctx.font = "16px Georgia, serif";
  ctx.fillText("P or Esc to keep walking", 440, 376);
}

export function drawGame(ctx, state) {
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  drawWorld(ctx, state);
  drawSidePanel(ctx, state);
  if (state.mode === "title") drawTitle(ctx, state);
  else if (state.mode === "complete") drawComplete(ctx, state, false);
  else if (state.mode === "won") drawComplete(ctx, state, true);
  else if (state.mode === "paused") drawPaused(ctx);
  else drawMessage(ctx, state);
}
