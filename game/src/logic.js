// DERBY SENJA — pure match logic (no DOM, no clock, no unseeded randomness).
// 5-a-side arcade soccer: Garuda Senja FC vs Komodo Biru FC, a 2-minute match
// in the Senja Cup final. Every random choice comes from mulberry32(seed), so
// the same seed and the same inputs always play the same match.
//
// API: createMatch(seed), step(m, input, dt), passBall(m, lob),
// shootBall(m, tx, ty, power), tryTackle(m), switchControl(m),
// isFullTime(m), scriptedPlayInputs(), setupShotOnGoal(m), stateHash(m),
// presetShot(m, n) — the four frozen screenshot moments.

export const PITCH = { x0: 70, x1: 1210, y0: 90, y1: 662 };
export const GOAL = { y0: 306, y1: 456, cy: 381 };
export const MATCH_SECONDS = 120;
export const PLAYER_R = 16;
export const BALL_R = 7;

const TAU = Math.PI * 2;

// Seeded PRNG: mulberry32. Deterministic per seed; never any other source.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

// Difficulty as one skill profile (Limn League pattern): a single place to
// tune, not numbers scattered through the AI.
export const DIFF = {
  chaseSpeed: 228,
  carrierSpeed: 185,
  walkSpeed: 205,
  sprintSpeed: 305,
  staminaDrain: 22,
  staminaRegen: 14,
  passSpeed: 560,
  lobSpeed: 470,
  shotBase: 620,
  shotPower: 380,
  shotRange: 320,
  shotErr: 0.14,
  gkDiveSpeed: 320,
  pressRadius: 75,
  tackleRadius: 30,
  markRefresh: 0.4,
};

export const TEAMS = [
  { name: 'Garuda Senja FC', short: 'GRD', color: '#e63946', attack: 1 },
  { name: 'Komodo Biru FC', short: 'KMD', color: '#1e6fd9', attack: -1 },
];

const SQUADS = [
  [
    { num: 1, name: 'Gatot', role: 'GK' },
    { num: 4, name: 'Damar', role: 'DF' },
    { num: 8, name: 'Kirana', role: 'DF' },
    { num: 7, name: 'Sinta', role: 'FW' },
    { num: 9, name: 'Bara', role: 'FW' },
  ],
  [
    { num: 1, name: 'Arka', role: 'GK' },
    { num: 4, name: 'Nara', role: 'DF' },
    { num: 8, name: 'Laras', role: 'DF' },
    { num: 7, name: 'Raka', role: 'FW' },
    { num: 9, name: 'Bima', role: 'FW' },
  ],
];

// Role anchors: each player's "home" spot. The shape shifts with the ball
// instead of everyone chasing it (the mob problem, solved by anchors).
function anchorFor(team, idx) {
  if (team === 0) {
    if (idx === 0) return { x: 104, y: 381 };
    if (idx === 1) return { x: 330, y: 250 };
    if (idx === 2) return { x: 330, y: 512 };
    if (idx === 3) return { x: 545, y: 300 };
    return { x: 545, y: 462 };
  }
  if (idx === 5) return { x: 1176, y: 381 };
  if (idx === 6) return { x: 950, y: 250 };
  if (idx === 7) return { x: 950, y: 512 };
  if (idx === 8) return { x: 735, y: 300 };
  return { x: 735, y: 462 };
}

function makePlayer(team, idx, x, y) {
  const s = SQUADS[team][idx - team * 5];
  const home = anchorFor(team, idx);
  return {
    team, idx, num: s.num, name: s.name, role: s.role,
    x, y, vx: 0, vy: 0, face: team === 0 ? 0 : Math.PI,
    stamina: 100, tired: false, hasBall: false,
    homeX: home.x, homeY: home.y,
    slow: 0, slip: 0, dive: null,
  };
}

function makeCrowd(rng) {
  const palette = ['#f4f1de', '#e07a5f', '#81b29a', '#f2cc8f', '#e63946', '#1e6fd9', '#ffd23f', '#ffffff'];
  const crowd = [];
  for (let i = 0; i < 240; i++) {
    const top = i % 2 === 0;
    crowd.push({
      x: 60 + rng() * 1160,
      y: top ? 63 + rng() * 18 : 671 + rng() * 26,
      c: palette[Math.floor(rng() * palette.length)],
      ph: rng() * TAU,
      sp: 2 + rng() * 3,
    });
  }
  return crowd;
}

export function createMatch(seed) {
  const rng = mulberry32(seed);
  const m = {
    seed, rng,
    tick: 0, clockSec: MATCH_SECONDS,
    phase: 'title', phaseT: 0,
    players: [],
    ball: {
      x: 640, y: 381, z: 0, vx: 0, vy: 0, vz: 0,
      owner: 4, lastTouch: 0, passTo: -1, passT: 0, trail: [],
      noPick: -1, noPickT: 0,
    },
    score: { sen: 0, bir: 0 },
    goalBanner: null, confetti: [], crowdEnergy: 0.25, shake: 0,
    lastScorer: -1,
    stats: { passes: 0, shots: 0, goalsSen: 0, goalsBir: 0, tackles: 0, tikiBest: 0 },
    tiki: 0, lastPassTeam: -1,
    control: 4, manualSwitchT: 0,
    kickoffTeam: 0,
    shotMemory: { left: 0, right: 0, center: 0 },
    markTimer: 0, marks: [1, 2, 3, 4],
    passArrow: null, receiverGlow: -1,
    shotCharge: 0, charging: false,
    restartRequested: false, showHelp: false,
    lastEvent: 'Kickoff — Garuda Senja memegang bola.',
    crowd: makeCrowd(rng),
  };
  resetPositions(m, 0);
  return m;
}

