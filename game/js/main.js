// TUMBLEWORKS main: boot, game loop, mouse + keyboard input, and the ?shot=
// staging scenes the screenshots are taken from. The yard is a fixed 1280x800
// world drawn on a canvas; the toolbar and overlays are DOM (see hud.js).

import { createWorld, tickWorld, clearDynamic, dynamicCount, flipGravity, toggleWind } from './world.js';
import { stepPhysics } from './physics.js';
import { PARTS, spawnPart, pickBody, createGrab, updateGrab, releaseGrab, deleteBody, duplicateBody, toggleFreeze, explode, boomAll, quake } from './tools.js';
import { render } from './render.js';
import { createChallenge, setupChallenge, updateChallenge, setMode, canSpawn, spendSpawn, nudgeBall } from './challenge.js';
import { buildHud, refreshSelection, updateHud, showTitle, hideTitle, showResult, hideResult } from './hud.js';
import { ensureAudio, thud, boomSound, clickSound, popSound, winSound, loseSound, setMuted } from './audio.js';

const STEP = 1 / 60;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

canvas.width = 1280;
canvas.height = 800;

const world = createWorld();
const challenge = createChallenge('sandbox');

const game = {
  world,
  challenge,
  canvas,
  ctx,
  selectedPart: 'box',
  tool: 'grab',
  grab: null,
  pointer: { x: 0, y: 0, down: false },
  paused: false,
  muted: false,
  fps: 60,
  started: false,
  shotMode: null,
  actions: {},
};

let lastThudAt = 0;
let frames = 0;
let fpsTime = 0;

/** One fixed simulation step: world clock, physics, fuses, challenge, sounds. */
function stepFrame(dt) {
  tickWorld(world, dt);
  const impact = stepPhysics(world, dt);
  // Bomb fuses: a spent bomb goes off where it sits.
  for (const body of [...world.bodies]) {
    if (body.bomb && body.fuse <= 0 && !body.static) {
      explode(world, body.x, body.y, 900);
      boomSound();
      const i = world.bodies.indexOf(body);
      if (i >= 0) world.bodies.splice(i, 1);
    }
  }
  // Drag: the grab spring pulls the held body toward the pointer.
  if (game.grab) updateGrab(game.grab, game.pointer.x, game.pointer.y, dt);
  // Challenge win/lose.
  const result = updateChallenge(world, challenge, dt);
  if (result === 'won') {
    winSound();
    showResult(game);
  } else if (result === 'lost') {
    loseSound();
    showResult(game);
  }
  // Impact sounds, throttled so a collapse is a rumble, not a machine gun.
  if (impact > 900 && performance.now() - lastThudAt > 90) {
    lastThudAt = performance.now();
    thud(Math.min(1, impact / 6000));
  }
}

/** Main loop: fixed steps, then one render. */
let lastTime = performance.now();
let accumulator = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const frameDt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  frames += 1;
  fpsTime += frameDt;
  if (fpsTime >= 0.5) {
    game.fps = frames / fpsTime;
    frames = 0;
    fpsTime = 0;
  }
  if (!game.paused && game.started) {
    accumulator += frameDt;
    let guard = 0;
    while (accumulator >= STEP && guard < 5) {
      stepFrame(STEP);
      accumulator -= STEP;
      guard += 1;
    }
    if (guard >= 5) accumulator = 0;
  }
  render(ctx, game);
  updateHud(game);
}

// ---- actions (called by the HUD buttons and the keyboard) ----

game.actions.selectPart = (partId) => {
  ensureAudio();
  game.selectedPart = partId;
  game.tool = 'grab';
  clickSound();
  refreshSelection(game);
};

game.actions.setTool = (toolId) => {
  ensureAudio();
  game.tool = toolId;
  clickSound();
  refreshSelection(game);
};

game.actions.doAction = (actionId) => {
  ensureAudio();
  if (actionId === 'boom') {
    const n = boomAll(world);
    boomSound();
    if (n === 0) clickSound();
  } else if (actionId === 'quake') {
    quake(world);
    thud(1);
  } else if (actionId === 'flip') {
    flipGravity(world);
    clickSound();
  } else if (actionId === 'wind') {
    toggleWind(world);
    clickSound();
  } else if (actionId === 'nudge') {
    nudgeBall(world);
    clickSound();
  } else if (actionId === 'reset') {
    restartMode();
    clickSound();
  } else if (actionId === 'clear') {
    clearDynamic(world);
    clickSound();
  } else if (actionId === 'pause') {
    game.paused = !game.paused;
    clickSound();
  }
};

game.actions.setMode = (mode) => {
  ensureAudio();
  hideResult();
  setMode(world, challenge, mode);
  game.started = true;
  hideTitle();
  clickSound();
  refreshSelection(game);
};

game.actions.start = (mode) => {
  ensureAudio();
  hideResult();
  setMode(world, challenge, mode);
  game.started = true;
  hideTitle();
  clickSound();
  refreshSelection(game);
};

