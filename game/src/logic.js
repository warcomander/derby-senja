// Derby Senja v3 — Floodlight Night. Pure match simulation (no DOM, no network).
// Seeded RNG (mulberry32 state kept in the match state): no Math.random,
// no Date.now, no eval anywhere in the simulation path. Deterministic:
// same seed + same inputs => same stateHash.

export const W = 1280;
export const H = 720;
export const PITCH = { x: 40, y: 118, w: 1200, h: 540 };
export const GOAL_HALF = 70; // goal mouth half-height
export const MATCH_SECONDS = 120;
export const DT = 1 / 60;

export const TEAMS = [
  {
    name: 'Garuda Senja FC', short: 'GARUDA', color: '#e63946', dark: '#a11f2b',
    attackDir: 1,
    squad: [
      { name: 'Gatot', num: 1, role: 'GK' },
      { name: 'Damar', num: 4, role: 'DF' },
      { name: 'Kirana', num: 8, role: 'DF' },
      { name: 'Sinta', num: 7, role: 'FW' },
      { name: 'Bara', num: 9, role: 'FW' },
    ],
  },
  {
    name: 'Komodo Biru FC', short: 'KOMODO', color: '#1e6fd9', dark: '#134a94',
    attackDir: -1,
    squad: [
      { name: 'Arka', num: 1, role: 'GK' },
      { name: 'Nara', num: 4, role: 'DF' },
      { name: 'Laras', num: 8, role: 'DF' },
      { name: 'Raka', num: 7, role: 'FW' },
      { name: 'Bima', num: 9, role: 'FW' },
    ],
  },
];

export function mulberry32Seed(seed) {
  return (seed >>> 0) || 1;
}

