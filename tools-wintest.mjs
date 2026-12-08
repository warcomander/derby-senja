// Derby Senja v3 — headless wintest over game/src/logic.js (pure, no DOM).
// Usage: node tools-wintest.mjs
// Exit 0 only when every check passes; prints "N passed, 0 failed".

import { readFileSync } from 'node:fs';
import {
  createMatch, step, passBall, shootBall, tryTackle, switchControl,
  isFullTime, scriptedPlayInputs, setupShotOnGoal, stateHash,
  PITCH, TEAMS, MATCH_SECONDS, DT,
} from './game/src/logic.js';

let passed = 0, failed = 0;
const failures = [];
function check(name, ok) {
  if (ok) { passed += 1; console.log('PASS ' + name); }
  else { failed += 1; failures.push(name); console.log('FAIL ' + name); }
}
const cy = PITCH.y + PITCH.h / 2;
function allFinite(st) {
  for (const pl of st.players) {
    if (!Number.isFinite(pl.x) || !Number.isFinite(pl.y) || !Number.isFinite(pl.stamina)) return false;
  }
  const b = st.ball;
  return Number.isFinite(b.x) && Number.isFinite(b.y) && Number.isFinite(b.z) && Number.isFinite(b.vx) && Number.isFinite(b.vy);
}

// 1-4: kickoff state.
{
  const st = createMatch(1);
  check('kickoff: 10 players, 5 per team', st.players.length === 10 && st.players.filter((p) => p.team === 0).length === 5);
  check('kickoff: Bara #9 FW Garuda, Gatot #1 GK', st.players[4].name === 'Bara' && st.players[4].num === 9 && st.players[0].name === 'Gatot' && st.players[0].role === 'GK');
  check('kickoff: ball owned by Garuda', st.ball.owner && st.ball.owner.team === 0);
  check('kickoff: clock 120, score 0-0, phase play', st.clock === 120 && st.score[0] === 0 && st.score[1] === 0 && st.phase === 'play');
}

// 5-6: determinism.
{
  const run = (seed) => {
    const st = createMatch(seed);
    for (let i = 0; i < 600; i++) step(st, scriptedPlayInputs(st), DT);
    return stateHash(st);
  };
  check('determinism: same seed + same inputs => same hash', run(42) === run(42));
  check('determinism: different seed => different hash', run(42) !== run(43));
  check('determinism: hash stable on repeat read', (() => { const st = createMatch(9); step(st, {}, DT); return stateHash(st) === stateHash(st); })());
}

// 7-10: full scripted match.
{
  const st = createMatch(20261207);
  let steps = 0;
  while (!isFullTime(st) && steps < 20000) { step(st, scriptedPlayInputs(st), DT); steps += 1; }
  check('scripted match reaches full time', isFullTime(st));
  check('scripted match: no NaN anywhere', allFinite(st));
  check('scripted match: clock 0 at full time', st.clock === 0);
  check('scripted match: total goals sane (<40)', st.score[0] + st.score[1] < 40);
  check('scripted match: players stay in extended bounds', st.players.every((p) => p.x > PITCH.x - 60 && p.x < PITCH.x + PITCH.w + 60 && p.y > PITCH.y - 60 && p.y < PITCH.y + PITCH.h + 60));
  check('scripted match: ball stays in extended bounds', st.ball.x > -80 && st.ball.x < 1360 && st.ball.y > 40 && st.ball.y < 720);
}

// 11-13: pass / shoot / tackle units.
{
  const st = createMatch(5);
  const bara = st.players[4];
  const passesBefore = st.stats.passes[0];
  check('pass: passBall succeeds with a target', passBall(st, bara, false) === true);
  check('pass: passes stat +1 and ball is free', st.stats.passes[0] === passesBefore + 1 && st.ball.owner === null);
  // Reception: put a teammate on the ball and step once.
  const kirana = st.players[2];
  st.ball.x = kirana.x; st.ball.y = kirana.y; st.ball.vx = 0; st.ball.vy = 0;
  const tikiBefore = st.stats.tikiNow[0];
  step(st, {}, DT);
  check('pass: reception gives ball to teammate + tiki-taka +1', st.ball.owner && st.ball.owner.team === 0 && st.stats.tikiNow[0] === tikiBefore + 1);
}
{
  const st = createMatch(6);
  const bara = st.players[4];
  const shotsBefore = st.stats.shots[0];
  shootBall(st, bara, 0.8);
  check('shoot: shots stat +1, ball free and fast', st.stats.shots[0] === shotsBefore + 1 && st.ball.owner === null && Math.abs(st.ball.vx) > 500);
  check('shoot: keeper dives on a shot', st.players[5].diving > 0);
}
{
  let ok = 0, bad = 0;
  for (let s = 0; s < 40; s++) {
    const st = createMatch(100 + s);
    const owner = st.players[4]; // Bara owns the kickoff ball
    const foe = st.players[9]; // Bima
    foe.x = owner.x + 20; foe.y = owner.y;
    if (tryTackle(st, foe)) ok += 1; else bad += 1;
  }
  check('tackle: succeeds sometimes and fails sometimes (seeded)', ok >= 5 && bad >= 5);
}

