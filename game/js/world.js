// TUMBLEWORKS world: the yard itself — floor, walls, platforms, gravity and wind.
// A world is a plain object the physics step, the tools and the renderer share.

import { createBody } from './physics.js';

export const GRAVITY = 900;
export const WORLD_W = 1280;
export const WORLD_H = 800;
export const FLOOR_Y = 740;

/** A fresh empty yard: floor, side walls and a ceiling-free sky. */
export function createWorld() {
  const world = {
    width: WORLD_W,
    height: WORLD_H,
    floorY: FLOOR_Y,
    gravity: GRAVITY,
    gravityFlipped: false,
    wind: 0,
    windOn: false,
    windTime: 0,
    bodies: [],
    particles: [],
    shake: 0,
    time: 0,
    mode: 'sandbox',
    platform: null, // challenge platform {x, y, w, h} or null
    gap: null, // bridge gap {x0, x1} or null
    flag: null, // bridge flag {x, y} or null
    targetLineY: null, // tower challenge target height
    spawned: 0, // bodies the player spawned this round (challenge limits)
  };
  addStatic(world, 'floor', WORLD_W / 2, FLOOR_Y + 30, WORLD_W, 60);
  addStatic(world, 'ceiling', WORLD_W / 2, -30, WORLD_W, 60);
  addStatic(world, 'wall-left', -20, WORLD_H / 2, 40, WORLD_H * 2);
  addStatic(world, 'wall-right', WORLD_W + 20, WORLD_H / 2, 40, WORLD_H * 2);
  return world;
}

function addStatic(world, kind, x, y, w, h) {
  const body = createBody('box', x, y, { w, h, static: true, friction: 0.9, restitution: 0.1, material: 'ground' });
  body.kind = kind;
  world.bodies.push(body);
  return body;
}

/** Add a static platform rectangle (challenge furniture). */
export function addPlatform(world, x, y, w, h) {
  const body = createBody('box', x, y, { w, h, static: true, friction: 0.85, restitution: 0.05, material: 'steel' });
  body.kind = 'platform';
  world.bodies.push(body);
  world.platform = { x, y, w, h };
  return body;
}

/** Remove every non-static body and reset wind/gravity. */
export function clearDynamic(world) {
  world.bodies = world.bodies.filter((b) => b.static);
  world.particles = [];
  world.spawned = 0;
  world.wind = 0;
  world.windOn = false;
  world.gravity = GRAVITY;
  world.gravityFlipped = false;
  world.shake = 0;
}

/** Flip gravity up/down. */
export function flipGravity(world) {
  world.gravityFlipped = !world.gravityFlipped;
  world.gravity = world.gravityFlipped ? -GRAVITY : GRAVITY;
  for (const body of world.bodies) if (!body.static) body.sleeping = false;
}

/** Toggle the wind; wind gusts side to side while on. */
export function toggleWind(world) {
  world.windOn = !world.windOn;
  if (!world.windOn) world.wind = 0;
  return world.windOn;
}

/** Advance wind gusts and the world clock (called once per frame, before the step). */
export function tickWorld(world, dt) {
  world.time += dt;
  if (world.windOn) {
    world.windTime += dt;
    world.wind = Math.sin(world.windTime * 0.9) * 260 + Math.sin(world.windTime * 2.3) * 90;
  }
  if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 900);
  // Update particles.
  for (let i = world.particles.length - 1; i >= 0; i -= 1) {
    const p = world.particles[i];
    p.life -= dt;
    if (p.life <= 0) { world.particles.splice(i, 1); continue; }
    p.vy += 500 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.98;
  }
}

/** Spawn a burst of dust/debris particles at a point. */
export function burst(world, x, y, count, color, speed = 260) {
  for (let i = 0; i < count; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.7);
    world.particles.push({
      x, y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 120,
      life: 0.5 + Math.random() * 0.7,
      maxLife: 1.2,
      size: 2 + Math.random() * 5,
      color,
    });
  }
  if (world.particles.length > 400) world.particles.splice(0, world.particles.length - 400);
}

/** Highest point (smallest y) of any structural body — boxes and planks only.
 * Balls, wheels, balloons and bombs do not count: a tower is what you stack. */
export function towerTopY(world) {
  let top = Infinity;
  for (const body of world.bodies) {
    if (body.static) continue;
    if (body.kind !== 'box' && body.kind !== 'plank' && body.kind !== 'crate') continue;
    // Vertical half-extent of the rotated rectangle.
    const half = (body.w / 2) * Math.abs(Math.sin(body.angle)) + (body.h / 2) * Math.abs(Math.cos(body.angle));
    top = Math.min(top, body.y - half);
  }
  return top;
}

/** Count of dynamic bodies currently in the yard. */
export function dynamicCount(world) {
  let n = 0;
  for (const body of world.bodies) if (!body.static) n += 1;
  return n;
}