// Advance the match RNG state, return a float in [0, 1).
export function rngNext(st) {
  st.rs |= 0;
  st.rs = (st.rs + 0x6d2b79f5) | 0;
  let t = Math.imul(st.rs ^ (st.rs >>> 15), 1 | st.rs);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function dist(ax, ay, bx, by) { const dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }
function goalY() { return PITCH.y + PITCH.h / 2; }
function goalTop() { return goalY() - GOAL_HALF; }
function goalBot() { return goalY() + GOAL_HALF; }

function formationSpot(team, role, k) {
  const p = PITCH;
  const dir = TEAMS[team].attackDir;
  const cy = p.y + p.h / 2;
  let x, y;
  if (role === 'GK') { x = p.x + 70; y = cy; }
  else if (role === 'DF') { x = p.x + 330; y = k === 0 ? cy - 150 : cy + 150; }
  else { x = p.x + 560; y = k === 0 ? cy - 110 : cy + 110; }
  if (dir < 0) x = p.x + p.w - (x - p.x);
  return { x, y };
}

export function createMatch(seed) {
  const st = {
    seed, rs: mulberry32Seed(seed),
    playTick: 0, tick: 0,
    clock: MATCH_SECONDS,
    score: [0, 0],
    phase: 'play', // play | goal | restart | fulltime
    phaseTimer: 0,
    players: [],
    ball: { x: PITCH.x + PITCH.w / 2, y: goalY(), z: 0, vx: 0, vy: 0, vz: 0, owner: null, lastTouch: null },
    controlled: 4, // Bara (Garuda #9) by default
    stats: { shots: [0, 0], passes: [0, 0], tackles: [0, 0], tikiBest: [0, 0], tikiNow: [0, 0] },
    possTicks: [0, 0],
    scorers: [],
    events: [],
    fx: { bursts: [], confetti: [], passTrail: [], crowdJump: 0, shotPower: 0, aimX: 0, aimY: 0, speedLines: 0 },
    passPending: null,
    goalBanner: null,
    kickoffTeam: 0,
  };
  for (let t = 0; t < 2; t++) {
    let df = 0, fw = 0;
    for (let i = 0; i < 5; i++) {
      const s = TEAMS[t].squad[i];
      const spot = formationSpot(t, s.role, s.role === 'DF' ? df++ : s.role === 'FW' ? fw++ : 0);
      st.players.push({
        team: t, idx: i, name: s.name, num: s.num, role: s.role,
        x: spot.x, y: spot.y, vx: 0, vy: 0,
        stamina: 100, faceX: TEAMS[t].attackDir, faceY: 0,
        diving: 0, diveY: 0, stumble: 0, controlled: t === 0 && i === 4,
      });
    }
  }
  // Garuda kicks off.
  const bara = st.players[4];
  st.ball.owner = { team: 0, idx: 4 };
  st.ball.lastTouch = { team: 0, idx: 4 };
  return st;
}

function addEvent(st, type, text) {
  st.events.push({ type, text, tick: st.tick });
  if (st.events.length > 12) st.events.shift();
}

function resetPositions(st, kickoffTeam) {
  for (const pl of st.players) {
    const mates = st.players.filter((q) => q.team === pl.team);
    const di = mates.filter((q) => q.role === 'DF').indexOf(pl);
    const fi = mates.filter((q) => q.role === 'FW').indexOf(pl);
    const spot = formationSpot(pl.team, pl.role, pl.role === 'DF' ? di : pl.role === 'FW' ? fi : 0);
    pl.x = spot.x; pl.y = spot.y; pl.vx = 0; pl.vy = 0; pl.diving = 0; pl.stumble = 0;
  }
  const cx = PITCH.x + PITCH.w / 2;
  const cy = goalY();
  const kicker = st.players[kickoffTeam === 0 ? 4 : 9];
  kicker.x = cx - TEAMS[kickoffTeam].attackDir * 14;
  kicker.y = cy;
  st.ball.x = cx; st.ball.y = cy; st.ball.z = 0;
  st.ball.vx = 0; st.ball.vy = 0; st.ball.vz = 0;
  st.ball.owner = { team: kickoffTeam, idx: 4 };
  st.ball.lastTouch = { team: kickoffTeam, idx: 4 };
  st.kickoffTeam = kickoffTeam;
}

function nearestPlayer(st, x, y, team, excludeGk) {
  let best = null, bd = Infinity;
  for (const pl of st.players) {
    if (team !== undefined && pl.team !== team) continue;
    if (excludeGk && pl.role === 'GK') continue;
    const d = dist(x, y, pl.x, pl.y);
    if (d < bd) { bd = d; best = pl; }
  }
  return best;
}

function playerByRef(st, ref) {
  if (!ref) return null;
  return st.players[ref.team * 5 + ref.idx] || null;
}

function giveBall(st, pl) {
  const prev = playerByRef(st, st.ball.owner);
  st.ball.owner = { team: pl.team, idx: pl.idx };
  st.ball.lastTouch = { team: pl.team, idx: pl.idx };
  st.ball.vx = 0; st.ball.vy = 0; st.ball.vz = 0; st.ball.z = 0;
  // Successful reception of a pending pass by the same team: tiki-taka +1.
  if (st.passPending && st.passPending.team === pl.team && prev !== pl) {
    st.stats.tikiNow[pl.team] += 1;
    if (st.stats.tikiNow[pl.team] > st.stats.tikiBest[pl.team]) st.stats.tikiBest[pl.team] = st.stats.tikiNow[pl.team];
    if (st.stats.tikiNow[pl.team] >= 3) addEvent(st, 'tiki', 'TIKI-TAKA x' + st.stats.tikiNow[pl.team] + ' — ' + TEAMS[pl.team].short + ' membangun serangan!');
  }
  st.passPending = null;
}

// ---- actions ---------------------------------------------------------------

export function bestPassTarget(st, passer) {
  let best = null, bestScore = -Infinity;
  for (const pl of st.players) {
    if (pl.team !== passer.team || pl === passer) continue;
    const dx = pl.x - passer.x, dy = pl.y - passer.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < 30 || d > 460) continue;
    // Prefer forward progress + alignment with the passer's facing.
    const fwd = (dx * passer.faceX + dy * passer.faceY) / d;
    const attack = dx * TEAMS[passer.team].attackDir;
    const score = fwd * 2 + attack / 200 - d / 500 + (pl.role === 'FW' ? 0.4 : 0);
    if (score > bestScore) { bestScore = score; best = pl; }
  }
  return best;
}

export function passBall(st, passer, lob) {
  const target = bestPassTarget(st, passer);
  if (!target) return false;
  const lead = 0.35;
  const tx = target.x + target.vx * lead * 10;
  const ty = target.y + target.vy * lead * 10;
  const dx = tx - st.ball.x, dy = ty - st.ball.y;
  const d = Math.sqrt(dx * dx + dy * dy) || 1;
  const speed = lob ? 330 : 430;
  st.ball.owner = null;
  st.ball.vx = (dx / d) * speed;
  st.ball.vy = (dy / d) * speed;
  st.ball.vz = lob ? 210 : 0;
  st.ball.z = 0;
  st.stats.passes[passer.team] += 1;
  st.passPending = { team: passer.team, tick: st.tick, passer: { team: passer.team, idx: passer.idx } };
  st.fx.passTrail = [{ x: st.ball.x, y: st.ball.y }, { x: tx, y: ty }];
  st.fx.bursts.push({ text: 'TICK!', x: (st.ball.x + tx) / 2, y: (st.ball.y + ty) / 2 - 26, rot: -0.12, timer: 45, color: '#ffd60a' });
  return true;
}

