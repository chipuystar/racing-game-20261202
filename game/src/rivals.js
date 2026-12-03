// NEON CIRCUIT — the rival drivers. Each one chases a lookahead point on the
// racing line with its own lateral offset, brakes for the corner it can see
// coming, and eases off or presses on so the field stays close for the whole
// race. No rival is scripted to win or lose; the profiles in config.js decide.
import { clamp, lerp } from './random.js';
import { curvatureAhead, pointAt } from './track.js';
import { steerToward } from './physics.js';

// One input per rival per step: { steer, throttle, brake }. `style` lets the
// shot autopilot drive the same rules with a shorter lookahead and a harder
// hand on the wheel, so it slides on the edge of the grip where a patient
// rival would not.
export function rivalInput(car, race, track, dt, style) {
  const lookScale = style?.lookScale ?? 1;
  const steerGain = style?.steerGain ?? 2.4;
  const brave = style?.brave ?? 1;
  const p = car.def;
  const speed = Math.max(0, car.speed);
  // Look further ahead the faster the car goes, and hold a personal line:
  // a slow sine wobble around a per-car offset, so rivals do not stack up.
  const look = Math.round((10 + speed * 0.028) * lookScale);
  const target = pointAt(track, car.index + look);
  const wobble = Math.sin(car.dist * 0.004 + car.aiWobble) * 14;
  const lat = clamp(car.aiOffset + wobble, -30, 30);
  const nx = -Math.sin(target.angle);
  const ny = Math.cos(target.angle);
  const tx = target.x + nx * lat;
  const ty = target.y + ny * lat;
  const wantAngle = Math.atan2(ty - car.y, tx - car.x);
  const steer = steerToward(car, wantAngle, steerGain);

  // Brake early for corners: the tighter the bend ahead, the lower the speed
  // the car aims for. Grip lets a car carry more speed through the same bend.
  const curv = curvatureAhead(track, car.index, 42);
  // Curvature is ~1/turn-radius: a car aims for near its top speed on a
  // gentle bend and brakes down to about a third of it in the hairpin.
  const cornerSpeed = p.top * clamp(1 - curv * 160, 0.36, 1) * (0.82 + p.grip * 0.16);
  let targetSpeed = Math.min(p.top, cornerSpeed) * brave;
  // A car right on another's bumper lifts a touch instead of ramming it.
  for (const other of race.cars) {
    if (other === car) continue;
    const dd = other.dist - car.dist;
    if (dd > 0 && dd < 90) {
      const side = Math.abs(other.x - car.x) + Math.abs(other.y - car.y) < 90;
      if (side) targetSpeed = Math.min(targetSpeed, Math.max(120, other.speed * 0.96));
    }
  }
  // Rubber band, kept small: a rival far behind the player presses on, one
  // far ahead eases off, so the race never strings out into a procession.
  const player = race.player;
  if (player && car !== player) {
    const gap = player.dist - car.dist;
    targetSpeed *= clamp(1 + gap * 0.00003, 0.95, 1.05);
  }
  const throttle = speed < targetSpeed ? 1 : 0;
  const brake = speed > targetSpeed * 1.06 ? 1 : 0;
  return { steer, throttle, brake };
}

// The player's autopilot, used only by the screenshot scenes so a shot is a
// real race driven by the same rules, not a posed frame. It looks closer
// ahead and steers harder than the rivals, so it drifts the bends instead of
// cruising them — and it is a touch braver on the brakes, so it fights at
// the front.
export function autopilotInput(car, race, track, dt) {
  return rivalInput(car, race, track, dt, { lookScale: 0.8, steerGain: 2.8, brave: 1.03 });
}

export function easeToward(value, target, rate, dt) {
  return lerp(value, target, Math.min(1, rate * dt));
}
