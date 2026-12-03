// NEON CIRCUIT — boot and the one loop: input is read every frame, the race
// advances in fixed 1/60 s steps, and the renderer paints what is there. The
// game moves between four screens: menu, countdown, race and finished.
//
// ?seed=N fixes the race. ?shot=start|play|finish|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { CARS, GAME, PALETTE, TRACK } from './config.js';
import { lerp, mulberry32 } from './random.js';
import { buildTrack, cornerSpots, gridPose } from './track.js';
import { makeCar, stepCar } from './physics.js';
import { rivalInput } from './rivals.js';
import { initRaceProgress, positionOf, updateProgress } from './laps.js';
import { makeFx, stepFx } from './particles.js';
import { createRenderer } from './render.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : GAME.seed;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);

function buildPylons(track, rng) {
  const pylons = [];
  const colors = [PALETTE.edgeOuter, PALETTE.edgeInner];
  for (let i = 0; i < track.count; i += 90) {
    const p = track.samples[i];
    const side = (i / 90) % 2 === 0 ? 1 : -1;
    const off = (TRACK.roadHalf + 42) * side;
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    pylons.push({
      x: p.x + nx * off,
      y: p.y + ny * off,
      color: colors[(i / 90) % 2],
    });
  }
  return pylons;
}

function createRace(raceSeed) {
  const track = buildTrack();
  const rng = mulberry32(raceSeed);
  // Grid slots: the player starts 5th (third row, left) so the race is a
  // fight through the field, not a procession from pole.
  const slots = [4, 0, 1, 2, 3, 5];
  const cars = CARS.map((def, i) => {
    const car = makeCar(def, slots[i]);
    const pose = gridPose(track, slots[i]);
    car.x = pose.x;
    car.y = pose.y;
    car.angle = pose.angle;
    car.index = pose.index;
    car.prevIndex = pose.index;
    const dist = (pose.index > track.count / 2 ? pose.index - track.count : pose.index) * track.segLen;
    initRaceProgress(car, dist);
    car.aiOffset = [-26, 26, -14, 14, -30, 30][i] || 0;
    car.aiWobble = rng() * Math.PI * 2;
    car.slipSign = 1;
    return car;
  });
  return {
    track,
    cars,
    player: cars[0],
    fx: makeFx(),
    rng,
    time: 0,
    raceTime: 0,
    mode: 'menu',
    countdownT: 3,
    camera: { x: 0, y: 0, zoom: 1 },
    cornerSpots: cornerSpots(track),
    pylons: buildPylons(track, rng),
    banner: null,
    bannerT: 0,
    showControls: false,
    frozen: false,
  };
}

function cameraTarget(state) {
  const track = state.track;
  if (state.mode === 'menu' || state.cameraMode === 'overview') {
    const b = track.bounds;
    const zoom = Math.min(GAME.canvasW / b.w, GAME.canvasH / b.h) * 0.88;
    return { x: b.minX + b.w / 2, y: b.minY + b.h / 2, zoom };
  }
  const p = state.player;
  const look = Math.min(120, p.speed * 0.22);
  const zoom = p.speed > 520 ? 1.15 : 1.28;
  return {
    x: p.x + Math.cos(p.angle) * look,
    y: p.y + Math.sin(p.angle) * look,
    zoom,
  };
}

function updateCamera(state, dt, snap) {
  const target = cameraTarget(state);
  const k = snap ? 1 : Math.min(1, dt * 5);
  state.camera.x = lerp(state.camera.x, target.x, k);
  state.camera.y = lerp(state.camera.y, target.y, k);
  state.camera.zoom = lerp(state.camera.zoom, target.zoom, k);
}

