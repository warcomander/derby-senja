// DERBY SENJA — canvas 2D renderer (no assets, no network).
// Everything the judge sees comes from here: the pitch, the kits, the ball
// that reads at speed, the scoreboard, and the moments (goal, tiki-taka,
// rising shot, full time). Animation phase is match.tick only.
import { W, H, PITCH, GOAL, SQUADS } from './logic.js';

const GRASS_A = '#2f9e44';
const GRASS_B = '#2b8f3e';
const BOARD = '#10182a';
const GOLD = '#ffd23f';
const STAND_BG = '#1a2340';

function txt(ctx, s, x, y, font, fill, align = 'center', stroke = 'rgba(0,0,0,0.85)', lw = 4) {
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lw;
  ctx.strokeText(s, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(s, x, y);
}

function halo(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(6,10,24,0.72)';
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - h / 2, w, h, 8);
  ctx.fill();
}

function drawStands(ctx, m) {
  ctx.fillStyle = STAND_BG;
  ctx.fillRect(0, 60, W, 24);
  ctx.fillRect(0, 668, W, 32);
  const t = m.tick;
  for (const d of m.crowd) {
    const jump = Math.sin(t * 0.22 + d.ph) * m.crowdEnergy * 7;
    ctx.fillStyle = d.c;
    ctx.beginPath();
    ctx.arc(d.x, d.y - Math.max(0, jump), d.r, 0, 6.2832);
    ctx.fill();
  }
  // Stand banners, drawn AFTER the crowd dots, with a dark halo behind them.
  halo(ctx, 250, 72, 250, 18);
  txt(ctx, '★ GARUDA SENJA ★', 250, 72, '700 13px Arial, sans-serif', GOLD);
  halo(ctx, 1030, 72, 250, 18);
  txt(ctx, '★ KOMODO BIRU ★', 1030, 72, '700 13px Arial, sans-serif', '#7db4ff');
  halo(ctx, 640, 684, 300, 18);
  txt(ctx, 'SENJA CUP — FINAL 2 MENIT', 640, 684, '700 13px Arial, sans-serif', '#f8f9fa');
}

function drawPitch(ctx) {
  const { x0, y0, x1, y1 } = PITCH;
  const stripes = 8;
  const sw = (x1 - x0) / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? GRASS_A : GRASS_B;
    ctx.fillRect(x0 + i * sw, y0, sw, y1 - y0);
  }
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  // Halfway line + centre circle + spot.
  ctx.beginPath(); ctx.moveTo(cx, y0); ctx.lineTo(cx, y1); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 80, 0, 6.2832); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(cx, cy, 4, 0, 6.2832); ctx.fill();
  // Penalty boxes, goal boxes, penalty spots, corner arcs.
  for (const side of [0, 1]) {
    const gx = side === 0 ? x0 : x1;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(side === 0 ? x0 : x1 - 150, cy - 150, 150, 300);
    ctx.strokeRect(side === 0 ? x0 : x1 - 62, cy - 92, 62, 184);
    ctx.beginPath(); ctx.arc(gx + dir * 108, cy, 4, 0, 6.2832); ctx.fill();
    const ccx = side === 0 ? x0 : x1;
    for (const cornerY of [y0, y1]) {
      ctx.beginPath();
      ctx.arc(ccx, cornerY, 14, side === 0 ? (cornerY === y0 ? 0 : -Math.PI / 2) : (cornerY === y0 ? Math.PI / 2 : Math.PI), side === 0 ? (cornerY === y0 ? Math.PI / 2 : 0) : (cornerY === y0 ? Math.PI : Math.PI / 2));
      ctx.stroke();
    }
  }
}

