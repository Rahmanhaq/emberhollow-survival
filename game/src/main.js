// Emberhollow's wiring: the canvas, the loop, the screens, and the
// ?shot= scenes. The rules live in world.js; this file only connects them
// to the browser and the player's hands.
import { KEYS, VIEW_H, VIEW_W } from './config.js';
import { createWorld, stepWorld } from './world.js';
import { Input } from './input.js';
import { cameraFor, renderDangerArrows, renderHUD, renderLose, renderPause, renderTitle, renderWin, renderWorld } from './render.js';
import { sfx, toggleMute, unlockAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');

let world;
let screen = 'title';
let frozen = false;
let last = performance.now();

if (shotName) {
  // A screenshot scene: stage it from the seeded world, then freeze it.
  const staged = stageShot(shotName);
  world = staged.world;
  screen = staged.screen;
  frozen = true;
} else {
  world = createWorld((Date.now() % 2147483647) >>> 0);
}

const input = new Input(canvas);
window.__ember = { world, get screen() { return screen; }, shot: shotName };

function setStatus(text) {
  if (statusLine) statusLine.textContent = text;
}

function startGame() {
  unlockAudio();
  sfx.click();
  screen = 'play';
  setStatus('Playing Emberhollow. Survive the nights and light the beacon.');
}

function restartGame() {
  unlockAudio();
  world = createWorld((Date.now() % 2147483647) >>> 0);
  window.__ember.world = world;
  screen = 'play';
  setStatus('Playing Emberhollow. Survive the nights and light the beacon.');
}

function drainEvents() {
  for (const event of world.events) {
    const play = sfx[event.sound];
    if (play) play();
  }
  world.events.length = 0;
}

function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;

  if (screen === 'play' && !frozen) {
    const camera = cameraFor(world, VIEW_W, VIEW_H);
    const state = input.frameState(camera, VIEW_W, VIEW_H);
    stepWorld(world, state, dt);
    drainEvents();
    input.endFrame();
    if (world.won) { screen = 'win'; setStatus('Dawn breaks. You survived Emberhollow.'); }
    else if (world.lost) { screen = 'lose'; setStatus(`The hollow claims you. ${world.loseReason}`); }
  } else if (screen === 'title' || screen === 'win' || screen === 'lose') {
    input.endFrame();
  }

  const camera = cameraFor(world, VIEW_W, VIEW_H);
  renderWorld(ctx, world, camera, VIEW_W, VIEW_H);
  if (screen === 'play' || screen === 'pause') {
    renderDangerArrows(ctx, world, camera, VIEW_W, VIEW_H);
    renderHUD(ctx, world, VIEW_W, VIEW_H);
  }
  if (screen === 'title') renderTitle(ctx, VIEW_W, VIEW_H);
  if (screen === 'pause') renderPause(ctx, VIEW_W, VIEW_H);
  if (screen === 'win') renderWin(ctx, world, VIEW_W, VIEW_H);
  if (screen === 'lose') renderLose(ctx, world, VIEW_W, VIEW_H);

  requestAnimationFrame(frame);
}

window.addEventListener('keydown', (event) => {
  if (event.code === KEYS.mute) { const muted = toggleMute(); setStatus(muted ? 'Sound muted.' : 'Sound on.'); }
  if (screen === 'title' && (event.code === KEYS.start || event.code === 'Space')) { event.preventDefault(); startGame(); return; }
  if (screen === 'play' && event.code === KEYS.pause) { screen = 'pause'; setStatus('Paused.'); return; }
  if (screen === 'pause' && event.code === KEYS.pause) { screen = 'play'; setStatus('Playing Emberhollow.'); return; }
  if ((screen === 'win' || screen === 'lose') && event.code === KEYS.restart) restartGame();
});
canvas.addEventListener('mousedown', () => {
  unlockAudio();
  if (screen === 'title') startGame();
});
window.addEventListener('blur', () => {
  if (screen === 'play') { screen = 'pause'; setStatus('Paused.'); }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && screen === 'play') { screen = 'pause'; setStatus('Paused.'); }
});

setStatus('Emberhollow. Press Enter or click to begin.');
requestAnimationFrame(frame);
if (shotName) document.title = 'shot-ready';
