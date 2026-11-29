// TUMBLEWORKS physics engine: plain 2D rigid bodies written from scratch.
// Circles and oriented boxes, gravity, SAT-style box contacts, impulse + friction
// resolution, positional correction, and a simple sleep system. No libraries.

let nextBodyId = 1;

/** Create a body. kind: 'box' | 'ball' | 'plank' | 'wheel' | 'balloon' | 'bomb' | 'crate' | 'target'. */
export function createBody(kind, x, y, opts = {}) {
  const material = opts.material ?? defaultMaterial(kind);
  const body = {
    id: nextBodyId++,
    kind,
    material,
    x, y,
    vx: opts.vx ?? 0,
    vy: opts.vy ?? 0,
    angle: opts.angle ?? 0,
    angVel: opts.angVel ?? 0,
    w: opts.w ?? 64,
    h: opts.h ?? 64,
    r: opts.r ?? 26,
    density: opts.density ?? 1,
    restitution: opts.restitution ?? 0.15,
    friction: opts.friction ?? 0.6,
    static: opts.static ?? false,
    frozen: opts.frozen ?? false,
    sleeping: false,
    sleepTimer: 0,
    balloon: kind === 'balloon',
    bomb: kind === 'bomb',
    fuse: kind === 'bomb' ? (opts.fuse ?? 2.5) : 0,
    bornAt: opts.bornAt ?? 0,
    color: opts.color ?? null,
    label: opts.label ?? '',
  };
  computeMass(body);
  return body;
}

function defaultMaterial(kind) {
  switch (kind) {
    case 'plank': return 'wood';
    case 'wheel': return 'rubber';
    case 'balloon': return 'fabric';
    case 'bomb': return 'metal';
    case 'crate': return 'crate';
    case 'target': return 'target';
    case 'ball': return 'rubber';
    default: return 'wood';
  }
}

/** Mass and rotational inertia from shape and density. */
export function computeMass(body) {
  if (body.static) {
    body.mass = Infinity;
    body.invMass = 0;
    body.inertia = Infinity;
    body.invInertia = 0;
    return;
  }
  if (body.kind === 'ball' || body.kind === 'wheel' || body.kind === 'balloon' || body.kind === 'bomb') {
    body.mass = body.density * Math.PI * body.r * body.r / 1000;
    body.inertia = 0.5 * body.mass * body.r * body.r;
  } else {
    body.mass = body.density * body.w * body.h / 1000;
    body.inertia = body.mass * (body.w * body.w + body.h * body.h) / 12;
  }
  body.invMass = 1 / body.mass;
  body.invInertia = 1 / body.inertia;
}

/** The four world-space corners of a box body. */
export function boxCorners(body) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  const hw = body.w / 2;
  const hh = body.h / 2;
  return [
    { x: body.x + (-hw * c - -hh * s), y: body.y + (-hw * s + -hh * c) },
    { x: body.x + (hw * c - -hh * s), y: body.y + (hw * s + -hh * c) },
    { x: body.x + (hw * c - hh * s), y: body.y + (hw * s + hh * c) },
    { x: body.x + (-hw * c - hh * s), y: body.y + (-hw * s + hh * c) },
  ];
}

/** Test whether point p (world) is inside box body; returns penetration depth along the shallow axis. */
function pointInBox(body, p) {
  const c = Math.cos(-body.angle);
  const s = Math.sin(-body.angle);
  const dx = p.x - body.x;
  const dy = p.y - body.y;
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  const hw = body.w / 2;
  const hh = body.h / 2;
  if (Math.abs(lx) > hw || Math.abs(ly) > hh) return null;
  const px = hw - Math.abs(lx);
  const py = hh - Math.abs(ly);
  if (px < py) return { depth: px, nx: (lx >= 0 ? 1 : -1) * Math.cos(body.angle), ny: (lx >= 0 ? 1 : -1) * Math.sin(body.angle) };
  return { depth: py, nx: (ly >= 0 ? 1 : -1) * -Math.sin(body.angle), ny: (ly >= 0 ? 1 : -1) * Math.cos(body.angle) };
}

/** Closest point on a box body to a world point. */
function closestPointOnBox(body, p) {
  const c = Math.cos(-body.angle);
  const s = Math.sin(-body.angle);
  const dx = p.x - body.x;
  const dy = p.y - body.y;
  const lx = Math.max(-body.w / 2, Math.min(body.w / 2, dx * c - dy * s));
  const ly = Math.max(-body.h / 2, Math.min(body.h / 2, dx * s + dy * c));
  const cc = Math.cos(body.angle);
  const ss = Math.sin(body.angle);
  return { x: body.x + lx * cc - ly * ss, y: body.y + lx * ss + ly * cc };
}