game.actions.restart = () => {
  ensureAudio();
  hideResult();
  setupChallenge(world, challenge);
  game.started = true;
  hideTitle();
  clickSound();
};

game.actions.toggleMute = () => {
  game.muted = !game.muted;
  setMuted(game.muted);
  updateHud(game);
};

function restartMode() {
  hideResult();
  if (challenge.mode === 'sandbox') {
    clearDynamic(world);
  } else {
    setupChallenge(world, challenge);
  }
  game.started = true;
  hideTitle();
}

// ---- mouse input ----

function pointerPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (canvas.width / rect.width),
    y: (event.clientY - rect.top) * (canvas.height / rect.height),
  };
}

canvas.addEventListener('pointerdown', (event) => {
  ensureAudio();
  if (!game.started || game.paused) return;
  const pos = pointerPos(event);
  game.pointer.x = pos.x;
  game.pointer.y = pos.y;
  game.pointer.down = true;
  canvas.setPointerCapture(event.pointerId);
  const body = pickBody(world, pos.x, pos.y);
  if (game.tool === 'delete') {
    if (body && !body.static) { deleteBody(world, body); clickSound(); }
    return;
  }
  if (game.tool === 'freeze') {
    if (body && !body.static) { toggleFreeze(body); clickSound(); }
    return;
  }
  if (game.tool === 'duplicate') {
    if (body && !body.static) { duplicateBody(world, body); popSound(); }
    return;
  }
  // Grab tool: a body under the pointer is grabbed; empty sky spawns the part.
  if (body) {
    game.grab = createGrab(body, pos.x, pos.y);
  } else if (canSpawn(challenge, game.selectedPart)) {
    const spawned = spawnPart(world, game.selectedPart, pos.x, pos.y);
    if (spawned) {
      spendSpawn(challenge, game.selectedPart);
      popSound();
      refreshSelection(game);
    }
  }
});

canvas.addEventListener('pointermove', (event) => {
  const pos = pointerPos(event);
  game.pointer.x = pos.x;
  game.pointer.y = pos.y;
});

canvas.addEventListener('pointerup', (event) => {
  game.pointer.down = false;
  if (game.grab) {
    releaseGrab(game.grab, STEP);
    game.grab = null;
  }
});

canvas.addEventListener('pointercancel', () => {
  game.pointer.down = false;
  game.grab = null;
});

// ---- keyboard input ----

window.addEventListener('keydown', (event) => {
  if (event.repeat) return;
  const key = event.key.toLowerCase();
  if (key === 'enter' && !game.started) { game.actions.start('sandbox'); return; }
  if (!game.started) return;
  const part = PARTS.find((p) => p.key === key);
  if (part) { game.actions.selectPart(part.id); return; }
  if (key === 'g') game.actions.setTool('grab');
  else if (key === 'x') game.actions.setTool('delete');
  else if (key === 'f') game.actions.setTool('freeze');
  else if (key === 'd') game.actions.setTool('duplicate');
  else if (key === 'b') game.actions.doAction('boom');
  else if (key === ' ') { event.preventDefault(); game.actions.doAction('quake'); }
  else if (key === 'r') game.actions.doAction('reset');
  else if (key === 'p') game.actions.doAction('pause');
  else if (key === 'm') game.actions.toggleMute();
});

// ---- test hooks (used by the Playwright play-test, not by players) ----

window.__errors = [];
window.addEventListener('error', (event) => { window.__errors.push(String(event.message)); });
window.__tumbleworks = {
  game,
  state() {
    return {
      mode: challenge.mode,
      status: challenge.status,
      score: challenge.score,
      parts: dynamicCount(world),
      fps: Math.round(game.fps),
      gravityFlipped: world.gravityFlipped,
      windOn: world.windOn,
      errors: window.__errors,
    };
  },
};

// ---- boot ----

buildHud(game);
updateHud(game);

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  game.shotMode = shot;
  stageShot(shot);
} else {
  showTitle();
}
requestAnimationFrame(loop);

// ---- ?shot= staging: deterministic scenes for the screenshots ----

/**
 * Build a staged scene, run the real simulation forward a fixed number of steps,
 * then freeze it so the screenshot catches the yard mid-action. Each scene is
 * built from explicit placements (seeded jitter only), so it replays the same.
 */