export function shootBall(st, shooter, power, aimY) {
  const team = shooter.team;
  const dir = TEAMS[team].attackDir;
  const gx = dir > 0 ? PITCH.x + PITCH.w : PITCH.x;
  const gy = aimY !== undefined ? aimY : goalY() + (rngNext(st) - 0.5) * (GOAL_HALF * 1.4);
  const dx = gx - st.ball.x, dy = gy - st.ball.y;
  const d = Math.sqrt(dx * dx + dy * dy) || 1;
  const speed = 520 + 480 * clamp(power, 0.1, 1);
  st.ball.owner = null;
  st.ball.vx = (dx / d) * speed;
  st.ball.vy = (dy / d) * speed;
  st.ball.vz = 60 + 120 * power;
  st.stats.shots[team] += 1;
  st.fx.speedLines = 40;
  st.fx.bursts.push({ text: 'DARR!', x: st.ball.x + dir * 46, y: st.ball.y - 30, rot: 0.1, timer: 40, color: '#ffea00' });
  // Keeper reaction: dive toward the shot line.
  const gk = st.players[team === 0 ? 5 : 0];
  const tHit = Math.abs(gx - st.ball.x) / speed;
  gk.diving = 34;
  gk.diveY = clamp(gy + (rngNext(st) - 0.5) * 26, goalTop() + 8, goalBot() - 8);
  gk.diveT = tHit;
  return true;
}

export function tryTackle(st, tackler) {
  const owner = playerByRef(st, st.ball.owner);
  if (!owner || owner.team === tackler.team) return false;
  if (dist(tackler.x, tackler.y, owner.x, owner.y) > 30) return false;
  if (rngNext(st) < 0.55) {
    st.stats.tackles[tackler.team] += 1;
    st.stats.tikiNow[owner.team] = 0;
    giveBall(st, tackler);
    st.fx.bursts.push({ text: 'TACK!', x: tackler.x, y: tackler.y - 30, rot: -0.08, timer: 36, color: '#ffffff' });
    addEvent(st, 'tackle', TEAMS[tackler.team].short + ' merebut bola!');
    return true;
  }
  tackler.stumble = 26;
  return false;
}

export function switchControl(st) {
  const cur = st.players[st.controlled];
  let best = null, bd = Infinity;
  for (const pl of st.players) {
    if (pl.team !== 0 || pl === cur) continue;
    const d = dist(st.ball.x, st.ball.y, pl.x, pl.y);
    if (d < bd) { bd = d; best = pl; }
  }
  if (best) {
    cur.controlled = false;
    best.controlled = true;
    st.controlled = best.team * 5 + best.idx;
  }
  return st.players[st.controlled];
}

export function isFullTime(st) { return st.phase === 'fulltime'; }

// ---- AI --------------------------------------------------------------------

