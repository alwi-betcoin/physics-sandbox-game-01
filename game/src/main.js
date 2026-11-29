// Tumbleworks bootstrap: the game loop, the camera, the HUD wiring and the
// challenge switching. The physics lives in physics.js, the parts in
// parts.js, the drawing in render.js, the tools in tools.js.

import { buildBaseWorld, buildChallenge, updateChallenge, CHALLENGES, GROUND_Y, WORLD_WIDTH } from './world.js';
import { drawBackground, drawStatics, drawPart, drawEffects, drawChallengeOverlay, drawGhost } from './render.js';
import { TOOLS, ToolController } from './tools.js';
import { SoundBank } from './audio.js';
import { buildShotScene, tickBombs } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const hud = {
  challenge: document.getElementById('hud-challenge'),
  score: document.getElementById('hud-score'),
  message: document.getElementById('hud-message'),
  hint: document.getElementById('hud-hint'),
};
const toolbarEl = document.getElementById('toolbar');
const challengeEl = document.getElementById('challenge-select');

const params = new URLSearchParams(window.location.search);
const shotMode = params.get('shot');
const shotSeed = Number(params.get('seed') || '1') || 1;

const game = {
  canvas,
  world: null,
  state: null,
  camera: { x: 0, y: 0, zoom: 1 },
  paused: false,
  sound: new SoundBank(),
  mouseWorld: { x: 0, y: 0 },
  tools: null,
  challengeId: 'knockdown',
  wonFanfarePlayed: false,
};

/** Fit the world into the window and centre it. */
function fitCamera() {
  const scale = Math.min(canvas.width / WORLD_WIDTH, canvas.height / 900);
  game.camera.zoom = scale;
  game.camera.x = (canvas.width - WORLD_WIDTH * scale) / 2;
  game.camera.y = (canvas.height - 900 * scale) / 2;
}

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  fitCamera();
  // In screenshot mode there is no animation loop: a late resize (the window
  // settling after load) clears the canvas, so repaint it right away.
  if (shotMode && game.world) render();
}
window.addEventListener('resize', resize);

/** (Re)build the world for the current challenge. */
function loadChallenge(id) {
  game.challengeId = id;
  game.world = buildBaseWorld();
  game.state = buildChallenge(game.world, id, 1);
  game.wonFanfarePlayed = false;
  hud.message.textContent = '';
  updateHud();
}

function updateHud() {
  const state = game.state;
  const def = CHALLENGES[game.challengeId];
  hud.challenge.textContent = `Tantangan: ${def.name}`;
  hud.hint.textContent = def.hint;
  if (!state) return;
  if (state.id === 'knockdown') {
    hud.score.textContent = `Target roboh: ${state.targetsDown}/${state.targets.length}`;
  } else if (state.id === 'tower') {
    hud.score.textContent = state.won
      ? 'Menara bertahan 5 dtk — MENANG!'
      : `Menara: tahan ${state.towerHold.toFixed(1)} / 5 dtk`;
  } else if (state.id === 'launch') {
    hud.score.textContent = `Jarak: ${state.launchDistance.toFixed(1)} m — terbaik ${state.bestDistance.toFixed(1)} m`;
  }
  if (state.won && !game.wonFanfarePlayed) {
    game.wonFanfarePlayed = true;
    hud.message.textContent = state.message;
    game.sound.fanfare();
    statusEl.textContent = state.message;
  }
}

function buildToolbar() {
  toolbarEl.innerHTML = '';
  for (const tool of TOOLS) {
    const button = document.createElement('button');
    button.className = 'tool';
    button.dataset.tool = tool.id;
    button.title = `${tool.label} — ${tool.hint} (tombol ${tool.key})`;
    button.innerHTML = `<span class="tool-key">${tool.key}</span><span class="tool-label">${tool.label}</span>`;
    button.addEventListener('click', () => game.tools.setTool(tool.id));
    toolbarEl.appendChild(button);
  }
  game.updateToolbar();
}

game.updateToolbar = function updateToolbar() {
  for (const button of toolbarEl.querySelectorAll('.tool')) {
    button.classList.toggle('active', button.dataset.tool === game.tools.tool);
  }
  const tool = TOOLS.find((t) => t.id === game.tools.tool);
  if (tool) hud.hint.textContent = tool.hint;
};

function buildChallengeSelect() {
  challengeEl.innerHTML = '';
  for (const def of Object.values(CHALLENGES)) {
    const option = document.createElement('option');
    option.value = def.id;
    option.textContent = def.name;
    challengeEl.appendChild(option);
  }
  challengeEl.value = game.challengeId;
  challengeEl.addEventListener('change', () => loadChallenge(challengeEl.value));
}

