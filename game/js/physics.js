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
  // Bounding radius for the cheap broadphase reject in stepPhysics.
  body.boundR = isCircleKind(body.kind) ? body.r : Math.hypot(body.w, body.h) / 2;
  return body;
}

function isCircleKind(kind) {
  return kind === 'ball' || kind === 'wheel' || kind === 'balloon' || kind === 'bomb';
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
  // Box vs box: the separating-axis test gives the one true contact normal
  // (a corner sitting exactly on an edge must not invent a sideways normal),
  // and every corner of one box inside the other is a contact point on it.
  const sat = satBoxBox(a, b);
  if (!sat) return contacts;
  for (const corner of boxCorners(a)) {
    if (pointInBox(b, corner)) contacts.push({ a, b, px: corner.x, py: corner.y, nx: sat.nx, ny: sat.ny, depth: sat.depth });
  }
  for (const corner of boxCorners(b)) {
    if (pointInBox(a, corner)) contacts.push({ a, b, px: corner.x, py: corner.y, nx: sat.nx, ny: sat.ny, depth: sat.depth });
  }
  // Edge crossing with no vertex inside (an X): fall back to the midpoint.
  if (contacts.length === 0) {
    contacts.push({ a, b, px: (a.x + b.x) / 2, py: (a.y + b.y) / 2, nx: sat.nx, ny: sat.ny, depth: sat.depth });
  }
  return contacts;
}

/**
 * Separating-axis test for two oriented boxes. Returns the minimum-penetration
 * axis oriented from a toward b, with its overlap depth — or null when separated.
 */
function satBoxBox(a, b) {
  const axes = [
    { x: Math.cos(a.angle), y: Math.sin(a.angle) },
    { x: -Math.sin(a.angle), y: Math.cos(a.angle) },
    { x: Math.cos(b.angle), y: Math.sin(b.angle) },
    { x: -Math.sin(b.angle), y: Math.cos(b.angle) },
  ];
  const ca = boxCorners(a);
  const cb = boxCorners(b);
  let minOverlap = Infinity;
  let minAxis = null;
  for (const axis of axes) {
    let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
    for (const p of ca) { const v = p.x * axis.x + p.y * axis.y; if (v < minA) minA = v; if (v > maxA) maxA = v; }
    for (const p of cb) { const v = p.x * axis.x + p.y * axis.y; if (v < minB) minB = v; if (v > maxB) maxB = v; }
    const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
    if (overlap <= 0) return null;
    if (overlap < minOverlap) { minOverlap = overlap; minAxis = axis; }
  }
  let nx = minAxis.x;
  let ny = minAxis.y;
  if ((b.x - a.x) * nx + (b.y - a.y) * ny < 0) { nx = -nx; ny = -ny; }
  return { nx, ny, depth: minOverlap };
}

