// TUMBLEWORKS tools: spawning parts, grabbing and throwing them, deleting,
// freezing, duplicating, and the fun buttons — BOOM, quake, gravity flip.

import { createBody, wakeBody, wakeNear } from './physics.js';
import { burst } from './world.js';

export const MAX_BODIES = 80;

/** Part catalogue for the spawn toolbar. */
export const PARTS = [
  { id: 'box', name: 'Crate', key: '1', w: 64, h: 64, color: '#c98a4b' },
  { id: 'ball', name: 'Ball', key: '2', r: 26, color: '#e4572e' },
  { id: 'plank', name: 'Plank', key: '3', w: 150, h: 18, color: '#a4713a' },
  { id: 'wheel', name: 'Wheel', key: '4', r: 32, color: '#3d4451' },
  { id: 'balloon', name: 'Balloon', key: '5', r: 30, color: '#e84a7a' },
  { id: 'bomb', name: 'Bomb', key: '6', r: 24, color: '#22242a' },
];

const PART_COLORS = {
  box: ['#c98a4b', '#b5773a', '#d99a55'],
  ball: ['#e4572e', '#2e86e4', '#43b581', '#e4c32e'],
  plank: ['#a4713a', '#8a5f30', '#b9854d'],
  wheel: ['#3d4451', '#4a5568', '#2f3542'],
  balloon: ['#e84a7a', '#e4572e', '#2e86e4', '#43b581'],
  bomb: ['#22242a'],
};

/** Spawn one part at (x, y). Returns the body or null when the yard is full. */
export function spawnPart(world, partId, x, y, opts = {}) {
  if (world.bodies.filter((b) => !b.static).length >= MAX_BODIES) return null;
  const colors = PART_COLORS[partId] ?? ['#888888'];
  const color = opts.color ?? colors[Math.floor(Math.random() * colors.length)];
  let body;
  switch (partId) {
    case 'box':
      body = createBody('box', x, y, { w: 64, h: 64, density: 1.1, restitution: 0.1, friction: 0.7, color });
      break;
    case 'ball':
      body = createBody('ball', x, y, { r: 26, density: 1.0, restitution: 0.55, friction: 0.4, color });
      break;
    case 'plank':
      body = createBody('plank', x, y, { w: 150, h: 18, density: 0.8, restitution: 0.1, friction: 0.75, color, angle: opts.angle ?? 0 });
      break;
    case 'wheel':
      body = createBody('wheel', x, y, { r: 32, density: 1.2, restitution: 0.25, friction: 0.15, color });
      break;
    case 'balloon':
      body = createBody('balloon', x, y, { r: 30, density: 0.2, restitution: 0.4, friction: 0.3, color });
      break;
    case 'bomb':
      body = createBody('bomb', x, y, { r: 24, density: 1.4, restitution: 0.2, friction: 0.5, color });
      break;
    default:
      return null;
  }
  world.bodies.push(body);
  world.spawned += 1;
  return body;
}

/** Find the topmost dynamic body under a point (circle test, then box test). */
export function pickBody(world, x, y) {
  for (let i = world.bodies.length - 1; i >= 0; i -= 1) {
    const body = world.bodies[i];
    if (body.static) continue;
    if (body.kind === 'ball' || body.kind === 'wheel' || body.kind === 'balloon' || body.kind === 'bomb') {
      if (Math.hypot(body.x - x, body.y - y) <= body.r + 6) return body;
    } else {
      const c = Math.cos(-body.angle);
      const s = Math.sin(-body.angle);
      const lx = (x - body.x) * c - (y - body.y) * s;
      const ly = (x - body.x) * s + (y - body.y) * c;
      if (Math.abs(lx) <= body.w / 2 + 4 && Math.abs(ly) <= body.h / 2 + 4) return body;
    }
  }
  return null;
}

/** A mouse grab: a spring pulling the body toward the pointer. */
export function createGrab(body, x, y) {
  wakeBody(body);
  return { body, x, y, px: x, py: y };
}

