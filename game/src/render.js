// TIDEBOUND rendering: sunken-temple stone, animated flood water, a diver
// with a lamp, segmented eels and a fog-of-war chart that fills as you swim.

const TOP = 64;
const TILE = 34;

function hash(x, y, salt = 0) {
  let h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(salt + 1, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function camera(game, canvas) {
  const viewW = canvas.width / TILE;
  const viewH = (canvas.height - TOP) / TILE;
  const clampCam = (focus, view, total) =>
    total <= view ? (total - view) / 2 : Math.max(0, Math.min(total - view, focus - view / 2));
  return {
    tile: TILE,
    top: TOP,
    camX: clampCam(game.player.x, viewW, game.tiles.w),
    camY: clampCam(game.player.y, viewH, game.tiles.h),
    viewW, viewH,
  };
}

export function drawScene(ctx, canvas, game, t, fmtTime) {
  const view = camera(game, canvas);
  const { tile, camX, camY } = view;
  const shakeX = game.shake > 0 ? (Math.random() - 0.5) * game.shake * 22 : 0;
  const shakeY = game.shake > 0 ? (Math.random() - 0.5) * game.shake * 22 : 0;
  const X = (wx) => (wx - camX) * tile + shakeX;
  const Y = (wy) => TOP + (wy - camY) * tile + shakeY;

  // Deep water backdrop with slow god-rays.
  const bg = ctx.createLinearGradient(0, 0, 0, canvas.height);
  bg.addColorStop(0, "#0d2c4c");
  bg.addColorStop(0.55, "#0a2138");
  bg.addColorStop(1, "#061627");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.globalAlpha = 0.07;
  ctx.fillStyle = "#9fe8ff";
  for (let i = 0; i < 5; i++) {
    const rx = ((i * 230 + Math.sin(t * 0.12 + i) * 40) % (canvas.width + 240)) - 120;
    ctx.beginPath();
    ctx.moveTo(rx, TOP);
    ctx.lineTo(rx + 90, TOP);
    ctx.lineTo(rx + 230, canvas.height);
    ctx.lineTo(rx + 60, canvas.height);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const tx0 = Math.max(0, Math.floor(camX) - 1);
  const ty0 = Math.max(0, Math.floor(camY) - 1);
  const tx1 = Math.min(game.tiles.w - 1, Math.ceil(camX + view.viewW) + 1);
  const ty1 = Math.min(game.tiles.h - 1, Math.ceil(camY + view.viewH) + 1);
  const isWall = (tx, ty) => game.tiles.tiles[ty * game.tiles.w + tx] === 1;
  const cellKeyAt = (tx, ty) => {
    const cx = Math.floor((tx - 1) / 2), cy = Math.floor((ty - 1) / 2);
    return cy * game.maze.cols + cx;
  };

  // Floor: wet temple flagstones; low channels carry blue tide-runes.
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      if (isWall(tx, ty)) continue;
      const px = X(tx), py = Y(ty);
      const checker = (tx + ty) % 2 === 0;
      ctx.fillStyle = checker ? "#17506e" : "#144562";
      ctx.fillRect(px, py, tile + 1, tile + 1);
      const h = hash(tx, ty, game.depth);
      if (h > 0.82) { // worn crack / shell fleck
        ctx.fillStyle = "rgba(190,230,245,.16)";
        ctx.beginPath();
        ctx.ellipse(px + tile * (0.25 + h * 0.5), py + tile * 0.62, tile * 0.13, tile * 0.06, h * 3, 0, 6.29);
        ctx.fill();
      }
      const low = game.low.has(cellKeyAt(tx, ty));
      if (low && !game.flooded) {
        ctx.strokeStyle = "rgba(90,200,255,.55)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let w = 0; w < 2; w++) {
          const wy = py + tile * (0.36 + w * 0.3);
          ctx.moveTo(px + 5, wy);
          ctx.quadraticCurveTo(px + tile / 2, wy - 5, px + tile - 5, wy);
        }
        ctx.stroke();
      }
    }
  }

  // Explored trail ink: charted cells glow faintly gold on the floor.
  ctx.fillStyle = "rgba(255,200,87,.10)";
  for (const k of game.explored) {
    const cx = k % game.maze.cols, cy = Math.floor(k / game.maze.cols);
    ctx.fillRect(X(cx * 2 + 0.6), Y(cy * 2 + 0.6), tile * 1.8, tile * 1.8);
  }

  drawGate(ctx, game, X, Y, tile, t);
  drawPickups(ctx, game, X, Y, tile, t);

  // Walls: raised stone blocks with a lit top face and coral/kelp dressing.
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      if (!isWall(tx, ty)) continue;
      const px = X(tx), py = Y(ty);
      const h = hash(tx, ty, 7 + game.depth);
      ctx.fillStyle = "rgba(2,10,20,.5)";
      ctx.fillRect(px + 3, py + 7, tile, tile);
      const grad = ctx.createLinearGradient(px, py, px, py + tile);
      grad.addColorStop(0, h > 0.5 ? "#2a6a8c" : "#256280");
      grad.addColorStop(1, "#123c57");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(px + 1, py + 1, tile - 2, tile - 2, 6);
      ctx.fill();
      ctx.fillStyle = "rgba(190,235,255,.20)";
      ctx.beginPath();
      ctx.roundRect(px + 3, py + 3, tile - 6, tile * 0.34, 5);
      ctx.fill();
      ctx.strokeStyle = "rgba(6,24,40,.65)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(px + 1, py + 1, tile - 2, tile - 2, 6);
      ctx.stroke();
      if (h > 0.94) drawCoral(ctx, px + tile / 2, py + tile * 0.78, tile * 0.34, h);
      else if (h < 0.1) drawKelp(ctx, px + tile * 0.3, py + tile, tile * 0.8, t + h * 9);
    }
  }

  // Flood water over low channels: animated, translucent, unmistakable.
  if (game.flooded) {
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        if (isWall(tx, ty) || !game.low.has(cellKeyAt(tx, ty))) continue;
        const px = X(tx), py = Y(ty);
        const wave = Math.sin(t * 3.2 + tx * 0.9 + ty * 1.3) * 2.5;
        ctx.fillStyle = "rgba(38,150,255,.52)";
        ctx.fillRect(px, py + wave * 0.3, tile + 1, tile + 1);
        ctx.strokeStyle = "rgba(190,240,255,.8)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px + 2, py + tile * 0.3 + wave);
        ctx.quadraticCurveTo(px + tile / 2, py + tile * 0.3 - 5 + wave, px + tile - 2, py + tile * 0.3 + wave);
        ctx.stroke();
        if (hash(tx, ty, Math.floor(t * 2)) > 0.93) {
          ctx.fillStyle = "rgba(230,250,255,.85)";
          ctx.beginPath();
          ctx.arc(px + tile * hash(tx, ty, 3), py + tile * 0.7 - ((t * 14 + tx * 7) % 16), 2.4, 0, 6.29);
          ctx.fill();
        }
      }
    }
  }

  for (const eel of game.eels) drawEel(ctx, eel, X, Y, tile, t);
  drawDiver(ctx, game, X, Y, tile, t);

  // Lamp glow + darkness at the edges.
  const lampX = X(game.player.x), lampY = Y(game.player.y);
  const glow = ctx.createRadialGradient(lampX, lampY, tile * 0.4, lampX, lampY, tile * 6.4);
  glow.addColorStop(0, "rgba(255,220,150,.20)");
  glow.addColorStop(0.55, "rgba(255,220,150,.05)");
  glow.addColorStop(1, "rgba(2,10,22,.42)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, TOP, canvas.width, canvas.height - TOP);

  // Particles and floating score text.
  for (const p of game.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(X(p.x), Y(p.y), Math.max(1.4, p.size * tile), 0, 6.29);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.font = "900 17px 'Avenir Next', sans-serif";
  ctx.textAlign = "center";
  for (const f of game.floaters) {
    ctx.globalAlpha = Math.min(1, f.life);
    ctx.fillStyle = f.colour;
    ctx.strokeStyle = "rgba(4,16,30,.8)";
    ctx.lineWidth = 4;
    ctx.strokeText(f.text, X(f.x), Y(f.y));
    ctx.fillText(f.text, X(f.x), Y(f.y));
  }
  ctx.globalAlpha = 1;

  if (game.flooded) { // waterline creeping up the frame
    const level = 26 + Math.sin(t * 2.2) * 5;
    const wg = ctx.createLinearGradient(0, canvas.height - level - 30, 0, canvas.height);
    wg.addColorStop(0, "rgba(38,150,255,0)");
    wg.addColorStop(1, "rgba(38,150,255,.4)");
    ctx.fillStyle = wg;
    ctx.fillRect(0, canvas.height - level - 30, canvas.width, level + 30);
  }
  if (game.flash > 0) {
    ctx.fillStyle = `rgba(255,80,55,${game.flash * 0.35})`;
    ctx.fillRect(0, TOP, canvas.width, canvas.height - TOP);
  }

  drawHeader(ctx, canvas, game, t, fmtTime);
  return view;
}

function drawHeader(ctx, canvas, game, t, fmtTime) {
  ctx.fillStyle = "rgba(5,20,38,.94)";
  ctx.fillRect(0, 0, canvas.width, TOP);
  ctx.fillStyle = "#ffc857";
  ctx.fillRect(0, TOP - 3, canvas.width, 3);
  ctx.textAlign = "left";
  ctx.font = "900 25px 'Avenir Next', sans-serif";
  ctx.fillStyle = "#ffffff";
  ctx.fillText("TIDE", 20, 41);
  const w = ctx.measureText("TIDE").width;
  ctx.fillStyle = "#ffc857";
  ctx.fillText("BOUND", 20 + w, 41);
  ctx.font = "800 13px 'Avenir Next', sans-serif";
  ctx.fillStyle = "#37e0d4";
  ctx.fillText(`DEPTH ${game.depth + 1}/5`, 196, 40);

  ctx.textAlign = "center";
  ctx.font = "900 34px 'Avenir Next', sans-serif";
  ctx.fillStyle = "#ffc857";
  ctx.fillText(fmtTime(game.time), canvas.width / 2, 45);
  ctx.font = "800 11px 'Avenir Next', sans-serif";
  ctx.fillStyle = "#7fa8c4";
  ctx.fillText("RUN TIME", canvas.width / 2, 16);

  ctx.textAlign = "right";
  ctx.font = "900 22px 'Avenir Next', sans-serif";
  ctx.fillStyle = "#ffffff";
  ctx.fillText(`🗝 ${game.keysHeld}/3   👣 ${game.steps}   ★ ${game.score}`, canvas.width - 20, 42);
  if (game.flooded && Math.sin(t * 6) > -0.2) {
    ctx.font = "900 13px 'Avenir Next', sans-serif";
    ctx.fillStyle = "#ff7a59";
    ctx.fillText("🌊 HIGH TIDE", canvas.width - 20, 16);
  }
}

function drawCoral(ctx, x, y, s, h) {
  ctx.strokeStyle = h > 0.93 ? "#ff7a59" : "#ff9e7a";
  ctx.lineWidth = 3.4;
  ctx.lineCap = "round";
  for (const [dx, dy] of [[0, -1], [-0.55, -0.7], [0.55, -0.75], [-0.25, -1.15], [0.3, -1.1]]) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + dx * s * 0.6, y + dy * s * 0.6, x + dx * s, y + dy * s);
    ctx.stroke();
  }
}