// 14-15: stamina drain + recover.
{
  const st = createMatch(7);
  const ctrl = st.players[st.controlled];
  for (let i = 0; i < 120; i++) step(st, { right: true, sprint: true }, DT);
  const drained = ctrl.stamina;
  for (let i = 0; i < 300; i++) step(st, {}, DT);
  check('stamina: sprint drains stamina', drained < 100);
  check('stamina: idle recovers stamina', ctrl.stamina > drained);
}

// 16-18: goal + kickoff, throw-in, corner/goal-kick.
{
  const st = createMatch(8);
  const bara = st.players[4];
  bara.x = PITCH.x + PITCH.w - 240; bara.y = cy;
  st.ball.owner = { team: 0, idx: 4 };
  st.ball.x = bara.x + 14; st.ball.y = bara.y;
  const gk = st.players[5];
  gk.y = PITCH.y + 20; gk.diving = 0; // keeper out of the way
  shootBall(st, bara, 1, cy);
  let scored = false;
  for (let i = 0; i < 300 && !scored; i++) { step(st, {}, DT); if (st.score[0] === 1) scored = true; }
  check('goal: on-target shot scores', scored && st.score[0] === 1);
  // Check ownership the moment play resumes from kickoff (the new carrier
  // passes/shoots within a second, so a later read is timing-sensitive).
  let resumed = false;
  for (let i = 0; i < 200 && !resumed; i++) { step(st, {}, DT); if (st.phase === 'play') resumed = true; }
  check('goal: kickoff resumes with conceding team on the ball', resumed && st.ball.owner && st.ball.owner.team === 1);
}
{
  const st = createMatch(9);
  st.ball.owner = null;
  st.ball.x = PITCH.x - 20; st.ball.y = cy + 120; st.ball.vx = 0; st.ball.vy = 0; st.ball.z = 0;
  st.ball.lastTouch = { team: 0, idx: 4 };
  step(st, {}, DT);
  check('throw-in: side exit restarts play', st.phase === 'restart');
  // Check ownership the moment play resumes (the new carrier shoots at once).
  let resumed = false;
  for (let i = 0; i < 40 && !resumed; i++) { step(st, {}, DT); if (st.phase === 'play') resumed = true; }
  check('throw-in: ball to the team that did not touch it last', resumed && st.ball.owner && st.ball.owner.team === 1);
}
{
  const st = createMatch(10);
  st.ball.owner = null;
  st.ball.x = PITCH.x + PITCH.w + 20; st.ball.y = cy + 150; st.ball.vx = 0; st.ball.vy = 0; st.ball.z = 0;
  st.ball.lastTouch = { team: 0, idx: 4 };
  step(st, {}, DT);
  check('corner/goal-kick: behind-line exit restarts play', st.phase === 'restart');
  for (let i = 0; i < 40; i++) step(st, {}, DT);
  check('corner/goal-kick: goal kick to the defending team', st.phase === 'play' && st.ball.owner && st.ball.owner.team === 1);
}

// 19-20: switch control + full time.
{
  const st = createMatch(11);
  const before = st.controlled;
  switchControl(st);
  check('switchControl: controlled player changes', st.controlled !== before);
  const st2 = createMatch(12);
  let n = 0;
  while (!isFullTime(st2) && n < 20000) { step(st2, scriptedPlayInputs(st2), DT); n += 1; }
  check('full time: isFullTime true after the clock runs out', isFullTime(st2) && st2.phase === 'fulltime');
}

// 21-24: shot presets.
{
  const s1 = setupShotOnGoal(createMatch(1), 1);
  check('shot 1: 1-0, clock 01:12, goal banner', s1.score[0] === 1 && s1.clock === 72 && !!s1.goalBanner);
  const s2 = setupShotOnGoal(createMatch(1), 2);
  check('shot 2: 0-0, tiki-taka x3, pass trail', s2.score[0] === 0 && s2.stats.tikiNow[0] === 3 && s2.fx.passTrail.length >= 3);
  const s3 = setupShotOnGoal(createMatch(1), 3);
  check('shot 3: full power, keeper diving, speed lines', s3.fx.shotPower === 1 && s3.players[5].diving > 0 && s3.fx.speedLines > 0);
  const s4 = setupShotOnGoal(createMatch(1), 4);
  check('shot 4: 2-1 full time', s4.score[0] === 2 && s4.score[1] === 1 && s4.phase === 'fulltime');
}

// 25: pass with no target fails cleanly.
{
  const st = createMatch(13);
  const bara = st.players[4];
  for (const pl of st.players) {
    if (pl.team === 0 && pl !== bara) { pl.x = PITCH.x + 30; pl.y = PITCH.y + 30; }
  }
  bara.x = PITCH.x + PITCH.w - 30; bara.y = PITCH.y + PITCH.h - 30;
  st.ball.owner = { team: 0, idx: 4 };
  check('pass: no target in range => false, ball kept', passBall(st, bara, false) === false && st.ball.owner !== null);
}

// 26: no unseeded randomness / wall clock / eval in the simulation path.
{
  const src = readFileSync(new URL('./game/src/logic.js', import.meta.url), 'utf8');
  const stripped = src.replace(/\/\/.*$/gm, '');
  check('purity: logic.js has no Math.random / Date.now / eval', !/Math\.random|Date\.now|eval\s*\(/.test(stripped));
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
if (failed > 0) { console.log('failures: ' + failures.join(', ')); process.exit(1); }
