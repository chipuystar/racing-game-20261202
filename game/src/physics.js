// NEON CIRCUIT — one car, one fixed step. Arcade top-down physics: throttle
// and brake along the heading, steering that bites less the faster you go, a
// drift state that slides the car sideways and leaves skid marks, and a soft
// barrier at the road edge that scrapes sparks instead of stopping you dead.
import { TRACK } from './config.js';
import { angleDiff, clamp } from './random.js';
import { lateralOffset, nearestIndex } from './track.js';

export function makeCar(def, slot) {
  return {
    def,
    slot,
    x: 0, y: 0, angle: 0, speed: 0,
    drift: 0,
    index: 0,
    dist: 0,
    lap: 1,
    lapMark: 0,
    lapStart: 0,
    lapTimes: [],
    bestLap: Infinity,
    finished: false,
    finishTime: Infinity,
    offTrack: false,
    scraping: false,
    aiOffset: 0,
    aiWobble: 0,
  };
}

// `input` is { steer: -1..1, throttle: 0..1, brake: 0..1 }. `fx` collects
// visual events the renderer turns into skid marks, smoke and sparks.
export function stepCar(car, input, dt, track, fx) {
  const p = car.def;
  const top = p.top;
  const speedAbs = Math.abs(car.speed);

  // Steering: full lock at parking speeds, about half at the top end, and it
  // only turns the car while the car is actually moving.
  const steerAuthority = clamp(speedAbs / 90, -1, 1);
  const steerRate = (3.6 - 1.9 * clamp(speedAbs / top, 0, 1)) * p.steer;
  car.angle += input.steer * steerRate * steerAuthority * dt * (car.speed < 0 ? -1 : 1);
  if (input.steer !== 0) car.slipSign = Math.sign(input.steer);

  // Drift: hard steering at speed builds slide; the slide itself keeps a
  // little speed through the corner instead of scrubbing it all off.
  const wantDrift = Math.abs(input.steer) > 0.6 && car.speed > 240;
  if (wantDrift) car.drift = Math.min(1, car.drift + dt * 3.0);
  else car.drift = Math.max(0, car.drift - dt * 2.0);
  const drifting = car.drift > 0.35;

  // Longitudinal: engine pull fades near the top speed, brakes bite hard,
  // reverse is capped low, drag always pulls back a little.
  if (input.throttle > 0 && car.speed < top) {
    const pull = p.accel * (1 - Math.max(0, car.speed) / (top * 1.12));
    car.speed += pull * input.throttle * dt;
  }
  if (input.brake > 0) {
    if (car.speed > 0) car.speed -= 760 * input.brake * dt;
    else car.speed -= 320 * input.brake * dt;
    if (car.speed < -140) car.speed = -140;
  }
  car.speed -= car.speed * 0.22 * dt;
  if (drifting) car.speed -= car.speed * 0.07 * dt;
  if (Math.abs(car.speed) < 4 && input.throttle === 0 && input.brake === 0) car.speed = 0;

  // Move: forward along the heading, plus a sideways slide while drifting.
  const fx0 = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  car.x += fx0 * car.speed * dt;
  car.y += fy * car.speed * dt;
  if (drifting) {
    const slide = car.drift * car.speed * 0.14 * dt * (input.steer > 0 ? 1 : -1);
    car.x += -fy * slide;
    car.y += fx0 * slide;
  }

  // Where the car is relative to the road, and what the road does about it.
  const near = nearestIndex(track, car.x, car.y, car.index);
  car.index = near.index;
  const lat = lateralOffset(track, near.index, car.x, car.y);
  const edge = TRACK.roadHalf;
  car.offTrack = Math.abs(lat) > edge;
  car.scraping = false;
  if (car.offTrack) {
    // Run-off: heavy drag and half the engine, so cutting a corner costs time.
    car.speed -= car.speed * 1.5 * dt;
    if (Math.abs(lat) > edge + TRACK.shoulder) {
      // The barrier: push the car back inside, scrub speed, throw sparks.
      const s = track.samples[near.index];
      const nx = -Math.sin(s.angle);
      const ny = Math.cos(s.angle);
      const over = Math.abs(lat) - (edge + TRACK.shoulder);
      const sign = lat > 0 ? 1 : -1;
      car.x -= nx * sign * over;
      car.y -= ny * sign * over;
      // Scrub speed while scraping, as a rate per second — not per step, or
      // the car stops dead against the wall instead of sliding along it.
      car.speed *= 1 - 0.35 * dt;
      car.scraping = true;
      if (fx && Math.abs(car.speed) > 120) {
        fx.sparks.push({ x: car.x, y: car.y, angle: car.angle + Math.PI + (sign > 0 ? 0.6 : -0.6), life: 0.25, max: 0.25 });
      }
    }
  }

  // Skid marks and smoke while drifting or locking up under braking.
  if (fx && (drifting || (input.brake > 0 && car.speed > 300))) {
    const bx = car.x - fx0 * p.body.len * 0.42;
    const by = car.y - fy * p.body.len * 0.42;
    const px = -fy;
    const py = fx0;
    for (const side of [-1, 1]) {
      fx.skids.push({
        x: bx + px * side * p.body.wid * 0.42,
        y: by + py * side * p.body.wid * 0.42,
        angle: car.angle,
        life: 1,
      });
    }
    if (drifting && fx.smoke.length < 240) {
      fx.smoke.push({
        x: car.x - fx0 * p.body.len * 0.5,
        y: car.y - fy * p.body.len * 0.5,
        vx: -fx0 * 30, vy: -fy * 30,
        life: 0.7, max: 0.7, size: 10,
      });
    }
  }
  return near;
}

// Resolve a gentle bump between two cars: push apart and trade a little speed.
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = 30;
  if (d === 0 || d >= min) return;
  const push = (min - d) / 2;
  const nx = dx / d;
  const ny = dy / d;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const avg = (a.speed + b.speed) / 2;
  a.speed = a.speed * 0.92 + avg * 0.08;
  b.speed = b.speed * 0.92 + avg * 0.08;
}

export function steerToward(car, targetAngle, strength) {
  return clamp(angleDiff(targetAngle, car.angle) * strength, -1, 1);
}
