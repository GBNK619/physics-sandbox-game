// TUMBLEWORKS HUD: the DOM toolbar, status bar, title screen and result screen.
// Canvas draws the yard; the DOM draws the controls, so both stay crisp.

import { PARTS } from './tools.js';
import { CHALLENGES } from './challenge.js';

const TOOL_DEFS = [
  { id: 'grab', name: 'Grab', key: 'G', hint: 'Drag & throw parts' },
  { id: 'delete', name: 'Delete', key: 'X', hint: 'Click a part to remove it' },
  { id: 'freeze', name: 'Freeze', key: 'F', hint: 'Click a part to hang it in the air' },
  { id: 'duplicate', name: 'Duplicate', key: 'D', hint: 'Click a part to copy it' },
];

const ACTION_DEFS = [
  { id: 'boom', name: '💥 BOOM', cls: 'action-boom', hint: 'Detonate all bombs' },
  { id: 'quake', name: 'Quake', cls: '', hint: 'Shake the whole yard' },
  { id: 'flip', name: 'Flip Gravity', cls: '', hint: 'Gravity up / down' },
  { id: 'wind', name: 'Wind', cls: '', hint: 'Toggle the wind' },
  { id: 'nudge', name: 'Roll Ball', cls: '', hint: 'Bridge mode: nudge the ball' },
  { id: 'reset', name: 'Reset', cls: '', hint: 'Restart this mode' },
  { id: 'clear', name: 'Clear', cls: '', hint: 'Remove all loose parts' },
  { id: 'pause', name: 'Pause', cls: '', hint: 'Pause the simulation' },
];

/** Build the toolbar and HUD DOM once. `game.actions` carries the callbacks. */
export function buildHud(game) {
  const bar = document.getElementById('toolbar');
  bar.innerHTML = '';

  const brand = document.createElement('div');
  brand.className = 'brand';
  brand.innerHTML = '<span class="brand-mark">▣</span> TUMBLEWORKS <span class="brand-sub">Gravity Yard</span>';
  bar.appendChild(brand);

  const spawnGroup = document.createElement('div');
  spawnGroup.className = 'group';
  spawnGroup.id = 'spawn-group';
  const spawnLabel = document.createElement('span');
  spawnLabel.className = 'group-label';
  spawnLabel.textContent = 'SPAWN';
  spawnGroup.appendChild(spawnLabel);
  for (const part of PARTS) {
    const btn = document.createElement('button');
    btn.className = 'tool-btn spawn-btn';
    btn.dataset.part = part.id;
    btn.title = `${part.name}  [${part.key}]`;
    btn.innerHTML = `<span class="swatch" style="background:${part.color}"></span>${part.name}<span class="key">${part.key}</span>`;
    btn.addEventListener('click', () => game.actions.selectPart(part.id));
    spawnGroup.appendChild(btn);
  }
  bar.appendChild(spawnGroup);

  const toolGroup = document.createElement('div');
  toolGroup.className = 'group';
  toolGroup.id = 'tool-group';
  const toolLabel = document.createElement('span');
  toolLabel.className = 'group-label';
  toolLabel.textContent = 'TOOL';
  toolGroup.appendChild(toolLabel);
  for (const tool of TOOL_DEFS) {
    const btn = document.createElement('button');
    btn.className = 'tool-btn';
    btn.dataset.tool = tool.id;
    btn.title = `${tool.name}  [${tool.key}] — ${tool.hint}`;
    btn.innerHTML = `${tool.name}<span class="key">${tool.key}</span>`;
    btn.addEventListener('click', () => game.actions.setTool(tool.id));
    toolGroup.appendChild(btn);
  }
  bar.appendChild(toolGroup);

  const actionGroup = document.createElement('div');
  actionGroup.className = 'group';
  actionGroup.id = 'action-group';
  for (const action of ACTION_DEFS) {
    const btn = document.createElement('button');
    btn.className = `tool-btn action-btn ${action.cls}`;
    btn.dataset.action = action.id;
    btn.title = action.hint;
    btn.textContent = action.name;
    btn.addEventListener('click', () => game.actions.doAction(action.id));
    actionGroup.appendChild(btn);
  }
  bar.appendChild(actionGroup);

  const modeGroup = document.createElement('div');
  modeGroup.className = 'group mode-group';
  const modeLabel = document.createElement('span');
  modeLabel.className = 'group-label';
  modeLabel.textContent = 'MODE';
  modeGroup.appendChild(modeLabel);
  const select = document.createElement('select');
  select.id = 'mode-select';
  select.setAttribute('aria-label', 'Game mode');
  const sandboxOpt = document.createElement('option');
  sandboxOpt.value = 'sandbox';
  sandboxOpt.textContent = 'Sandbox — free play';
  select.appendChild(sandboxOpt);
  for (const c of CHALLENGES) {
    const opt = document.createElement('option');
    opt.value = c.id;
    opt.textContent = `Challenge — ${c.name}`;
    select.appendChild(opt);
  }
  select.addEventListener('change', () => game.actions.setMode(select.value));
  modeGroup.appendChild(select);
  bar.appendChild(modeGroup);

  const muteBtn = document.createElement('button');
  muteBtn.className = 'tool-btn';
  muteBtn.id = 'mute-btn';
  muteBtn.textContent = '🔊 Sound';
  muteBtn.title = 'Toggle sound [M]';
  muteBtn.addEventListener('click', () => game.actions.toggleMute());
  bar.appendChild(muteBtn);

  buildTitleScreen(game);
  buildResultScreen(game);
  refreshSelection(game);
}

