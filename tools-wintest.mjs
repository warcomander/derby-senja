// Wintest for DERBY SENJA — headless autopilot over the pure logic.
// No DOM, no browser: imports logic.js directly and drives it with the
// canonical scripted match plus guard tests. Exit 1 unless all 25 win.
import {
  createMatch, step, passBall, shootBall, tryTackle, switchControl,
  isFullTime, scriptedPlayInputs, setupShotOnGoal, stateHash,
} from './game/src/logic.js';

let passed = 0, failed = 0;
function check(name, ok, detail = '') {
  if (ok) { passed++; console.log(`PASS ${name}`); }
  else { failed++; console.log(`FAIL ${name} ${detail}`); }
}
const DT = 1 / 60;
const finite = (m) => m.players.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
  && Number.isFinite(m.ball.x) && Number.isFinite(m.ball.y) && Number.isFinite(m.ball.z);

// Run the scripted match to the end; returns the match.
function runScripted(seed) {
  const m = createMatch(seed);
  for (const inp of scriptedPlayInputs()) step(m, inp, DT);
  return m;
}

// 1-4) Scripted play ends at full time, on four seeds.
for (const seed of [20261207, 7, 12345, 99]) {
  const m = runScripted(seed);
  check(`scripted play ends full time (seed ${seed})`, isFullTime(m) && m.clockSec === 0,
    `phase=${m.phase} clock=${m.clockSec} score=${m.score.sen}-${m.score.bir}`);
}

// 5) No NaN anywhere in a full scripted match.
{
  const m = runScripted(20261207);
  check('no NaN in scripted match', finite(m) && m.players.every((p) => Number.isFinite(p.stamina)));
}

// 6-9) Passing: owner changes, stats count, tiki-taka chains.
{
  const m = createMatch(20261207);
  step(m, { start: true }, DT);
  for (let i = 0; i < 30; i++) step(m, { right: true }, DT);
  step(m, { pass: true }, DT);
  for (let i = 0; i < 120; i++) step(m, {}, DT);
  check('pass changes owner to a teammate', m.ball.owner >= 0 && m.players[m.ball.owner].team === 0 && m.ball.owner !== 4,
    `owner=${m.ball.owner}`);
  check('completed pass counts in stats', m.stats.passes === 1, `passes=${m.stats.passes}`);
  check('first completed pass starts tiki-taka', m.tiki === 1, `tiki=${m.tiki}`);
  step(m, { pass: true }, DT);
  for (let i = 0; i < 120; i++) step(m, {}, DT);
  check('second completed pass chains tiki-taka', m.stats.passes >= 2 && m.tiki >= 2,
    `passes=${m.stats.passes} tiki=${m.tiki}`);
}

// 10-11) A clean shot from the test setup scores, and counts.
{
  const m = createMatch(20261207);
  const target = setupShotOnGoal(m);
  const ok = shootBall(m, target.tx, target.ty, 1);
  for (let i = 0; i < 120 && m.phase !== 'goal'; i++) step(m, {}, DT);
  check('shot from setupShotOnGoal scores', ok && m.phase === 'goal' && m.score.sen === 1,
    `phase=${m.phase} score=${m.score.sen}-${m.score.bir}`);
  check('shot counts in stats', m.stats.shots === 1, `shots=${m.stats.shots}`);
}

// 12-13) Stamina: sprint drains it, walking restores it.
{
  const m = createMatch(20261207);
  step(m, { start: true }, DT);
  const before = m.players[4].stamina;
  for (let i = 0; i < 120; i++) step(m, { right: true, sprint: true }, DT);
  const drained = m.players[4].stamina;
  check('stamina drains when sprinting', drained < before - 10, `before=${before} after=${drained}`);
  for (let i = 0; i < 240; i++) step(m, { right: true }, DT);
  check('stamina recovers when walking', m.players[4].stamina > drained + 10,
    `drained=${drained} recovered=${m.players[4].stamina}`);
}

// 14) An exhausted player is slow: 60% speed until stamina recovers.
{
  const m = createMatch(20261207);
  step(m, { start: true }, DT);
  const p = m.players[4];
  p.stamina = 0;
  p.tired = true;
  const x0 = p.x;
  for (let i = 0; i < 30; i++) step(m, { right: true, sprint: true }, DT);
  const tiredRun = p.x - x0;
  const m2 = createMatch(20261207);
  step(m2, { start: true }, DT);
  const q = m2.players[4];
  const y0 = q.x;
  for (let i = 0; i < 30; i++) step(m2, { right: true, sprint: true }, DT);
  const freshRun = q.x - y0;
  check('tired player runs slower', tiredRun < freshRun * 0.7,
    `tired=${tiredRun.toFixed(1)} fresh=${freshRun.toFixed(1)}`);
}

// 15) After a goal, the conceding team kicks off again.
{
  const m = createMatch(20261207);
  const target = setupShotOnGoal(m);
  shootBall(m, target.tx, target.ty, 1);
  for (let i = 0; i < 120 && m.phase !== 'goal'; i++) step(m, {}, DT);
  for (let i = 0; i < 150; i++) step(m, {}, DT);
  check('goal restarts with the conceding team holding the ball',
    m.phase === 'play' && m.ball.owner >= 0 && m.players[m.ball.owner].team === 1,
    `phase=${m.phase} owner=${m.ball.owner}`);
}

