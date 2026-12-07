// DERBY SENJA — input, game loop, shot presets (main.js).
// Canvas 2D only, no assets, no network. `?shot=1..4` freezes one moment
// for the screenshots; without it the title screen waits for a key/click.
// Exposes window.__match and sets window.__shotReady after 3 frames.
import { createMatch, step, passBall, shootBall, tryTackle, switchControl, PITCH, GOAL, SQUADS } from './logic.js';
import { draw } from './render.js';
import { makeAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shotNum = Number(params.get('shot') || 0);
const audio = makeAudio();

let match = createMatch(20261207);
let charging = null; // { start: performance.now() } while J is held — charge time only
let chargePower = 0;
let showHelp = false;
let frames = 0;
let prevPhase = match.phase;
let prevSen = 0;
let prevBir = 0;
let prevSaves = 0;

function localRand(seed) {
  let s = seed >>> 0;
  return function next() {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SEED = 20261207;
const CONFETTI_COLORS = ['#ffd23f', '#e63946', '#1e6fd9', '#80ed99', '#ff9f1c', '#f8f9fa'];

function seedConfetti(m, x, y, n) {
  const rng = localRand(SEED + 77);
  for (let i = 0; i < n; i++) {
    m.confetti.push({
      x: x + (rng() - 0.5) * 160,
      y: y + (rng() - 0.5) * 90,
      vx: (rng() - 0.5) * 120,
      vy: -20 - rng() * 120,
      c: CONFETTI_COLORS[Math.floor(rng() * CONFETTI_COLORS.length)],
      rot: rng() * 6.283,
      vr: (rng() - 0.5) * 6,
      life: 2.4,
    });
  }
}

function place(m, idx, x, y) {
  const p = m.players[idx];
  p.x = x; p.y = y; p.vx = 0; p.vy = 0;
  p.hasBall = false;
  p.face = p.team === 0 ? 0 : Math.PI;
  return p;
}

// Frozen moments for the four screenshots. Each one is built from the same
// createMatch + direct placement (test-only staging, never gameplay), with
// the two #7s kept visibly apart so no two players read as one blob.
function applyShot(m, n) {
  m.tick = 40; // fixed animation phase: the same bytes every run
  m.phase = 'play';
  m.crowdEnergy = 0.25;
  m.confetti = [];
  if (n === 1) {
    // COVER — GOOOL! Garuda Senja, 1–0, clock 01:12, ball in the right net.
    m.score.sen = 1; m.score.bir = 0;
    m.clockSec = 72;
    m.phase = 'goal';
    m.goalTimer = 2.0;
    m.goalScorer = 0;
    m.goalText = 'GOOOL! GARUDA SENJA';
    m.crowdEnergy = 1;
    m.ball.x = 1206; m.ball.y = 396; m.ball.z = 0;
    m.ball.vx = 0; m.ball.vy = 0; m.ball.vz = 0;
    m.ball.owner = -1; m.ball.receiver = -1; m.ball.trail = [];
    seedConfetti(m, 1200, 360, 90);
    place(m, 0, 120, 376); // Gatot, Garuda GK
    place(m, 1, 350, 280); // Damar #4
    place(m, 2, 360, 520); // Kirana #8
    place(m, 3, 720, 268); // Sinta #7, above the banner band
    place(m, 4, 980, 390); // Bara #9, the scorer
    place(m, 5, 1176, 428); // Arka, beaten keeper at the post
    place(m, 6, 900, 265); // Nara #4, above the banner band
    place(m, 7, 860, 500); // Laras #8
    place(m, 8, 600, 450); // Raka #7, below the banner band
    place(m, 9, 560, 420); // Bima #9
    m.control = 4;
    m.players[4].stamina = 82;
  } else if (n === 2) {
    // TIKI-TAKA build-up: pass travelling, receiver glowing, TIKI-TAKA x3.
    m.score.sen = 0; m.score.bir = 0;
    m.clockSec = 101;
    m.tiki = 3; m.bestTiki = 3;
    m.stats.passes = 11;
    const passer = place(m, 4, 560, 400); // Bara #9
    passer.face = 0.4;
    const recv = place(m, 3, 700, 330); // Sinta #7 receives
    m.ball.x = 624; m.ball.y = 368; m.ball.z = 0;
    m.ball.vx = 320; m.ball.vy = -160; m.ball.vz = 0;
    m.ball.owner = -1; m.ball.receiver = 3; m.ball.lastTouch = 0;
    m.ball.trail = [
      { x: 566, y: 398 }, { x: 580, y: 392 }, { x: 594, y: 386 },
      { x: 606, y: 379 }, { x: 616, y: 373 }, { x: 624, y: 368 },
    ];
    place(m, 0, 120, 376);
    place(m, 1, 350, 280);
    place(m, 2, 380, 500);
    place(m, 5, 1160, 376);
    place(m, 6, 880, 260);
    place(m, 7, 880, 500);
    place(m, 8, 630, 285); // Raka #7, clear of Sinta at (700,330)
    place(m, 9, 780, 460);
    m.control = 4;
    m.players[4].stamina = 78;
  } else if (n === 3) {
    // POWER SHOT rising: big ball, small shadow, keeper diving, power bar.
    m.score.sen = 0; m.score.bir = 0;
    m.clockSec = 72;
    m.stats.shots = 6;
    const striker = place(m, 4, 950, 380); // Bara #9
    striker.face = 0;
    m.ball.x = 1092; m.ball.y = 356; m.ball.z = 58;
    m.ball.vx = 620; m.ball.vy = -70; m.ball.vz = 120;
    m.ball.owner = -1; m.ball.receiver = -1; m.ball.lastTouch = 0;
    m.ball.trail = [
      { x: 972, y: 378 }, { x: 1000, y: 374 }, { x: 1030, y: 369 },
      { x: 1058, y: 363 }, { x: 1076, y: 359 }, { x: 1092, y: 356 },
    ];
    const gk = place(m, 5, 1168, 336); // Arka diving to the corner
    gk.dive = 0.4; gk.diveX = 1204; gk.diveY = 308;
    place(m, 0, 120, 376);
    place(m, 1, 350, 280);
    place(m, 2, 380, 500);
    place(m, 3, 700, 300);
    place(m, 6, 880, 260);
    place(m, 7, 880, 500);
    place(m, 8, 630, 285);
    place(m, 9, 780, 460);
    m.control = 4;
    m.players[4].stamina = 64;
    chargePower = 0.85; // the power bar shows while the shot is in the air
  } else if (n === 4) {
    // FULL TIME — Garuda Senja win 2–1, stats, winners celebrating low.
    m.score.sen = 2; m.score.bir = 1;
    m.clockSec = 0;
    m.phase = 'fulltime';
    m.stats.shots = 14; m.stats.passes = 23; m.stats.tackles = 6;
    m.stats.saves = 2; m.stats.goalsSen = 2; m.stats.goalsBir = 1;
    m.bestTiki = 4; m.tiki = 0;
    place(m, 0, 300, 600);
    place(m, 1, 480, 620);
    place(m, 2, 660, 600);
    place(m, 3, 840, 620);
    place(m, 4, 1020, 600);
    place(m, 5, 1160, 376);
    place(m, 6, 940, 235); // Nara #4, clear of the headline
    place(m, 7, 880, 500);
    place(m, 8, 640, 300);
    place(m, 9, 760, 460);
    m.control = 4;
    m.ball.x = 640; m.ball.y = 376; m.ball.z = 0;
    m.ball.owner = -1; m.ball.receiver = -1; m.ball.trail = [];
  }
}

if (shotNum >= 1 && shotNum <= 4) applyShot(match, shotNum);

// --- input ---------------------------------------------------------------

const keys = new Set();
const keyMap = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'sprint', ShiftRight: 'sprint',
};
let pendingPass = false;
let pendingPassLob = false;
let pendingTackle = false;
let pendingSwitch = false;
let pendingShoot = null; // {x, y, power}

let spaceT0 = 0;
function startMatch() {
  if (match.phase === 'title') {
    match.phase = 'play';
    audio.unlock();
    audio.whistle(false);
  }
}

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) e.preventDefault();
  audio.unlock();
  if (e.repeat) return;
  if (shotNum >= 1 && shotNum <= 4) return; // frozen presets ignore input
  if (keyMap[e.code]) keys.add(keyMap[e.code]);
  if (e.code === 'Space') { spaceT0 = performance.now(); }
  // X is contextual: pass when we have the ball, tackle when we don't.
  if (e.code === 'KeyX') {
    const owner = match.ball.owner;
    if (owner >= 0 && match.players[owner].team === 0) pendingPass = true;
    else pendingTackle = true;
  }
  if (e.code === 'Tab') pendingSwitch = true;
  if (e.code === 'KeyJ') charging = { t0: performance.now() };
  if (e.code === 'Enter') {
    pendingShoot = { x: PITCH.x1, y: 376 + (match.ball.y > 376 ? -40 : 40), power: 0.8 };
  }
  if (e.code === 'KeyR' && match.phase === 'fulltime') {
    match = createMatch(SEED);
    prevPhase = match.phase; prevSen = 0; prevBir = 0; prevSaves = 0;
    match.phase = 'play';
  }
  if (e.code === 'KeyH') showHelp = !showHelp;
  if (e.code === 'KeyM') audio.setMuted(!audio.isMuted());
  startMatch();
});
window.addEventListener('keyup', (e) => {
  if (keyMap[e.code]) keys.delete(keyMap[e.code]);
  if (e.code === 'Space' && spaceT0 > 0) {
    // Tap = ground pass, hold (>=0.25 s) = lob.
    pendingPass = true;
    pendingPassLob = (performance.now() - spaceT0) / 1000 >= 0.25;
    spaceT0 = 0;
  }
  if (e.code === 'KeyJ' && charging) {
    const held = (performance.now() - charging.t0) / 1000;
    const power = Math.min(1, 0.3 + held);
    const me = match.players[match.control];
    const gx = PITCH.x1;
    const gy = 376 + (me && me.y > 376 ? -52 : 52);
    pendingShoot = { x: gx, y: gy, power };
    charging = null;
    chargePower = 0;
  }
});
canvas.addEventListener('pointerdown', (e) => {
  audio.unlock();
  if (shotNum >= 1 && shotNum <= 4) return;
  startMatch();
  const r = canvas.getBoundingClientRect();
  const x = (e.clientX - r.left) * (canvas.width / r.width);
  const y = (e.clientY - r.top) * (canvas.height / r.height);
  if (match.phase === 'play') pendingShoot = { x, y, power: 0.7 };
});