function aiTarget(st, pl) {
  const ball = st.ball;
  const owner = playerByRef(st, ball.owner);
  const myGoalX = pl.team === 0 ? PITCH.x : PITCH.x + PITCH.w;
  const oppGoalX = pl.team === 0 ? PITCH.x + PITCH.w : PITCH.x;
  const dir = TEAMS[pl.team].attackDir;
  if (pl.role === 'GK') {
    // Track the ball along the goal line; stay goal-side.
    const t = clamp(ball.y, goalTop() + 10, goalBot() - 10);
    return { x: myGoalX + (dir > 0 ? 26 : -26), y: t, chase: false };
  }
  if (owner && owner.team === pl.team) {
    if (owner === pl) {
      // Ball carrier: dribble toward goal, shoot in range, pass if pressed.
      const dGoal = Math.abs(oppGoalX - pl.x);
      const nearDef = nearestPlayer(st, pl.x, pl.y, 1 - pl.team, true);
      const press = nearDef ? dist(pl.x, pl.y, nearDef.x, nearDef.y) : 999;
      if (dGoal < 300) return { x: oppGoalX, y: goalY(), chase: false, shoot: true, power: 0.75 };
      if (press < 46) return { x: oppGoalX, y: goalY(), chase: false, pass: true };
      return { x: oppGoalX, y: clamp(pl.y + (rngNext(st) - 0.5) * 60, PITCH.y + 30, PITCH.y + PITCH.h - 30), chase: false };
    }
    // Support run: move to a forward anchor / open space.
    const anchorX = clamp(pl.x + dir * 130, PITCH.x + 60, PITCH.x + PITCH.w - 60);
    return { x: anchorX, y: clamp(owner.y + (pl.idx % 2 === 0 ? -120 : 120), PITCH.y + 40, PITCH.y + PITCH.h - 40), chase: false };
  }
  if (owner) {
    // Defending: nearest outfielder chases the carrier goal-side.
    const mates = st.players.filter((q) => q.team === pl.team && q.role !== 'GK');
    const chaser = nearestPlayer(st, owner.x, owner.y, pl.team, true);
    if (chaser === pl) {
      const gx = owner.x - dir * 26;
      return { x: gx, y: owner.y, chase: true };
    }
    // Others: goal-side marking anchors.
    return { x: clamp(owner.x - dir * 150, PITCH.x + 60, PITCH.x + PITCH.w - 60), y: clamp(pl.y, PITCH.y + 40, PITCH.y + PITCH.h - 40), chase: false };
  }
  // Loose ball: nearest player of each team chases it.
  const chaser = nearestPlayer(st, ball.x, ball.y, pl.team, false);
  if (chaser === pl) return { x: ball.x, y: ball.y, chase: true };
  return { x: clamp(pl.x, PITCH.x + 30, PITCH.x + PITCH.w - 30), y: clamp(pl.y, PITCH.y + 30, PITCH.y + PITCH.h - 30), chase: false };
}

function movePlayer(st, pl, tx, ty, sprint, dt) {
  const dx = tx - pl.x, dy = ty - pl.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d < 2) { pl.vx *= 0.8; pl.vy *= 0.8; return; }
  let speed = 150;
  if (sprint && pl.stamina > 0) { speed = 228; pl.stamina = Math.max(0, pl.stamina - 20 * dt); }
  else { pl.stamina = Math.min(100, pl.stamina + 12 * dt); }
  if (pl.stamina < 25) speed *= 0.65;
  if (pl.stumble > 0) { speed *= 0.4; pl.stumble -= 1; }
  pl.vx = (dx / d) * speed;
  pl.vy = (dy / d) * speed;
  pl.x += pl.vx * dt;
  pl.y += pl.vy * dt;
  pl.faceX = dx / d;
  pl.faceY = dy / d;
  pl.x = clamp(pl.x, PITCH.x - 30, PITCH.x + PITCH.w + 30);
  pl.y = clamp(pl.y, PITCH.y - 30, PITCH.y + PITCH.h + 30);
}

// ---- main step ---------------------------------------------------------------

function doGoal(st, scoringTeam) {
  const scorer = playerByRef(st, st.ball.lastTouch) || st.players[scoringTeam === 0 ? 4 : 9];
  st.score[scoringTeam] += 1;
  // Fictional 90-minute match clock for the HUD scorers line.
  const minLabel = [48, 67, 55, 71, 83][st.scorers.length % 5] + (st.scorers.length >= 5 ? 4 : 0);
  st.scorers.push({ name: scorer.name, team: scoringTeam, minute: minLabel });
  st.phase = 'goal';
  st.phaseTimer = 150;
  st.goalBanner = { text: 'GOOOL! ' + scorer.name.toUpperCase() + '!', sub: TEAMS[scoringTeam].short + ' ' + st.score[0] + '–' + st.score[1] };
  st.fx.crowdJump = 1;
  st.fx.bursts.push({ text: 'GOOOL!', x: W / 2, y: 300, rot: -0.06, timer: 150, color: '#ffea00', big: true });
  // Confetti from the goal that was scored on.
  const gx = scoringTeam === 0 ? PITCH.x + PITCH.w : PITCH.x;
  for (let i = 0; i < 90; i++) {
    st.fx.confetti.push({
      x: gx + (rngNext(st) - 0.5) * 120, y: goalY() + (rngNext(st) - 0.5) * 160,
      vx: (rngNext(st) - 0.5) * 160, vy: -40 - rngNext(st) * 160,
      color: ['#ffd60a', '#e63946', '#1e6fd9', '#ffffff', '#2fa84f'][i % 5], life: 130,
    });
  }
  addEvent(st, 'goal', 'GOOOL! ' + scorer.name + ' mencetak gol untuk ' + TEAMS[scoringTeam].name + '!');
  st.ball.owner = null;
  st.ball.vx = 0; st.ball.vy = 0; st.ball.vz = 0;
}