// 16) Ball out the side: throw-in, back in play.
{
  const m = createMatch(20261207);
  step(m, { start: true }, DT);
  m.ball.owner = -1;
  m.players[4].hasBall = false;
  m.ball.x = 640;
  m.ball.y = 100;
  m.ball.vx = 0;
  m.ball.vy = -400;
  m.ball.lastTouch = 0;
  for (let i = 0; i < 60 && m.ball.owner < 0; i++) step(m, {}, DT);
  check('ball out the side becomes a throw-in', m.ball.owner >= 0 && m.players[m.ball.owner].team === 1,
    `owner=${m.ball.owner} y=${m.ball.y.toFixed(1)}`);
}

// 17) Ball out behind the goal (outside the mouth): goal kick or corner.
{
  const m = createMatch(20261207);
  step(m, { start: true }, DT);
  m.ball.owner = -1;
  m.players[4].hasBall = false;
  m.ball.x = 1190;
  m.ball.y = 200;
  m.ball.vx = 400;
  m.ball.vy = 0;
  m.ball.lastTouch = 0;
  for (let i = 0; i < 60 && m.ball.owner < 0; i++) step(m, {}, DT);
  check('ball out behind the goal restarts play', m.ball.owner >= 0,
    `owner=${m.ball.owner} x=${m.ball.x.toFixed(1)}`);
}

// 18-19) Determinism: same seed + inputs = same hash; new seed differs.
{
  const inputs = scriptedPlayInputs().slice(0, 1800);
  const run = (seed) => {
    const m = createMatch(seed);
    for (const inp of inputs) step(m, inp, DT);
    return stateHash(m);
  };
  const h1 = run(20261207);
  const h2 = run(20261207);
  check('same seed + inputs give the same stateHash', h1 === h2, `${h1} vs ${h2}`);
  const h3 = run(777);
  check('a different seed plays a different match', h3 !== h1, `${h3} vs ${h1}`);
}

// 20) A tackle can win the ball (tried across seeds; at least one must land).
{
  let won = false;
  for (let seed = 1; seed <= 20 && !won; seed++) {
    const m = createMatch(seed);
    step(m, { start: true }, DT);
    // Komodo carrier, Garuda defender right on top of him.
    const carrier = m.players[9];
    m.ball.owner = 9;
    carrier.hasBall = true;
    m.players[4].hasBall = false;
    carrier.x = 700;
    carrier.y = 381;
    const def = m.players[3];
    def.x = 718;
    def.y = 381;
    m.control = 3;
    won = tryTackle(m);
  }
  check('a tackle can win the ball', won);
}

// 21) The keeper dives at an incoming shot.
{
  const m = createMatch(20261207);
  const target = setupShotOnGoal(m);
  const gkY0 = m.players[5].y;
  shootBall(m, target.tx, target.ty, 1);
  let dived = false;
  for (let i = 0; i < 30; i++) {
    step(m, {}, DT);
    if (m.players[5].dive || Math.abs(m.players[5].y - gkY0) > 4) { dived = true; break; }
  }
  check('keeper dives at an incoming shot', dived, `gkY=${m.players[5].y.toFixed(1)} dive=${!!m.players[5].dive}`);
}

// 22) Full time arrives exactly when the clock hits zero.
{
  const m = createMatch(20261207);
  step(m, { start: true }, DT);
  m.clockSec = 0.5;
  for (let i = 0; i < 60 && m.phase !== 'fulltime'; i++) step(m, {}, DT);
  check('full time at clock 0', m.phase === 'fulltime' && m.clockSec === 0, `phase=${m.phase}`);
}

// 23) Post-open fix: S moves the player DOWN (shoot moved to J).
// Measure the velocity right away: a pressing defender can body the
// carrier later, but the input itself must point down.
{
  const m = createMatch(20261207);
  step(m, { start: true }, DT);
  const y0 = m.players[4].y;
  for (let i = 0; i < 5; i++) step(m, { down: true }, DT);
  const vyDown = m.players[4].vy;
  for (let i = 0; i < 25; i++) step(m, { down: true }, DT);
  check('S moves the player down', vyDown > 50 && m.players[4].y > y0 + 10,
    `vy=${vyDown.toFixed(1)} y0=${y0.toFixed(1)} y=${m.players[4].y.toFixed(1)}`);
}

// 24) Tab switches control to another Garuda outfield player.
{
  const m = createMatch(20261207);
  step(m, { start: true }, DT);
  const before = m.control;
  switchControl(m);
  check('switchControl changes the controlled player', m.control !== before && m.control >= 1 && m.control <= 4,
    `before=${before} after=${m.control}`);
}

// 25) A lob pass actually rises. Read the height a few frames in: the
// receiver is close at kickoff and traps it quickly, which zeroes z.
{
  const m = createMatch(20261207);
  step(m, { start: true }, DT);
  passBall(m, true);
  for (let i = 0; i < 3; i++) step(m, {}, DT);
  check('lob pass lifts the ball', m.ball.z > 0, `z=${m.ball.z}`);
}

console.log(`WINTEST: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