// Kickoff formation. The team that conceded holds the ball.
export function resetPositions(m, kickoffTeam) {
  m.kickoffTeam = kickoffTeam;
  const spots = [
    [104, 381], [330, 250], [330, 512], [585, 340], [585, 422],
    [1176, 381], [950, 250], [950, 512], [695, 340], [695, 422],
  ];
  m.players = [];
  for (let i = 0; i < 10; i++) {
    const team = i < 5 ? 0 : 1;
    m.players.push(makePlayer(team, i, spots[i][0], spots[i][1]));
  }
  const carrier = kickoffTeam === 0 ? 4 : 9;
  const cx = kickoffTeam === 0 ? 615 : 665;
  m.players[carrier].x = cx;
  m.players[carrier].y = 381;
  m.players[carrier].hasBall = true;
  m.players[carrier].face = kickoffTeam === 0 ? 0 : Math.PI;
  m.ball.x = cx + (kickoffTeam === 0 ? 20 : -20);
  m.ball.y = 381;
  m.ball.z = 0;
  m.ball.vx = 0; m.ball.vy = 0; m.ball.vz = 0;
  m.ball.owner = carrier;
  m.ball.lastTouch = kickoffTeam;
  m.ball.passTo = -1;
  m.ball.passT = 0;
  m.ball.noPick = -1;
  m.ball.noPickT = 0;
  m.ball.trail = [];
  m.control = 4; // the human always drives a Garuda player, whoever kicks off
  m.passArrow = null;
  m.receiverGlow = -1;
  m.shotCharge = 0;
  m.charging = false;
  for (const p of m.players) { p.vx = 0; p.vy = 0; p.slow = 0; p.slip = 0; p.dive = null; }
}

function spawnConfetti(m, x, y, n) {
  const palette = ['#ffd23f', '#e63946', '#1e6fd9', '#ffffff', '#81b29a', '#f2cc8f'];
  for (let i = 0; i < n; i++) {
    m.confetti.push({
      x, y,
      vx: (m.rng() - 0.5) * 420 + (x > 640 ? -160 : 160),
      vy: -80 - m.rng() * 260,
      c: palette[Math.floor(m.rng() * palette.length)],
      life: 1.4 + m.rng() * 1.1,
      size: 3 + m.rng() * 4,
    });
  }
}

// ---------------------------------------------------------------- movement

function moveToward(p, tx, ty, speed, dt) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 2) { p.vx = 0; p.vy = 0; return; }
  const s = Math.min(speed, d / Math.max(dt, 0.001));
  p.vx = (dx / d) * s;
  p.vy = (dy / d) * s;
}

function speedFactor(p) {
  let f = 1;
  if (p.tired) f *= 0.6;
  if (p.slow > 0) f *= 0.55;
  if (p.slip > 0) f *= 0.3;
  return f;
}

function goalX(team) {
  // The goal the team attacks: Garuda attacks right (x1), Komodo left (x0).
  return TEAMS[team].attack > 0 ? PITCH.x1 : PITCH.x0;
}

function goalYAt(team, y) {
  return clamp(y, GOAL.y0 + 8, GOAL.y1 - 8);
}

// ---------------------------------------------------------------- the step

export function step(m, input, dt) {
  m.tick += 1;
  if (m.manualSwitchT > 0) m.manualSwitchT -= dt;

  if (m.phase === 'title') {
    if (input.start) {
      m.phase = 'play';
      m.phaseT = 0;
      m.lastEvent = 'Kickoff! Garuda Senja memulai laga.';
    }
    return;
  }

  if (m.phase === 'goal') {
    m.phaseT += dt;
    updateFx(m, dt);
    if (m.phaseT >= 2) {
      const conceded = 1 - m.lastScorer;
      resetPositions(m, conceded);
      m.goalBanner = null;
      m.phase = 'play';
      m.phaseT = 0;
      m.lastEvent = `Kickoff — ${TEAMS[conceded].name} memegang bola.`;
    }
    return;
  }

  if (m.phase === 'fulltime') {
    m.phaseT += dt;
    updateFx(m, dt);
    if (input.restart) m.restartRequested = true;
    return;
  }

  // ---- play phase ----
  m.clockSec -= dt;
  if (m.clockSec <= 0) {
    m.clockSec = 0;
    m.phase = 'fulltime';
    m.phaseT = 0;
    m.ball.owner = -1;
    for (const p of m.players) p.hasBall = false;
    m.lastEvent = fullTimeLine(m);
    return;
  }

  handleInput(m, input, dt);
  runAi(m, dt);
  integratePlayers(m, dt);
  separatePlayers(m);
  updateBall(m, dt);
  updateFx(m, dt);
  if (m.markTimer > 0) m.markTimer -= dt;
}

function fullTimeLine(m) {
  if (m.score.sen > m.score.bir) return `FULL TIME — GARUDA SENJA MENANG ${m.score.sen}–${m.score.bir}`;
  if (m.score.bir > m.score.sen) return `FULL TIME — KOMODO BIRU MENANG ${m.score.bir}–${m.score.sen}`;
  return `FULL TIME — DRAW ${m.score.sen}–${m.score.bir}`;
}

function updateFx(m, dt) {
  // Confetti falls and fades.
  for (const c of m.confetti) {
    c.vy += 300 * dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.life -= dt;
  }
  m.confetti = m.confetti.filter((c) => c.life > 0 && c.y < 720);
  m.crowdEnergy += (0.25 - m.crowdEnergy) * Math.min(1, 0.25 * dt);
  if (m.shake > 0) m.shake = Math.max(0, m.shake - 22 * dt);
  if (m.passArrow && m.passArrow.t > 0) m.passArrow.t -= dt;
  if (m.goalBanner && m.goalBanner.t > 0) m.goalBanner.t -= dt;
}

