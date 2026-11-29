// TUMBLEWORKS renderer: every pixel drawn by hand on canvas — sky, grid floor,
// material textures (wood grain, steel rivets, rubber, glass, fabric), soft shadows,
// particles, drag lines and the challenge overlays (target line, flag, platform).

import { boxCorners } from './physics.js';

const SKY_TOP = '#1d2b4a';
const SKY_BOTTOM = '#3a5a7c';
const GROUND_TOP = '#7a5c38';
const GROUND_BOTTOM = '#4a351f';

/** Draw the whole scene for the current state. */
export function render(ctx, game) {
  const { world, canvas } = game;
  const w = canvas.width;
  const h = canvas.height;
  ctx.save();
  if (world.shake > 0) {
    ctx.translate((Math.random() - 0.5) * world.shake * 0.05, (Math.random() - 0.5) * world.shake * 0.05);
  }
  drawSky(ctx, w, h, world);
  drawGround(ctx, world);
  drawPlatforms(ctx, world);
  drawChallengeOverlays(ctx, game);
  drawShadows(ctx, world);
  for (const body of world.bodies) drawBody(ctx, body, game);
  drawParticles(ctx, world);
  drawDrag(ctx, game);
  drawWind(ctx, world);
  ctx.restore();
  drawVignette(ctx, w, h);
}

function drawSky(ctx, w, h, world) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, SKY_TOP);
  grad.addColorStop(0.62, SKY_BOTTOM);
  grad.addColorStop(0.62, '#2c3e57');
  grad.addColorStop(1, '#22303f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  // Stars and drifting clouds in the upper sky.
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  for (let i = 0; i < 40; i += 1) {
    const sx = (i * 173.3) % w;
    const sy = (i * 97.7) % 300;
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  for (let i = 0; i < 5; i += 1) {
    const cx = ((i * 311 + world.time * 12) % (w + 320)) - 160;
    const cy = 60 + i * 46;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 120, 22, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Distant hills.
  ctx.fillStyle = '#24344c';
  ctx.beginPath();
  ctx.moveTo(0, world.floorY);
  for (let x = 0; x <= w; x += 80) ctx.lineTo(x, world.floorY - 40 - Math.sin(x * 0.008) * 46);
  ctx.lineTo(w, world.floorY);
  ctx.closePath();
  ctx.fill();
}

function drawGround(ctx, world) {
  const grad = ctx.createLinearGradient(0, world.floorY, 0, world.height);
  grad.addColorStop(0, GROUND_TOP);
  grad.addColorStop(1, GROUND_BOTTOM);
  ctx.fillStyle = grad;
  ctx.fillRect(0, world.floorY, world.width, world.height - world.floorY);
  // Grid lines on the yard floor.
  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= world.width; x += 40) { ctx.moveTo(x, world.floorY); ctx.lineTo(x, world.height); }
  for (let y = world.floorY; y <= world.height; y += 20) { ctx.moveTo(0, y); ctx.lineTo(world.width, y); }
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(0, world.floorY, world.width, 3);
  // Measuring ticks along the floor edge.
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.font = '11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (let x = 100; x < world.width; x += 100) {
    ctx.fillRect(x, world.floorY + 4, 1, 8);
    ctx.fillText(String(x), x, world.floorY + 24);
  }
}