function isCircle(body) {
  return body.kind === 'ball' || body.kind === 'wheel' || body.kind === 'balloon' || body.kind === 'bomb';
}

/**
 * Find contacts between two bodies. Each contact: {ax, ay, bx, by, px, py, nx, ny, depth}.
 * a and b are the two bodies, n points from a into b.
 */
export function findContacts(a, b) {
  const contacts = [];
  if (isCircle(a) && isCircle(b)) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    const minDist = a.r + b.r;
    if (dist < minDist && dist > 0.0001) {
      const nx = dx / dist;
      const ny = dy / dist;
      contacts.push({ a, b, px: a.x + nx * a.r, py: a.y + ny * a.r, nx, ny, depth: minDist - dist });
    } else if (dist <= 0.0001) {
      contacts.push({ a, b, px: a.x, py: a.y, nx: 0, ny: -1, depth: minDist });
    }
    return contacts;
  }
  if (isCircle(a) && !isCircle(b)) return circleBoxContacts(a, b);
  if (!isCircle(a) && isCircle(b)) {
    const flipped = circleBoxContacts(b, a);
    for (const c of flipped) { c.nx = -c.nx; c.ny = -c.ny; const t = c.a; c.a = c.b; c.b = t; }
    return flipped;
  }
  // Box vs box: every corner of one inside the other is a contact.
  for (const corner of boxCorners(a)) {
    const hit = pointInBox(b, corner);
    if (hit) contacts.push({ a, b, px: corner.x, py: corner.y, nx: hit.nx, ny: hit.ny, depth: hit.depth });
  }
  for (const corner of boxCorners(b)) {
    const hit = pointInBox(a, corner);
    if (hit) contacts.push({ a, b, px: corner.x, py: corner.y, nx: -hit.nx, ny: -hit.ny, depth: hit.depth });
  }
  return contacts;
}

function circleBoxContacts(circle, box) {
  const closest = closestPointOnBox(box, circle);
  const dx = circle.x - closest.x;
  const dy = circle.y - closest.y;
  const dist = Math.hypot(dx, dy);
  if (dist < circle.r) {
    if (dist > 0.0001) {
      return [{ a: circle, b: box, px: closest.x, py: closest.y, nx: dx / dist, ny: dy / dist, depth: circle.r - dist }];
    }
    // Centre inside the box: push out along the shallow axis.
    const hit = pointInBox(box, circle);
    if (hit) return [{ a: circle, b: box, px: circle.x, py: circle.y, nx: -hit.nx, ny: -hit.ny, depth: circle.r + hit.depth }];
  }
  return [];
}

/** Velocity of a point on a body (linear + angular). */
function pointVelocity(body, px, py) {
  const rx = px - body.x;
  const ry = py - body.y;
  return { x: body.vx - body.angVel * ry, y: body.vy + body.angVel * rx };
}

function applyImpulse(body, jx, jy, px, py) {
  if (body.invMass === 0) return;
  body.vx += jx * body.invMass;
  body.vy += jy * body.invMass;
  const rx = px - body.x;
  const ry = py - body.y;
  body.angVel += body.invInertia * (rx * jy - ry * jx);
}