// ---------------------------------------------------------------- input

function handleInput(m, input, dt) {
  const p = m.players[m.control];
  if (!p) return;

  // Movement: WASD / arrows. S is pure down-movement (shoot moved to J).
  let dx = 0;
  let dy = 0;
  if (input.left) dx -= 1;
  if (input.right) dx += 1;
  if (input.up) dy -= 1;
  if (input.down) dy += 1;
  const moving = dx !== 0 || dy !== 0;
  if (moving) {
    const len = Math.hypot(dx, dy);
    dx /= len;
    dy /= len;
    p.face = Math.atan2(dy, dx);
  }

  const sprinting = !!input.sprint && p.stamina > 0 && moving && p.slip <= 0;
  if (sprinting) {
    p.stamina = Math.max(0, p.stamina - DIFF.staminaDrain * dt);
    if (p.stamina <= 0) p.tired = true;
  } else {
    p.stamina = Math.min(100, p.stamina + DIFF.staminaRegen * dt);
    if (p.stamina > 25) p.tired = false;
  }

  let speed = p.hasBall ? DIFF.carrierSpeed : DIFF.walkSpeed;
  if (sprinting) speed = DIFF.sprintSpeed;
  speed *= speedFactor(p);
  // Accelerate toward the wanted velocity: responsive but not teleporting.
  const wantVx = dx * speed;
  const wantVy = dy * speed;
  const k = Math.min(1, 12 * dt);
  p.vx += (wantVx - p.vx) * k;
  p.vy += (wantVy - p.vy) * k;

  if (input.pass) passBall(m, !!input.passHold);
  if (input.shootHold) {
    m.charging = true;
    m.shotCharge = Math.min(1, m.shotCharge + dt / 0.5);
  }
  if (input.shoot) {
    const power = m.charging ? Math.max(0.35, m.shotCharge) : 0.45;
    let tx2;
    let ty2;
    if (input.mx !== undefined && input.my !== undefined) {
      tx2 = input.mx;
      ty2 = input.my;
    } else {
      // Keyboard shot: pick the corner the keeper is NOT covering.
      tx2 = goalX(p.team);
      const gk = m.players[p.team === 0 ? 5 : 0];
      ty2 = gk.y > GOAL.cy ? GOAL.y0 + 24 : GOAL.y1 - 24;
    }
    shootBall(m, tx2, ty2, power);
    m.charging = false;
    m.shotCharge = 0;
  }
  if (input.switch) switchControl(m);
  if (input.tackle) tryTackle(m);

  // Auto-switch on defence: when the opponent holds the ball, control goes
  // to the teammate nearest it (unless the player switched manually lately).
  if (m.ball.owner >= 0 && m.players[m.ball.owner].team === 1 && m.manualSwitchT <= 0) {
    let best = -1;
    let bestD = Infinity;
    for (let i = 1; i < 5; i++) {
      const q = m.players[i];
      const d = dist(q.x, q.y, m.ball.x, m.ball.y);
      if (d < bestD) { bestD = d; best = i; }
    }
    const cd = dist(p.x, p.y, m.ball.x, m.ball.y);
    if (best >= 0 && best !== m.control && cd > 220 && bestD < cd - 60) {
      m.control = best;
    }
  }
}