/** Highlight the selected spawn part and tool. */
export function refreshSelection(game) {
  document.querySelectorAll('#spawn-group .spawn-btn').forEach((btn) => {
    btn.classList.toggle('selected', btn.dataset.part === game.selectedPart);
    btn.classList.toggle('disabled', game.challenge.mode !== 'sandbox' && !limitedPartAllowed(game, btn.dataset.part));
  });
  document.querySelectorAll('#tool-group .tool-btn').forEach((btn) => {
    btn.classList.toggle('selected', btn.dataset.tool === game.tool);
  });
  const select = document.getElementById('mode-select');
  if (select) select.value = game.challenge.mode;
}

function limitedPartAllowed(game, partId) {
  if (game.challenge.mode === 'knockdown') return partId === 'bomb' || partId === 'ball';
  if (game.challenge.mode === 'bridge') return partId === 'plank';
  return true;
}

/** Update the status bar: objects, FPS, gravity, mode, challenge score/limits. */
export function updateHud(game) {
  const world = game.world;
  const challenge = game.challenge;
  const dynamic = world.bodies.filter((b) => !b.static).length;
  const el = document.getElementById('hud');
  const parts = [];
  parts.push(`<span><b>${dynamic}</b> parts</span>`);
  parts.push(`<span><b>${Math.round(game.fps)}</b> FPS</span>`);
  parts.push(`<span>Gravity: <b>${world.gravityFlipped ? '↑ UP' : '↓ DOWN'}</b></span>`);
  if (world.windOn) parts.push(`<span>Wind: <b>${world.wind >= 0 ? '→' : '←'} ${Math.round(Math.abs(world.wind))}</b></span>`);
  if (challenge.mode === 'sandbox') {
    parts.push('<span>Mode: <b>Sandbox</b> — build anything, break it, rebuild it</span>');
  } else {
    const c = CHALLENGES.find((x) => x.id === challenge.mode);
    const left = Math.max(0, challenge.timeLimit - challenge.timer);
    parts.push(`<span>Mode: <b>${c.name}</b> · Score <b>${challenge.score}</b> · <b>${Math.ceil(left)}s</b> left</span>`);
    if (challenge.mode === 'tower' && challenge.holdTime > 0) {
      parts.push(`<span class="hold">HOLDING… ${challenge.holdTime.toFixed(1)}s / 5s</span>`);
    }
    if (challenge.mode === 'knockdown') {
      parts.push(`<span>💣 ${challenge.bombsLeft} · ⚪ ${challenge.ballsLeft}</span>`);
    }
    if (challenge.mode === 'bridge') {
      parts.push(`<span>Planks left: <b>${challenge.planksLeft}</b></span>`);
    }
    parts.push(`<span class="hint">${c.desc}</span>`);
  }
  if (game.paused && !game.shotMode) parts.push('<span class="paused">⏸ PAUSED — press P to resume</span>');
  el.innerHTML = parts.join('<span class="sep">•</span>');
  const muteBtn = document.getElementById('mute-btn');
  if (muteBtn) muteBtn.textContent = game.muted ? '🔇 Muted' : '🔊 Sound';
}