function circleBoxContacts(circle, box) {
  const closest = closestPointOnBox(box, circle);
  const dx = circle.x - closest.x;
  const dy = circle.y - closest.y;
  const dist = Math.hypot(dx, dy);
  if (dist < circle.r) {
    if (dist > 0.0001) {
      // Normal points from the circle (a) toward the box (b).
      return [{ a: circle, b: box, px: closest.x, py: closest.y, nx: -dx / dist, ny: -dy / dist, depth: circle.r - dist }];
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

/** Wake a sleeping body only for a real hit: a fast mover, or a deep new
 * penetration. A body merely resting on it (floor contact, a settled stack)
 * must not wake it every step, or nothing ever sleeps. */
function shouldWake(other, contact) {
  if (other.static) return false;
  const speed = Math.hypot(other.vx, other.vy) + Math.abs(other.angVel) * 20;
  return speed > 40 || contact.depth > 4;
}

/** Resolve one contact with an impulse, friction and positional correction.
 * `share` is how many contacts this pair has: the positional correction is split
 * across them, or a face with four corner contacts over-corrects fourfold and
 * the stack jitters itself apart. */
export function resolveContact(c, restitutionScale = 1, share = 1) {
  const { a, b } = c;
  // A sleeping body acts as an immovable support until something wakes it.
  const aIM = a.sleeping ? 0 : a.invMass;
  const aII = a.sleeping ? 0 : a.invInertia;
  const bIM = b.sleeping ? 0 : b.invMass;
  const bII = b.sleeping ? 0 : b.invInertia;
  if (aIM === 0 && bIM === 0) return 0;
  const va = pointVelocity(a, c.px, c.py);
  const vb = pointVelocity(b, c.px, c.py);
  const rvx = vb.x - va.x;
  const rvy = vb.y - va.y;
  const vn = rvx * c.nx + rvy * c.ny;
  let impact = 0;
  if (vn < 0) {
    // Restitution only for a real impact: slow settling contacts must not bounce.
    const e = -vn > 60 ? Math.min(a.restitution, b.restitution) * restitutionScale : 0;
    const raCrossN = (c.px - a.x) * c.ny - (c.py - a.y) * c.nx;
    const rbCrossN = (c.px - b.x) * c.ny - (c.py - b.y) * c.nx;
    const kn = aIM + bIM + aII * raCrossN * raCrossN + bII * rbCrossN * rbCrossN;
    const jn = -(1 + e) * vn / kn;
    impact = Math.abs(jn);
    applyImpulseTo(a, aIM, aII, -jn * c.nx, -jn * c.ny, c.px, c.py);
    applyImpulseTo(b, bIM, bII, jn * c.nx, jn * c.ny, c.px, c.py);
    // Friction: Coulomb, along the tangent.
    const tx = -c.ny;
    const ty = c.nx;
    const va2 = pointVelocity(a, c.px, c.py);
    const vb2 = pointVelocity(b, c.px, c.py);
    const vt = (vb2.x - va2.x) * tx + (vb2.y - va2.y) * ty;
    const raCrossT = (c.px - a.x) * ty - (c.py - a.y) * tx;
    const rbCrossT = (c.px - b.x) * ty - (c.py - b.y) * tx;
    const kt = aIM + bIM + aII * raCrossT * raCrossT + bII * rbCrossT * rbCrossT;
    const mu = Math.sqrt(a.friction * b.friction);
    let jt = -vt / kt;
    jt = Math.max(-jn * mu, Math.min(jn * mu, jt));
    applyImpulseTo(a, aIM, aII, -jt * tx, -jt * ty, c.px, c.py);
    applyImpulseTo(b, bIM, bII, jt * tx, jt * ty, c.px, c.py);
  }
  // Positional correction (split impulse style, Baumgarte-ish), shared across
  // the pair's contacts so one face does not correct several times over.
  const percent = 0.2;
  const slop = 0.5;
  const corr = Math.max(c.depth - slop, 0) / (aIM + bIM) * percent / share;
  if (corr > 0) {
    a.x -= c.nx * corr * aIM;
    a.y -= c.ny * corr * aIM;
    b.x += c.nx * corr * bIM;
    b.y += c.ny * corr * bIM;
  }
  return impact;
}

/** Apply an impulse with explicit inverse mass/inertia (0 = immovable). */
function applyImpulseTo(body, invMass, invInertia, jx, jy, px, py) {
  if (invMass === 0) return;
  body.vx += jx * invMass;
  body.vy += jy * invMass;
  const rx = px - body.x;
  const ry = py - body.y;
  body.angVel += invInertia * (rx * jy - ry * jx);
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
    body.angVel *= 0.98;
    if (body.bomb && body.fuse > 0) body.fuse -= dt;
  }
  for (const body of world.bodies) {
    if (body.static || body.frozen || body.sleeping) continue;
    body.x += body.vx * dt;
    body.y += body.vy * dt;
    body.angle += body.angVel * dt;
  }
  // Solve contacts several times for stable stacks (cheap: pairs are rejected
  // first by bounding circle, so the full test only runs on near neighbours).
  for (let iter = 0; iter < 10; iter += 1) {
    const bodies = world.bodies;
    for (let i = 0; i < bodies.length; i += 1) {
      for (let j = i + 1; j < bodies.length; j += 1) {
        const a = bodies[i];
        const b = bodies[j];
        if (a.static && b.static) continue;
        if (a.sleeping && b.sleeping) continue;
        if (a.frozen && b.frozen) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const reach = (a.boundR ?? 100) + (b.boundR ?? 100);
        if (dx * dx + dy * dy > reach * reach) continue;
        const contacts = findContacts(a, b);
        for (const c of contacts) {
          if (a.sleeping && shouldWake(b, c)) wakeBody(a);
          if (b.sleeping && shouldWake(a, c)) wakeBody(b);
          totalImpact += resolveContact(c, 1, contacts.length);
        }
      }
    }
  }
  // Sleep: bodies barely moving for a while rest until touched again. Bombs
  // never sleep: their fuse must keep ticking down to the explosion.
  for (const body of world.bodies) {
    if (body.static || body.frozen || body.sleeping || body.bomb) continue;
    const speed = Math.hypot(body.vx, body.vy) + Math.abs(body.angVel) * 20;
    if (speed < 40) body.angVel *= 0.7;
    if (speed < 10) {
      body.sleepTimer += dt;
      if (body.sleepTimer > 0.7) {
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
