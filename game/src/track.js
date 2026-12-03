// NEON CIRCUIT — the track: a closed Catmull-Rom loop sampled into a dense
// polyline. Everything else (physics, rivals, laps, rendering) works off the
// samples: position, heading and curvature at any point along the lap.
import { TRACK, TRACK_POINTS } from './config.js';
import { clamp } from './random.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  const n = TRACK.samples;
  const pts = TRACK_POINTS;
  const m = pts.length;
  const samples = [];
  const perSeg = n / m;
  for (let s = 0; s < m; s += 1) {
    const p0 = pts[(s - 1 + m) % m];
    const p1 = pts[s];
    const p2 = pts[(s + 1) % m];
    const p3 = pts[(s + 2) % m];
    for (let k = 0; k < perSeg; k += 1) {
      samples.push(catmullRom(p0, p1, p2, p3, k / perSeg));
    }
  }
  // Heading and curvature per sample, from neighbours.
  const data = samples.map((p, i) => {
    const prev = samples[(i - 1 + n) % n];
    const next = samples[(i + 1) % n];
    const angle = Math.atan2(next[1] - prev[1], next[0] - prev[0]);
    return { x: p[0], y: p[1], angle, curv: 0 };
  });
  let length = 0;
  for (let i = 0; i < n; i += 1) {
    const a = data[i];
    const b = data[(i + 1) % n];
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    length += seg;
    a.seg = seg;
  }
  for (let i = 0; i < n; i += 1) {
    const a = data[(i - 2 + n) % n];
    const b = data[(i + 2) % n];
    let d = b.angle - a.angle;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    const arc = 4 * (length / n);
    data[i].curv = Math.abs(d) / Math.max(arc, 1);
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of data) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  return {
    samples: data,
    count: n,
    length,
    segLen: length / n,
    bounds: { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY },
  };
}

export function wrapIndex(track, i) {
  const n = track.count;
  return ((Math.round(i) % n) + n) % n;
}

export function pointAt(track, i) {
  return track.samples[wrapIndex(track, i)];
}

// Nearest sample to (x, y), searching a window around `hint` first (cars move
// a few samples per step, so the window almost always holds the answer) and
// falling back to a full scan when the hint is stale.
export function nearestIndex(track, x, y, hint) {
  const n = track.count;
  const search = (centre, span) => {
    let best = centre;
    let bestD = Infinity;
    for (let k = -span; k <= span; k += 1) {
      const i = wrapIndex(track, centre + k);
      const p = track.samples[i];
      const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return { index: best, dist: Math.sqrt(bestD) };
  };
  if (Number.isInteger(hint)) {
    const near = search(hint, 48);
    // The window only trusts itself when the car is actually near the road.
    if (near.dist < TRACK.roadHalf * 3) return near;
  }
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < n; i += 1) {
    const p = track.samples[i];
    const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

// Signed lateral offset of (x, y) from the centreline at sample `index`:
// positive is to the left of the direction of travel.
export function lateralOffset(track, index, x, y) {
  const p = track.samples[wrapIndex(track, index)];
  const dx = x - p.x;
  const dy = y - p.y;
  const nx = -Math.sin(p.angle);
  const ny = Math.cos(p.angle);
  return dx * nx + dy * ny;
}

// Start/finish pose: sample 0 is on the south straight, heading north.
export function startPose(track) {
  const p = track.samples[0];
  return { x: p.x, y: p.y, angle: p.angle };
}

// Grid slot pose: two columns, rows behind the line, slot 0 at the front.
// `slot` 0 is pole (front-left); odd slots sit in the right column.
export function gridPose(track, slot) {
  const row = Math.floor(slot / 2);
  const col = slot % 2;
  const back = TRACK.gridBack + row * TRACK.gridRowGap;
  const side = col === 0 ? -TRACK.gridGap / 2 : TRACK.gridGap / 2;
  const idx = wrapIndex(track, -back / track.segLen);
  const p = track.samples[idx];
  const nx = -Math.sin(p.angle);
  const ny = Math.cos(p.angle);
  return { x: p.x + nx * side, y: p.y + ny * side, angle: p.angle, index: idx };
}

// Worst curvature over the next `ahead` samples from `index`.
export function curvatureAhead(track, index, ahead) {
  let worst = 0;
  for (let k = 0; k < ahead; k += 1) {
    worst = Math.max(worst, track.samples[wrapIndex(track, index + k)].curv);
  }
  return worst;
}

// Corner markers: one index per bend — the sharpest sample of each run of
// samples bending harder than the threshold — for chevron arrows.
export function cornerSpots(track) {
  const spots = [];
  const n = track.count;
  let runStart = -1;
  let runBest = -1;
  const flush = () => {
    if (runStart >= 0) spots.push(runBest);
    runStart = -1;
    runBest = -1;
  };
  for (let i = 0; i < n; i += 1) {
    if (track.samples[i].curv > 0.0022) {
      if (runStart < 0) {
        runStart = i;
        runBest = i;
      } else if (track.samples[i].curv > track.samples[runBest].curv) {
        runBest = i;
      }
    } else if (runStart >= 0) {
      flush();
    }
  }
  flush();
  return spots;
}

export function clampToTrack(v, lo, hi) {
  return clamp(v, lo, hi);
}