// --- loop ------------------------------------------------------------------

const DT = 1 / 60;
let last = performance.now();
let acc = 0;

function buildInput() {
  const mx = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0);
  const my = (keys.has('down') ? 1 : 0) - (keys.has('up') ? 1 : 0);
  const input = {
    mx, my,
    sprint: keys.has('sprint'),
    pass: pendingPass, passLob: pendingPassLob,
    tackle: pendingTackle, switch: pendingSwitch,
    shoot: !!pendingShoot,
    shootX: pendingShoot ? pendingShoot.x : 0,
    shootY: pendingShoot ? pendingShoot.y : 0,
    shootPower: pendingShoot ? pendingShoot.power : 0,
  };
  pendingPass = false; pendingPassLob = false;
  pendingTackle = false; pendingSwitch = false; pendingShoot = null;
  return input;
}

function soundForEvents() {
  if (match.phase !== prevPhase) {
    if (match.phase === 'goal') audio.cheer();
    if (match.phase === 'fulltime') audio.whistle(true);
    prevPhase = match.phase;
  }
  if (match.score.sen !== prevSen || match.score.bir !== prevBir) {
    prevSen = match.score.sen; prevBir = match.score.bir;
  }
  if (match.stats.saves !== prevSaves) {
    prevSaves = match.stats.saves;
    audio.cheer();
  }
  if (match.postTimer > 0 && match.lastEvent === 'TIANG!') audio.post();
}

