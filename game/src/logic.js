// DERBY SENJA — pure match simulation (no DOM, no clock, no unseeded randomness).
// 5-a-side arcade soccer: Garuda Senja FC vs Komodo Biru FC, 2-minute match.
// Every random choice comes from mulberry32(seed); the same seed + inputs
// always produce the same match, which is what stateHash() proves.
export const W = 1280;
export const H = 720;
export const PITCH = { x0: 70, y0: 90, x1: 1210, y1: 662 };
export const GOAL = { top: 285, bottom: 435, depth: 24 };
export const MATCH_SECONDS = 120;
export const GOAL_MOUTH = { top: GOAL.top, bottom: GOAL.bottom };

const CROWD_COLORS = ['#ffd23f', '#ff6b6b', '#4cc9f0', '#f8f9fa', '#ff9f1c', '#80ed99', '#b5179e', '#4361ee'];
const CONFETTI_COLORS = ['#ffd23f', '#e63946', '#1e6fd9', '#80ed99', '#ff9f1c', '#f8f9fa'];

function mulberry32(seed) {
  let s = seed >>> 0;
  return function next() {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Seeded rng kept as plain state on the match so step() stays pure-ish:
// nextRand(m) advances m.rngS and returns a [0,1) number.
export function nextRand(m) {
  m.rngS = (m.rngS + 0x6d2b79f5) >>> 0;
  let t = m.rngS;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const SQUADS = [
  {
    name: 'Garuda Senja FC', short: 'GRD', color: '#e63946',
    players: [
      { num: 1, name: 'Gatot', role: 'GK' },
      { num: 4, name: 'Damar', role: 'DF' },
      { num: 8, name: 'Kirana', role: 'DF' },
      { num: 7, name: 'Sinta', role: 'FW' },
      { num: 9, name: 'Bara', role: 'FW' },
    ],
  },
  {
    name: 'Komodo Biru FC', short: 'KMD', color: '#1e6fd9',
    players: [
      { num: 1, name: 'Arka', role: 'GK' },
      { num: 4, name: 'Nara', role: 'DF' },
      { num: 8, name: 'Laras', role: 'DF' },
      { num: 7, name: 'Raka', role: 'FW' },
      { num: 9, name: 'Bima', role: 'FW' },
    ],
  },
];
export { SQUADS };

// Formation anchors for team 0 (attacks right). Team 1 mirrors x -> 1280 - x.
const FORMATION = [
  { x: 118, y: 376 }, // GK
  { x: 330, y: 255 }, // DF #4
  { x: 330, y: 497 }, // DF #8
  { x: 540, y: 295 }, // FW #7
  { x: 540, y: 457 }, // FW #9
];
const CX = 640;
const CY = 376;

function anchorFor(team, slot) {
  const f = FORMATION[slot];
  return team === 0 ? { x: f.x, y: f.y } : { x: 1280 - f.x, y: f.y };
}

function makeCrowd(rng) {
  const dots = [];
  for (let i = 0; i < 520; i++) {
    const top = i < 260;
    dots.push({
      x: 84 + rng() * 1112,
      y: top ? 62 + rng() * 20 : 670 + rng() * 28,
      c: CROWD_COLORS[Math.floor(rng() * CROWD_COLORS.length)],
      ph: rng() * 6.283,
      r: 2 + rng() * 2.2,
    });
  }
  return dots;
}

export function createMatch(seed) {
  const rng = mulberry32(seed);
  const players = [];
  for (let team = 0; team < 2; team++) {
    for (let slot = 0; slot < 5; slot++) {
      const a = anchorFor(team, slot);
      const s = SQUADS[team].players[slot];
      players.push({
        team, idx: players.length, num: s.num, name: s.name, role: s.role,
        x: a.x, y: a.y, vx: 0, vy: 0,
        stamina: 100, hasBall: false, face: team === 0 ? 0 : Math.PI,
        stumble: 0, shield: 0, dive: 0, diveDelay: 0, diveX: 0, diveY: 0,
        markIdx: -1, markTimer: 0, tired: false,
      });
    }
  }
  const m = {
    seed, rngS: (seed >>> 0) ^ 0x9e3779b9,
    tick: 0, phase: 'title',
    players,
    ball: { x: CX, y: CY, z: 0, vx: 0, vy: 0, vz: 0, owner: -1, receiver: -1, lastTouch: 0, trail: [], targetX: CX, targetY: CY, passFrom: -1, passAge: 0 },
    score: { sen: 0, bir: 0 },
    clockSec: MATCH_SECONDS,
    control: 4, // Bara #9 starts with the ball
    kickoffTeam: 0,
    goalTimer: 0, goalScorer: -1, goalText: '',
    confetti: [],
    crowd: makeCrowd(rng),
    crowdEnergy: 0.25,
    tiki: 0, bestTiki: 0,
    stats: { passes: 0, shots: 0, tackles: 0, saves: 0, goalsSen: 0, goalsBir: 0 },
    shotCorners: { left: { top: 0, bottom: 0 }, right: { top: 0, bottom: 0 } },
    lastEvent: '',
    eventTimer: 0,
    autoSwitchTimer: 0,
    whistled: false,
    postTimer: 0,
  };
  kickoff(m, 0);
  m.phase = 'title'; // kickoff positions everyone; play starts on first input
  return m;
}

export function kickoff(m, team) {
  m.kickoffTeam = team;
  for (const p of m.players) {
    const a = anchorFor(p.team, p.idx % 5);
    p.x = a.x; p.y = a.y; p.vx = 0; p.vy = 0;
    p.stumble = 0; p.shield = 0; p.dive = 0; p.diveDelay = 0;
    p.hasBall = false;
    p.face = p.team === 0 ? 0 : Math.PI;
  }
  const carrier = m.players[team * 5 + 4]; // #9 striker takes the kickoff
  carrier.x = CX; carrier.y = CY;
  carrier.hasBall = true;
  m.ball.x = CX; m.ball.y = CY; m.ball.z = 0;
  m.ball.vx = 0; m.ball.vy = 0; m.ball.vz = 0;
  m.ball.owner = carrier.idx; m.ball.receiver = -1; m.ball.lastTouch = team;
  m.ball.targetX = CX; m.ball.targetY = CY; m.ball.passFrom = -1; m.ball.passAge = 0;
  m.ball.trail = [];
  m.control = carrier.idx;
  m.phase = 'play';
  m.goalTimer = 0;
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// Move a player toward (tx, ty) at speed px/s, with accel smoothing.
function moveToward(m, p, tx, ty, speed, dt) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) { p.vx *= 0.8; p.vy *= 0.8; return; }
  const want = speed / Math.max(d, 1);
  p.vx += (dx * want - p.vx) * Math.min(1, dt * 10);
  p.vy += (dy * want - p.vy) * Math.min(1, dt * 10);
}

function speedOf(p, sprinting) {
  let base = 175;
  if (p.hasBall) base = 152;
  if (sprinting) base = p.hasBall ? 238 : 262;
  if (p.stamina <= 0) base *= 0.6;
  if (p.stumble > 0) base *= 0.4;
  return base;
}

function drainStamina(p, sprinting, dt) {
  if (sprinting) {
    p.stamina = Math.max(0, p.stamina - 26 * dt);
    if (p.stamina <= 0) p.tired = true;
  } else {
    p.stamina = Math.min(100, p.stamina + 13 * dt);
    if (p.stamina > 22) p.tired = false;
  }
}

// Best teammate to pass to: most aligned with the carrier's facing,
// forward, and not too far. Returns a player index or -1.
function bestPassTarget(m, carrier) {
  const fx = Math.cos(carrier.face);
  const fy = Math.sin(carrier.face);
  let best = -1;
  let bestScore = -1e9;
  for (const q of m.players) {
    if (q.team !== carrier.team || q.idx === carrier.idx) continue;
    const dx = q.x - carrier.x;
    const dy = q.y - carrier.y;
    const d = Math.hypot(dx, dy) || 1;
    const align = (dx * fx + dy * fy) / d;
    const forward = dx * (carrier.team === 0 ? 1 : -1) > 0 ? 0.35 : 0;
    const score = align * 1.6 + forward - d * 0.0011;
    if (score > bestScore) { bestScore = score; best = q.idx; }
  }
  return best;
}

export function passBall(m, lob) {
  const carrier = m.ball.owner >= 0 ? m.players[m.ball.owner] : null;
  if (!carrier || m.phase !== 'play') return false;
  const targetIdx = bestPassTarget(m, carrier);
  if (targetIdx < 0) return false;
  const target = m.players[targetIdx];
  // Lead pass: aim ahead of the receiver's run.
  const tx = target.x + target.vx * 0.32;
  const ty = target.y + target.vy * 0.32;
  const dx = tx - m.ball.x;
  const dy = ty - m.ball.y;
  const d = Math.hypot(dx, dy) || 1;
  const speed = lob ? 430 : 540;
  m.ball.vx = (dx / d) * speed;
  m.ball.vy = (dy / d) * speed;
  m.ball.vz = lob ? 250 : 60;
  m.ball.owner = -1;
  m.ball.receiver = targetIdx;
  m.ball.targetX = tx;
  m.ball.targetY = ty;
  m.ball.passFrom = carrier.idx;
  m.ball.passAge = 0;
  m.ball.lastTouch = carrier.team;
  carrier.hasBall = false;
  carrier.stamina = Math.min(100, carrier.stamina + 4);
  m.lastEvent = lob ? 'LOB!' : '';
  m.eventTimer = lob ? 0.7 : 0;
  return true;
}

export function shootBall(m, tx, ty, power) {
  const carrier = m.ball.owner >= 0 ? m.players[m.ball.owner] : null;
  if (!carrier || m.phase !== 'play') return false;
  const p = clamp(power, 0.25, 1);
  const dx = tx - m.ball.x;
  const dy = ty - m.ball.y;
  const d = Math.hypot(dx, dy) || 1;
  const speed = 560 + p * 460;
  m.ball.vx = (dx / d) * speed;
  m.ball.vy = (dy / d) * speed;
  m.ball.vz = 120 + p * 260; // the shot rises: higher power, higher ball
  m.ball.owner = -1;
  m.ball.receiver = -1;
  m.ball.lastTouch = carrier.team;
  carrier.hasBall = false;
  m.stats.shots++;
  // Record the corner so the keeper can learn it.
  const goalSide = tx > 640 ? 'right' : 'left';
  const corner = ty < CY ? 'top' : 'bottom';
  m.shotCorners[goalSide][corner]++;
  // The defending keeper reacts after a short delay, then dives.
  const gk = m.players[(carrier.team === 0 ? 1 : 0) * 5];
  gk.diveDelay = 0.09;
  gk.dive = 0.5;
  gk.diveX = clamp(tx, PITCH.x0 + 4, PITCH.x1 - 4);
  gk.diveY = clamp(ty, GOAL.top + 6, GOAL.bottom - 6);
  return true;
}

export function tryTackle(m) {
  if (m.phase !== 'play') return false;
  const carrier = m.ball.owner >= 0 ? m.players[m.ball.owner] : null;
  if (!carrier) return false;
  const me = m.players[m.control];
  if (!me || me.team === carrier.team || me.shield > 0 || carrier.shield > 0) return false;
  const d = dist(me.x, me.y, carrier.x, carrier.y);
  if (d > 40) return false;
  const chance = 0.62 - d * 0.007 + (me.stamina > 40 ? 0.06 : 0);
  if (nextRand(m) < chance) {
    carrier.hasBall = false;
    carrier.shield = 0.6;
    me.hasBall = true;
    m.ball.owner = me.idx;
    m.ball.receiver = -1;
    m.ball.lastTouch = me.team;
    m.ball.x = me.x; m.ball.y = me.y; m.ball.z = 0;
    m.ball.vx = 0; m.ball.vy = 0; m.ball.vz = 0;
    m.stats.tackles++;
    me.stamina = Math.min(100, me.stamina + 6);
    m.tiki = 0;
    if (carrier.team === 1) m.control = me.idx;
    return true;
  }
  me.stumble = 0.6; // missed the tackle, briefly out of the play
  return false;
}

export function switchControl(m) {
  if (m.phase !== 'play') return;
  const ball = m.ball;
  let best = -1;
  let bestD = 1e9;
  for (const q of m.players) {
    if (q.team !== 0 || q.role === 'GK') continue;
    const d = dist(q.x, q.y, ball.x, ball.y);
    if (d < bestD) { bestD = d; best = q.idx; }
  }
  if (m.ball.owner >= 0 && m.players[m.ball.owner].team === 0) {
    m.control = m.ball.owner;
    return;
  }
  if (best >= 0) m.control = best;
}

export function isFullTime(m) {
  return m.phase === 'fulltime';
}

function spawnConfetti(m, x, y) {
  for (let i = 0; i < 90; i++) {
    m.confetti.push({
      x: x + (nextRand(m) - 0.5) * 60,
      y: y + (nextRand(m) - 0.5) * 40,
      vx: (nextRand(m) - 0.5) * 260,
      vy: -40 - nextRand(m) * 220,
      c: CONFETTI_COLORS[Math.floor(nextRand(m) * CONFETTI_COLORS.length)],
      rot: nextRand(m) * 6.283,
      vr: (nextRand(m) - 0.5) * 12,
      life: 1.6 + nextRand(m) * 0.8,
    });
  }
  if (m.confetti.length > 220) m.confetti.splice(0, m.confetti.length - 220);
}

function onGoal(m, team) {
  if (team === 0) { m.score.sen++; m.stats.goalsSen++; } else { m.score.bir++; m.stats.goalsBir++; }
  m.phase = 'goal';
  m.goalTimer = 2.0;
  m.goalScorer = team;
  m.goalText = team === 0 ? 'GOOOL! GARUDA SENJA' : 'GOOOL! KOMODO BIRU';
  m.crowdEnergy = 1;
  m.lastEvent = 'GOOOL!';
  m.eventTimer = 2.0;
  m.tiki = 0;
  const gx = team === 0 ? PITCH.x1 - 10 : PITCH.x0 + 10;
  spawnConfetti(m, gx, CY);
  // Leave the ball in the net, low corner, so the cover shot reads.
  m.ball.x = team === 0 ? PITCH.x1 - 18 : PITCH.x0 + 18;
  m.ball.y = team === 0 ? 402 : 350;
  m.ball.z = 0; m.ball.vx = 0; m.ball.vy = 0; m.ball.vz = 0;
  m.ball.owner = -1; m.ball.receiver = -1;
  for (const p of m.players) p.hasBall = false;
}

function outOfBounds(m) {
  const b = m.ball;
  if (b.owner >= 0) return;
  // Behind the goal line, outside the mouth: goal kick to the defending keeper.
  if (b.x < PITCH.x0 - 2 || b.x > PITCH.x1 + 2) {
    const defending = b.x < PITCH.x0 ? 0 : 1; // left goal is Garuda's, right is Komodo's
    const gk = m.players[defending * 5];
    gk.x = defending === 1 ? PITCH.x0 + 40 : PITCH.x1 - 40;
    gk.y = CY;
    gk.hasBall = true;
    b.owner = gk.idx; b.receiver = -1; b.lastTouch = defending;
    b.x = gk.x; b.y = gk.y; b.z = 0; b.vx = 0; b.vy = 0; b.vz = 0;
    b.trail = [];
    m.tiki = 0;
    m.lastEvent = 'GOAL KICK';
    m.eventTimer = 1.0;
    return;
  }
  // Over a touchline: throw-in to the nearest player of the team that
  // did not touch it last. Play never stops for long.
  if (b.y < PITCH.y0 - 2 || b.y > PITCH.y1 + 2) {
    const entitled = 1 - b.lastTouch;
    const ex = clamp(b.x, PITCH.x0 + 30, PITCH.x1 - 30);
    const ey = b.y < PITCH.y0 ? PITCH.y0 + 8 : PITCH.y1 - 8;
    let best = -1;
    let bestD = 1e9;
    for (const q of m.players) {
      if (q.team !== entitled || q.role === 'GK') continue;
      const d = dist(q.x, q.y, ex, ey);
      if (d < bestD) { bestD = d; best = q.idx; }
    }
    const p = m.players[best];
    p.x = ex; p.y = ey;
    p.hasBall = true;
    b.owner = p.idx; b.receiver = -1; b.lastTouch = entitled;
    b.x = ex; b.y = ey; b.z = 0; b.vx = 0; b.vy = 0; b.vz = 0;
    b.trail = [];
    m.tiki = 0;
    if (entitled === 0) m.control = p.idx;
    m.lastEvent = 'THROW-IN';
    m.eventTimer = 1.0;
  }
}

// --- AI -----------------------------------------------------------------

function aiCarrier(m, p, dt) {
  // Opponent carrier: dribble at the goal, pass if pressed, shoot in range.
  const goalX = p.team === 0 ? PITCH.x1 : PITCH.x0;
  const goalY = CY + (nextRand(m) < 0.5 ? -38 : 38);
  const dGoal = dist(p.x, p.y, goalX, CY);
  let pressers = 0;
  for (const q of m.players) {
    if (q.team !== p.team && dist(q.x, q.y, p.x, p.y) < 130) pressers++;
  }
  if (pressers >= 2 && nextRand(m) < dt * 2.2) {
    const save = m.ball.owner;
    m.ball.owner = p.idx;
    if (passBall(m, false)) return;
    m.ball.owner = save;
  }
  if (dGoal < 320 && nextRand(m) < dt * 1.4) {
    const save = m.ball.owner;
    m.ball.owner = p.idx;
    const aimY = clamp(CY + (nextRand(m) < 0.5 ? -52 : 52), GOAL.top + 14, GOAL.bottom - 14);
    if (shootBall(m, goalX, aimY, 0.55 + nextRand(m) * 0.45)) return;
    m.ball.owner = save;
  }
  moveToward(m, p, goalX, goalY, speedOf(p, false) * 0.92, dt);
  p.face = Math.atan2(goalY - p.y, goalX - p.x);
}

function aiOffBall(m, p, dt) {
  const ball = m.ball;
  const attackingRight = p.team === 0;
  const anchor = anchorFor(p.team, p.idx % 5);
  // Role anchor drifts with the ball: the shape holds, nobody mobs the ball.
  const shift = (ball.x - CX) * 0.22;
  let tx = anchor.x + (attackingRight ? shift : -shift);
  let ty = anchor.y + (ball.y - CY) * 0.18;
  let speed = speedOf(p, false) * 0.85;
  if (ball.receiver === p.idx) {
    // Receiver run: sprint to the fixed pass target — this is what shapes a move.
    tx = ball.targetX;
    ty = ball.targetY;
    speed = speedOf(p, true);
  } else if (ball.owner >= 0 && m.players[ball.owner].team === p.team && p.role !== 'GK') {
    // Support run: push into space ahead of the carrier.
    const carrier = m.players[ball.owner];
    tx = anchor.x + (attackingRight ? 90 : -90);
    ty = anchor.y + (carrier.y > CY ? -60 : 60);
  }
  // Defenders press and mark goal-side instead of chasing the ball.
  if (ball.owner >= 0 && m.players[ball.owner].team !== p.team && p.role === 'DF') {
    p.markTimer -= dt;
    if (p.markTimer <= 0) {
      p.markTimer = 0.4;
      // Nearest defender presses; the other marks the nearest attacker.
      let nearestD = 1e9;
      let nearest = -1;
      for (const q of m.players) {
        if (q.team === p.team && q.role === 'DF') {
          const d = dist(q.x, q.y, ball.x, ball.y);
          if (d < nearestD) { nearestD = d; nearest = q.idx; }
        }
      }
      if (nearest === p.idx) {
        p.markIdx = -2; // press the carrier
      } else {
        let md = 1e9;
        let mark = -1;
        for (const q of m.players) {
          if (q.team !== p.team && q.role !== 'GK') {
            const d = dist(q.x, q.y, p.x, p.y);
            if (d < md) { md = d; mark = q.idx; }
          }
        }
        p.markIdx = mark;
      }
    }
    if (p.markIdx === -2) {
      tx = ball.x; ty = ball.y; speed = speedOf(p, true);
    } else if (p.markIdx >= 0) {
      const mark = m.players[p.markIdx];
      const gx = p.team === 0 ? PITCH.x0 : PITCH.x1;
      // Goal-side: between the mark and our own goal.
      tx = mark.x + (gx - mark.x) * 0.22;
      ty = mark.y + (CY - mark.y) * 0.15;
      speed = speedOf(p, false);
    }
  }
  if (p.role === 'GK') return; // keepers are driven by aiKeeper
  moveToward(m, p, tx, ty, speed, dt);
  if (Math.hypot(p.vx, p.vy) > 12) p.face = Math.atan2(p.vy, p.vx);
}

function aiKeeper(m, p, dt) {
  const ball = m.ball;
  const lineX = p.team === 0 ? PITCH.x1 - 26 : PITCH.x0 + 26;
  let ty = clamp(ball.y, GOAL.top + 24, GOAL.bottom - 24);
  // Learned anticipation: lean toward the corner this match shoots at most.
  const side = p.team === 0 ? 'right' : 'left';
  const corners = m.shotCorners[side];
  if (corners.top + corners.bottom >= 2) {
    const lean = corners.top > corners.bottom ? -1 : 1;
    const strength = Math.min(30, 10 * Math.abs(corners.top - corners.bottom));
    ty = clamp(ty + lean * strength, GOAL.top + 24, GOAL.bottom - 24);
  }
  if (p.diveDelay > 0) {
    p.diveDelay -= dt;
  } else if (p.dive > 0) {
    p.dive -= dt;
    moveToward(m, p, p.diveX, p.diveY, 250, dt);
    return;
  }
  moveToward(m, p, lineX, ty, 150, dt);
  p.face = p.team === 0 ? Math.PI : 0;
}

// --- main step ------------------------------------------------------------

export function step(m, input, dt) {
  m.tick++;
  if (m.eventTimer > 0) m.eventTimer -= dt;
  if (m.postTimer > 0) m.postTimer -= dt;
  m.crowdEnergy = Math.max(0.12, m.crowdEnergy - dt * 0.12);
  for (let i = m.confetti.length - 1; i >= 0; i--) {
    const c = m.confetti[i];
    c.life -= dt;
    c.vy += 300 * dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.rot += c.vr * dt;
    if (c.life <= 0 || c.y > H) m.confetti.splice(i, 1);
  }
  if (m.phase === 'goal') {
    m.goalTimer -= dt;
    if (m.goalTimer <= 0) kickoff(m, 1 - m.goalScorer);
    return;
  }
  if (m.phase !== 'play') return;

  m.clockSec -= dt;
  if (m.clockSec <= 0) {
    m.clockSec = 0;
    m.phase = 'fulltime';
    m.whistled = true;
    m.crowdEnergy = 0.8;
    return;
  }

  const me = m.players[m.control];
  if (input) {
    if (input.pass) passBall(m, !!input.passLob);
    if (input.shoot) shootBall(m, input.shootX ?? (m.ball.owner >= 0 ? PITCH.x1 : CX), input.shootY ?? CY, input.shootPower ?? 0.7);
    if (input.tackle) tryTackle(m);
    if (input.switch) switchControl(m);
  }

  // Controlled player.
  if (me && me.team === 0) {
    const mx = input ? (input.mx || 0) : 0;
    const my = input ? (input.my || 0) : 0;
    const sprinting = !!(input && input.sprint) && !me.tired && me.stamina > 0;
    drainStamina(me, sprinting, dt);
    if (mx !== 0 || my !== 0) {
      const len = Math.hypot(mx, my) || 1;
      const sp = speedOf(me, sprinting);
      me.vx += ((mx / len) * sp - me.vx) * Math.min(1, dt * 12);
      me.vy += ((my / len) * sp - me.vy) * Math.min(1, dt * 12);
      me.face = Math.atan2(my, mx);
    } else {
      me.vx *= 0.82; me.vy *= 0.82;
    }
    if (me.stumble > 0) me.stumble -= dt;
    if (me.shield > 0) me.shield -= dt;
  }

  // Everyone else thinks.
  for (const p of m.players) {
    if (p.idx === m.control && p.team === 0) continue;
    if (p.stumble > 0) p.stumble -= dt;
    if (p.shield > 0) p.shield -= dt;
    if (p.role === 'GK') { aiKeeper(m, p, dt); continue; }
    if (m.ball.owner === p.idx && p.team === 1) { aiCarrier(m, p, dt); continue; }
    if (m.ball.owner === p.idx && p.team === 0) {
      // A teammate with the ball (after a pass) dribbles upfield.
      const gx = PITCH.x1;
      moveToward(m, p, gx, CY + (p.y > CY ? -40 : 40), speedOf(p, false) * 0.9, dt);
      p.face = Math.atan2(CY - p.y, gx - p.x);
      continue;
    }
    aiOffBall(m, p, dt);
  }

  // Integrate players, keep them on the pitch, keep them readable.
  for (const p of m.players) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.role === 'GK') {
      if (p.team === 0) p.x = clamp(p.x, PITCH.x1 - 44, PITCH.x1 - 6);
      else p.x = clamp(p.x, PITCH.x0 + 6, PITCH.x0 + 44);
      p.y = clamp(p.y, GOAL.top - 40, GOAL.bottom + 40);
    } else {
      p.x = clamp(p.x, PITCH.x0 + 10, PITCH.x1 - 10);
      p.y = clamp(p.y, PITCH.y0 + 10, PITCH.y1 - 10);
    }
  }
  // Soft separation so two players never read as one blob.
  for (let i = 0; i < m.players.length; i++) {
    for (let j = i + 1; j < m.players.length; j++) {
      const a = m.players[i];
      const b = m.players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < 30) {
        const push = (30 - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
      }
    }
  }

  // Ball: owned sticks to the carrier, loose obeys physics.
  const b = m.ball;
  if (b.owner >= 0) {
    const o = m.players[b.owner];
    b.x = o.x + Math.cos(o.face) * 20;
    b.y = o.y + Math.sin(o.face) * 20;
    b.z = 0;
    b.vx = o.vx; b.vy = o.vy; b.vz = 0;
    b.trail.length = 0;
  } else {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.z > 0 || b.vz !== 0) {
      b.vz -= 900 * dt;
      b.z += b.vz * dt;
      if (b.z <= 0) {
        b.z = 0;
        b.vz = -b.vz * 0.45;
        if (Math.abs(b.vz) < 40) b.vz = 0;
      }
    }
    const damp = Math.pow(0.55, dt);
    b.vx *= damp; b.vy *= damp;
    b.passAge += dt;
    b.trail.push({ x: b.x, y: b.y });
    if (b.trail.length > 14) b.trail.shift();

    // Goal? Ball over the line inside the mouth. Garuda attack right
    // (Komodo's goal), Komodo attack left (Garuda's goal).
    if (b.x <= PITCH.x0 && b.y > GOAL.top && b.y < GOAL.bottom && b.vx < 0) { onGoal(m, 1); return; }
    if (b.x >= PITCH.x1 && b.y > GOAL.top && b.y < GOAL.bottom && b.vx > 0) { onGoal(m, 0); return; }
    // Post: a shot kissing the frame bounces off with a clang.
    if ((b.x <= PITCH.x0 + 4 || b.x >= PITCH.x1 - 4) && b.vx !== 0) {
      const nearPost = Math.min(Math.abs(b.y - GOAL.top), Math.abs(b.y - GOAL.bottom));
      if (nearPost < 10 && b.z < 40) {
        b.vx = -b.vx * 0.5;
        b.x = b.x <= PITCH.x0 + 4 ? PITCH.x0 + 5 : PITCH.x1 - 5;
        m.postTimer = 0.6;
        m.lastEvent = 'TIANG!';
        m.eventTimer = 0.9;
      }
    }
    // The touchlines are open: a ball over the side is a throw-in, a ball
    // over the goal line outside the mouth is a goal kick (outOfBounds).
    outOfBounds(m);
    if (m.phase !== 'play') return;

    // Capture: the intended receiver gets priority, anyone close can take it.
    if (b.owner < 0 && b.z < 26) {
      let taker = -1;
      if (b.receiver >= 0) {
        const r = m.players[b.receiver];
        if (dist(r.x, r.y, b.x, b.y) < 30) taker = r.idx;
      }
      if (taker < 0) {
        let bd = 22;
        for (const q of m.players) {
          // The passer cannot recapture his own pass for 0.3 s.
          if (q.idx === b.passFrom && b.passAge < 0.3) continue;
          const d = dist(q.x, q.y, b.x, b.y);
          if (d < bd) { bd = d; taker = q.idx; }
        }
      }
      if (taker >= 0) {
        const q = m.players[taker];
        const wasPass = b.receiver === taker;
        const prevTeam = b.lastTouch;
        q.hasBall = true;
        b.owner = taker;
        b.receiver = -1;
        b.lastTouch = q.team;
        b.z = 0; b.vz = 0; b.vx = 0; b.vy = 0;
        b.trail.length = 0;
        if (wasPass && q.team === 0) {
          // A completed pass for our team: the move keeps building.
          m.stats.passes++;
          m.tiki++;
          if (m.tiki > m.bestTiki) m.bestTiki = m.tiki;
        } else if (prevTeam !== q.team) {
          m.tiki = 0; // turnover breaks the chain
        }
        if (q.team === 0) m.control = taker;
      }
    }
    // Keeper save: close to the ball while it flies at the goal.
    for (const gk of [m.players[0], m.players[5]]) {
      if (b.owner < 0 && b.z < 30 && dist(gk.x, gk.y, b.x, b.y) < 26 && Math.abs(b.vx) > 200) {
        gk.hasBall = true;
        b.owner = gk.idx; b.receiver = -1; b.lastTouch = gk.team;
        b.x = gk.x; b.y = gk.y; b.z = 0; b.vx = 0; b.vy = 0; b.vz = 0;
        b.trail.length = 0;
        m.stats.saves++;
        m.tiki = 0;
        m.lastEvent = 'PENYELAMATAN HEBAT!';
        m.eventTimer = 1.2;
        break;
      }
    }
  }

  // Auto-switch while defending: control follows the ball.
  m.autoSwitchTimer -= dt;
  if (m.autoSwitchTimer <= 0) {
    m.autoSwitchTimer = 0.5;
    if (m.ball.owner >= 0 && m.players[m.ball.owner].team === 1) {
      const me2 = m.players[m.control];
      if (me2 && dist(me2.x, me2.y, b.x, b.y) > 260) switchControl(m);
    }
  }
}