function restartBall(st, team, x, y) {
  // Throw-in / corner / goal kick: ball to the nearest player of `team`.
  const pl = nearestPlayer(st, x, y, team, false);
  st.ball.x = clamp(x, PITCH.x + 10, PITCH.x + PITCH.w - 10);
  st.ball.y = clamp(y, PITCH.y + 10, PITCH.y + PITCH.h - 10);
  st.ball.z = 0; st.ball.vx = 0; st.ball.vy = 0; st.ball.vz = 0;
  if (pl) { giveBall(st, pl); pl.x = st.ball.x; pl.y = st.ball.y; }
  st.phase = 'restart';
  st.phaseTimer = 22;
}

export function step(st, input, dt) {
  input = input || {};
  st.tick += 1;
  const dtS = dt || DT;

  // Decay fx.
  for (const b of st.fx.bursts) b.timer -= 1;
  st.fx.bursts = st.fx.bursts.filter((b) => b.timer > 0);
  for (const c of st.fx.confetti) { c.x += c.vx * dtS; c.y += c.vy * dtS; c.vy += 260 * dtS; c.life -= 1; }
  st.fx.confetti = st.fx.confetti.filter((c) => c.life > 0 && c.y < H + 20);
  if (st.fx.speedLines > 0) st.fx.speedLines -= 1;
  if (st.fx.crowdJump > 0) st.fx.crowdJump = Math.max(0, st.fx.crowdJump - 0.004);
  if (st.fx.passTrail.length > 0 && !st.passPending) st.fx.passTrail = [];

  if (st.phase === 'fulltime') return st;

  if (st.phase === 'goal') {
    st.phaseTimer -= 1;
    if (st.phaseTimer <= 0) {
      st.goalBanner = null;
      st.fx.crowdJump = 0;
      // The conceding team kicks off.
      const lastScorer = st.scorers[st.scorers.length - 1];
      resetPositions(st, lastScorer ? 1 - lastScorer.team : 0);
      st.phase = 'play';
    }
    return st;
  }
  if (st.phase === 'restart') {
    st.phaseTimer -= 1;
    if (st.phaseTimer <= 0) st.phase = 'play';
    return st;
  }

  // Clock.
  st.playTick += 1;
  st.clock = Math.max(0, MATCH_SECONDS - st.playTick / 60);
  if (st.clock <= 0) {
    st.phase = 'fulltime';
    addEvent(st, 'fulltime', 'Peluit panjang! Full time — ' + TEAMS[0].short + ' ' + st.score[0] + '–' + st.score[1] + ' ' + TEAMS[1].short);
    return st;
  }

  // Possession stat.
  const owner = playerByRef(st, st.ball.owner);
  if (owner) st.possTicks[owner.team] += 1;

  // Controlled player (team 0).
  const ctrl = st.players[st.controlled];
  let mx = 0, my = 0;
  if (input.left) mx -= 1;
  if (input.right) mx += 1;
  if (input.up) my -= 1;
  if (input.down) my += 1;
  if (mx !== 0 || my !== 0) {
    const len = Math.sqrt(mx * mx + my * my);
    movePlayer(st, ctrl, ctrl.x + (mx / len) * 100, ctrl.y + (my / len) * 100, !!input.sprint, dtS);
  } else {
    ctrl.vx *= 0.8; ctrl.vy *= 0.8;
    ctrl.stamina = Math.min(100, ctrl.stamina + 12 * dtS);
  }
  if (input.switch) switchControl(st);
  if (owner === ctrl) {
    if (input.pass) passBall(st, ctrl, !!input.lob);
    if (input.shoot) shootBall(st, ctrl, input.shootPower !== undefined ? input.shootPower : 0.6, input.aimY);
    st.fx.shotPower = input.charging ? clamp(input.shootPower || 0, 0, 1) : 0;
  } else if (input.tackle) {
    tryTackle(st, ctrl);
  }

  // AI for everyone else.
  for (const pl of st.players) {
    if (pl === ctrl) continue;
    const tgt = aiTarget(st, pl);
    if (tgt.shoot && playerByRef(st, st.ball.owner) === pl) {
      shootBall(st, pl, tgt.power || 0.7);
      continue;
    }
    if (tgt.pass && playerByRef(st, st.ball.owner) === pl) {
      passBall(st, pl, false);
      continue;
    }
    const sprint = tgt.chase && dist(pl.x, pl.y, st.ball.x, st.ball.y) > 120;
    movePlayer(st, pl, tgt.x, tgt.y, sprint, dtS);
    // GK dive tracking: slide toward the dive point while diving.
    if (pl.role === 'GK' && pl.diving > 0) {
      pl.diving -= 1;
      const k = 0.12;
      pl.y += (pl.diveY - pl.y) * k;
    }
  }

  // Ball with owner: dribble at the feet.
  const own2 = playerByRef(st, st.ball.owner);
  if (own2) {
    st.ball.x = own2.x + own2.faceX * 14;
    st.ball.y = own2.y + own2.faceY * 14;
    st.ball.z = 0;
    st.ball.vx = 0; st.ball.vy = 0; st.ball.vz = 0;
  } else {
    // Free ball physics.
    st.ball.x += st.ball.vx * dtS;
    st.ball.y += st.ball.vy * dtS;
    st.ball.z += st.ball.vz * dtS;
    if (st.ball.z > 0) st.ball.vz -= 620 * dtS;
    if (st.ball.z <= 0) { st.ball.z = 0; if (st.ball.vz < -60) st.ball.vz = -st.ball.vz * 0.45; else st.ball.vz = 0; }
    const fr = Math.pow(0.35, dtS);
    st.ball.vx *= fr; st.ball.vy *= fr;
    if (Math.abs(st.ball.vx) < 4) st.ball.vx = 0;
    if (Math.abs(st.ball.vy) < 4) st.ball.vy = 0;

    // Pickup: nearest player within 15px while the ball is slow and low.
    const speed = Math.sqrt(st.ball.vx * st.ball.vx + st.ball.vy * st.ball.vy);
    if (st.ball.z < 26 && speed < 300) {
      const near = nearestPlayer(st, st.ball.x, st.ball.y, undefined, false);
      if (near && dist(st.ball.x, st.ball.y, near.x, near.y) < 16) {
        // Keeper save check happens at the line; here a clean pickup.
        giveBall(st, near);
      }
    }

    // Goal detection.
    const inMouth = st.ball.y > goalTop() && st.ball.y < goalBot();
    if (st.ball.x < PITCH.x - 6 && inMouth && st.ball.z < 60) {
      // Komodo (team 1) attacks left: ball in left goal => team 1 scores... wait:
      // team 0 attacks right, team 1 attacks left. Left goal belongs to team 0.
      doGoal(st, 1);
      return st;
    }
    if (st.ball.x > PITCH.x + PITCH.w + 6 && inMouth && st.ball.z < 60) {
      doGoal(st, 0);
      return st;
    }
    // Out of bounds.
    if (st.ball.x < PITCH.x - 6 || st.ball.x > PITCH.x + PITCH.w + 6) {
      const last = playerByRef(st, st.ball.lastTouch);
      const defTeam = st.ball.x < PITCH.x ? 0 : 1; // defending team of that goal
      if (inMouth) {
        // Crossed behind the line outside the mouth: goal kick / corner.
        if (last && last.team === defTeam) restartBall(st, 1 - defTeam, st.ball.x < PITCH.x ? PITCH.x + 60 : PITCH.x + PITCH.w - 60, st.ball.y);
        else restartBall(st, defTeam, st.ball.x < PITCH.x ? PITCH.x + 40 : PITCH.x + PITCH.w - 40, goalY());
      } else {
        // Side line: throw-in to the team that did NOT touch it last.
        const entitled = last ? 1 - last.team : 0;
        restartBall(st, entitled, clamp(st.ball.x, PITCH.x + 30, PITCH.x + PITCH.w - 30), clamp(st.ball.y, PITCH.y + 30, PITCH.y + PITCH.h - 30));
      }
      return st;
    }
    if (st.ball.y < PITCH.y - 6 || st.ball.y > PITCH.y + PITCH.h + 6) {
      const last = playerByRef(st, st.ball.lastTouch);
      const entitled = last ? 1 - last.team : 0;
      restartBall(st, entitled, clamp(st.ball.x, PITCH.x + 30, PITCH.x + PITCH.w - 30), st.ball.y < PITCH.y ? PITCH.y + 30 : PITCH.y + PITCH.h - 30);
      return st;
    }
  }

  // Pass timeout: a pass nobody collects resets tiki-taka.
  if (st.passPending && st.tick - st.passPending.tick > 150) {
    st.stats.tikiNow[st.passPending.team] = 0;
    st.passPending = null;
  }
  return st;
}

