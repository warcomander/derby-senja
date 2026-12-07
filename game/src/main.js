// DERBY SENJA — browser entry: input, fixed-step loop, shot presets.
// No clock is read: each animation frame advances exactly 1/60 s of game
// time, so a frozen tick is a frozen frame. The ?shot=1..4 presets freeze
// one readable moment each for the screenshots.

import { createMatch, step, presetShot } from './logic.js';
import { draw, drawHelp } from './render.js';
import { createAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const audio = createAudio();

const params = new URLSearchParams(window.location.search);
const shotN = [1, 2, 3, 4].includes(Number(params.get('shot'))) ? Number(params.get('shot')) : 0;

let match = createMatch(20261207);
if (shotN > 0) presetShot(match, shotN);

window.__match = match;
window.__shotReady = false;
window.__shotMode = shotN > 0 ? `shot${shotN}` : 'live';
window.__shotState = '';

const keys = new Set();
const edges = { pass: false, actionX: false, shoot: false, switch: false, tackle: false, start: false, restart: false };
let mouseDown = false;
let mouseTarget = null;
let helpOn = false;

window.addEventListener('keydown', (e) => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'Space') edges.pass = true;
  if (e.code === 'KeyX') edges.actionX = true;
  if (e.code === 'Tab') edges.switch = true;
  if (e.code === 'KeyR') edges.restart = true;
  if (e.code === 'KeyH') { helpOn = !helpOn; match.showHelp = helpOn; }
  if (e.code === 'KeyM') audio.setMuted(!audio.isMuted());
  if (['Space', 'Enter', 'KeyJ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) edges.start = true;
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
  if (e.code === 'KeyJ' || e.code === 'Enter') edges.shoot = true;
});

canvas.addEventListener('mousedown', (e) => {
  const rect = canvas.getBoundingClientRect();
  mouseTarget = {
    x: (e.clientX - rect.left) * (canvas.width / rect.width),
    y: (e.clientY - rect.top) * (canvas.height / rect.height),
  };
  mouseDown = true;
  edges.start = true;
});

window.addEventListener('mouseup', () => {
  if (mouseDown) edges.shoot = true;
  mouseDown = false;
});

function buildInput() {
  const p = match.players[match.control];
  const input = {
    up: keys.has('KeyW') || keys.has('ArrowUp'),
    down: keys.has('KeyS') || keys.has('ArrowDown'),
    left: keys.has('KeyA') || keys.has('ArrowLeft'),
    right: keys.has('KeyD') || keys.has('ArrowRight'),
    sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
    shootHold: keys.has('KeyJ') || keys.has('Enter') || mouseDown,
    // Space is always a pass. X is context-sensitive: pass with the ball,
    // tackle without it (edge-triggered, so holding X cannot spam tackles).
    pass: edges.pass || (edges.actionX && p.hasBall),
    shoot: edges.shoot,
    switch: edges.switch,
    tackle: edges.actionX && !p.hasBall,
    start: edges.start,
    restart: edges.restart,
  };
  if (mouseTarget && (input.shoot || input.shootHold)) {
    input.mx = mouseTarget.x;
    input.my = mouseTarget.y;
  }
  edges.pass = false;
  edges.actionX = false;
  edges.shoot = false;
  edges.switch = false;
  edges.restart = false;
  edges.start = false;
  return input;
}

// ---------------------------------------------------------------- sounds

let prevPhase = match.phase;
let prevSen = match.score.sen;
let prevBir = match.score.bir;
let prevPasses = match.stats.passes;
let prevTackles = match.stats.tackles;

function handleSounds() {
  if (match.phase !== prevPhase) {
    if (prevPhase === 'title' && match.phase === 'play') audio.whistle();
    if (match.phase === 'goal') audio.cheer();
    if (match.phase === 'fulltime') audio.whistle();
    prevPhase = match.phase;
  }
  if (match.score.sen !== prevSen || match.score.bir !== prevBir) {
    prevSen = match.score.sen;
    prevBir = match.score.bir;
    audio.cheer();
  }
  if (match.stats.passes !== prevPasses) {
    prevPasses = match.stats.passes;
    audio.tick();
  }
  if (match.stats.tackles !== prevTackles) {
    prevTackles = match.stats.tackles;
    audio.knock();
  }
}

// ---------------------------------------------------------------- loop

let frames = 0;

function frame() {
  if (shotN > 0) {
    draw(ctx, match);
    frames += 1;
    window.__shotState = JSON.stringify({
      mode: `shot${shotN}`, phase: match.phase,
      score: match.score, clock: Math.round(match.clockSec),
    });
    if (frames === 3) window.__shotReady = true;
  } else {
    const input = buildInput();
    step(match, input, 1 / 60);
    if (match.restartRequested) {
      match = createMatch(20261207);
      window.__match = match;
      prevPhase = match.phase;
      prevSen = 0;
      prevBir = 0;
      prevPasses = 0;
      prevTackles = 0;
    }
    handleSounds();
    draw(ctx, match);
    if (helpOn) drawHelp(ctx);
    frames += 1;
    window.__shotState = JSON.stringify({
      mode: 'live', phase: match.phase,
      score: match.score, clock: Math.round(match.clockSec),
    });
    if (frames === 3) window.__shotReady = true;
  }
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