function drawKelp(ctx, x, y, s, t) {
  ctx.strokeStyle = "rgba(64,205,160,.85)";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  for (let i = 0; i < 3; i++) {
    const sway = Math.sin(t * 1.6 + i * 1.7) * 5;
    ctx.beginPath();
    ctx.moveTo(x + i * 6, y);
    ctx.quadraticCurveTo(x + i * 6 + sway, y - s * 0.55, x + i * 6 - sway, y - s);
    ctx.stroke();
  }
}

function drawGate(ctx, game, X, Y, tile, t) {
  const gx = X(game.gateCell.x * 2 + 1.5);
  const gy = Y(game.gateCell.y * 2 + 1.5);
  const open = game.keysHeld >= 3;
  // Beacon beam so the way out is always marked.
  const beam = ctx.createLinearGradient(gx, gy - tile * 5, gx, gy);
  beam.addColorStop(0, "rgba(255,200,87,0)");
  beam.addColorStop(1, open ? "rgba(255,200,87,.5)" : "rgba(255,200,87,.22)");
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(gx - tile * 0.22, gy);
  ctx.lineTo(gx + tile * 0.22, gy);
  ctx.lineTo(gx + tile * 0.85, gy - tile * 5);
  ctx.lineTo(gx - tile * 0.85, gy - tile * 5);
  ctx.closePath();
  ctx.fill();
  // Stone arch with a glowing door.
  ctx.fillStyle = "#0d3552";
  ctx.beginPath();
  ctx.roundRect(gx - tile * 0.85, gy - tile * 1.05, tile * 1.7, tile * 1.9, tile * 0.5);
  ctx.fill();
  ctx.strokeStyle = "#ffc857";
  ctx.lineWidth = 3.5;
  ctx.stroke();
  const door = ctx.createRadialGradient(gx, gy, 2, gx, gy, tile * 0.95);
  door.addColorStop(0, open ? "#fff3c4" : "#7a5a20");
  door.addColorStop(0.6, open ? "#ffc857" : "#4d3a14");
  door.addColorStop(1, open ? "#ff9a3a" : "#2c2008");
  ctx.fillStyle = door;
  ctx.beginPath();
  ctx.roundRect(gx - tile * 0.58, gy - tile * 0.8, tile * 1.16, tile * 1.62, tile * 0.42);
  ctx.fill();
  if (!open) {
    ctx.strokeStyle = "rgba(20,12,2,.85)";
    ctx.lineWidth = 4;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(gx + i * tile * 0.34, gy - tile * 0.78);
      ctx.lineTo(gx + i * tile * 0.34, gy + tile * 0.8);
      ctx.stroke();
    }
    ctx.font = `${Math.round(tile * 0.62)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText("🔒", gx, gy + tile * 0.24);
  } else {
    ctx.fillStyle = "#231303";
    ctx.font = `900 ${Math.round(tile * 0.4)}px 'Avenir Next', sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText("EXIT", gx, gy + tile * 0.14);
  }
  const pulse = 1 + Math.sin(t * 3.4) * 0.08;
  ctx.strokeStyle = "rgba(255,200,87,.75)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(gx, gy + tile * 0.92, tile * 0.95 * pulse, tile * 0.3 * pulse, 0, 0, 6.29);
  ctx.stroke();
}

