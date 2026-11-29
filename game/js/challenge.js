// TUMBLEWORKS challenges: three goals beyond free play — Tower Up, Knockdown and
// Bridge Gap. Each mode sets up its furniture, watches the win/lose conditions
// every frame, and reports a result with a score.

import { createBody, wakeBody } from './physics.js';
import { addPlatform, clearDynamic, towerTopY } from './world.js';
import { spawnPart } from './tools.js';

export const CHALLENGES = [
  { id: 'tower', name: 'Tower Up', desc: 'Stack a tower above the gold line and hold it 5s.' },
  { id: 'knockdown', name: 'Knockdown', desc: 'Knock every target crate off the platform. 3 bombs, 5 balls.' },
  { id: 'bridge', name: 'Bridge Gap', desc: 'Bridge the gap so the ball rolls to the flag. 6 planks.' },
];

/** Fresh challenge state for a mode. */
export function createChallenge(mode = 'sandbox') {
  return {
    mode,
    status: 'playing', // 'playing' | 'won' | 'lost'
    timer: 0,
    holdTime: 0,
    timeLimit: 0,
    score: 0,
    detail: '',
    bombsLeft: 0,
    ballsLeft: 0,
    planksLeft: 0,
    resultAt: 0,
  };
}

/** Build a mode's furniture and starting bodies in the world. */
export function setupChallenge(world, challenge) {
  clearDynamic(world);
  world.targetLineY = null;
  world.gap = null;
  world.flag = null;
  world.platform = null;
  challenge.status = 'playing';
  challenge.timer = 0;
  challenge.holdTime = 0;
  challenge.score = 0;
  challenge.detail = '';

  if (challenge.mode === 'tower') {
    world.targetLineY = world.floorY - 330;
    challenge.timeLimit = 120;
    // A starter base so the player is building, not staring at an empty yard.
    spawnPart(world, 'box', world.width / 2 - 34, world.floorY - 32, { color: '#c98a4b' });
    spawnPart(world, 'box', world.width / 2 + 34, world.floorY - 32, { color: '#b5773a' });
    spawnPart(world, 'plank', world.width / 2, world.floorY - 74, { color: '#a4713a' });
    return;
  }

  if (challenge.mode === 'knockdown') {
    addPlatform(world, world.width / 2, 470, 460, 22);
    challenge.bombsLeft = 3;
    challenge.ballsLeft = 5;
    challenge.timeLimit = 90;
    // A pyramid of target crates on the platform.
    const px = world.width / 2;
    const py = 470 - 11;
    const mk = (x, y) => {
      const crate = createBody('crate', x, y, { w: 58, h: 58, density: 1.0, restitution: 0.1, friction: 0.6, material: 'crate' });
      world.bodies.push(crate);
      return crate;
    };
    mk(px - 62, py - 29); mk(px, py - 29); mk(px + 62, py - 29);
    mk(px - 31, py - 87); mk(px + 31, py - 87);
    mk(px, py - 145);
    return;
  }

  if (challenge.mode === 'bridge') {
    world.gap = { x0: 560, x1: 760 };
    world.flag = { x: 900, y: world.floorY };
    challenge.planksLeft = 6;
    challenge.timeLimit = 120;
    // The ball waits on the left; the player bridges the gap, then rolls it over.
    const ball = createBody('ball', 300, world.floorY - 27, { r: 26, density: 1.0, restitution: 0.4, friction: 0.4, color: '#e4572e' });
    world.bodies.push(ball);
    return;
  }
}

/** Is a body a target crate still standing on the platform? */
function crateOnPlatform(world, body) {
  if (body.kind !== 'crate' || !world.platform) return false;
  const p = world.platform;
  return body.y < p.y + 60 && Math.abs(body.x - p.x) < p.w / 2 + 40 && body.y > p.y - 260;
}

