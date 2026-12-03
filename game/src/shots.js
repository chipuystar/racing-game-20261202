// NEON CIRCUIT — the screenshot scenes behind ?shot=start|play|finish|end.
// Each one plays the real rules forward from a fresh grid for a fixed number
// of steps, every car driven by the same rival AI (the player car too, in
// shots), so a frame is what a short race really looks like and the same seed
// always gives the same frame. The play scene searches for the first moment
// the player is flat out through a bend on lap 2; the finish scene stops the
// instant the player crosses the line on lap 3; the end scene lets the race
// settle and shows the summary at dusk.
import { GAME } from './config.js';
import { mulberry32 } from './random.js';
import { buildTrack, gridPose } from './track.js';
import { makeCar, stepCar } from './physics.js';
import { autopilotInput, rivalInput } from './rivals.js';
import { initRaceProgress, updateProgress } from './laps.js';
import { makeFx, stepFx } from './particles.js';
import { CARS } from './config.js';

// Grid slots: the player starts 5th (third row, left) so the race is a fight
// through the field, not a procession from pole.
const GRID_SLOTS = [4, 0, 1, 2, 3, 5];

function freshRace(seed) {
  const track = buildTrack();
  const rng = mulberry32(seed);
  const cars = CARS.map((def, i) => {
    const car = makeCar(def, GRID_SLOTS[i]);
    const pose = gridPose(track, GRID_SLOTS[i]);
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
  const race = {
    track,
    cars,
    player: cars[0],
    fx: makeFx(),
    rng,
    time: 0,
    raceTime: 0,
  };
  return race;
}

function stepRace(race, dt) {
  const { track } = race;
  race.time += dt;
  race.raceTime += dt;
  for (const car of race.cars) {
    const input = car === race.player
      ? autopilotInput(car, race, track, dt)
      : rivalInput(car, race, track, dt);
    stepCar(car, input, dt, track, race.fx);
  }
  for (let i = 0; i < race.cars.length; i += 1) {
    for (let j = i + 1; j < race.cars.length; j += 1) {
      // Collisions live in physics; resolve pairs here, in a fixed order.
      const a = race.cars[i];
      const b = race.cars[j];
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
  for (const car of race.cars) updateProgress(car, track, race.raceTime);
  stepFx(race.fx, dt);
}

function withGrid(race) {
  // A race that has not started yet: cars on the grid, clock at zero.
  race.raceTime = 0;
  race.time = 0;
  return race;
}

// Find the first step where the player is flat out through a bend on lap 2,
// drifting or door-to-door with a rival; fall back to the first fast bend if
// neither shows.
function findPlayMoment(seed) {
  const dt = GAME.dt;
  const maxSteps = Math.round(95 / dt);
  let fallbackStep = -1;
  let race = freshRace(seed);
  for (let step = 0; step < maxSteps; step += 1) {
    stepRace(race, dt);
    const p = race.player;
    const curv = race.track.samples[p.index].curv;
    // The AI brakes early for corners, so "at speed" through a bend means
    // ~340 here, not flat-out straight speed. Well into lap 2 and in a real
    // bend — not the straight just past the line.
    if (p.lap === 2 && p.speed > 340 && curv > 0.001) {
      if (fallbackStep < 0) fallbackStep = step;
      if (p.dist > race.track.length * 1.15 && curv > 0.0018) {
        const close = race.cars.some((c) => c !== p && Math.hypot(c.x - p.x, c.y - p.y) < 85);
        if (p.drift > 0.3 || close) return race;
      }
    }
  }
  // No drifting moment: replay from scratch and stop at the fallback step.
  race = freshRace(seed);
  const stop = fallbackStep < 0 ? maxSteps : fallbackStep;
  for (let step = 0; step <= stop; step += 1) stepRace(race, dt);
  return race;
}

function findFinishMoment(seed) {
  const race = freshRace(seed);
  const dt = GAME.dt;
  const maxSteps = Math.round(240 / dt);
  for (let step = 0; step < maxSteps; step += 1) {
    stepRace(race, dt);
    if (race.player.finished) return race;
  }
  return race;
}

export function stageShot(name, seed) {
  const s = Number.isInteger(seed) ? seed : GAME.seed;
  if (name === 'play') {
    const race = findPlayMoment(s);
    return { race, mode: 'race', camera: 'follow', banner: null, frozen: true };
  }
  if (name === 'finish') {
    const race = findFinishMoment(s);
    return { race, mode: 'race', camera: 'follow', banner: 'FINISH!', frozen: true };
  }
  if (name === 'end') {
    const race = findFinishMoment(s);
    // Let the field settle for a second past the line, then show the summary.
    for (let i = 0; i < 60; i += 1) stepRace(race, GAME.dt);
    return { race, mode: 'finished', camera: 'follow', banner: null, frozen: true };
  }
  // start (and anything else): the grid, lights on 3, whole track in view.
  const race = withGrid(freshRace(s));
  return { race, mode: 'countdown', camera: 'overview', banner: null, frozen: true, countdownT: 2.2 };
}