function integratePlayers(m, dt) {
  for (const p of m.players) {
    if (p.slow > 0) p.slow -= dt;
    if (p.slip > 0) p.slip -= dt;
    if (p.dive) {
      p.dive.t -= dt;
      p.vx = p.dive.vx;
      p.vy = p.dive.vy;
      if (p.dive.t <= 0) p.dive = null;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.x = clamp(p.x, PITCH.x0 + PLAYER_R, PITCH.x1 - PLAYER_R);
    p.y = clamp(p.y, PITCH.y0 + PLAYER_R, PITCH.y1 - PLAYER_R);
    // The ball carrier drags the ball along.
    if (p.hasBall) {
      m.ball.x = p.x + Math.cos(p.face) * 20;
      m.ball.y = p.y + Math.sin(p.face) * 20;
      m.ball.z = Math.max(0, m.ball.z - 240 * dt);
      m.ball.vx = 0;
      m.ball.vy = 0;
    }
  }
}

function separatePlayers(m) {
  for (let i = 0; i < m.players.length; i++) {
    for (let j = i + 1; j < m.players.length; j++) {
      const a = m.players[i];
      const b = m.players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER_R * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

// ---------------------------------------------------------------- AI

function runAi(m, dt) {
  const carrier = m.ball.owner >= 0 ? m.players[m.ball.owner] : null;

  // Refresh man-marking assignments every 0.4 s.
  if (m.markTimer <= 0) {
    m.markTimer = DIFF.markRefresh;
    // Komodo outfield (6..9) each mark a Garuda outfield (1..4), nearest first.
    const taken = new Set();
    m.marks = [];
    for (let d = 6; d <= 9; d++) {
      let best = -1;
      let bestD = Infinity;
      for (let t = 1; t <= 4; t++) {
        if (taken.has(t)) continue;
        const dd = dist(m.players[d].x, m.players[d].y, m.players[t].x, m.players[t].y);
        if (dd < bestD) { bestD = dd; best = t; }
      }
      if (best >= 0) taken.add(best);
      m.marks.push(best);
    }
  }

  for (let i = 0; i < m.players.length; i++) {
    const p = m.players[i];
    if (i === m.control) continue; // the human drives this one
    if (p.dive) continue; // a diving keeper is committed
    if (p.role === 'GK') {
      aiKeeper(m, p, dt);
      continue;
    }
    if (carrier && carrier.idx === i) {
      aiCarrier(m, p, dt);
      continue;
    }
    if (m.ball.owner < 0) {
      // Loose ball: the two nearest of each team chase it, but hold off
      // at arm's length instead of shoving into it.
      let rank = 0;
      for (const q of m.players) {
        if (q.team === p.team && q.role !== 'GK' && dist(q.x, q.y, m.ball.x, m.ball.y) < dist(p.x, p.y, m.ball.x, m.ball.y)) rank++;
      }
      if (rank < 2) {
        if (dist(p.x, p.y, m.ball.x, m.ball.y) > 26) {
          moveToward(p, m.ball.x, m.ball.y, DIFF.chaseSpeed, dt);
          p.face = Math.atan2(m.ball.y - p.y, m.ball.x - p.x);
        } else {
          p.vx = 0;
          p.vy = 0;
        }
      } else {
        aiAnchor(m, p, dt);
      }
      continue;
    }
    if (carrier && carrier.team === p.team) {
      // Teammate of the carrier: hold shape, or sprint to receive a pass.
      if (m.ball.passTo === i) {
        const t = Math.max(0.05, dist(p.x, p.y, m.ball.x, m.ball.y) / Math.max(60, Math.hypot(m.ball.vx, m.ball.vy)));
        const ix = m.ball.x + m.ball.vx * t;
        const iy = m.ball.y + m.ball.vy * t;
        moveToward(p, ix, iy, DIFF.sprintSpeed, dt);
      } else {
        aiAnchor(m, p, dt);
      }
      continue;
    }
    // Opponent off the ball: nearest presses the carrier, the rest mark.
    if (carrier) {
      let nearest = true;
      for (const q of m.players) {
        if (q.team === p.team && q.role !== 'GK' && q.idx !== i &&
          dist(q.x, q.y, carrier.x, carrier.y) < dist(p.x, p.y, carrier.x, carrier.y)) nearest = false;
      }
      if (nearest) {
        // Press the carrier, but hold off at 34 px: bodying him, not
        // shoving him across the pitch.
        if (dist(p.x, p.y, carrier.x, carrier.y) > 34) {
          moveToward(p, carrier.x, carrier.y, DIFF.chaseSpeed, dt);
          p.face = Math.atan2(carrier.y - p.y, carrier.x - p.x);
        } else {
          p.vx = 0;
          p.vy = 0;
        }
      } else {
        const markIdx = m.marks[p.idx - 6];
        const target = markIdx !== undefined && markIdx >= 0 ? m.players[markIdx] : null;
        if (target) {
          // Goal-side marking: stand between the mark and your own goal.
          const gx = goalX(1 - p.team);
          const mx = target.x + (gx - target.x) * 0.22;
          const my = target.y + (GOAL.cy - target.y) * 0.22;
          moveToward(p, mx, my, DIFF.walkSpeed, dt);
        } else {
          aiAnchor(m, p, dt);
        }
      }
    }
  }
}

function aiAnchor(m, p, dt) {
  // Role anchor shifted by the ball: shape follows play, nobody mobs the ball.
  const bx = p.homeX + (m.ball.x - 640) * 0.22;
  const by = p.homeY + (m.ball.y - 381) * 0.15;
  const ax = clamp(bx, PITCH.x0 + 30, PITCH.x1 - 30);
  const ay = clamp(by, PITCH.y0 + 30, PITCH.y1 - 30);
  moveToward(p, ax, ay, DIFF.walkSpeed * 0.85, dt);
  p.face = Math.atan2(m.ball.y - p.y, m.ball.x - p.x);
}

function aiKeeper(m, p, dt) {
  const ownGoalX = p.team === 0 ? PITCH.x0 : PITCH.x1;
  // Anticipation: shift toward the corner the shooter has favoured.
  const shift = (m.shotMemory.right - m.shotMemory.left) * 5;
  const ty = clamp(m.ball.y + shift, GOAL.y0 + 18, GOAL.y1 - 18);
  const tx = ownGoalX + (p.team === 0 ? 10 : -10);
  moveToward(p, tx, ty, DIFF.walkSpeed, dt);
  p.face = Math.atan2(m.ball.y - p.y, m.ball.x - p.x);

  // A shot is coming at my goal: dive at its predicted crossing point.
  if (m.ball.owner < 0 && Math.hypot(m.ball.vx, m.ball.vy) > 300 && m.ball.z < 60) {
    const toGoal = p.team === 0 ? m.ball.vx < 0 : m.ball.vx > 0;
    const nearLine = Math.abs(m.ball.x - ownGoalX) < 430;
    if (toGoal && nearLine) {
      const t = Math.abs((ownGoalX - m.ball.x) / Math.max(1, m.ball.vx));
      const crossY = clamp(m.ball.y + m.ball.vy * t, GOAL.y0, GOAL.y1);
      const dy = crossY - p.y;
      if (Math.abs(dy) > 24) {
        // Dive only as long as it takes to reach the crossing point:
        // a fixed-duration dive overshoots and leaves the goal open.
        p.dive = { vx: 0, vy: Math.sign(dy) * DIFF.gkDiveSpeed, t: Math.max(0.12, Math.abs(dy) / DIFF.gkDiveSpeed) };
      }
    }
  }
}

function aiCarrier(m, p, dt) {
  const gx = goalX(p.team);
  const gy = GOAL.cy;
  const dGoal = dist(p.x, p.y, gx, gy);
  // Pressed by two? Pass instead of dribbling into trouble.
  let pressers = 0;
  for (const q of m.players) {
    if (q.team !== p.team && dist(q.x, q.y, p.x, p.y) < DIFF.pressRadius) pressers++;
  }
  if (pressers >= 2) {
    passBall(m, false);
    return;
  }
  if (dGoal <= DIFF.shotRange) {
    // Shoot at a corner, with a little error so goals are earned, not free.
    const corner = m.rng() < 0.5 ? GOAL.y0 + 22 : GOAL.y1 - 22;
    shootBall(m, gx, corner, 0.7 + m.rng() * 0.3);
    return;
  }
  // Dribble toward goal with a slight wobble so runs read as runs.
  const wob = Math.sin(m.tick * 0.05 + p.idx * 1.7) * 90;
  const tx = gx;
  const ty = clamp(gy + wob, PITCH.y0 + 40, PITCH.y1 - 40);
  moveToward(p, tx, ty, DIFF.carrierSpeed, dt);
  p.face = Math.atan2(ty - p.y, tx - p.x);
}

// ---------------------------------------------------------------- the ball

function updateBall(m, dt) {
  const b = m.ball;
  if (b.owner >= 0) {
    // Owned: it rides with the carrier (set in integratePlayers).
    if (b.trail.length > 0) b.trail.length = 0;
    return;
  }

  // Free ball: roll, bounce, rise and fall.
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.z += b.vz * dt;
  b.vz -= 950 * dt;
  if (b.z < 0) {
    b.z = 0;
    b.vz = Math.abs(b.vz) > 60 ? -b.vz * 0.35 : 0;
  }
  const sp = Math.hypot(b.vx, b.vy);
  const damp = Math.exp(-1.6 * dt);
  b.vx *= damp;
  b.vy *= damp;
  if (sp > 150) {
    b.trail.unshift({ x: b.x, y: b.y });
    if (b.trail.length > 14) b.trail.pop();
  } else if (b.trail.length > 0) {
    b.trail.pop();
  }
  if (b.passT > 0) b.passT -= dt;
  if (b.noPickT > 0) {
    b.noPickT -= dt;
    if (b.noPickT <= 0) b.noPick = -1;
  }

  // Keeper save: close to the line, keeper close to the ball, ball low
  // enough to reach. A rising ball over the keeper's reach still scores.
  for (const gk of [m.players[0], m.players[5]]) {
    const lineX = gk.team === 0 ? PITCH.x0 : PITCH.x1;
    if (Math.abs(b.x - lineX) < 34 && dist(b.x, b.y, gk.x, gk.y) < 30 && b.z < 50) {
      b.vx = -b.vx * 0.5 + (m.rng() - 0.5) * 120;
      b.vy = (m.rng() - 0.5) * 240;
      b.vz = 140;
      b.passTo = -1;
      m.crowdEnergy = Math.min(1, m.crowdEnergy + 0.35);
      m.lastEvent = 'PENYELAMATAN HEBAT!';
      return;
    }
  }

  // Goals: across the line, inside the mouth, under the bar.
  // Left line is Garuda's goal (Komodo scores); right line is Komodo's
  // goal (Garuda scores).
  if (b.z < 45) {
    if (b.x < PITCH.x0 && b.y > GOAL.y0 && b.y < GOAL.y1) return onGoal(m, 1);
    if (b.x > PITCH.x1 && b.y > GOAL.y0 && b.y < GOAL.y1) return onGoal(m, 0);
  }

  // Side walls: bounce, unless the ball left the pitch (throw-in).
  if (b.y < PITCH.y0 + BALL_R) {
    if (b.vy < -240) return onThrowIn(m, b.x, PITCH.y0);
    b.y = PITCH.y0 + BALL_R;
    b.vy = Math.abs(b.vy) * 0.55;
  }
  if (b.y > PITCH.y1 - BALL_R) {
    if (b.vy > 240) return onThrowIn(m, b.x, PITCH.y1);
    b.y = PITCH.y1 - BALL_R;
    b.vy = -Math.abs(b.vy) * 0.55;
  }
  // Behind the goal line, outside the mouth: goal kick or corner.
  if (b.x < PITCH.x0 - BALL_R) return onBehindLine(m, 0);
  if (b.x > PITCH.x1 + BALL_R) return onBehindLine(m, 1);
  // Inside the mouth but bounced off the side netting: keep it in play.
  if (b.x < PITCH.x0 + BALL_R && (b.y <= GOAL.y0 || b.y >= GOAL.y1)) {
    b.x = PITCH.x0 + BALL_R;
    b.vx = Math.abs(b.vx) * 0.55;
  }
  if (b.x > PITCH.x1 - BALL_R && (b.y <= GOAL.y0 || b.y >= GOAL.y1)) {
    b.x = PITCH.x1 - BALL_R;
    b.vx = -Math.abs(b.vx) * 0.55;
  }

  tryPickup(m);
}

function onGoal(m, scoringTeam) {
  const b = m.ball;
  m.lastScorer = scoringTeam;
  if (scoringTeam === 0) { m.score.sen += 1; m.stats.goalsSen += 1; }
  else { m.score.bir += 1; m.stats.goalsBir += 1; }
  m.tiki = 0;
  m.phase = 'goal';
  m.phaseT = 0;
  const scorer = TEAMS[scoringTeam].name.toUpperCase();
  m.goalBanner = { text: `GOOOL! ${scorer}`, t: 2 };
  const gx = scoringTeam === 0 ? PITCH.x1 : PITCH.x0;
  spawnConfetti(m, gx, GOAL.cy, 90);
  m.crowdEnergy = 1;
  m.shake = 7;
  m.lastEvent = `GOOOL! ${TEAMS[scoringTeam].name} — ${m.score.sen}–${m.score.bir}`;
  b.vx = 0; b.vy = 0; b.vz = 0;
  b.owner = -1;
}

function giveBall(m, playerIdx, x, y) {
  const p = m.players[playerIdx];
  p.x = clamp(x, PITCH.x0 + PLAYER_R, PITCH.x1 - PLAYER_R);
  p.y = clamp(y, PITCH.y0 + PLAYER_R, PITCH.y1 - PLAYER_R);
  p.vx = 0; p.vy = 0;
  p.hasBall = true;
  m.ball.owner = playerIdx;
  m.ball.lastTouch = p.team;
  m.ball.x = p.x + (p.team === 0 ? 20 : -20);
  m.ball.y = p.y;
  m.ball.z = 0;
  m.ball.vx = 0; m.ball.vy = 0; m.ball.vz = 0;
  m.ball.passTo = -1;
  m.ball.passT = 0;
  m.ball.noPick = -1;
  m.ball.noPickT = 0;
  m.ball.trail = [];
  m.tiki = 0;
  if (p.team === 0) m.control = playerIdx;
}

function nearestOfTeam(m, team, x, y, skipGk) {
  let best = -1;
  let bestD = Infinity;
  for (let i = 0; i < m.players.length; i++) {
    const p = m.players[i];
    if (p.team !== team) continue;
    if (skipGk && p.role === 'GK') continue;
    const d = dist(p.x, p.y, x, y);
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

function onThrowIn(m, x, y) {
  const entitled = 1 - m.ball.lastTouch;
  const idx = nearestOfTeam(m, entitled, x, y, true);
  giveBall(m, idx, x, y);
  m.lastEvent = `Throw-in — ${TEAMS[entitled].name}.`;
}

function onBehindLine(m, side) {
  // side 0: ball left behind the left line; side 1: behind the right line.
  const attacking = side === 0 ? 1 : 0;
  const defending = 1 - attacking;
  if (m.ball.lastTouch === attacking) {
    // Off the attacker: goal kick for the defending keeper.
    const gk = defending === 0 ? 0 : 5;
    giveBall(m, gk, defending === 0 ? 130 : 1150, GOAL.cy);
    m.lastEvent = `Goal kick — ${TEAMS[defending].name}.`;
  } else {
    // Off the defender: corner for the attackers.
    const cy = m.ball.y < GOAL.cy ? PITCH.y0 + 30 : PITCH.y1 - 30;
    const cx = attacking === 0 ? 150 : 1130;
    const idx = nearestOfTeam(m, attacking, cx, cy, true);
    giveBall(m, idx, cx, cy);
    m.lastEvent = `Corner — ${TEAMS[attacking].name}.`;
  }
}

function tryPickup(m) {
  const b = m.ball;
  if (b.owner >= 0) return;
  // A ball struck hard cannot be trapped on the run: only its intended
  // receiver can take a driven pass or shot. The passer cannot re-trap
  // his own pass for a beat after releasing it.
  const speed = Math.hypot(b.vx, b.vy);
  let best = -1;
  let bestD = Infinity;
  for (let i = 0; i < m.players.length; i++) {
    const p = m.players[i];
    if (i === b.noPick) continue;
    if (speed > 450 && b.passTo !== i) continue;
    const radius = b.passTo === i ? 32 : 24;
    const d = dist(p.x, p.y, b.x, b.y);
    if (d < radius && d < bestD) { bestD = d; best = i; }
  }
  if (best < 0) return;
  const p = m.players[best];
  const prevTeam = b.lastTouch;
  p.hasBall = true;
  b.owner = best;
  b.lastTouch = p.team;
  b.vx = 0; b.vy = 0; b.vz = 0;
  b.trail = [];
  if (b.passTo === best) {
    // A completed pass: shaping a move, not chasing the ball.
    m.stats.passes += 1;
    if (m.lastPassTeam === p.team) m.tiki += 1;
    else m.tiki = 1;
    m.lastPassTeam = p.team;
    m.stats.tikiBest = Math.max(m.stats.tikiBest, m.tiki);
    m.lastEvent = m.tiki >= 2 ? `TIKI-TAKA x${m.tiki}!` : 'Umpan sampai.';
  } else if (prevTeam !== p.team) {
    // Intercepted: the move dies here.
    m.tiki = 0;
    m.lastEvent = 'Bola direbut!';
  }
  b.passTo = -1;
  m.receiverGlow = -1;
  if (p.team === 0) m.control = best;
}

// ---------------------------------------------------------------- actions

export function passBall(m, lob) {
  const b = m.ball;
  if (b.owner < 0) return false;
  const carrier = m.players[b.owner];
  let best = -1;
  let bestScore = -Infinity;
  for (let i = 0; i < m.players.length; i++) {
    const q = m.players[i];
    if (q.team !== carrier.team || i === b.owner) continue;
    if (q.role === 'GK' && m.players.some((o) => o.team === carrier.team && o.role !== 'GK' && o.idx !== b.owner)) continue;
    const dx = q.x - carrier.x;
    const dy = q.y - carrier.y;
    const d = Math.hypot(dx, dy);
    if (d < 30) continue;
    const align = (dx * Math.cos(carrier.face) + dy * Math.sin(carrier.face)) / d;
    const forward = ((q.x - carrier.x) * TEAMS[carrier.team].attack) / 1140;
    let open = 1;
    for (const o of m.players) {
      if (o.team === carrier.team) continue;
      open = Math.min(open, dist(q.x, q.y, o.x, o.y) / 200);
    }
    const score = 2.0 * align + 1.2 * forward + 0.8 * open - 0.004 * d;
    if (score > bestScore) { bestScore = score; best = i; }
  }
  if (best < 0) return false;
  const target = m.players[best];
  // Lead pass: aim ahead of the receiver's run.
  const tx = target.x + target.vx * 0.3;
  const ty = target.y + target.vy * 0.3;
  const dx = tx - b.x;
  const dy = ty - b.y;
  const d = Math.hypot(dx, dy) || 1;
  const speed = lob ? DIFF.lobSpeed : DIFF.passSpeed;
  b.vx = (dx / d) * speed;
  b.vy = (dy / d) * speed;
  b.vz = lob ? 260 : 30;
  b.owner = -1;
  b.passTo = best;
  b.passT = 0.8;
  // The passer cannot re-trap his own ball for a beat after releasing it.
  b.noPick = carrier.idx;
  b.noPickT = 0.3;
  carrier.hasBall = false;
  m.passArrow = { fx: carrier.x, fy: carrier.y, tx, ty, t: 0.55 };
  m.receiverGlow = best;
  return true;
}

export function shootBall(m, tx, ty, power) {
  const b = m.ball;
  if (b.owner < 0) return false;
  const shooter = m.players[b.owner];
  const pw = Math.max(0.2, Math.min(1, power));
  const err = (m.rng() - 0.5) * DIFF.shotErr * (1 - pw * 0.4);
  const dir = Math.atan2(ty - shooter.y, tx - shooter.x) + err;
  const speed = DIFF.shotBase + pw * DIFF.shotPower;
  b.vx = Math.cos(dir) * speed;
  b.vy = Math.sin(dir) * speed;
  b.vz = 50 + pw * 230;
  b.owner = -1;
  b.lastTouch = shooter.team;
  b.passTo = -1;
  b.noPick = shooter.idx;
  b.noPickT = 0.3;
  shooter.hasBall = false;
  m.stats.shots += 1;
  m.crowdEnergy = Math.min(1, m.crowdEnergy + 0.2);
  const side = ty < 348 ? 'left' : ty > 414 ? 'right' : 'center';
  m.shotMemory[side] += 1;
  m.lastEvent = 'Tembakan!';
  return true;
}

export function tryTackle(m) {
  const p = m.players[m.control];
  if (!p || p.hasBall) return false;
  const carrier = m.ball.owner >= 0 ? m.players[m.ball.owner] : null;
  if (!carrier || carrier.team === p.team) return false;
  const d = dist(p.x, p.y, carrier.x, carrier.y);
  if (d > DIFF.tackleRadius) return false;
  const chance = 0.5 + ((DIFF.tackleRadius - d) / DIFF.tackleRadius) * 0.35;
  if (m.rng() < chance) {
    m.ball.owner = -1;
    m.ball.vx = Math.cos(p.face) * 160 + (m.rng() - 0.5) * 80;
    m.ball.vy = Math.sin(p.face) * 160 + (m.rng() - 0.5) * 80;
    m.ball.vz = 60;
    carrier.hasBall = false;
    carrier.slow = 0.5;
    m.stats.tackles += 1;
    m.lastEvent = 'Tekel bersih!';
    return true;
  }
  p.slip = 0.7;
  m.lastEvent = 'Tekel meleset!';
  return false;
}

export function switchControl(m) {
  const outfield = [1, 2, 3, 4];
  const pos = outfield.indexOf(m.control);
  m.control = outfield[(pos + 1) % outfield.length];
  m.manualSwitchT = 1.5;
  m.lastEvent = `Kontrol: ${m.players[m.control].name} (#${m.players[m.control].num}).`;
}

export function isFullTime(m) {
  return m.phase === 'fulltime';
}

// A fixed frame-by-frame script that plays a whole match: moves, passes and
// shoots, on every seed. 135 seconds at 60 fps: goal celebrations pause the
// clock for 2 s each, so the script runs long enough for the clock to run
// out even with a handful of goals.
export function scriptedPlayInputs() {
  const N = 8100;
  const inputs = [];
  const releases = [919, 1819, 2719, 3619, 4519, 5419, 6319, 7219];
  const holds = [[900, 919], [1800, 1819], [2700, 2719], [3600, 3619], [4500, 4519], [5400, 5419], [6300, 6319], [7200, 7219]];
  const passes = [600, 1500, 2400, 3300, 4200, 5100, 6000, 6900, 7800];
  const switches = [1200, 3000, 4800, 6600];
  const tackles = [2000, 4000, 5800, 7400];
  for (let f = 0; f < N; f++) {
    const inp = {};
    if (f === 0) inp.start = true;
    const block = Math.floor(f / 90) % 4;
    if (block === 0) inp.right = true;
    else if (block === 1) { inp.right = true; inp.up = true; }
    else if (block === 2) { inp.right = true; inp.down = true; }
    else inp.left = true;
    if (f % 240 < 60) inp.sprint = true;
    if (passes.includes(f)) inp.pass = true;
    if (switches.includes(f)) inp.switch = true;
    if (tackles.includes(f)) inp.tackle = true;
    if (releases.includes(f)) inp.shoot = true;
    else {
      for (const [a, b] of holds) {
        if (f >= a && f < b) { inp.shootHold = true; break; }
      }
    }
    inputs.push(inp);
  }
  return inputs;
}

// Test-only: a clean shooting chance for the Garuda striker.
export function setupShotOnGoal(m) {
  resetPositions(m, 0);
  m.phase = 'play';
  m.phaseT = 0;
  m.clockSec = 60;
  const bara = m.players[4];
  bara.x = 980;
  bara.y = 381;
  bara.face = 0;
  bara.hasBall = true;
  m.ball.owner = 4;
  m.ball.x = 1000;
  m.ball.y = 381;
  m.ball.z = 0;
  m.ball.vx = 0;
  m.ball.vy = 0;
  m.ball.vz = 0;
  const arka = m.players[5];
  arka.x = 1198;
  arka.y = 440;
  return { tx: 1208, ty: 318 };
}

// Deterministic hash of positions, score and clock (for the determinism test).
export function stateHash(m) {
  let h = 0x811c9dc5;
  const s = m.players.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join('|')
    + `|${m.ball.x.toFixed(1)},${m.ball.y.toFixed(1)},${m.ball.z.toFixed(1)}`
    + `|${m.score.sen}-${m.score.bir}|${m.clockSec.toFixed(2)}|${m.tick}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

// ---------------------------------------------------------------- shot presets

// Freeze one readable moment per screenshot. Each preset sets a fixed tick so
// the frame is identical on every render.
export function presetShot(m, n) {
  resetPositions(m, 0);
  m.tick = 3600 + n * 120;
  if (n === 1) {
    // Cover: GOOOL! Ball inside the right goal, crowd exploding.
    m.phase = 'goal';
    m.phaseT = 1.0;
    m.clockSec = 72;
    m.score.sen = 1;
    m.score.bir = 0;
    m.goalBanner = { text: 'GOOOL! GARUDA SENJA', t: 1.0 };
    m.crowdEnergy = 1;
    m.ball.owner = -1;
    m.ball.x = 1196;
    m.ball.y = 372;
    m.ball.z = 0;
    m.ball.vx = 0;
    m.ball.vy = 0;
    m.ball.trail = [
      { x: 1050, y: 381 }, { x: 1090, y: 378 }, { x: 1130, y: 375 }, { x: 1165, y: 373 },
    ];
    spawnConfetti(m, PITCH.x1, GOAL.cy, 90);
    for (const c of m.confetti) { c.x += (m.rng() - 0.5) * 260; c.y += (m.rng() - 0.5) * 160; }
    m.players[4].x = 1120; m.players[4].y = 350;
    m.players[3].x = 1100; m.players[3].y = 455;
    m.players[5].x = 1198; m.players[5].y = 420;
    m.players[5].dive = { vx: 0, vy: 120, t: 0.3 };
    // Post-open polish: the two #7s must read as two players, not one blob.
    m.players[3].y += 25;
    m.players[8].y -= 25;
    m.lastEvent = 'GOOOL! GARUDA SENJA — 1–0';
    return;
  }
  if (n === 2) {
    // Tiki-taka build-up: a pass travelling, receiver glowing, x3 on the board.
    m.phase = 'play';
    m.clockSec = 101;
    m.score.sen = 0;
    m.score.bir = 0;
    m.tiki = 3;
    m.stats.tikiBest = 3;
    m.stats.passes = 7;
    m.control = 1;
    m.ball.owner = -1;
    m.ball.x = 700;
    m.ball.y = 350;
    m.ball.z = 0;
    m.ball.vx = 320;
    m.ball.vy = -140;
    m.ball.passTo = 2;
    m.ball.trail = [
      { x: 580, y: 415 }, { x: 620, y: 395 }, { x: 660, y: 372 },
    ];
    m.passArrow = { fx: 560, fy: 420, tx: 760, ty: 320, t: 0.5 };
    m.receiverGlow = 2;
    m.players[1].x = 560; m.players[1].y = 420;
    m.players[2].x = 760; m.players[2].y = 320;
    m.players[2].face = Math.atan2(350 - 320, 700 - 760);
    m.players[3].x = 620; m.players[3].y = 300;
    m.players[4].x = 700; m.players[4].y = 470;
    m.players[3].y += 25;
    m.players[8].y -= 25;
    m.lastEvent = 'TIKI-TAKA x3!';
    return;
  }
  if (n === 3) {
    // Power shot rising: big ball, small shadow, keeper diving, power bar full.
    m.phase = 'play';
    m.clockSec = 55;
    m.score.sen = 0;
    m.score.bir = 0;
    m.stats.shots = 4;
    m.control = 4;
    m.players[4].x = 980;
    m.players[4].y = 381;
    m.players[4].face = 0;
    m.players[4].hasBall = false;
    m.charging = true;
    m.shotCharge = 0.85;
    m.ball.owner = -1;
    m.ball.x = 1024;
    m.ball.y = 372;
    m.ball.z = 16;
    m.ball.vx = 520;
    m.ball.vy = -70;
    m.ball.vz = 60;
    m.ball.trail = [
      { x: 990, y: 381 }, { x: 1005, y: 377 },
    ];
    const arka = m.players[5];
    arka.x = 1196;
    arka.y = 400;
    arka.dive = { vx: 0, vy: -260, t: 0.35 };
    m.lastEvent = 'Tembakan!';
    return;
  }
  // Full time: Garuda win 2–1, stats on the board, players celebrating.
  m.phase = 'fulltime';
  m.phaseT = 0.5;
  m.clockSec = 0;
  m.score.sen = 2;
  m.score.bir = 1;
  m.stats.passes = 18;
  m.stats.shots = 9;
  m.stats.tackles = 5;
  m.stats.tikiBest = 4;
  m.stats.goalsSen = 2;
  m.stats.goalsBir = 1;
  m.ball.owner = -1;
  m.ball.x = 640;
  m.ball.y = 381;
  m.ball.z = 0;
  const spots = [[300, 600], [480, 620], [660, 600], [840, 620], [1020, 600]];
  for (let i = 0; i < 5; i++) {
    m.players[i].x = spots[i][0];
    m.players[i].y = spots[i][1];
    m.players[i].face = -Math.PI / 2;
  }
  m.lastEvent = 'FULL TIME — GARUDA SENJA MENANG 2–1';
}
