// NEON CIRCUIT — the marks a race leaves behind: skid lines that fade slowly,
// drifting smoke that grows and dies, and barrier sparks. The pools are
// capped so a long race never grows memory, and everything here is drawn in
// world space by the renderer.
export function makeFx() {
  return { skids: [], smoke: [], sparks: [] };
}

export function stepFx(fx, dt) {
  // Skids fade over about 25 seconds; keep the freshest 700.
  for (let i = fx.skids.length - 1; i >= 0; i -= 1) {
    fx.skids[i].life -= dt / 25;
    if (fx.skids[i].life <= 0) fx.skids.splice(i, 1);
  }
  if (fx.skids.length > 700) fx.skids.splice(0, fx.skids.length - 700);
  for (let i = fx.smoke.length - 1; i >= 0; i -= 1) {
    const s = fx.smoke[i];
    s.life -= dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.size += 26 * dt;
    if (s.life <= 0) fx.smoke.splice(i, 1);
  }
  for (let i = fx.sparks.length - 1; i >= 0; i -= 1) {
    const s = fx.sparks[i];
    s.life -= dt;
    if (s.life <= 0) fx.sparks.splice(i, 1);
  }
}

export function clearFx(fx) {
  fx.skids.length = 0;
  fx.smoke.length = 0;
  fx.sparks.length = 0;
}
