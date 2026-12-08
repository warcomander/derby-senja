// Derby Senja v3 — Floodlight Night. Game loop, input, shot presets.
// All HUD is drawn on the canvas (render.js) so screenshots capture it.
// `?shot=N` renders one frozen, deterministic frame and sets
// window.__shotReady when the frame is painted.

import { createMatch, step, passBall, shootBall, tryTackle, switchControl, setupShotOnGoal, DT, W, H } from './logic.js';
import { drawGame } from './render.js';
import { Sfx } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const sfx = new Sfx();

const params = new URLSearchParams(location.search);
const shotParam = params.get('shot');
const shotNum = shotParam ? parseInt(shotParam, 10) : 0;

const state = createMatch(20261207);
let lastPhase = state.phase;
let charging = false;
let chargeTicks = 0;
let chargePower = 0;

const keys = {};
let mouseDown = false;
let mouseX = 0, mouseY = 0;

function readInput() {
  const input = {
    up: !!(keys['arrowup'] || keys['w']),
    down: !!(keys['arrowdown'] || keys['s']),
    left: !!(keys['arrowleft'] || keys['a']),
    right: !!(keys['arrowright'] || keys['d']),
    sprint: !!(keys['shift']),
    pass: false, shoot: false, tackle: false, switch: false, lob: false,
    charging, shootPower: chargePower,
  };
  return input;
}

function onPhaseChange() {
  if (state.phase === 'goal' && lastPhase !== 'goal') sfx.cheer();
  if (state.phase === 'fulltime' && lastPhase !== 'fulltime') sfx.whistle(true);
  lastPhase = state.phase;
}

function doPass() {
  const owner = state.ball.owner;
  if (!owner || owner.team !== 0) return;
  const pl = state.players[owner.team * 5 + owner.idx];
  if (passBall(state, pl, !!keys['shift'])) sfx.kick();
}

function doShoot() {
  const owner = state.ball.owner;
  if (!owner || owner.team !== 0) return;
  const pl = state.players[owner.team * 5 + owner.idx];
  const aimY = 360 + (mouseY - 360) * 0.4;
  shootBall(state, pl, Math.max(0.25, chargePower), aimY);
  sfx.thump();
  charging = false;
  chargePower = 0;
}

function doTackle() {
  const pl = state.players[state.controlled];
  if (tryTackle(state, pl)) sfx.click();
}

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (e.repeat) return;
  keys[k] = true;
  if (k === ' ') doPass();
  if (k === 'tab') { e.preventDefault(); switchControl(state); sfx.click(); }
  if (k === 'x') doTackle();
  if (k === 'j' || k === 'enter') { charging = true; chargeTicks = 0; }
  if (k === 'r' && state.phase === 'fulltime') {
    const fresh = createMatch(20261207 + Math.floor(state.tick / 3600));
    Object.keys(state).forEach((key) => { delete state[key]; });
    Object.assign(state, fresh);
    lastPhase = state.phase;
  }
});

window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  keys[k] = false;
  if ((k === 'j' || k === 'enter') && charging) doShoot();
});

canvas.addEventListener('mousedown', (e) => {
  mouseDown = true;
  const r = canvas.getBoundingClientRect();
  mouseX = (e.clientX - r.left) * (W / r.width);
  mouseY = (e.clientY - r.top) * (H / r.height);
  charging = true;
  chargeTicks = 0;
});
window.addEventListener('mouseup', () => {
  if (mouseDown && charging) doShoot();
  mouseDown = false;
});
canvas.addEventListener('mousemove', (e) => {
  const r = canvas.getBoundingClientRect();
  mouseX = (e.clientX - r.left) * (W / r.width);
  mouseY = (e.clientY - r.top) * (H / r.height);
});

function frame() {
  if (charging) {
    chargeTicks += 1;
    chargePower = Math.min(1, chargeTicks / 54);
    state.fx.shotPower = chargePower;
  }
  const input = readInput();
  step(state, input, DT);
  onPhaseChange();
  drawGame(ctx, state);
  requestAnimationFrame(frame);
}

if (shotNum >= 1 && shotNum <= 4) {
  // Frozen deterministic shot frame.
  setupShotOnGoal(state, shotNum);
  drawGame(ctx, state);
  window.__shotReady = true;
} else {
  window.__shotReady = false;
  requestAnimationFrame(frame);
}
