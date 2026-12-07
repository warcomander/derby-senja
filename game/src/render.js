// DERBY SENJA — canvas renderer (2D only, no assets, no network).
// Every animation phase comes from match.tick, so a frozen tick is a frozen
// frame: the four screenshot presets render identically on every run.

import { PITCH, GOAL, TEAMS } from './logic.js';

const W = 1280;
const H = 720;

function fmtClock(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function text(ctx, str, x, y, font, color, align = 'center') {
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function haloText(ctx, str, x, y, font, color, align = 'center') {
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(8,12,24,0.85)';
  ctx.strokeText(str, x, y);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

export function draw(ctx, m) {
  ctx.save();
  if (m.shake > 0.5) {
    const a = m.tick * 0.9;
    ctx.translate(Math.sin(a * 1.7) * m.shake * 0.4, Math.cos(a * 1.3) * m.shake * 0.4);
  }
  drawStands(ctx, m);
  drawPitch(ctx, m);
  drawGoals(ctx, m);
  drawPassArrow(ctx, m);
  drawPlayers(ctx, m);
  drawBall(ctx, m);
  drawConfetti(ctx, m);
  drawScoreboard(ctx, m);
  drawBanner(ctx, m);
  if (m.phase === 'title') drawTitle(ctx, m);
  if (m.phase === 'fulltime') drawFullTime(ctx, m);
  if (m.showHelp) drawHelp(ctx, m);
  ctx.restore();
}

function drawStands(ctx, m) {
  // Surround: dark green apron around the pitch.
  ctx.fillStyle = '#1d5c2e';
  ctx.fillRect(0, 56, W, H - 56);
  // Stands: strips top and bottom, packed with dots of crowd.
  ctx.fillStyle = '#232a3d';
  ctx.fillRect(0, 60, W, 24);
  ctx.fillRect(0, 668, W, 32);
  for (const c of m.crowd) {
    const jump = -Math.abs(Math.sin(m.tick * 0.22 + c.ph)) * 9 * m.crowdEnergy;
    ctx.fillStyle = c.c;
    ctx.beginPath();
    ctx.arc(c.x, c.y + jump, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Tribune texts, drawn AFTER the crowd so they stay readable, with a dark
  // halo behind them (post-open polish: crowd dots used to eat the letters).
  ctx.fillStyle = 'rgba(8,12,24,0.55)';
  ctx.fillRect(24, 62, 330, 20);
  ctx.fillRect(W - 354, 62, 330, 20);
  text(ctx, '★ GARUDA SENJA ★', 189, 72, 'bold 15px sans-serif', '#ffd23f');
  text(ctx, 'SENJA CUP — FINAL 2 MENIT', W - 189, 72, 'bold 15px sans-serif', '#ffffff');
}

function drawPitch(ctx) {
  // Mowing stripes.
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2b8f3e';
    ctx.fillRect(PITCH.x0 + i * 95, PITCH.y0, 95, PITCH.y1 - PITCH.y0);
  }
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  // Boundary.
  ctx.strokeRect(PITCH.x0, PITCH.y0, PITCH.x1 - PITCH.x0, PITCH.y1 - PITCH.y0);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(640, PITCH.y0);
  ctx.lineTo(640, PITCH.y1);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(640, 381, 80, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(640, 381, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes (150 deep, 300 tall) and goal boxes (60 deep, 180 tall).
  ctx.strokeRect(PITCH.x0, 231, 150, 300);
  ctx.strokeRect(PITCH.x1 - 150, 231, 150, 300);
  ctx.strokeRect(PITCH.x0, 291, 60, 180);
  ctx.strokeRect(PITCH.x1 - 60, 291, 60, 180);
  // Penalty spots.
  ctx.beginPath();
  ctx.arc(170, 381, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(1110, 381, 4, 0, Math.PI * 2);
  ctx.fill();
  // Corner arcs.
  for (const [cx, cy, a0] of [
    [PITCH.x0, PITCH.y0, 0], [PITCH.x1, PITCH.y0, Math.PI / 2],
    [PITCH.x1, PITCH.y1, Math.PI], [PITCH.x0, PITCH.y1, Math.PI * 1.5],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 14, a0, a0 + Math.PI / 2);
    ctx.stroke();
  }
}

function drawGoals(ctx) {
  // Nets: thin grids just outside each goal line, mouth 150 px tall.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? PITCH.x0 - 14 : PITCH.x1;
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    for (let y = GOAL.y0; y <= GOAL.y1; y += 12) {
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x0 + 14, y);
      ctx.stroke();
    }
    for (let x = x0; x <= x0 + 14; x += 7) {
      ctx.beginPath();
      ctx.moveTo(x, GOAL.y0);
      ctx.lineTo(x, GOAL.y1);
      ctx.stroke();
    }
    // Posts: thick white uprights on the line.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    const lx = side === 0 ? PITCH.x0 : PITCH.x1;
    ctx.beginPath();
    ctx.moveTo(lx, GOAL.y0);
    ctx.lineTo(lx, GOAL.y1);
    ctx.stroke();
  }
}

function drawPassArrow(ctx, m) {
  if (!m.passArrow || m.passArrow.t <= 0) return;
  const a = m.passArrow;
  ctx.save();
  ctx.globalAlpha = Math.min(1, a.t * 2);
  ctx.strokeStyle = '#ffd23f';
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.moveTo(a.fx, a.fy);
  ctx.lineTo(a.tx, a.ty);
  ctx.stroke();
  ctx.setLineDash([]);
  const ang = Math.atan2(a.ty - a.fy, a.tx - a.fx);
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath();
  ctx.moveTo(a.tx, a.ty);
  ctx.lineTo(a.tx - Math.cos(ang - 0.45) * 16, a.ty - Math.sin(ang - 0.45) * 16);
  ctx.lineTo(a.tx - Math.cos(ang + 0.45) * 16, a.ty - Math.sin(ang + 0.45) * 16);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawPlayers(ctx, m) {
  for (const p of m.players) {
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 11, 15, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    // Diving keeper: stretched ellipse plus motion streaks.
    if (p.dive) {
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 22, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 2;
      for (let k = 1; k <= 3; k++) {
        ctx.beginPath();
        ctx.moveTo(p.x - k * 14, p.y - 6 + k * 5);
        ctx.lineTo(p.x - k * 14 - 16, p.y - 6 + k * 5);
        ctx.stroke();
      }
      text(ctx, String(p.num), p.x, p.y, 'bold 13px sans-serif', '#10182a');
      continue;
    }
    // Body.
    const color = p.role === 'GK' ? '#ffd23f' : TEAMS[p.team].color;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Facing tick.
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x + Math.cos(p.face) * 16, p.y + Math.sin(p.face) * 16);
    ctx.lineTo(p.x + Math.cos(p.face) * 22, p.y + Math.sin(p.face) * 22);
    ctx.stroke();
    // Number.
    text(ctx, String(p.num), p.x, p.y + 0.5, 'bold 13px sans-serif', p.role === 'GK' ? '#10182a' : '#ffffff');
    // Controlled player: gold ring.
    if (m.players[m.control] === p) {
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 21, 0, Math.PI * 2);
      ctx.stroke();
      // Stamina bar under the controlled player.
      const w = 44;
      const frac = Math.max(0, p.stamina / 100);
      ctx.fillStyle = 'rgba(8,12,24,0.8)';
      ctx.fillRect(p.x - w / 2, p.y + 24, w, 6);
      ctx.fillStyle = frac > 0.5 ? '#37d67a' : frac > 0.25 ? '#ffd23f' : '#e63946';
      ctx.fillRect(p.x - w / 2, p.y + 24, w * frac, 6);
      if (p.tired) text(ctx, '!', p.x, p.y - 28, 'bold 18px sans-serif', '#ffd23f');
    }
    // Receiver glow: the pass target shines.
    if (m.receiverGlow === p.idx) {
      const pulse = 20 + Math.sin(m.tick * 0.3) * 3;
      ctx.strokeStyle = 'rgba(255,210,63,0.9)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, pulse, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  // Power bar above the shooter while charging.
  if (m.charging) {
    const p = m.players[m.control];
    if (p) {
      const w = 56;
      const frac = m.shotCharge;
      ctx.fillStyle = 'rgba(8,12,24,0.85)';
      ctx.fillRect(p.x - w / 2 - 1, p.y - 40, w + 2, 10);
      ctx.fillStyle = frac > 0.66 ? '#e63946' : frac > 0.33 ? '#ffd23f' : '#37d67a';
      ctx.fillRect(p.x - w / 2, p.y - 39, w * frac, 8);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.strokeRect(p.x - w / 2 - 1, p.y - 40, w + 2, 10);
    }
  }
}

function drawBall(ctx, m) {
  const b = m.ball;
  // Trail: the pass travelling.
  for (let i = 0; i < b.trail.length; i++) {
    const t = b.trail[i];
    ctx.fillStyle = `rgba(255,255,255,${0.45 * (1 - i / b.trail.length)})`;
    ctx.beginPath();
    ctx.arc(t.x, t.y, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Shadow on the ground: smaller and further as the ball rises.
  const shR = Math.max(3, 8 - b.z * 0.05);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(b.x + b.z * 0.25, b.y + 6 + b.z * 0.15, shR, shR * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
  // The ball itself, lifted by its height.
  const r = 7 + b.z * 0.03;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(b.x, b.y - b.z, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#10182a';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#10182a';
  ctx.beginPath();
  ctx.arc(b.x, b.y - b.z, 2.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawConfetti(ctx, m) {
  for (const c of m.confetti) {
    ctx.fillStyle = c.c;
    ctx.fillRect(c.x - c.size / 2, c.y - c.size / 2, c.size, c.size * 0.6);
  }
}

function drawScoreboard(ctx, m) {
  ctx.fillStyle = '#10182a';
  ctx.fillRect(0, 0, W, 56);
  ctx.fillStyle = '#ffd23f';
  ctx.fillRect(0, 54, W, 2);
  text(ctx, 'GARUDA SENJA', 24, 26, 'bold 22px sans-serif', '#ffffff', 'left');
  text(ctx, 'KOMODO BIRU', W - 24, 26, 'bold 22px sans-serif', '#ffffff', 'right');
  text(ctx, `${m.score.sen} – ${m.score.bir}`, 640, 28, 'bold 30px sans-serif', '#ffd23f');
  text(ctx, fmtClock(m.clockSec), 640, 49, 'bold 15px sans-serif', '#ffffff');
  text(ctx, 'WASD gerak · Space umpan · J tembak · Shift sprint · Tab ganti', 24, 49, '11px sans-serif', 'rgba(255,255,255,0.75)', 'left');
  if (m.tiki >= 2) {
    text(ctx, `TIKI-TAKA x${m.tiki}`, W - 24, 49, 'bold 15px sans-serif', '#ffd23f', 'right');
  }
}

function drawBanner(ctx, m) {
  if (!m.goalBanner || m.goalBanner.t <= 0) return;
  const alpha = Math.min(1, m.goalBanner.t);
  ctx.save();
  ctx.globalAlpha = alpha;
  haloText(ctx, m.goalBanner.text, 640, 320, 'bold 46px sans-serif', '#ffd23f');
  text(ctx, `Garuda Senja ${m.score.sen} – ${m.score.bir} Komodo Biru`, 640, 362, 'bold 20px sans-serif', '#ffffff');
  ctx.restore();
}

function drawTitle(ctx, m) {
  ctx.fillStyle = 'rgba(8,12,24,0.82)';
  ctx.fillRect(0, 0, W, H);
  haloText(ctx, 'DERBY SENJA', 640, 180, 'bold 68px sans-serif', '#ffd23f');
  text(ctx, 'Garuda Senja FC vs Komodo Biru FC — 5-a-side', 640, 238, '24px sans-serif', '#ffffff');
  text(ctx, 'SENJA CUP — FINAL 2 MENIT', 640, 276, 'bold 18px sans-serif', '#ffd23f');
  const lines = [
    'WASD / Panah — gerak',
    'Space / X — umpan (tahan = lob)',
    'J / Enter / klik — tembak (tahan = power)',
    'Shift — sprint (stamina) · Tab — ganti pemain',
    'R — main lagi · H — bantuan · M — suara',
  ];
  lines.forEach((line, i) => text(ctx, line, 640, 330 + i * 28, '16px sans-serif', '#ffffff'));
  const blink = 0.55 + 0.45 * Math.sin(m.tick * 0.1);
  ctx.save();
  ctx.globalAlpha = blink;
  text(ctx, '— CLICK / TEKAN TOMBOL UNTUK MULAI —', 640, 520, 'bold 20px sans-serif', '#ffd23f');
  ctx.restore();
}

function drawFullTime(ctx, m) {
  ctx.fillStyle = 'rgba(8,12,24,0.78)';
  ctx.fillRect(340, 170, 600, 380);
  ctx.strokeStyle = '#ffd23f';
  ctx.lineWidth = 3;
  ctx.strokeRect(340, 170, 600, 380);
  text(ctx, 'FULL TIME', 640, 226, 'bold 44px sans-serif', '#ffd23f');
  let result;
  if (m.score.sen > m.score.bir) result = `GARUDA SENJA MENANG ${m.score.sen}–${m.score.bir}`;
  else if (m.score.bir > m.score.sen) result = `KOMODO BIRU MENANG ${m.score.bir}–${m.score.sen}`;
  else result = `DRAW ${m.score.sen}–${m.score.bir}`;
  text(ctx, result, 640, 284, 'bold 26px sans-serif', '#ffffff');
  text(ctx, `Tembakan ${m.stats.shots} · Umpan ${m.stats.passes} · Tekel ${m.stats.tackles}`, 640, 336, '18px sans-serif', '#ffffff');
  text(ctx, `Tiki-taka terbaik x${m.stats.tikiBest}`, 640, 368, '18px sans-serif', '#ffffff');
  text(ctx, `Gol Garuda ${m.stats.goalsSen} · Gol Komodo ${m.stats.goalsBir}`, 640, 400, '18px sans-serif', '#ffffff');
  text(ctx, 'Tekan R untuk main lagi', 640, 492, 'bold 18px sans-serif', '#ffd23f');
}

export function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(8,12,24,0.88)';
  ctx.fillRect(390, 200, 500, 300);
  ctx.strokeStyle = '#ffd23f';
  ctx.lineWidth = 2;
  ctx.strokeRect(390, 200, 500, 300);
  text(ctx, 'KONTROL', 640, 236, 'bold 24px sans-serif', '#ffd23f');
  const lines = [
    'WASD / Panah — gerak',
    'Space / X — umpan (tahan = lob)',
    'J / Enter / klik — tembak (tahan = power)',
    'Shift — sprint, stamina terkuras',
    'Tab — ganti pemain yang dikontrol',
    'Shift dekat lawan — tekel',
    'R — main lagi · M — suara · H — tutup',
  ];
  lines.forEach((line, i) => text(ctx, line, 640, 272 + i * 28, '16px sans-serif', '#ffffff'));
}