/** Resolve one contact with an impulse, friction and positional correction. */
export function resolveContact(c, restitutionScale = 1) {
  const { a, b } = c;
  if (a.invMass === 0 && b.invMass === 0) return 0;
  const va = pointVelocity(a, c.px, c.py);
  const vb = pointVelocity(b, c.px, c.py);
  const rvx = vb.x - va.x;
  const rvy = vb.y - va.y;
  const vn = rvx * c.nx + rvy * c.ny;
  let impact = 0;
  if (vn < 0) {
    const e = Math.min(a.restitution, b.restitution) * restitutionScale;
    const raCrossN = (c.px - a.x) * c.ny - (c.py - a.y) * c.nx;
    const rbCrossN = (c.px - b.x) * c.ny - (c.py - b.y) * c.nx;
    const kn = a.invMass + b.invMass + a.invInertia * raCrossN * raCrossN + b.invInertia * rbCrossN * rbCrossN;
    const jn = -(1 + e) * vn / kn;
    impact = Math.abs(jn);
    applyImpulse(a, -jn * c.nx, -jn * c.ny, c.px, c.py);
    applyImpulse(b, jn * c.nx, jn * c.ny, c.px, c.py);
    // Friction: Coulomb, along the tangent.
    const tx = -c.ny;
    const ty = c.nx;
    const va2 = pointVelocity(a, c.px, c.py);
    const vb2 = pointVelocity(b, c.px, c.py);
    const vt = (vb2.x - va2.x) * tx + (vb2.y - va2.y) * ty;
    const raCrossT = (c.px - a.x) * ty - (c.py - a.y) * tx;
    const rbCrossT = (c.px - b.x) * ty - (c.py - b.y) * tx;
    const kt = a.invMass + b.invMass + a.invInertia * raCrossT * raCrossT + b.invInertia * rbCrossT * rbCrossT;
    const mu = Math.sqrt(a.friction * b.friction);
    let jt = -vt / kt;
    jt = Math.max(-jn * mu, Math.min(jn * mu, jt));
    applyImpulse(a, -jt * tx, -jt * ty, c.px, c.py);
    applyImpulse(b, jt * tx, jt * ty, c.px, c.py);
  }
  // Positional correction (split impulse style, Baumgarte-ish).
  const percent = 0.4;
  const slop = 0.5;
  const corr = Math.max(c.depth - slop, 0) / (a.invMass + b.invMass) * percent;
  if (corr > 0) {
    a.x -= c.nx * corr * a.invMass;
    a.y -= c.ny * corr * a.invMass;
    b.x += c.nx * corr * b.invMass;
    b.y += c.ny * corr * b.invMass;
  }
  return impact;
}

/** One fixed physics step for the whole world. Returns total impact (for sound/particles). */
export function stepPhysics(world, dt) {
  const g = world.gravity;
  const wind = world.wind;
  let totalImpact = 0;
  for (const body of world.bodies) {
    if (body.static || body.frozen || body.sleeping) continue;
    if (body.balloon) {
      body.vy -= 620 * dt; // lift: balloons rise against gravity
      body.vx += wind * 0.35 * dt;
      body.vx *= 0.995;
      body.vy *= 0.995;
    } else {
      body.vy += g * dt;
      body.vx += wind * dt;
    }
    body.vx *= 0.999;
    body.angVel *= 0.995;
    if (body.bomb && body.fuse > 0) body.fuse -= dt;
  }
  for (const body of world.bodies) {
    if (body.static || body.frozen || body.sleeping) continue;
    body.x += body.vx * dt;
    body.y += body.vy * dt;
    body.angle += body.angVel * dt;
  }
  // Solve contacts a few times for stable stacks.
  for (let iter = 0; iter < 4; iter += 1) {
    const bodies = world.bodies;
    for (let i = 0; i < bodies.length; i += 1) {
      for (let j = i + 1; j < bodies.length; j += 1) {
        const a = bodies[i];
        const b = bodies[j];
        if (a.static && b.static) continue;
        if (a.sleeping && b.sleeping) continue;
        if (a.frozen && b.frozen) continue;
        const contacts = findContacts(a, b);
        for (const c of contacts) {
          if (a.sleeping) wakeBody(a);
          if (b.sleeping) wakeBody(b);
          totalImpact += resolveContact(c);
        }
      }
    }
  }
  // Sleep: bodies barely moving for a while rest until touched again.
  for (const body of world.bodies) {
    if (body.static || body.frozen || body.sleeping) continue;
    const speed = Math.hypot(body.vx, body.vy) + Math.abs(body.angVel) * 20;
    if (speed < 6) {
      body.sleepTimer += dt;
      if (body.sleepTimer > 0.9) {
        body.sleeping = true;
        body.vx = 0; body.vy = 0; body.angVel = 0;
      }
    } else {
      body.sleepTimer = 0;
    }
  }
  return totalImpact;
}

export function wakeBody(body) {
  body.sleeping = false;
  body.sleepTimer = 0;
}

/** Wake every body near a point (used by booms, shakes, drags). */
export function wakeNear(world, x, y, radius) {
  for (const body of world.bodies) {
    if (body.static) continue;
    if (Math.hypot(body.x - x, body.y - y) < radius) wakeBody(body);
  }
}

/** Small deterministic RNG (mulberry32) for staged scenes. */
export function mulberry32(seed) {
  let t = seed >>> 0;
  return function random() {
    t += 0x6D2B79F5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