// ---- scripted shots --------------------------------------------------------

export function setupShotOnGoal(st, n) {
  resetPositions(st, 0);
  st.phase = 'play';
  st.phaseTimer = 0;
  st.goalBanner = null;
  st.fx = { bursts: [], confetti: [], passTrail: [], crowdJump: 0, shotPower: 0, aimX: 0, aimY: 0, speedLines: 0 };
  const cy = goalY();
  const P = PITCH;
  if (n === 1) {
    // COVER: goal + celebration. Ball inside the right goal, 1-0, 01:12.
    st.score = [1, 0];
    st.clock = 72; st.playTick = (MATCH_SECONDS - 72) * 60;
    st.scorers = [{ name: 'Bara', team: 0, minute: 48 }];
    const bara = st.players[4];
    bara.x = P.x + P.w - 120; bara.y = cy - 40;
    st.ball.owner = null;
    st.ball.x = P.x + P.w + 4; st.ball.y = cy; st.ball.z = 0; st.ball.vx = 0; st.ball.vy = 0; st.ball.vz = 0;
    st.ball.lastTouch = { team: 0, idx: 4 };
    st.goalBanner = { text: 'GOOOL! BARA!', sub: 'GARUDA 1–0 KOMODO' };
    st.fx.crowdJump = 1;
    st.fx.bursts.push({ text: 'GOOOL!', x: W / 2, y: 300, rot: -0.06, timer: 9999, color: '#ffea00', big: true });
    for (let i = 0; i < 90; i++) {
      st.fx.confetti.push({
        x: P.x + P.w - 60 - (i % 9) * 22, y: cy - 120 + ((i * 37) % 240),
        vx: -20 + (i % 5) * 12, vy: -30 - (i % 7) * 10,
        color: ['#ffd60a', '#e63946', '#1e6fd9', '#ffffff', '#2fa84f'][i % 5], life: 9999,
      });
    }
    st.events = [{ type: 'goal', text: 'GOOOL! Bara menyundul umpan Kirana!', tick: 0 }];
  } else if (n === 2) {
    // Build-up tiki-taka. 0-0, 01:41, curved pass line between 3 red figures.
    st.score = [0, 0];
    st.clock = 101; st.playTick = (MATCH_SECONDS - 101) * 60;
    st.stats.tikiNow = [3, 0]; st.stats.tikiBest = [3, 0];
    st.stats.passes = [7, 4];
    const damar = st.players[1], kirana = st.players[2], sinta = st.players[3], bara = st.players[4];
    damar.x = P.x + 430; damar.y = cy + 60;
    kirana.x = P.x + 560; kirana.y = cy - 90;
    sinta.x = P.x + 700; sinta.y = cy + 40;
    bara.x = P.x + 820; bara.y = cy - 120;
    st.ball.owner = { team: 0, idx: 2 };
    st.ball.x = kirana.x + 14; st.ball.y = kirana.y;
    st.ball.lastTouch = { team: 0, idx: 2 };
    st.fx.passTrail = [{ x: damar.x, y: damar.y }, { x: kirana.x, y: kirana.y }, { x: sinta.x, y: sinta.y }, { x: bara.x, y: bara.y }];
    st.fx.bursts.push({ text: 'TICK!', x: kirana.x + 82, y: kirana.y - 54, rot: -0.1, timer: 9999, color: '#ffd60a' });
    st.events = [{ type: 'tiki', text: 'TIKI-TAKA x3 — Garuda membangun serangan!', tick: 0 }];
  } else if (n === 3) {
    // Power shot. 1-0, 00:58, full SHOT POWER, keeper diving, DARR!
    st.score = [1, 0];
    st.clock = 58; st.playTick = (MATCH_SECONDS - 58) * 60;
    st.scorers = [{ name: 'Bara', team: 0, minute: 48 }];
    st.stats.shots = [6, 3];
    const bara = st.players[4];
    bara.x = P.x + P.w - 300; bara.y = cy + 30;
    const gk = st.players[5];
    gk.x = P.x + P.w - 26; gk.y = cy - 10; gk.diving = 9999; gk.diveY = cy - 52;
    st.ball.owner = null;
    st.ball.x = P.x + P.w - 210; st.ball.y = cy + 18; st.ball.z = 42;
    st.ball.vx = 620; st.ball.vy = -60; st.ball.vz = 40;
    st.ball.lastTouch = { team: 0, idx: 4 };
    st.fx.shotPower = 1;
    st.fx.aimX = P.x + P.w - 8; st.fx.aimY = cy - 58;
    st.fx.speedLines = 9999;
    st.fx.bursts.push({ text: 'DARR!', x: st.ball.x + 60, y: st.ball.y - 34, rot: 0.1, timer: 9999, color: '#ffea00' });
    st.events = [{ type: 'shot', text: 'Bara menembak keras dari luar kotak penalti!', tick: 0 }];
  } else {
    // Full time. 2-1, 00:00, trophy panel, players celebrating.
    st.score = [2, 1];
    st.clock = 0; st.playTick = MATCH_SECONDS * 60;
    st.phase = 'fulltime';
    st.scorers = [
      { name: 'Bara', team: 0, minute: 48 },
      { name: 'Bima', team: 1, minute: 55 },
      { name: 'Kirana', team: 0, minute: 67 },
    ];
    st.stats.shots = [9, 5]; st.stats.passes = [18, 11]; st.stats.tackles = [5, 3];
    st.stats.tikiBest = [4, 2]; st.stats.tikiNow = [0, 0];
    const bara = st.players[4], sinta = st.players[3];
    bara.x = P.x + 300; bara.y = cy - 60;
    sinta.x = P.x + 380; sinta.y = cy + 80;
    st.ball.owner = null;
    st.ball.x = P.x + 340; st.ball.y = cy + 10; st.ball.z = 0; st.ball.vx = 0; st.ball.vy = 0; st.ball.vz = 0;
    st.events = [{ type: 'fulltime', text: 'Peluit panjang! Full time — GARUDA 2–1 KOMODO', tick: 0 }];
  }
  return st;
}