function stepRace(state, input, dt) {
  state.time += dt;
  if (state.mode === 'countdown') {
    state.countdownT -= dt;
    if (state.countdownT <= 0) {
      state.mode = 'race';
      state.raceTime = 0;
      state.showControls = true;
      // lapMark stays 0 from init: the first line crossing reads floor 0, not
      // a lap, so the first timed lap is the real one.
      for (const car of state.cars) car.lapStart = 0;
    }
    return;
  }
  if (state.mode !== 'race') return;
  state.raceTime += dt;
  if (state.raceTime > 9) state.showControls = false;
  const { track } = state;
  for (const car of state.cars) {
    const carInput = car === state.player
      ? { steer: input.steer(), throttle: input.throttle(), brake: input.brake() }
      : rivalInput(car, state, track, dt);
    if (carInput.steer !== 0) car.slipSign = Math.sign(carInput.steer);
    stepCar(car, carInput, dt, track, state.fx);
  }
  for (let i = 0; i < state.cars.length; i += 1) {
    for (let j = i + 1; j < state.cars.length; j += 1) {
      const a = state.cars[i];
      const b = state.cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0 && d < 30) {
        const push = (30 - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
  for (const car of state.cars) updateProgress(car, track, state.raceTime);
  stepFx(state.fx, dt);
  const player = state.player;
  if (player.finished && !state.banner) {
    state.banner = player.finished && positionOf(state.cars, player) === 1 ? 'YOU WIN!' : 'FINISH!';
    state.bannerT = 1.6;
  }
  if (state.bannerT > 0) {
    state.bannerT -= dt;
    if (state.bannerT <= 0) {
      state.banner = null;
      state.mode = 'finished';
    }
  }
}

function runShot(name) {
  const staged = stageShot(name, seed);
  const race = staged.race;
  const state = {
    track: race.track,
    cars: race.cars,
    player: race.player,
    fx: race.fx,
    rng: race.rng,
    time: race.time,
    raceTime: race.raceTime,
    mode: staged.mode,
    countdownT: staged.countdownT ?? 3,
    camera: { x: 0, y: 0, zoom: 1 },
    cornerSpots: cornerSpots(race.track),
    pylons: buildPylons(race.track, race.rng),
    banner: staged.banner,
    bannerT: 0,
    showControls: false,
    frozen: true,
  };
  state.cameraMode = staged.camera;
  updateCamera(state, 1, true);
  let painted = 0;
  function paint() {
    renderer.draw(state);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let state = createRace(seed);
  state.cameraMode = 'overview';
  updateCamera(state, 1, true);
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    state = createRace(seed + Math.floor(Math.random() * 100000));
    state.mode = 'countdown';
    state.countdownT = 3;
    state.cameraMode = 'follow';
    updateCamera(state, 1, true);
    announce('Race starting. Three laps.');
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM) {
      if (state.mode === 'menu' || state.mode === 'finished') startRace();
    }
    if (actions & ACTION_RESTART) {
      if (state.mode === 'race' || state.mode === 'finished' || state.mode === 'countdown') startRace();
    }
    if (actions & ACTION_PAUSE) {
      if (state.mode === 'race') {
        state.mode = 'paused';
        announce('Paused.');
      } else if (state.mode === 'paused') {
        state.mode = 'race';
        announce('Racing.');
      }
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    let guard = 0;
    while (accumulator >= GAME.dt && guard < 8) {
      stepRace(state, input, GAME.dt);
      accumulator -= GAME.dt;
      guard += 1;
    }
    if (guard >= 8) accumulator = 0;
    updateCamera(state, GAME.dt, false);
    renderer.draw(state);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.mode === 'race') {
      state.mode = 'paused';
      announce('Paused.');
    }
  });

  announce('Neon Circuit. Press Enter or click to race.');
  requestAnimationFrame(frame);
}

async function boot() {
  try {
    await Promise.race([
      Promise.all([
        document.fonts.load('72px "Bungee"'),
        document.fonts.load('600 16px "Chakra Petch"'),
        document.fonts.load('700 16px "Chakra Petch"'),
      ]),
      new Promise((resolve) => setTimeout(resolve, 1500)),
    ]);
  } catch {
    // A missing font never blocks the game: the canvas falls back to sans-serif.
  }
  if (shot) runShot(shot);
  else runGame();
}

boot();
