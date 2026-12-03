// NEON CIRCUIT — drawing only: the race state in, pixels out. The world is
// drawn through the camera transform; the HUD, minimap, countdown and panels
// are drawn in screen space on top. No logic lives here beyond what a frame
// needs to look like.
import { GAME, PALETTE, TRACK } from './config.js';
import { clamp, fmtTime, ordinal } from './random.js';
import { gapToAhead, positionOf, raceOrder } from './laps.js';

const FONT_DISPLAY = '"Bungee", sans-serif';
const FONT_HUD = '"Chakra Petch", sans-serif';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.panel;
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  rr(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
}

function text(ctx, value, x, y, size, color, align, font) {
  ctx.font = `${size}px ${font || FONT_HUD}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(value, x, y);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = GAME.canvasW;
  canvas.height = GAME.canvasH;
  let trackPath = null;
  let trackRef = null;
  let miniPath = null;

  function getTrackPath(track) {
    if (trackRef !== track) {
      trackRef = track;
      trackPath = new Path2D();
      const s = track.samples;
      trackPath.moveTo(s[0].x, s[0].y);
      for (let i = 1; i < s.length; i += 1) trackPath.lineTo(s[i].x, s[i].y);
      trackPath.closePath();
    }
    return trackPath;
  }

  function drawBackdrop(state) {
    const g = ctx.createRadialGradient(640, 360, 80, 640, 360, 820);
    g.addColorStop(0, PALETTE.bgGlow);
    g.addColorStop(1, PALETTE.bg);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, GAME.canvasW, GAME.canvasH);
    // Faint dot grid so the empty runoff reads as a place, not a void.
    ctx.fillStyle = 'rgba(143, 163, 200, 0.10)';
    const step = 64;
    const ox = -((state.camera.x * state.camera.zoom) % step);
    const oy = -((state.camera.y * state.camera.zoom) % step);
    for (let x = ox; x < GAME.canvasW; x += step) {
      for (let y = oy; y < GAME.canvasH; y += step) {
        ctx.fillRect(x, y, 2, 2);
      }
    }
  }

  function drawTrack(state) {
    const track = state.track;
    const path = getTrackPath(track);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // Neon rim under the asphalt: a slightly wider stroke in two colours.
    ctx.save();
    ctx.shadowColor = PALETTE.edgeOuter;
    ctx.shadowBlur = 18;
    ctx.strokeStyle = PALETTE.edgeOuter;
    ctx.lineWidth = TRACK.roadHalf * 2 + 8;
    ctx.globalAlpha = 0.55;
    ctx.stroke(path);
    ctx.restore();
    ctx.strokeStyle = PALETTE.edgeInner;
    ctx.lineWidth = TRACK.roadHalf * 2 + 3;
    ctx.globalAlpha = 0.35;
    ctx.stroke(path);
    ctx.globalAlpha = 1;
    // Asphalt.
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = TRACK.roadHalf * 2;
    ctx.stroke(path);
    // Centre dashes.
    ctx.save();
    ctx.setLineDash([26, 36]);
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.5;
    ctx.stroke(path);
    ctx.restore();
    // Start/finish chequer band at sample 0.
    drawFinishLine(state);
    // Corner chevrons: three arrows per hard bend, pointing the way round.
    ctx.save();
    ctx.fillStyle = PALETTE.edgeOuter;
    for (const idx of state.cornerSpots) {
      const p = track.samples[idx];
      const pulse = 0.55 + 0.25 * Math.sin(state.time * 3 + idx);
      ctx.globalAlpha = pulse;
      for (let k = -1; k <= 1; k += 1) {
        const along = k * 26;
        const cx = p.x + Math.cos(p.angle) * along;
        const cy = p.y + Math.sin(p.angle) * along;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(p.angle);
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(-6, -9);
        ctx.lineTo(-2, 0);
        ctx.lineTo(-6, 9);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
    // Light pylons: glowing posts around the outside of the circuit.
    for (const pylon of state.pylons) {
      ctx.save();
      ctx.shadowColor = pylon.color;
      ctx.shadowBlur = 14;
      ctx.fillStyle = pylon.color;
      ctx.beginPath();
      ctx.arc(pylon.x, pylon.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawFinishLine(state) {
    const track = state.track;
    const p = track.samples[0];
    const cols = 8;
    const rows = 2;
    const cell = (TRACK.roadHalf * 2) / cols;
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    const fx = Math.cos(p.angle);
    const fy = Math.sin(p.angle);
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const cx = p.x + fx * (r - 0.5) * cell + nx * (-TRACK.roadHalf + (c + 0.5) * cell);
        const cy = p.y + fy * (r - 0.5) * cell + ny * (-TRACK.roadHalf + (c + 0.5) * cell);
        ctx.fillStyle = (r + c) % 2 === 0 ? '#f8fafc' : '#0f172a';
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(p.angle);
        ctx.fillRect(-cell / 2, -cell / 2, cell, cell);
        ctx.restore();
      }
    }
  }

  function drawSkidsAndFx(state) {
    ctx.save();
    ctx.lineCap = 'round';
    for (const s of state.fx.skids) {
      ctx.strokeStyle = `rgba(5, 8, 18, ${0.55 * s.life})`;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(s.x - Math.cos(s.angle) * 9, s.y - Math.sin(s.angle) * 9);
      ctx.lineTo(s.x + Math.cos(s.angle) * 9, s.y + Math.sin(s.angle) * 9);
      ctx.stroke();
    }
    for (const s of state.fx.smoke) {
      ctx.fillStyle = `rgba(203, 213, 225, ${0.16 * (s.life / s.max)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const s of state.fx.sparks) {
      ctx.strokeStyle = `rgba(253, 224, 71, ${s.life / s.max})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x + Math.cos(s.angle) * 16, s.y + Math.sin(s.angle) * 16);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCar(car, isPlayer, time) {
    const b = car.def.body;
    ctx.save();
    ctx.translate(car.x, car.y);
    // Neon underglow.
    ctx.save();
    ctx.shadowColor = car.def.color;
    ctx.shadowBlur = 16;
    ctx.fillStyle = car.def.color;
    ctx.globalAlpha = 0.4;
    ctx.beginPath();
    ctx.ellipse(0, 0, b.len * 0.62, b.wid * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.rotate(car.angle);
    // Slip angle: the body points a little past the direction of travel.
    if (car.drift > 0.3) ctx.rotate(car.drift * 0.12 * (car.slipSign || 1));
    // Body silhouette, by nose shape: wedge, round or flat.
    ctx.beginPath();
    const L = b.len / 2;
    const W = b.wid / 2;
    if (b.nose === 'wedge') {
      ctx.moveTo(L, 0);
      ctx.lineTo(L * 0.35, -W);
      ctx.lineTo(-L * 0.8, -W * 0.92);
      ctx.lineTo(-L, -W * 0.7);
      ctx.lineTo(-L, W * 0.7);
      ctx.lineTo(-L * 0.8, W * 0.92);
      ctx.lineTo(L * 0.35, W);
    } else if (b.nose === 'round') {
      ctx.moveTo(L * 0.7, 0);
      ctx.quadraticCurveTo(L, -W * 0.8, L * 0.3, -W);
      ctx.lineTo(-L * 0.8, -W * 0.92);
      ctx.lineTo(-L, -W * 0.6);
      ctx.lineTo(-L, W * 0.6);
      ctx.lineTo(-L * 0.8, W * 0.92);
      ctx.lineTo(L * 0.3, W);
      ctx.quadraticCurveTo(L, W * 0.8, L * 0.7, 0);
    } else {
      ctx.moveTo(L, -W * 0.85);
      ctx.lineTo(L, W * 0.85);
      ctx.lineTo(-L, W * 0.9);
      ctx.lineTo(-L, -W * 0.9);
    }
    ctx.closePath();
    ctx.fillStyle = car.def.color;
    ctx.fill();
    ctx.strokeStyle = 'rgba(7, 10, 20, 0.9)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Centre stripe and cockpit.
    ctx.fillStyle = car.def.accent;
    ctx.globalAlpha = 0.9;
    ctx.fillRect(-L * 0.25, -2.5, L * 0.75, 5);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#0b1030';
    ctx.beginPath();
    ctx.ellipse(-L * 0.05, 0, L * 0.32, W * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();
    // Spoiler, by size.
    if (b.spoiler !== 'none') {
      const sw = b.spoiler === 'huge' ? 7 : b.spoiler === 'big' ? 5 : 3.5;
      ctx.fillStyle = '#0b1030';
      ctx.fillRect(-L - 2, -W - 2, sw, W * 2 + 4);
      ctx.fillStyle = car.def.accent;
      ctx.fillRect(-L - 2, -W - 2, 2, W * 2 + 4);
    }
    // No headlight beam: the underglow already carries the neon, and a flat
    // beam reads as a grey slab over the dark asphalt.
    ctx.restore();
    // Driver label above the car, with a dark outline so it reads over the
    // checkered line, the neon edge and the headlight beams alike.
    ctx.font = `700 12px ${FONT_HUD}`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(7, 10, 20, 0.9)';
    ctx.strokeText(car.def.name, car.x, car.y - b.wid - 10);
    ctx.fillStyle = isPlayer ? '#ffffff' : 'rgba(232, 246, 255, 0.85)';
    ctx.fillText(car.def.name, car.x, car.y - b.wid - 10);
  }

  function drawWorld(state) {
    const cam = state.camera;
    ctx.save();
    ctx.setTransform(cam.zoom, 0, 0, cam.zoom, GAME.canvasW / 2 - cam.x * cam.zoom, GAME.canvasH / 2 - cam.y * cam.zoom);
    drawTrack(state);
    drawSkidsAndFx(state);
    // Grid boxes under the cars on the start line.
    if (state.mode === 'menu' || state.mode === 'countdown') {
      ctx.save();
      ctx.strokeStyle = 'rgba(232, 246, 255, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 6]);
      for (const car of state.cars) {
        ctx.save();
        ctx.translate(car.x, car.y);
        ctx.rotate(car.angle);
        ctx.strokeRect(-26, -15, 52, 30);
        ctx.restore();
      }
      ctx.restore();
    }
    for (const car of state.cars) {
      if (car !== state.player) drawCar(car, false, state.time);
    }
    drawCar(state.player, true, state.time);
    ctx.restore();
  }

  function drawSpeedLines(state) {
    const kmh = Math.round(Math.abs(state.player.speed) * 0.42);
    if (kmh < 190 || state.mode !== 'race') return;
    const alpha = clamp((kmh - 190) / 90, 0, 0.5);
    ctx.save();
    ctx.strokeStyle = `rgba(165, 243, 252, ${alpha})`;
    ctx.lineWidth = 2;
    const n = 9;
    for (let i = 0; i < n; i += 1) {
      const y = ((i * 97 + Math.floor(state.time * 900)) % 720);
      const len = 40 + ((i * 53) % 70);
      const left = i % 2 === 0;
      const x = left ? 8 : GAME.canvasW - 8 - len;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + len, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawHud(state) {
    const player = state.player;
    const pos = positionOf(state.cars, player);
    const kmh = Math.round(Math.abs(player.speed) * 0.42);
    // Top-left: lap and times.
    panel(ctx, 18, 16, 250, 108);
    text(ctx, `LAP ${player.lap}/${GAME.laps}`, 34, 56, 30, PALETTE.text, 'left', FONT_DISPLAY);
    text(ctx, `TIME  ${fmtTime(state.raceTime)}`, 34, 84, 16, PALETTE.dim, 'left');
    text(ctx, `BEST  ${fmtTime(player.bestLap)}`, 34, 106, 16, PALETTE.dim, 'left');
    // Top-centre: position.
    const posColor = pos === 1 ? PALETTE.gold : pos <= 3 ? '#7dd3fc' : PALETTE.text;
    ctx.save();
    ctx.shadowColor = posColor;
    ctx.shadowBlur = 14;
    text(ctx, `P${pos}`, 640, 66, 44, posColor, 'center', FONT_DISPLAY);
    ctx.restore();
    text(ctx, `OF ${state.cars.length}`, 640, 88, 14, PALETTE.dim, 'center');
    // Top-right: speed.
    panel(ctx, 1012, 16, 250, 108);
    text(ctx, String(kmh), 1238, 82, 52, PALETTE.text, 'right', FONT_DISPLAY);
    text(ctx, 'KM/H', 1238, 106, 14, PALETTE.dim, 'right');
    text(ctx, 'SPEED', 1028, 44, 13, PALETTE.dim, 'left');
    // Off-track warning.
    if (player.offTrack && state.mode === 'race') {
      text(ctx, 'OFF TRACK', 640, 150, 22, PALETTE.red, 'center', FONT_DISPLAY);
    }
    drawMinimap(state);
    if (state.showControls && state.mode === 'race') {
      ctx.font = `600 14px ${FONT_HUD}`;
      ctx.fillStyle = 'rgba(143, 163, 200, 0.85)';
      ctx.textAlign = 'left';
      ctx.fillText('ARROWS / WASD — drive      SPACE — brake      R — restart', 20, 700);
    }
  }

  function drawMinimap(state) {
    const track = state.track;
    const b = track.bounds;
    const w = 190;
    const h = 118;
    const x0 = GAME.canvasW - w - 18;
    const y0 = GAME.canvasH - h - 18;
    panel(ctx, x0, y0, w, h);
    const s = Math.min((w - 24) / b.w, (h - 24) / b.h);
    const ox = x0 + (w - b.w * s) / 2;
    const oy = y0 + (h - b.h * s) / 2;
    if (!miniPath || trackRef !== track) {
      miniPath = new Path2D();
      miniPath.moveTo(ox + (track.samples[0].x - b.minX) * s, oy + (track.samples[0].y - b.minY) * s);
      for (let i = 1; i < track.samples.length; i += 1) {
        miniPath.lineTo(ox + (track.samples[i].x - b.minX) * s, oy + (track.samples[i].y - b.minY) * s);
      }
      miniPath.closePath();
    }
    ctx.save();
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.8)';
    ctx.lineWidth = 2;
    ctx.stroke(miniPath);
    for (const car of state.cars) {
      const cx = ox + (car.x - b.minX) * s;
      const cy = oy + (car.y - b.minY) * s;
      ctx.fillStyle = car.def.color;
      ctx.beginPath();
      ctx.arc(cx, cy, car === state.player ? 4.5 : 3, 0, Math.PI * 2);
      ctx.fill();
      if (car === state.player) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, 7, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
    text(ctx, 'NEON CIRCUIT', x0 + 12, y0 + 15, 10, PALETTE.dim, 'left');
  }

  function drawCountdown(state) {
    if (state.mode !== 'countdown') return;
    const step = Math.max(0, Math.min(2, Math.floor((3 - state.countdownT))));
    const cx = 640;
    const cy = 170;
    ctx.save();
    for (let i = 0; i < 3; i += 1) {
      const lit = i <= step;
      const color = ['#fb7185', '#facc15', '#4ade80'][i];
      ctx.beginPath();
      ctx.arc(cx - 64 + i * 64, cy, 22, 0, Math.PI * 2);
      ctx.fillStyle = lit ? color : 'rgba(143, 163, 200, 0.18)';
      ctx.shadowColor = lit ? color : 'transparent';
      ctx.shadowBlur = lit ? 12 : 0;
      ctx.fill();
      // A rim on the unlit lights so all three read against the dark track.
      ctx.shadowBlur = 0;
      ctx.strokeStyle = lit ? 'rgba(255, 255, 255, 0.35)' : 'rgba(143, 163, 200, 0.5)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
    text(ctx, ['3', '2', '1'][step], 640, 260, 44, PALETTE.text, 'center', FONT_DISPLAY);
    text(ctx, 'GET READY', 640, 296, 16, PALETTE.dim, 'center');
  }

  function drawGo(state) {
    if (state.mode !== 'race' || state.raceTime > 1.1) return;
    ctx.save();
    ctx.shadowColor = '#4ade80';
    ctx.shadowBlur = 24;
    text(ctx, 'GO!', 640, 250, 64, '#4ade80', 'center', FONT_DISPLAY);
    ctx.restore();
  }

  function drawFinishBanner(state) {
    if (!state.banner) return;
    ctx.save();
    ctx.shadowColor = PALETTE.gold;
    ctx.shadowBlur = 26;
    text(ctx, state.banner, 640, 250, 58, PALETTE.gold, 'center', FONT_DISPLAY);
    ctx.restore();
  }

  function drawMenu(state) {
    ctx.save();
    ctx.fillStyle = 'rgba(7, 10, 20, 0.45)';
    ctx.fillRect(0, 0, GAME.canvasW, GAME.canvasH);
    ctx.restore();
    ctx.save();
    ctx.shadowColor = PALETTE.edgeOuter;
    ctx.shadowBlur = 30;
    text(ctx, GAME.title, 640, 210, 72, PALETTE.text, 'center', FONT_DISPLAY);
    ctx.restore();
    text(ctx, '6 DRIVERS  •  3 LAPS  •  ONE NEON LOOP', 640, 252, 18, PALETTE.edgeOuter, 'center');
    text(ctx, 'Brake early. Drift the S. Own the carousel.', 640, 292, 17, PALETTE.dim, 'center');
    panel(ctx, 440, 330, 400, 108);
    text(ctx, 'PRESS ENTER OR CLICK TO RACE', 640, 372, 19, PALETTE.text, 'center');
    text(ctx, 'ARROWS / WASD — drive      SPACE — brake', 640, 402, 15, PALETTE.dim, 'center');
    text(ctx, 'R — restart after the race', 640, 424, 15, PALETTE.dim, 'center');
  }

  function drawPaused(state) {
    ctx.save();
    ctx.fillStyle = 'rgba(7, 10, 20, 0.6)';
    ctx.fillRect(0, 0, GAME.canvasW, GAME.canvasH);
    ctx.restore();
    text(ctx, 'PAUSED', 640, 340, 52, PALETTE.text, 'center', FONT_DISPLAY);
    text(ctx, 'Press P to resume', 640, 384, 17, PALETTE.dim, 'center');
  }

  function drawSummary(state) {
    // Dusk: the race ends as the sun goes down over the circuit.
    const g = ctx.createLinearGradient(0, 0, 0, GAME.canvasH);
    g.addColorStop(0, 'rgba(251, 113, 133, 0.16)');
    g.addColorStop(0.55, 'rgba(7, 10, 20, 0.25)');
    g.addColorStop(1, 'rgba(124, 58, 237, 0.22)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, GAME.canvasW, GAME.canvasH);
    const player = state.player;
    const pos = positionOf(state.cars, player);
    const order = raceOrder(state.cars);
    const w = 620;
    const h = 470;
    const x = (GAME.canvasW - w) / 2;
    const y = (GAME.canvasH - h) / 2;
    panel(ctx, x, y, w, h);
    text(ctx, 'RACE COMPLETE', 640, y + 52, 34, PALETTE.text, 'center', FONT_DISPLAY);
    text(ctx, `${ordinal(pos)}  OF  ${state.cars.length}`, 640, y + 96, 26, pos === 1 ? PALETTE.gold : PALETTE.edgeOuter, 'center', FONT_DISPLAY);
    text(ctx, `TOTAL  ${fmtTime(state.raceTime)}      BEST LAP  ${fmtTime(player.bestLap)}`, 640, y + 128, 16, PALETTE.dim, 'center');
    ctx.strokeStyle = 'rgba(143, 163, 200, 0.3)';
    ctx.beginPath();
    ctx.moveTo(x + 40, y + 148);
    ctx.lineTo(x + w - 40, y + 148);
    ctx.stroke();
    for (let i = 0; i < order.length; i += 1) {
      const car = order[i];
      const rowY = y + 182 + i * 34;
      const gap = i === 0 ? '—' : `+${gapToAhead(state.cars, car).toFixed(2)}s`;
      const isPlayer = car === player;
      text(ctx, `${i + 1}`, x + 48, rowY, 17, isPlayer ? PALETTE.gold : PALETTE.dim, 'left', FONT_DISPLAY);
      text(ctx, car.def.name, x + 96, rowY, 18, isPlayer ? '#ffffff' : PALETTE.text, 'left');
      text(ctx, `LAP ${car.lap}/${GAME.laps}`, x + 300, rowY, 15, PALETTE.dim, 'left');
      text(ctx, fmtTime(car.bestLap), x + 420, rowY, 15, PALETTE.dim, 'left');
      text(ctx, gap, x + w - 48, rowY, 15, PALETTE.dim, 'right');
    }
    text(ctx, 'PRESS R TO RACE AGAIN', 640, y + h - 26, 16, PALETTE.edgeOuter, 'center');
  }

  function draw(state) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    drawBackdrop(state);
    drawWorld(state);
    drawSpeedLines(state);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (state.mode === 'menu') {
      drawHud(state);
      drawMenu(state);
      return;
    }
    drawHud(state);
    drawCountdown(state);
    drawGo(state);
    drawFinishBanner(state);
    if (state.mode === 'paused') drawPaused(state);
    if (state.mode === 'finished') drawSummary(state);
  }

  return { draw };
}