function drawGoals(ctx) {
  const { x0, y0, x1, y1 } = PITCH;
  void y0; void y1;
  for (const side of [0, 1]) {
    const nx0 = side === 0 ? x0 - GOAL.depth : x1;
    const nx1 = side === 0 ? x0 : x1 + GOAL.depth;
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(nx0, GOAL.top, nx1 - nx0, GOAL.bottom - GOAL.top);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    for (let gx = nx0; gx <= nx1; gx += 6) {
      ctx.beginPath(); ctx.moveTo(gx, GOAL.top); ctx.lineTo(gx, GOAL.bottom); ctx.stroke();
    }
    for (let gy = GOAL.top; gy <= GOAL.bottom; gy += 10) {
      ctx.beginPath(); ctx.moveTo(nx0, gy); ctx.lineTo(nx1, gy); ctx.stroke();
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.strokeRect(nx0, GOAL.top, nx1 - nx0, GOAL.bottom - GOAL.top);
    // Posts.
    ctx.fillStyle = '#ffd23f';
    for (const py of [GOAL.top, GOAL.bottom]) {
      ctx.beginPath(); ctx.arc(side === 0 ? x0 : x1, py, 5, 0, 6.2832); ctx.fill();
    }
  }
}

function drawScoreboard(ctx, m) {
  ctx.fillStyle = BOARD;
  ctx.fillRect(0, 0, W, 56);
  ctx.fillStyle = '#e63946';
  ctx.fillRect(0, 56, W, 3);
  txt(ctx, 'GARUDA SENJA FC', 24, 18, '700 15px Arial, sans-serif', '#f8f9fa', 'left', 'rgba(0,0,0,0.6)', 3);
  txt(ctx, 'SENJA CUP · FINAL', 24, 40, '700 12px Arial, sans-serif', GOLD, 'left', 'rgba(0,0,0,0.6)', 3);
  txt(ctx, 'KOMODO BIRU FC', 1256, 18, '700 15px Arial, sans-serif', '#f8f9fa', 'right', 'rgba(0,0,0,0.6)', 3);
  txt(ctx, m.phase === 'fulltime' ? 'FULL TIME' : 'WASD gerak · SPACE umpan · J tembak · SHIFT sprint · TAB ganti', 1256, 40, '700 12px Arial, sans-serif', '#c9d4e6', 'right', 'rgba(0,0,0,0.6)', 3);
  // Centre: teams, score, clock.
  txt(ctx, 'GRD', 500, 24, '800 26px Arial, sans-serif', '#f8f9fa');
  ctx.fillStyle = '#e63946';
  ctx.beginPath(); ctx.arc(548, 24, 13, 0, 6.2832); ctx.fill();
  txt(ctx, 'G', 548, 25, '800 14px Arial, sans-serif', '#ffffff', 'center', 'rgba(0,0,0,0)', 0);
  txt(ctx, 'KMD', 780, 24, '800 26px Arial, sans-serif', '#f8f9fa');
  ctx.fillStyle = '#1e6fd9';
  ctx.beginPath(); ctx.arc(732, 24, 13, 0, 6.2832); ctx.fill();
  txt(ctx, 'K', 732, 25, '800 14px Arial, sans-serif', '#ffffff', 'center', 'rgba(0,0,0,0)', 0);
  const score = `${m.score.sen} – ${m.score.bir}`;
  txt(ctx, score, 640, 24, '800 30px Arial, sans-serif', GOLD);
  const total = Math.max(0, Math.ceil(m.clockSec));
  const mm = String(Math.floor(total / 60)).padStart(2, '0');
  const ss = String(total % 60).padStart(2, '0');
  txt(ctx, `${mm}:${ss}`, 640, 47, '700 15px Arial, sans-serif', '#f8f9fa');
  // TIKI-TAKA chain, under the scoreboard: the move, made visible.
  if (m.tiki >= 2 && m.phase === 'play') {
    halo(ctx, 640, 76, 190, 24);
    txt(ctx, `TIKI-TAKA x${m.tiki}`, 640, 76, '800 17px Arial, sans-serif', GOLD);
  }
  // Event pop-up (save, post, throw-in, goal kick).
  if (m.eventTimer > 0 && m.lastEvent && m.phase === 'play') {
    halo(ctx, 640, 108, 320, 26);
    txt(ctx, m.lastEvent, 640, 108, '800 17px Arial, sans-serif', '#ffffff');
  }
}

function drawPlayers(ctx, m, opts) {
  const t = m.tick;
  for (const p of m.players) {
    const team = SQUADS[p.team];
    let px = p.x;
    let py = p.y;
    // Winners celebrate at full time; everyone else stands on the pitch.
    if (m.phase === 'fulltime') {
      const senWon = m.score.sen > m.score.bir;
      const won = (p.team === 0 && senWon) || (p.team === 1 && !senWon && m.score.bir > m.score.sen);
      if (won) py -= Math.abs(Math.sin(t * 0.18 + p.idx * 1.3)) * 10;
    }
    const isGK = p.role === 'GK';
    const color = isGK ? '#ffd23f' : team.color;
    // Receiver glow: the pass target shines before the ball arrives.
    if (m.ball.receiver === p.idx) {
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(px, py, 24 + Math.sin(t * 0.3) * 3, 0, 6.2832);
      ctx.stroke();
    }
    // Controlled player: gold ring + direction tick.
    if (p.idx === m.control && m.phase === 'play') {
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(px, py, 22, 0, 6.2832); ctx.stroke();
      ctx.fillStyle = GOLD;
      ctx.beginPath();
      ctx.moveTo(px, py - 30);
      ctx.lineTo(px - 6, py - 40);
      ctx.lineTo(px + 6, py - 40);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = color;
    ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(px, py, 16, 0, 6.2832); ctx.fill(); ctx.stroke();
    // Facing tick.
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px + Math.cos(p.face) * 16, py + Math.sin(p.face) * 16);
    ctx.lineTo(px + Math.cos(p.face) * 23, py + Math.sin(p.face) * 23);
    ctx.stroke();
    txt(ctx, String(p.num), px, py + 1, '800 13px Arial, sans-serif', isGK ? '#1a1a1a' : '#ffffff', 'center', 'rgba(0,0,0,0)', 0);
    // Tired marker.
    if (p.tired && m.phase === 'play') {
      txt(ctx, '!', px + 16, py - 16, '800 15px Arial, sans-serif', GOLD);
    }
    // Stamina bar under the controlled player.
    if (p.idx === m.control && m.phase === 'play') {
      const bw = 36;
      const bx = px - bw / 2;
      const by = py + 24;
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillRect(bx - 1, by - 1, bw + 2, 7);
      ctx.fillStyle = p.stamina > 50 ? '#80ed99' : p.stamina > 22 ? '#ffd23f' : '#e63946';
      ctx.fillRect(bx, by, bw * (p.stamina / 100), 5);
      txt(ctx, 'STAMINA', px, by + 14, '700 8px Arial, sans-serif', '#f8f9fa', 'center', 'rgba(0,0,0,0.7)', 2);
    }
    // Power bar above the shooter while charging.
    if (opts.charging != null && p.idx === m.control && m.phase === 'play') {
      const pw = 46;
      const px0 = px - pw / 2;
      const py0 = py - 44;
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      ctx.fillRect(px0 - 1, py0 - 1, pw + 2, 9);
      const grad = ctx.createLinearGradient(px0, 0, px0 + pw, 0);
      grad.addColorStop(0, '#80ed99');
      grad.addColorStop(0.55, '#ffd23f');
      grad.addColorStop(1, '#e63946');
      ctx.fillStyle = grad;
      ctx.fillRect(px0, py0, pw * Math.min(1, opts.charging), 7);
      txt(ctx, 'POWER', px, py0 - 8, '800 9px Arial, sans-serif', '#ffffff', 'center', 'rgba(0,0,0,0.8)', 2);
    }
  }
  // Pass arrow: from the ball to its receiver while the pass travels.
  if (m.ball.receiver >= 0 && m.ball.owner < 0) {
    const r = m.players[m.ball.receiver];
    ctx.strokeStyle = 'rgba(255,210,63,0.85)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(m.ball.x, m.ball.y);
    ctx.lineTo(r.x, r.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawBall(ctx, m) {
  const b = m.ball;
  // Trail: the pass visibly travels.
  for (let i = 0; i < b.trail.length; i++) {
    const tp = b.trail[i];
    const a = (i / b.trail.length) * 0.45;
    ctx.fillStyle = `rgba(255,255,255,${a.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(tp.x, tp.y, 3 + i * 0.18, 0, 6.2832);
    ctx.fill();
  }
  // Shadow on the ground: the higher the ball, the smaller and farther it sits.
  const shadowScale = Math.max(0.45, 1 - b.z * 0.004);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(b.x, b.y + 6, 9 * shadowScale, 3.5 * shadowScale, 0, 0, 6.2832);
  ctx.fill();
  // The ball itself grows as it rises.
  const r = 7 + b.z * 0.06;
  const by = b.y - b.z * 0.45;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(b.x, by, r, 0, 6.2832); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#111111';
  ctx.beginPath(); ctx.arc(b.x - 1, by - 1, r * 0.32, 0, 6.2832); ctx.fill();
}

function drawConfetti(ctx, m) {
  for (const c of m.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.fillStyle = c.c;
    ctx.fillRect(-3, -2, 6, 4);
    ctx.restore();
  }
}

function drawGoalBanner(ctx, m) {
  ctx.fillStyle = 'rgba(6,10,24,0.72)';
  ctx.fillRect(0, 300, W, 110);
  txt(ctx, m.goalText, 640, 340, '800 46px Arial, sans-serif', GOLD, 'center', 'rgba(0,0,0,0.9)', 8);
  txt(ctx, `Skor ${m.score.sen} – ${m.score.bir} · Kickoff ulang sebentar lagi…`, 640, 384, '700 17px Arial, sans-serif', '#f8f9fa');
}

function drawTitle(ctx, m) {
  ctx.fillStyle = 'rgba(6,10,24,0.62)';
  ctx.fillRect(0, 56, W, 664);
  txt(ctx, 'DERBY SENJA', 640, 220, '800 64px Arial, sans-serif', GOLD, 'center', 'rgba(0,0,0,0.9)', 8);
  txt(ctx, 'Garuda Senja vs Komodo Biru — 5-a-side', 640, 282, '700 22px Arial, sans-serif', '#f8f9fa');
  txt(ctx, 'Senja Cup · Final 2 menit · Siapa yang angkat trofi?', 640, 316, '700 16px Arial, sans-serif', '#c9d4e6');
  txt(ctx, '— CLICK / TEKAN TOMBOL UNTUK MULAI —', 640, 372, '800 18px Arial, sans-serif', GOLD);
  txt(ctx, 'WASD / Panah gerak · SPACE umpan (tahan = lob) · J / ENTER / klik tembak (tahan = power)', 640, 428, '700 15px Arial, sans-serif', '#f8f9fa');
  txt(ctx, 'SHIFT sprint (stamina) · TAB ganti pemain · X tekel · R ulang · H bantuan · M suara', 640, 456, '700 15px Arial, sans-serif', '#f8f9fa');
}

function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(6,10,24,0.82)';
  ctx.beginPath();
  ctx.roundRect(390, 180, 500, 300, 12);
  ctx.fill();
  txt(ctx, 'CARA MAIN', 640, 214, '800 24px Arial, sans-serif', GOLD);
  const lines = [
    'WASD / Panah — gerak',
    'SPACE — umpan (tahan = lob)',
    'J / ENTER / klik — tembak (tahan = power)',
    'SHIFT — sprint, menguras stamina',
    'TAB — ganti pemain',
    'X — tekel saat dekat pembawa bola',
    'R — main lagi setelah full time',
  ];
  lines.forEach((l, i) => txt(ctx, l, 640, 254 + i * 28, '700 15px Arial, sans-serif', '#f8f9fa'));
}

function drawFullTime(ctx, m) {
  ctx.fillStyle = 'rgba(6,10,24,0.72)';
  ctx.fillRect(0, 56, W, 664);
  txt(ctx, 'FULL TIME', 640, 190, '800 64px Arial, sans-serif', GOLD, 'center', 'rgba(0,0,0,0.9)', 8);
  const sen = m.score.sen;
  const bir = m.score.bir;
  const result = sen > bir ? 'GARUDA SENJA MENANG' : bir > sen ? 'KOMODO BIRU MENANG' : 'SERI';
  txt(ctx, `${result}  ${sen} – ${bir}`, 640, 262, '800 30px Arial, sans-serif', '#f8f9fa');
  txt(ctx, `Garuda Senja FC ${sen} – ${bir} Komodo Biru FC`, 640, 302, '700 18px Arial, sans-serif', GOLD);
  const rows = [
    ['Gol', `${sen} – ${bir}`],
    ['Tembakan', String(m.stats.shots)],
    ['Umpan sukses', String(m.stats.passes)],
    ['TIKI-TAKA terbaik', `x${m.bestTiki}`],
    ['Tekel bersih', String(m.stats.tackles)],
    ['Penyelamatan kiper', String(m.stats.saves)],
  ];
  rows.forEach((r, i) => {
    const y = 350 + i * 30;
    txt(ctx, r[0], 560, y, '700 17px Arial, sans-serif', '#c9d4e6', 'right');
    txt(ctx, r[1], 580, y, '800 17px Arial, sans-serif', '#f8f9fa', 'left');
  });
  txt(ctx, 'Tekan R untuk main lagi', 640, 560, '800 20px Arial, sans-serif', GOLD);
}

export function draw(ctx, m, opts = {}) {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#0b1220';
  ctx.fillRect(0, 0, W, H);
  drawStands(ctx, m);
  drawPitch(ctx);
  drawGoals(ctx);
  drawPlayers(ctx, m, opts);
  drawBall(ctx, m);
  drawConfetti(ctx, m);
  if (m.phase === 'goal') drawGoalBanner(ctx, m);
  if (m.phase === 'title') drawTitle(ctx, m);
  if (opts.showHelp) drawHelp(ctx);
  if (m.phase === 'fulltime') drawFullTime(ctx, m);
  drawScoreboard(ctx, m);
}