function wireControls() {
  document.getElementById('btn-pause').addEventListener('click', () => {
    game.paused = !game.paused;
    document.getElementById('btn-pause').textContent = game.paused ? '▶ Lanjut' : '⏸ Jeda';
  });
  document.getElementById('btn-wind').addEventListener('click', (e) => {
    game.world.windOn = !game.world.windOn;
    game.world.wind = game.world.windOn ? 420 : 0;
    e.currentTarget.classList.toggle('on', game.world.windOn);
    e.currentTarget.textContent = game.world.windOn ? '💨 Angin: ON' : '💨 Angin: OFF';
  });
  document.getElementById('btn-reset').addEventListener('click', () => loadChallenge(game.challengeId));
  document.getElementById('btn-clear').addEventListener('click', () => {
    const keep = game.world.parts.filter((p) => !p.player);
    game.world.clearDynamic();
    for (const p of keep) game.world.addPart(p);
  });
  document.getElementById('btn-sound').addEventListener('click', (e) => {
    game.sound.ensure();
    game.sound.setMuted(!game.sound.muted);
    e.currentTarget.textContent = game.sound.muted ? '🔇 Suara: OFF' : '🔊 Suara: ON';
  });

  canvas.addEventListener('mousedown', (e) => game.tools.onDown(e));
  canvas.addEventListener('mousemove', (e) => game.tools.onMove(e));
  window.addEventListener('mouseup', (e) => game.tools.onUp(e));
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    const zoom = Math.max(0.4, Math.min(2.2, game.camera.zoom * factor));
    game.camera.x = mx - ((mx - game.camera.x) / game.camera.zoom) * zoom;
    game.camera.y = my - ((my - game.camera.y) / game.camera.zoom) * zoom;
    game.camera.zoom = zoom;
  }, { passive: false });

  // Middle-drag pans the camera.
  let panning = null;
  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 1) {
      panning = { x: e.clientX, y: e.clientY, cx: game.camera.x, cy: game.camera.y };
      e.preventDefault();
    }
  });
  window.addEventListener('mousemove', (e) => {
    if (!panning) return;
    game.camera.x = panning.cx + (e.clientX - panning.x);
    game.camera.y = panning.cy + (e.clientY - panning.y);
  });
  window.addEventListener('mouseup', () => { panning = null; });

  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT')) return;
    const tool = TOOLS.find((t) => t.key === e.key);
    if (tool) game.tools.setTool(tool.id);
    if (e.key === ' ') { e.preventDefault(); game.paused = !game.paused; }
    if (e.key === 'r' || e.key === 'R') loadChallenge(game.challengeId);
  });
}

function render() {
  const time = game.world ? game.world.time : 0;
  drawBackground(ctx, game.camera, time);
  ctx.save();
  ctx.translate(game.camera.x, game.camera.y);
  ctx.scale(game.camera.zoom, game.camera.zoom);
  if (game.world) {
    drawStatics(ctx, game.world);
    drawChallengeOverlay(ctx, game.state);
    for (const part of game.world.parts) drawPart(ctx, part);
    drawEffects(ctx, game.world);
    drawGhost(ctx, game.tools ? game.tools.ghost : null);
  }
  ctx.restore();
}

let lastTs = 0;
let accumulator = 0;

function frame(ts) {
  requestAnimationFrame(frame);
  if (lastTs === 0) lastTs = ts;
  let dt = Math.min(0.1, (ts - lastTs) / 1000);
  lastTs = ts;
  if (!game.paused && game.world) {
    accumulator += dt;
    while (accumulator >= 1 / 60) {
      accumulator -= 1 / 60;
      tickBombs(game.world);
      game.world.step();
      updateChallenge(game.world, game.state, 1 / 60);
      const events = game.world.events.splice(0);
      game.sound.playEvents(events);
    }
    updateHud();
  }
  render();
}

/** Screenshot mode: build the scene, freeze it, draw once, stop. */
function runShotMode() {
  const { world, state } = buildShotScene(shotMode, shotSeed);
  game.world = world;
  game.state = state;
  game.challengeId = state.id;
  challengeEl.value = state.id;
  resize();
  render();
  updateHud();
  document.title = 'Tumbleworks — shot ready';
  const shotNames = { start: 'Adegan awal', collapse: 'Runtuh', flight: 'Terbang', toolbar: 'Toolbar' };
  statusEl.textContent = `Tumbleworks screenshot: ${shotNames[shotMode] || shotMode}`;
}

function init() {
  resize();
  game.tools = new ToolController(game);
  buildToolbar();
  buildChallengeSelect();
  wireControls();
  // Debug hook: lets a playtest read the live game state from the console.
  window.__tumble = game;
  if (shotMode) {
    runShotMode();
    return;
  }
  loadChallenge('knockdown');
  requestAnimationFrame(frame);
}

init();