/** Check win/lose conditions once per frame. Returns 'won' | 'lost' | null. */
export function updateChallenge(world, challenge, dt, events) {
  if (challenge.status !== 'playing') return null;
  challenge.timer += dt;

  if (challenge.timer > challenge.timeLimit) {
    return finish(challenge, 'lost', 0, `Time ran out after ${challenge.timeLimit}s.`);
  }

  if (challenge.mode === 'tower') {
    const top = towerTopY(world);
    const height = Math.max(0, world.floorY - top);
    challenge.score = Math.round(height);
    if (top <= world.targetLineY) {
      challenge.holdTime += dt;
      if (challenge.holdTime >= 5) {
        return finish(challenge, 'won', 1000 + Math.round(height) + Math.max(0, 120 - Math.round(challenge.timer)) * 5,
          `Tower held above the line for 5s — peak height ${Math.round(height)}px in ${challenge.timer.toFixed(1)}s.`);
      }
    } else {
      challenge.holdTime = 0;
    }
    return null;
  }

  if (challenge.mode === 'knockdown') {
    const left = world.bodies.filter((b) => crateOnPlatform(world, b)).length;
    challenge.score = (6 - left) * 150;
    if (left === 0) {
      return finish(challenge, 'won', 900 + challenge.bombsLeft * 120 + challenge.ballsLeft * 60 + Math.max(0, 90 - Math.round(challenge.timer)) * 5,
        `All 6 target crates knocked off in ${challenge.timer.toFixed(1)}s — ${challenge.bombsLeft} bombs and ${challenge.ballsLeft} balls to spare.`);
    }
    if (challenge.bombsLeft === 0 && challenge.ballsLeft === 0) {
      const moving = world.bodies.some((b) => !b.static && !b.sleeping && Math.hypot(b.vx, b.vy) > 30);
      if (!moving) return finish(challenge, 'lost', challenge.score, `${left} crate${left > 1 ? 's' : ''} still standing and no bombs or balls left.`);
    }
    return null;
  }

  if (challenge.mode === 'bridge') {
    const ball = world.bodies.find((b) => b.kind === 'ball' && !b.static);
    if (ball && world.flag && Math.abs(ball.x - world.flag.x) < 70 && ball.y > world.floorY - 90) {
      return finish(challenge, 'won', 900 + challenge.planksLeft * 100 + Math.max(0, 120 - Math.round(challenge.timer)) * 5,
        `The ball reached the flag in ${challenge.timer.toFixed(1)}s with ${challenge.planksLeft} planks to spare.`);
    }
    if (ball && ball.y > world.floorY + 120) {
      return finish(challenge, 'lost', 0, 'The ball fell into the gap. Try a sturdier bridge.');
    }
    return null;
  }
  return null;
}

function finish(challenge, status, score, detail) {
  challenge.status = status;
  challenge.score = score;
  challenge.detail = detail;
  challenge.resultAt = Date.now();
  return status;
}

/** Restart the current challenge from scratch. */
export function restartChallenge(world, challenge) {
  setupChallenge(world, challenge);
}

/** Switch to a new mode (or back to sandbox) and set it up. */
export function setMode(world, challenge, mode) {
  challenge.mode = mode;
  if (mode === 'sandbox') {
    clearDynamic(world);
    world.targetLineY = null;
    world.gap = null;
    world.flag = null;
    world.platform = null;
    challenge.status = 'playing';
    challenge.timer = 0;
    challenge.score = 0;
    challenge.detail = '';
    return;
  }
  setupChallenge(world, challenge);
}

/** Can the player spawn this part right now under the mode's limits? */
export function canSpawn(challenge, partId) {
  if (challenge.mode === 'knockdown') {
    if (partId === 'bomb') return challenge.bombsLeft > 0;
    if (partId === 'ball') return challenge.ballsLeft > 0;
    return false;
  }
  if (challenge.mode === 'bridge') {
    if (partId === 'plank') return challenge.planksLeft > 0;
    if (partId === 'ball') return false;
    return false;
  }
  return true;
}

/** Deduct one use of a limited part. */
export function spendSpawn(challenge, partId) {
  if (challenge.mode === 'knockdown') {
    if (partId === 'bomb') challenge.bombsLeft -= 1;
    if (partId === 'ball') challenge.ballsLeft -= 1;
  }
  if (challenge.mode === 'bridge' && partId === 'plank') challenge.planksLeft -= 1;
}

/** Wake the bridge ball so it starts rolling (player nudge). */
export function nudgeBall(world) {
  const ball = world.bodies.find((b) => b.kind === 'ball' && !b.static);
  if (ball) {
    wakeBody(ball);
    ball.vx += 260;
  }
}
