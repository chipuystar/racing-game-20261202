// NEON CIRCUIT — race progress: how far each car has travelled along the
// loop, which lap it is on, lap times, and the running order. Distance is
// continuous (sample index unwrapped), so a car crossing the line, going
// backwards or being lapped all read correctly.
import { GAME } from './config.js';

export function initRaceProgress(car, dist0) {
  car.dist = dist0;
  car.lap = 1;
  car.lapMark = 0;
  car.lapStart = 0;
  car.lapTimes = [];
  car.bestLap = Infinity;
  car.finished = false;
  car.finishTime = Infinity;
}

// Advance one car's progress from its wrapped sample index. `now` is the race
// clock; lap times are recorded the moment a lap completes.
export function updateProgress(car, track, now) {
  const n = track.count;
  let delta = car.index - car.prevIndex;
  if (delta > n / 2) delta -= n;
  if (delta < -n / 2) delta += n;
  car.prevIndex = car.index;
  // A teleport-sized jump (a reset) is not progress: ignore it.
  if (Math.abs(delta) > 40) delta = 0;
  car.dist += delta * track.segLen;

  const lapMark = Math.floor(car.dist / track.length);
  if (lapMark > car.lapMark) {
    const lapTime = now - car.lapStart;
    car.lapTimes.push(lapTime);
    if (lapTime < car.bestLap) car.bestLap = lapTime;
    car.lapStart = now;
    car.lapMark = lapMark;
  }
  car.lap = Math.min(GAME.laps, Math.max(1, lapMark + 1));
  if (!car.finished && car.dist >= GAME.laps * track.length) {
    car.finished = true;
    car.finishTime = now;
  }
  return lapMark;
}

// Running order: finished cars first (by finish time), then by distance.
export function raceOrder(cars) {
  return [...cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.dist - a.dist;
  });
}

export function positionOf(cars, car) {
  return raceOrder(cars).indexOf(car) + 1;
}

// Gap to the car ahead, in seconds, estimated from the distance between them.
export function gapToAhead(cars, car) {
  const order = raceOrder(cars);
  const i = order.indexOf(car);
  if (i <= 0) return 0;
  const ahead = order[i - 1];
  const gapDist = ahead.dist - car.dist;
  const speed = Math.max(200, ahead.speed);
  return gapDist / speed;
}