function frame(now) {
  const elapsed = Math.min(0.25, (now - last) / 1000);
  last = now;
  if (shotNum >= 1 && shotNum <= 4) {
    // Frozen preset: same frame every time, ready after 3 frames.
    frames++;
    draw(ctx, match, { charging: shotNum === 3 ? chargePower : null, showHelp: false });
    if (frames === 3) {
      window.__shotReady = true;
      window.__shotMode = `shot${shotNum}`;
      window.__shotState = JSON.stringify({
        phase: match.phase,
        score: `${match.score.sen}-${match.score.bir}`,
        clockSec: match.clockSec,
        tiki: match.tiki,
        ball: { x: Math.round(match.ball.x), y: Math.round(match.ball.y), z: Math.round(match.ball.z) },
        receiver: match.ball.receiver,
        gkDive: match.players[5].dive > 0,
        stats: match.stats,
      });
    }
    requestAnimationFrame(frame);
    return;
  }
  acc += elapsed;
  let n = 0;
  while (acc >= DT && n < 5) {
    const input = buildInput();
    if (charging) chargePower = Math.min(1, (performance.now() - charging.t0) / 500);
    if (match.phase === 'play') {
      const shotsBefore = match.stats.shots;
      const passesBefore = match.stats.passes;
      step(match, input, DT);
      if (match.stats.shots > shotsBefore) audio.kick(0.7);
      else if (match.stats.passes > passesBefore) audio.pass();
    } else {
      step(match, { mx: 0, my: 0 }, DT);
    }
    soundForEvents();
    acc -= DT;
    n++;
  }
  if (n === 5) acc = 0;
  draw(ctx, match, { charging: charging ? chargePower : null, showHelp });
  window.__match = match;
  frames++;
  if (frames === 3) window.__shotReady = true;
  requestAnimationFrame(frame);
}

window.__match = match;
window.__shotReady = false;
requestAnimationFrame(frame);