/** Title screen overlay with the game name, how to play, and mode buttons. */
function buildTitleScreen(game) {
  const overlay = document.getElementById('title-screen');
  overlay.innerHTML = `
    <div class="panel">
      <div class="title-kicker">A PHYSICS SANDBOX</div>
      <h1>TUMBLE<span>WORKS</span></h1>
      <div class="title-sub">— Gravity Yard —</div>
      <p class="title-desc">Stack crates, roll wheels, float balloons and blow it all up.
      Real gravity, real collisions, real mess. Build a tower, knock one down,
      or bridge the gap — or just make a glorious pile.</p>
      <div class="title-buttons">
        <button class="big-btn primary" data-start="sandbox">▶ Sandbox — free play</button>
        <button class="big-btn" data-start="tower">🗼 Tower Up</button>
        <button class="big-btn" data-start="knockdown">💥 Knockdown</button>
        <button class="big-btn" data-start="bridge">🌉 Bridge Gap</button>
      </div>
      <p class="title-controls">Click a part, then click the yard to drop it · Drag any part to grab &amp; throw it ·
      1–6 spawn · G grab · X delete · F freeze · B boom · Space quake · R reset · P pause</p>
    </div>`;
  overlay.querySelectorAll('[data-start]').forEach((btn) => {
    btn.addEventListener('click', () => game.actions.start(btn.dataset.start));
  });
  overlay.classList.add('visible');
}

/** Result overlay shown when a challenge ends. */
function buildResultScreen(game) {
  const overlay = document.getElementById('result-screen');
  overlay.innerHTML = `
    <div class="panel result-panel">
      <div class="result-badge" id="result-badge"></div>
      <h2 id="result-title"></h2>
      <div class="result-score">SCORE <b id="result-score"></b></div>
      <p class="result-detail" id="result-detail"></p>
      <div class="title-buttons">
        <button class="big-btn primary" id="result-retry">↻ Try again</button>
        <button class="big-btn" id="result-sandbox">Sandbox — free play</button>
      </div>
    </div>`;
  document.getElementById('result-retry').addEventListener('click', () => game.actions.restart());
  document.getElementById('result-sandbox').addEventListener('click', () => game.actions.start('sandbox'));
}

export function showTitle() {
  document.getElementById('title-screen').classList.add('visible');
  document.getElementById('result-screen').classList.remove('visible');
}

export function hideTitle() {
  document.getElementById('title-screen').classList.remove('visible');
}

export function showResult(game) {
  const challenge = game.challenge;
  const won = challenge.status === 'won';
  document.getElementById('result-badge').textContent = won ? '★ YOU DID IT ★' : '✕ NOT YET';
  document.getElementById('result-badge').className = `result-badge ${won ? 'win' : 'lose'}`;
  document.getElementById('result-title').textContent = won ? 'CHALLENGE COMPLETE!' : 'CHALLENGE FAILED';
  document.getElementById('result-score').textContent = String(challenge.score);
  document.getElementById('result-detail').textContent = challenge.detail;
  document.getElementById('result-screen').classList.add('visible');
}

export function hideResult() {
  document.getElementById('result-screen').classList.remove('visible');
}