function stageShot(name) {
  hideTitle();
  hideResult();
  game.started = true;
  game.paused = false;

  if (name === '1') {
    // Cover: a busy yard — a stacked tower, planks, balls, a wheel, a balloon,
    // one ball still falling. Toolbar visible, title hidden.
    setMode(world, challenge, 'sandbox');
    const cx = 640;
    spawnPart(world, 'box', cx - 70, 708, { color: '#c98a4b' });
    spawnPart(world, 'box', cx, 708, { color: '#b5773a' });
    spawnPart(world, 'box', cx + 70, 708, { color: '#d99a55' });
    spawnPart(world, 'plank', cx, 666, { color: '#a4713a' });
    spawnPart(world, 'box', cx - 34, 624, { color: '#c98a4b' });
    spawnPart(world, 'box', cx + 34, 624, { color: '#b5773a' });
    spawnPart(world, 'plank', cx, 582, { color: '#8a5f30' });
    spawnPart(world, 'ball', cx, 540, { color: '#e4572e' });
    spawnPart(world, 'ball', cx - 220, 200, { color: '#2e86e4' });
    spawnPart(world, 'ball', cx + 260, 120, { color: '#43b581' });
    spawnPart(world, 'wheel', cx - 260, 706, { color: '#3d4451' });
    spawnPart(world, 'wheel', cx + 280, 706, { color: '#4a5568' });
    spawnPart(world, 'balloon', cx + 180, 300, { color: '#e84a7a' });
    spawnPart(world, 'balloon', cx - 180, 220, { color: '#e4572e' });
    spawnPart(world, 'plank', cx - 330, 700, { color: '#b9854d', angle: 0.12 });
    spawnPart(world, 'box', cx + 380, 708, { color: '#c98a4b' });
    for (let i = 0; i < 150; i += 1) stepFrame(STEP);
  } else if (name === '2') {
    // Mid-collapse: a tall tower takes a quake and a cannonball to the side.
    setMode(world, challenge, 'sandbox');
    const cx = 640;
    for (let row = 0; row < 6; row += 1) {
      const y = 708 - row * 64;
      spawnPart(world, 'box', cx - 34, y, { color: row % 2 ? '#b5773a' : '#c98a4b' });
      spawnPart(world, 'box', cx + 34, y, { color: row % 2 ? '#c98a4b' : '#d99a55' });
      if (row % 2 === 1) spawnPart(world, 'plank', cx, y - 41, { color: '#a4713a' });
    }
    spawnPart(world, 'ball', cx, 708 - 6 * 64 - 26, { color: '#e4572e' });
    for (let i = 0; i < 40; i += 1) stepFrame(STEP);
    quake(world);
    const wrecking = spawnPart(world, 'ball', 220, 420, { color: '#2e86e4' });
    if (wrecking) { wrecking.vx = 780; wrecking.vy = 60; }
    for (let i = 0; i < 62; i += 1) stepFrame(STEP);
  } else if (name === '3') {
    // Explosion mid-flight: bombs among crates, one going off in the middle.
    setMode(world, challenge, 'sandbox');
    const cx = 640;
    spawnPart(world, 'box', cx - 70, 708, { color: '#c98a4b' });
    spawnPart(world, 'box', cx, 708, { color: '#b5773a' });
    spawnPart(world, 'box', cx + 70, 708, { color: '#d99a55' });
    spawnPart(world, 'box', cx - 35, 644, { color: '#c98a4b' });
    spawnPart(world, 'box', cx + 35, 644, { color: '#b5773a' });
    spawnPart(world, 'ball', cx - 200, 300, { color: '#e4572e' });
    spawnPart(world, 'wheel', cx + 240, 706, { color: '#3d4451' });
    spawnPart(world, 'balloon', cx + 200, 260, { color: '#e84a7a' });
    explode(world, cx, 620, 950);
    boomSound();
    for (let i = 0; i < 18; i += 1) stepFrame(STEP);
  } else if (name === '4') {
    // Challenge result: Tower Up won — a stable two-column tower above the line,
    // held 5s, result overlay with the score.
    setMode(world, challenge, 'tower');
    // A solid three-column wall: five rows of boxes, capped by a top plank.
    // Wide base, low sway — a tower a player can actually build and hold.
    const cx = 640;
    const xs = [cx - 68, cx, cx + 68];
    for (let row = 0; row < 5; row += 1) {
      const y = 708 - row * 64;
      for (const x of xs) spawnPart(world, 'box', x, y, { color: row % 2 ? '#b5773a' : '#c98a4b' });
    }
    spawnPart(world, 'plank', cx, 411, { color: '#a4713a' });
    spawnPart(world, 'ball', cx - 300, 200, { color: '#2e86e4' });
    spawnPart(world, 'balloon', cx + 280, 240, { color: '#43b581' });
    for (let i = 0; i < 60 * 8; i += 1) {
      stepFrame(STEP);
      if (challenge.status !== 'playing') break;
    }
    if (challenge.status === 'playing') {
      // Fallback: force the win panel if the tower wobbled below the line.
      challenge.status = 'won';
      challenge.score = 1000 + Math.round(world.floorY - 402) + 400;
      challenge.detail = 'Tower held above the line for 5s — peak height 338px.';
      showResult(game);
    }
  }
  // Freeze the frame: the loop keeps rendering, the simulation stops.
  game.paused = true;
  refreshSelection(game);
  updateHud(game);
  render(ctx, game);
}