function drawPickups(ctx, game, X, Y, tile, t) {
  for (const pearl of game.pearls) {
    if (pearl.taken) continue;
    const x = X(pearl.cell.x * 2 + 1.5), y = Y(pearl.cell.y * 2 + 1.5) + Math.sin(t * 2.4 + pearl.bob) * 2.5;
    const g = ctx.createRadialGradient(x - 3, y - 3, 1, x, y, tile * 0.3);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.55, "#ffd9ec");
    g.addColorStop(1, "#c98bb0");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, tile * 0.21, 0, 6.29);
    ctx.fill();
  }
  for (const bubble of game.bubbles) {
    if (bubble.taken) continue;
    const x = X(bubble.cell.x * 2 + 1.5), y = Y(bubble.cell.y * 2 + 1.5);
    for (let i = 0; i < 4; i++) {
      const rise = ((t * 0.55 + bubble.bob + i * 0.27) % 1);
      ctx.strokeStyle = `rgba(160,230,255,${0.9 - rise * 0.6})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x + Math.sin(t * 3 + i * 2) * 5, y + tile * 0.5 - rise * tile * 1.15, 3.5 + rise * 5, 0, 6.29);
      ctx.stroke();
    }
    ctx.font = "900 11px 'Avenir Next', sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#8be9ff";
    ctx.fillText("AIR", x, y + tile * 0.95);
  }
  for (const key of game.keys) {
    if (key.taken) continue;
    const x = X(key.cell.x * 2 + 1.5);
    const y = Y(key.cell.y * 2 + 1.5) + Math.sin(t * 2.8 + key.bob) * 4;
    const halo = ctx.createRadialGradient(x, y, 2, x, y, tile * 0.95);
    halo.addColorStop(0, "rgba(255,226,122,.55)");
    halo.addColorStop(1, "rgba(255,226,122,0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(x, y, tile * 0.95, 0, 6.29);
    ctx.fill();
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(t * 2 + key.bob) * 0.35 - 0.5);
    ctx.strokeStyle = "#ffe27a";
    ctx.fillStyle = "#ffe27a";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(-tile * 0.28, 0, tile * 0.24, 0, 6.29);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-tile * 0.06, 0);
    ctx.lineTo(tile * 0.52, 0);
    ctx.stroke();
    ctx.fillRect(tile * 0.3, 0, 5, tile * 0.26);
    ctx.fillRect(tile * 0.48, 0, 5, tile * 0.34);
    ctx.restore();
  }
}

function drawEel(ctx, eel, X, Y, tile, t) {
  const headX = X(eel.x), headY = Y(eel.y);
  const heading = eel.heading || 0;
  // Segmented body trailing behind the head with a swimming wave.
  for (let i = 9; i >= 0; i--) {
    const back = i * tile * 0.17;
    const wave = Math.sin(eel.phase - i * 0.85) * tile * 0.13 * (i / 9);
    const x = headX - Math.cos(heading) * back - Math.sin(heading) * wave;
    const y = headY - Math.sin(heading) * back + Math.cos(heading) * wave;
    const r = tile * (0.3 - i * 0.021);
    ctx.fillStyle = i % 2 ? "#173f35" : "#1d5245";
    ctx.beginPath();
    ctx.arc(x, y, Math.max(2.5, r), 0, 6.29);
    ctx.fill();
    if (i % 3 === 0) {
      ctx.fillStyle = "rgba(255,122,89,.85)";
      ctx.beginPath();
      ctx.arc(x, y - r * 0.55, Math.max(1.6, r * 0.34), 0, 6.29);
      ctx.fill();
    }
  }
  // Head: jaw, teeth, angry eye.
  ctx.save();
  ctx.translate(headX, headY);
  ctx.rotate(heading);
  ctx.fillStyle = "#226354";
  ctx.beginPath();
  ctx.ellipse(0, 0, tile * 0.4, tile * 0.3, 0, 0, 6.29);
  ctx.fill();
  ctx.fillStyle = "#0c2b24";
  ctx.beginPath();
  ctx.moveTo(tile * 0.12, -tile * 0.1);
  ctx.lineTo(tile * 0.46, 0);
  ctx.lineTo(tile * 0.12, tile * 0.14);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    const tx = tile * (0.18 + i * 0.1);
    ctx.moveTo(tx, -tile * 0.07 + i * 2);
    ctx.lineTo(tx + 3, -tile * 0.07 + i * 2);
    ctx.lineTo(tx + 1.5, tile * 0.02 + i * 2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = "#ffd23a";
  ctx.beginPath();
  ctx.arc(tile * 0.08, -tile * 0.15, 4.2, 0, 6.29);
  ctx.fill();
  ctx.fillStyle = "#101010";
  ctx.beginPath();
  ctx.arc(tile * 0.1, -tile * 0.15, 2, 0, 6.29);
  ctx.fill();
  ctx.restore();
}

function drawDiver(ctx, game, X, Y, tile, t) {
  const p = game.player;
  if (p.invuln > 0 && Math.sin(t * 26) > 0.25) ctx.globalAlpha = 0.45;
  const x = X(p.x), y = Y(p.y) + Math.sin(p.swim * 0.7) * 2;
  const kick = Math.sin(p.swim) * tile * 0.22;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(p.face * 1.32, 1.32);
  // Flippers and legs.
  ctx.fillStyle = "#ffb03a";
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(-tile * 0.34, side * tile * 0.13);
    ctx.rotate(side * 0.25 + (side > 0 ? kick : -kick) / tile);
    ctx.beginPath();
    ctx.ellipse(-tile * 0.22, 0, tile * 0.3, tile * 0.11, 0, 0, 6.29);
    ctx.fill();
    ctx.restore();
  }
  // Suit body.
  const suit = ctx.createLinearGradient(0, -tile * 0.4, 0, tile * 0.4);
  suit.addColorStop(0, "#ff8a5c");
  suit.addColorStop(1, "#e85d3d");
  ctx.fillStyle = suit;
  ctx.beginPath();
  ctx.ellipse(-tile * 0.02, 0, tile * 0.46, tile * 0.34, 0, 0, 6.29);
  ctx.fill();
  // Air tank.
  ctx.fillStyle = "#cfd8dc";
  ctx.beginPath();
  ctx.roundRect(-tile * 0.42, -tile * 0.42, tile * 0.55, tile * 0.24, 7);
  ctx.fill();
  ctx.fillStyle = "#37e0d4";
  ctx.fillRect(-tile * 0.42, -tile * 0.36, tile * 0.55 * Math.max(0, game.air / 100), tile * 0.1);
  // Arm reaching forward with the chart stylus.
  ctx.strokeStyle = "#e85d3d";
  ctx.lineWidth = tile * 0.17;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(tile * 0.18, tile * 0.16);
  ctx.quadraticCurveTo(tile * 0.48, tile * 0.3, tile * 0.66, tile * 0.12 + Math.sin(p.swim * 0.8) * 3);
  ctx.stroke();
  // Brass diving helmet with a lit porthole.
  const helm = ctx.createRadialGradient(tile * 0.34, -tile * 0.16, 2, tile * 0.42, 0, tile * 0.42);
  helm.addColorStop(0, "#ffe9a8");
  helm.addColorStop(0.6, "#e8a93d");
  helm.addColorStop(1, "#9a6a1c");
  ctx.fillStyle = helm;
  ctx.beginPath();
  ctx.arc(tile * 0.42, -tile * 0.02, tile * 0.36, 0, 6.29);
  ctx.fill();
  ctx.fillStyle = "#123c57";
  ctx.beginPath();
  ctx.arc(tile * 0.52, -tile * 0.02, tile * 0.21, 0, 6.29);
  ctx.fill();
  ctx.fillStyle = "#bfeaff";
  ctx.beginPath();
  ctx.arc(tile * 0.58, -tile * 0.1, tile * 0.07, 0, 6.29);
  ctx.fill();
  ctx.fillStyle = "#7a5212";
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.4;
    ctx.beginPath();
    ctx.arc(tile * 0.42 + Math.cos(a) * tile * 0.31, -tile * 0.02 + Math.sin(a) * tile * 0.31, 2.4, 0, 6.29);
    ctx.fill();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
  // Chart ring under the diver.
  ctx.strokeStyle = "rgba(255,255,255,.65)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(x, Y(p.y) + tile * 0.48, tile * 0.52, tile * 0.18, 0, 0, 6.29);
  ctx.stroke();
}

// Fog-of-war chart: only explored cells are inked; the gate beacon always
// shows, keys and eels appear once charted. The map visibly fills as you go.
export function drawMinimap(ctx, canvas, game, t) {
  const { cols, rows } = game.maze;
  const cell = Math.min(canvas.width / cols, canvas.height / rows);
  const ox = (canvas.width - cell * cols) / 2;
  const oy = (canvas.height - cell * rows) / 2;
  ctx.fillStyle = "#05182c";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // Parchment grid of the unknown.
  ctx.strokeStyle = "rgba(120,180,220,.09)";
  ctx.lineWidth = 1;
  for (let x = 0; x <= cols; x++) {
    ctx.beginPath(); ctx.moveTo(ox + x * cell, oy); ctx.lineTo(ox + x * cell, oy + rows * cell); ctx.stroke();
  }
  for (let y = 0; y <= rows; y++) {
    ctx.beginPath(); ctx.moveTo(ox, oy + y * cell); ctx.lineTo(ox + cols * cell, oy + y * cell); ctx.stroke();
  }
  for (const k of game.explored) {
    const cx = k % cols, cy = Math.floor(k / cols);
    const cellObj = game.maze.at(cx, cy);
    ctx.fillStyle = game.low.has(k)
      ? (game.flooded ? "#1d6fd1" : "#155a80")
      : "#1d6a8c";
    ctx.fillRect(ox + cx * cell + 0.5, oy + cy * cell + 0.5, cell - 1, cell - 1);
    ctx.strokeStyle = "rgba(230,248,255,.75)";
    ctx.lineWidth = Math.max(1.4, cell * 0.11);
    const px = ox + cx * cell, py = oy + cy * cell;
    const edges = [
      [px, py, px + cell, py], [px + cell, py, px + cell, py + cell],
      [px, py + cell, px + cell, py + cell], [px, py, px, py + cell],
    ];
    cellObj.walls.forEach((wall, i) => {
      if (!wall) return;
      ctx.beginPath();
      ctx.moveTo(edges[i][0], edges[i][1]);
      ctx.lineTo(edges[i][2], edges[i][3]);
      ctx.stroke();
    });
  }
  const dot = (cx, cy, colour, r, ring = false) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(ox + (cx + 0.5) * cell, oy + (cy + 0.5) * cell, r, 0, 6.29);
    ctx.fill();
    if (ring) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ox + (cx + 0.5) * cell, oy + (cy + 0.5) * cell, r + 3 + Math.sin(t * 4) * 1.6, 0, 6.29);
      ctx.stroke();
    }
  };
  for (const key of game.keys) {
    if (!key.taken && game.explored.has(key.cell.y * cols + key.cell.x)) {
      dot(key.cell.x, key.cell.y, "#ffe27a", Math.max(3, cell * 0.24), true);
    }
  }
  for (const eel of game.eels) {
    const ec = { x: Math.floor((eel.x - 1) / 2), y: Math.floor((eel.y - 1) / 2) };
    if (game.explored.has(ec.y * cols + ec.x)) dot(ec.x, ec.y, "#ff7a59", Math.max(3, cell * 0.22));
  }
  dot(game.gateCell.x, game.gateCell.y, "#ffc857", Math.max(4, cell * 0.3), true);
  const pcx = (game.player.x - 1) / 2 - 0.25;
  const pcy = (game.player.y - 1) / 2 - 0.25;
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#0b2138";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(ox + (pcx + 0.5) * cell, oy + (pcy + 0.5) * cell, Math.max(4, cell * 0.3), 0, 6.29);
  ctx.fill();
  ctx.stroke();
}