// ---- scripted autopilot (wintest) ------------------------------------------

export function scriptedPlayInputs(st) {
  const input = {};
  const ctrl = st.players[st.controlled];
  const owner = playerByRef(st, st.ball.owner);
  const oppGoalX = PITCH.x + PITCH.w;
  if (owner && owner.team === 0) {
    const carrier = owner;
    if (carrier !== ctrl) {
      // Move the controlled player toward the carrier to support.
      const dx = carrier.x - ctrl.x, dy = carrier.y - ctrl.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      if (d > 60) { input.right = dx > 0; input.left = dx < 0; input.up = dy < 0; input.down = dy > 0; }
      return input;
    }
    const dGoal = Math.abs(oppGoalX - carrier.x);
    const nearDef = nearestPlayer(st, carrier.x, carrier.y, 1, true);
    const press = nearDef ? dist(carrier.x, carrier.y, nearDef.x, nearDef.y) : 999;
    if (dGoal < 300) { input.shoot = true; input.shootPower = 0.8; input.aimY = goalY() + (rngNext(st) - 0.5) * 90; return input; }
    if (press < 48) { input.pass = true; return input; }
    input.right = true; input.sprint = carrier.stamina > 40;
    if (carrier.y > goalY() + 40) input.up = true;
    if (carrier.y < goalY() - 40) input.down = true;
    return input;
  }
  if (owner && owner.team === 1) {
    // Chase and tackle.
    const dx = owner.x - ctrl.x, dy = owner.y - ctrl.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    if (d > 24) {
      input.right = dx > 0; input.left = dx < 0; input.up = dy < 0; input.down = dy > 0;
      input.sprint = d > 120 && ctrl.stamina > 30;
    } else {
      input.tackle = true;
    }
    return input;
  }
  // Loose ball: chase it.
  const dx = st.ball.x - ctrl.x, dy = st.ball.y - ctrl.y;
  const d = Math.sqrt(dx * dx + dy * dy) || 1;
  if (d > 20) {
    input.right = dx > 0; input.left = dx < 0; input.up = dy < 0; input.down = dy > 0;
    input.sprint = d > 150 && ctrl.stamina > 30;
  }
  return input;
}

// ---- hashing -----------------------------------------------------------------

export function stateHash(st) {
  const parts = [
    st.playTick, st.clock.toFixed(2), st.score.join('-'), st.phase,
    st.ball.x.toFixed(1), st.ball.y.toFixed(1), st.ball.z.toFixed(1),
    st.ball.owner ? st.ball.owner.team + ':' + st.ball.owner.idx : 'free',
    st.stats.shots.join(','), st.stats.passes.join(','), st.stats.tackles.join(','),
    st.stats.tikiBest.join(','),
  ];
  for (const pl of st.players) parts.push(pl.x.toFixed(1) + ',' + pl.y.toFixed(1) + ',' + Math.round(pl.stamina));
  const s = parts.join('|');
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return ('0000000' + (h >>> 0).toString(16)).slice(-8);
}