export function updateGrab(grab, x, y, dt) {
  grab.px = grab.x;
  grab.py = grab.y;
  grab.x = x;
  grab.y = y;
  const body = grab.body;
  if (body.frozen) return;
  // Spring toward the pointer, with damping — feels like a firm hand.
  const k = 0.055;
  const damp = 0.82;
  const tx = (x - body.x) * k;
  const ty = (y - body.y) * k;
  body.vx = body.vx * damp + tx * 60 * dt * 4;
  body.vy = body.vy * damp + ty * 60 * dt * 4;
  body.angVel *= 0.9;
}

/** Throw velocity from the last pointer movement, applied on release. */
export function releaseGrab(grab, dt) {
  const body = grab.body;
  if (dt > 0) {
    body.vx += (grab.x - grab.px) / dt * 0.12;
    body.vy += (grab.y - grab.py) / dt * 0.12;
    const speed = Math.hypot(body.vx, body.vy);
    const max = 1400;
    if (speed > max) { body.vx *= max / speed; body.vy *= max / speed; }
  }
}

/** Delete a body from the world. */
export function deleteBody(world, body) {
  const i = world.bodies.indexOf(body);
  if (i >= 0) {
    burst(world, body.x, body.y, 10, '#9aa3b2', 140);
    world.bodies.splice(i, 1);
    return true;
  }
  return false;
}

/** Duplicate a body next to itself. */
export function duplicateBody(world, body) {
  const copy = spawnPart(world, body.kind === 'crate' || body.kind === 'target' ? 'box' : body.kind, body.x + 70, body.y - 10, { color: body.color, angle: body.angle });
  return copy;
}

/** Toggle a body's frozen state (frozen bodies hang in the air). */
export function toggleFreeze(body) {
  body.frozen = !body.frozen;
  if (!body.frozen) wakeBody(body);
  return body.frozen;
}

/** Detonate a bomb: radial impulse, particles, shake. Returns bodies hit. */
export function explode(world, x, y, power = 900) {
  const radius = 260;
  wakeNear(world, x, y, radius + 80);
  let hit = 0;
  for (const body of world.bodies) {
    if (body.static || body.frozen) continue;
    const dx = body.x - x;
    const dy = body.y - y;
    const dist = Math.hypot(dx, dy);
    if (dist < radius) {
      const fall = 1 - dist / radius;
      const dir = dist > 1 ? { x: dx / dist, y: dy / dist } : { x: 0, y: -1 };
      const imp = power * fall;
      body.vx += dir.x * imp * body.invMass * 60;
      body.vy += dir.y * imp * body.invMass * 60 - 180 * fall;
      body.angVel += (Math.random() - 0.5) * 14 * fall;
      hit += 1;
    }
  }
  burst(world, x, y, 42, '#ff9f1c', 520);
  burst(world, x, y, 26, '#5a5f6b', 300);
  burst(world, x, y, 16, '#e4572e', 380);
  world.shake = 420;
  return hit;
}

/** Detonate every bomb in the yard at once (the big BOOM button). */
export function boomAll(world) {
  const bombs = world.bodies.filter((b) => b.bomb && !b.static);
  if (bombs.length === 0) {
    explode(world, world.width / 2, world.height / 2 - 160, 700);
    return 0;
  }
  for (const bomb of [...bombs]) {
    explode(world, bomb.x, bomb.y, 900);
    const i = world.bodies.indexOf(bomb);
    if (i >= 0) world.bodies.splice(i, 1);
  }
  return bombs.length;
}

/** Shake the yard: every loose body gets a random jolt (quake). */
export function quake(world) {
  wakeNear(world, world.width / 2, world.height / 2, 2000);
  for (const body of world.bodies) {
    if (body.static || body.frozen) continue;
    body.vx += (Math.random() - 0.5) * 420;
    body.vy -= Math.random() * 260;
    body.angVel += (Math.random() - 0.5) * 9;
  }
  world.shake = 320;
  burst(world, world.width / 2, world.floorY - 10, 30, '#b9a06a', 200);
}