function drawPlatforms(ctx, world) {
  for (const body of world.bodies) {
    if (body.kind !== 'platform') continue;
    ctx.save();
    ctx.translate(body.x, body.y);
    ctx.fillStyle = '#5d6b7a';
    ctx.fillRect(-body.w / 2, -body.h / 2, body.w, body.h);
    ctx.fillStyle = '#7d8b9c';
    ctx.fillRect(-body.w / 2, -body.h / 2, body.w, 5);
    ctx.fillStyle = '#3c4653';
    for (let x = -body.w / 2 + 14; x < body.w / 2; x += 28) {
      ctx.beginPath();
      ctx.arc(x, 0, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawChallengeOverlays(ctx, game) {
  const { world, challenge } = game;
  if (world.targetLineY !== null && challenge.mode === 'tower') {
    const y = world.targetLineY;
    ctx.save();
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 10]);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(world.width, y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('TARGET HEIGHT — hold your tower above this line for 5s', 16, y - 10);
    ctx.restore();
  }
  if (world.flag) {
    const { x, y } = world.flag;
    ctx.save();
    ctx.strokeStyle = '#e8e8e8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - 90);
    ctx.stroke();
    ctx.fillStyle = '#43b581';
    ctx.beginPath();
    ctx.moveTo(x, y - 90);
    ctx.lineTo(x + 52, y - 74);
    ctx.lineTo(x, y - 58);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('FLAG', x + 8, y + 22);
    ctx.restore();
  }
  if (world.gap) {
    ctx.save();
    ctx.fillStyle = '#0e1520';
    ctx.fillRect(world.gap.x0, world.floorY, world.gap.x1 - world.gap.x0, world.height - world.floorY);
    ctx.strokeStyle = '#ff5a5a';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 8]);
    ctx.strokeRect(world.gap.x0, world.floorY, world.gap.x1 - world.gap.x0, world.height - world.floorY);
    ctx.setLineDash([]);
    ctx.fillStyle = '#ff5a5a';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GAP — bridge it!', (world.gap.x0 + world.gap.x1) / 2, world.floorY + 34);
    ctx.restore();
  }
}

/** Soft contact shadows under every body. */
function drawShadows(ctx, world) {
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  for (const body of world.bodies) {
    if (body.static || body.kind === 'platform') continue;
    const groundY = body.kind === 'balloon' ? world.floorY : world.floorY;
    const drop = Math.max(0, groundY - body.y);
    const alpha = Math.max(0.04, 0.28 - drop / 1400);
    const size = body.kind === 'ball' || body.kind === 'wheel' || body.kind === 'balloon' || body.kind === 'bomb'
      ? body.r : body.w / 2;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.ellipse(body.x, world.floorY + 6, size * 1.1, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawBody(ctx, body, game) {
  if (body.kind === 'floor' || body.kind === 'ceiling' || body.kind === 'wall-left' || body.kind === 'wall-right') return;
  if (body.kind === 'platform') return; // drawn by drawPlatforms
  ctx.save();
  ctx.translate(body.x, body.y);
  ctx.rotate(body.angle);
  if (body.kind === 'ball' || body.kind === 'wheel' || body.kind === 'balloon' || body.kind === 'bomb') {
    drawCircleBody(ctx, body);
  } else {
    drawBoxBody(ctx, body);
  }
  ctx.restore();
  if (body.frozen) {
    ctx.save();
    ctx.strokeStyle = 'rgba(120,200,255,0.9)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(body.x, body.y, (body.r ?? Math.max(body.w, body.h) / 2) + 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  if (body.sleeping) {
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('z', body.x + 14, body.y - 14);
    ctx.restore();
  }
}

function drawBoxBody(ctx, body) {
  const w = body.w;
  const h = body.h;
  const mat = body.material;
  if (mat === 'crate') {
    ctx.fillStyle = '#c98a4b';
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.strokeStyle = '#8a5a28';
    ctx.lineWidth = 3;
    ctx.strokeRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4);
    ctx.beginPath();
    ctx.moveTo(-w / 2, -h / 2); ctx.lineTo(w / 2, h / 2);
    ctx.moveTo(w / 2, -h / 2); ctx.lineTo(-w / 2, h / 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TARGET', 0, 5);
    return;
  }
  if (mat === 'target') {
    ctx.fillStyle = '#e4572e';
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, Math.min(w, h) / 2 - 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    return;
  }
  // Wood (box / plank): grain lines + darker edge.
  ctx.fillStyle = body.color ?? '#c98a4b';
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(-w / 2 + 1, -h / 2 + 1, w - 2, h - 2);
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = 1;
  const lines = Math.max(1, Math.floor(h / 12));
  for (let i = 1; i <= lines; i += 1) {
    const y = -h / 2 + (h / (lines + 1)) * i;
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 4, y);
    ctx.bezierCurveTo(-w / 6, y + 2, w / 6, y - 2, w / 2 - 4, y);
    ctx.stroke();
  }
  if (body.kind === 'plank') {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.arc(-w / 2 + 10, 0, 3, 0, Math.PI * 2);
    ctx.arc(w / 2 - 10, 0, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Weight shading: top lighter.
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fillRect(-w / 2, -h / 2, w, 5);
}

function drawCircleBody(ctx, body) {
  const r = body.r;
  if (body.kind === 'balloon') {
    const grad = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.25, body.color ?? '#e84a7a');
    grad.addColorStop(1, '#7a1f3d');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.86, r, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath();
    ctx.moveTo(0, r * 0.9);
    ctx.quadraticCurveTo(8, r + 16, -4, r + 30);
    ctx.stroke();
    return;
  }
  if (body.kind === 'bomb') {
    ctx.fillStyle = '#22242a';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.arc(-r * 0.35, -r * 0.4, r * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8a6d3b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(6, -r - 10, 12, -r - 12);
    ctx.stroke();
    // Spark.
    ctx.fillStyle = '#ffcf3f';
    ctx.beginPath();
    ctx.arc(12, -r - 13, 4 + Math.sin(Date.now() / 90) * 1.5, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  if (body.kind === 'wheel') {
    ctx.fillStyle = '#2f3542';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#57606f';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#c8ccd4';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2f3542';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#57606f';
    ctx.lineWidth = 3;
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.42);
      ctx.lineTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9);
      ctx.stroke();
    }
    return;
  }
  // Rubber ball: glossy with a stripe.
  const grad = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.3, body.color ?? '#e4572e');
  grad.addColorStop(1, '#5a1f0d');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.72, 0.4, Math.PI - 0.4);
  ctx.stroke();
}

function drawParticles(ctx, world) {
  for (const p of world.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawDrag(ctx, game) {
  const grab = game.grab;
  if (!grab) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,210,63,0.9)';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.moveTo(grab.x, grab.y);
  ctx.lineTo(grab.body.x, grab.body.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath();
  ctx.arc(grab.x, grab.y, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawWind(ctx, world) {
  if (!world.windOn) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  const dir = world.wind >= 0 ? 1 : -1;
  for (let i = 0; i < 4; i += 1) {
    const y = 120 + i * 90;
    const x = ((world.time * 160 * dir + i * 300) % (world.width + 200)) - 100;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 46 * dir, y);
    ctx.lineTo(x + 34 * dir, y - 7);
    ctx.moveTo(x + 46 * dir, y);
    ctx.lineTo(x + 34 * dir, y + 7);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(world.wind >= 0 ? 'WIND →' : '← WIND', 16, 40);
  ctx.restore();
}

function drawVignette(ctx, w, h) {
  const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.max(w, h) * 0.75);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
}

/** Expose boxCorners for the HUD highlight (re-export convenience). */
export { boxCorners };