// --- scripted play + test helpers ------------------------------------------

export function scriptedPlayInputs() {
  const frames = [];
  const total = 9000; // 150 s at 60 fps: covers 120 s + goal pauses
  for (let i = 0; i < total; i++) {
    const f = { mx: 1, my: 0, sprint: false, pass: false, passLob: false, shoot: false, tackle: false, switch: false };
    const cyc = i % 120;
    if (cyc < 30) f.my = -0.6;
    else if (cyc < 60) f.my = 0.6;
    if (i % 60 < 18) f.sprint = true;
    if (i % 150 === 75) f.pass = true;
    if (i % 150 === 76) f.passLob = true;
    if (i % 450 === 225) {
      f.shoot = true;
      f.shootX = PITCH.x1;
      f.shootY = CY + ((i / 450) % 3 === 0 ? -52 : 52);
      f.shootPower = 0.85;
    }
    if (i % 200 === 100) f.tackle = true;
    frames.push(f);
  }
  return frames;
}

// Test-only: a clean shooting chance for the Garuda striker.
export function setupShotOnGoal(m) {
  m.phase = 'play';
  m.clockSec = 60;
  m.score.sen = 0; m.score.bir = 0;
  for (const p of m.players) {
    const a = anchorFor(p.team, p.idx % 5);
    p.x = a.x; p.y = a.y; p.vx = 0; p.vy = 0;
    p.hasBall = false; p.dive = 0; p.diveDelay = 0;
  }
  const striker = m.players[4]; // Bara #9
  striker.x = 980; striker.y = 330; striker.face = 0;
  striker.hasBall = true;
  m.ball.x = 1000; m.ball.y = 330; m.ball.z = 0;
  m.ball.vx = 0; m.ball.vy = 0; m.ball.vz = 0;
  m.ball.owner = 4; m.ball.receiver = -1; m.ball.lastTouch = 0;
  m.ball.targetX = 1000; m.ball.targetY = 330; m.ball.passFrom = -1; m.ball.passAge = 0;
  m.ball.trail = [];
  m.control = 4;
  const gk = m.players[5]; // Arka, Komodo keeper
  gk.x = PITCH.x1 - 26; gk.y = 340;
}

export function stateHash(m) {
  let h = 2166136261;
  const mix = (n) => {
    h ^= (n | 0) & 0xffffffff;
    h = Math.imul(h, 16777619);
  };
  for (const p of m.players) {
    mix(Math.round(p.x * 10)); mix(Math.round(p.y * 10));
    mix(Math.round(p.stamina)); mix(p.hasBall ? 1 : 0);
  }
  mix(Math.round(m.ball.x * 10)); mix(Math.round(m.ball.y * 10)); mix(Math.round(m.ball.z * 10));
  mix(m.ball.owner + 2); mix(m.score.sen); mix(m.score.bir);
  mix(Math.round(m.clockSec * 10)); mix(m.phase === 'play' ? 1 : m.phase === 'goal' ? 2 : m.phase === 'fulltime' ? 3 : 0);
  mix(m.tiki); mix(m.stats.passes); mix(m.stats.shots);
  return (h >>> 0).toString(16).padStart(8, '0');
}
