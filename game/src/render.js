// Derby Senja v3 — Floodlight Night. Canvas 2D renderer (browser only).
// Reads the match state and draws everything: floodlight stadium, mini
// figures (never bare numbered circles), dense HUD, comic FX. Deterministic:
// crowd dots and confetti placement come from fixed seeds, never Math.random.

import { PITCH, TEAMS, W, H } from './logic.js';

function srand(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, s, x, y, font, fill, outline, align) {
  ctx.font = font;
  ctx.textAlign = align || 'center';
  ctx.textBaseline = 'middle';
  if (outline) { ctx.lineWidth = Math.max(2, font.match(/(\d+)px/) ? parseInt(font.match(/(\d+)px/)[1], 10) / 6 : 3); ctx.strokeStyle = outline; ctx.lineJoin = 'round'; ctx.strokeText(s, x, y); }
  ctx.fillStyle = fill;
  ctx.fillText(s, x, y);
}

const CROWD_COLORS = ['#ffd60a', '#ff5d8f', '#4cc9f0', '#ffffff', '#80ed99', '#ff9e00', '#b5179e'];

function drawStands(ctx, st) {
  const rnd = srand(20261207);
  const jump = st.fx.crowdJump;
  const tick = st.tick;
  const dots = [];
  // Top + bottom strips.
  for (let i = 0; i < 420; i++) {
    const x = 8 + rnd() * (W - 16);
    const y = rnd() < 0.5 ? 84 + rnd() * 12 : 684 + rnd() * 26;
    dots.push([x, y, i]);
  }
  // Left + right strips.
  for (let i = 0; i < 260; i++) {
    const x = rnd() < 0.5 ? 6 + rnd() * 30 : W - 36 + rnd() * 30;
    const y = 122 + rnd() * (PITCH.h - 8);
    dots.push([x, y, i + 420]);
  }
  for (const [x, y, i] of dots) {
    const jumping = jump > 0 && i % 6 === 0;
    const jy = jumping ? -7 * jump * (0.6 + 0.4 * Math.sin(tick / 6 + i)) : 0;
    ctx.fillStyle = CROWD_COLORS[i % CROWD_COLORS.length];
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(x, y + jy, 2.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawHoardings(ctx) {
  const msg = 'SENJA CUP  •  GARUDA SENJA  •  KOMODO BIRU  •  FINAL 2 MENIT  •  ';
  ctx.fillStyle = '#f8f9fa';
  rr(ctx, 40, 96, 1200, 20, 4); ctx.fill();
  rr(ctx, 40, 660, 1200, 20, 4); ctx.fill();
  ctx.fillStyle = '#0b1530';
  ctx.font = '900 12px Arial, sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(msg + msg, 52, 106);
  ctx.fillText(msg + msg, 52, 670);
}

function drawPitch(ctx) {
  const p = PITCH;
  // Grass checkerboard.
  const cols = 12, rows = 6;
  const cw = p.w / cols, ch = p.h / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#2fa84f' : '#279144';
      ctx.fillRect(p.x + c * cw, p.y + r * ch, cw + 1, ch + 1);
    }
  }
  // Lines.
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  ctx.strokeRect(p.x, p.y, p.w, p.h);
  ctx.beginPath(); ctx.moveTo(p.x + p.w / 2, p.y); ctx.lineTo(p.x + p.w / 2, p.y + p.h); ctx.stroke();
  ctx.beginPath(); ctx.arc(p.x + p.w / 2, p.y + p.h / 2, 72, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath(); ctx.arc(p.x + p.w / 2, p.y + p.h / 2, 4, 0, Math.PI * 2); ctx.fill();
  // Penalty boxes.
  ctx.lineWidth = 3;
  ctx.strokeRect(p.x, p.y + p.h / 2 - 110, 130, 220);
  ctx.strokeRect(p.x + p.w - 130, p.y + p.h / 2 - 110, 130, 220);
  ctx.strokeRect(p.x, p.y + p.h / 2 - 55, 52, 110);
  ctx.strokeRect(p.x + p.w - 52, p.y + p.h / 2 - 55, 52, 110);
  // Penalty spots.
  ctx.beginPath(); ctx.arc(p.x + 92, p.y + p.h / 2, 3.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(p.x + p.w - 92, p.y + p.h / 2, 3.5, 0, Math.PI * 2); ctx.fill();
  // Goals with nets (cross-hatch).
  drawGoal(ctx, p.x, true);
  drawGoal(ctx, p.x + p.w, false);
}

function drawGoal(ctx, gx, left) {
  const cy = PITCH.y + PITCH.h / 2;
  const top = cy - 70, bot = cy + 70;
  const depth = 16;
  const x0 = left ? gx - depth : gx;
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(x0, top, depth, bot - top);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 1;
  for (let y = top; y <= bot; y += 10) {
    ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + depth, y); ctx.stroke();
  }
  for (let x = x0; x <= x0 + depth; x += 8) {
    ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bot); ctx.stroke();
  }
  // Posts.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(gx, top); ctx.lineTo(gx, bot); ctx.stroke();
  ctx.beginPath(); ctx.arc(gx, top, 4, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill();
  ctx.beginPath(); ctx.arc(gx, bot, 4, 0, Math.PI * 2); ctx.fill();
}

function drawBackground(ctx) {
  // Night sky + floodlight glow from the four corners.
  ctx.fillStyle = '#0a1128';
  ctx.fillRect(0, 0, W, H);
  const glows = [[0, 0], [W, 0], [0, H], [W, H]];
  for (const [gx, gy] of glows) {
    const g = ctx.createRadialGradient(gx, gy, 10, gx, gy, 520);
    g.addColorStop(0, 'rgba(255,244,190,0.20)');
    g.addColorStop(1, 'rgba(255,244,190,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  // Vignette.
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
}

function drawBall(ctx, st) {
  const b = st.ball;
  const shScale = 1 - Math.min(0.55, b.z / 160);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(b.x, b.y + 7, 9 * shScale, 3.5 * shScale, 0, 0, Math.PI * 2);
  ctx.fill();
  // Trail when fast.
  const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
  if (sp > 240) {
    for (let i = 1; i <= 3; i++) {
      ctx.globalAlpha = 0.22 - i * 0.05;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(b.x - (b.vx / sp) * i * 12, b.y - (b.vy / sp) * i * 12 - b.z * (1 - i * 0.18), 7 - i, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  const by = b.y - b.z;
  const r = 8.5 + Math.min(4, b.z / 26);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(b.x, by, r, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 2.2; ctx.strokeStyle = '#111111';
  ctx.stroke();
  // Panels.
  ctx.fillStyle = '#111111';
  ctx.beginPath(); ctx.arc(b.x - 2, by - 1, 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(b.x + 4.5, by + 3.5, 1.8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(b.x - 4.5, by + 4, 1.6, 0, Math.PI * 2); ctx.fill();
}

// ---- players -----------------------------------------------------------------

function drawPlayer(ctx, st, pl) {
  const team = TEAMS[pl.team];
  const isGk = pl.role === 'GK';
  const color = isGk ? '#ffd60a' : team.color;
  const dark = isGk ? '#b8960a' : team.dark;
  const owner = st.ball.owner;
  const hasBall = owner && owner.team === pl.team && owner.idx === pl.idx;
  const phase = st.tick / 9 + pl.idx * 1.7 + pl.team * 3.1;
  const running = Math.abs(pl.vx) + Math.abs(pl.vy) > 40;

  ctx.save();
  ctx.translate(pl.x, pl.y);
  if (pl.diving > 0) {
    // Diving keeper: horizontal figure, arms outstretched.
    ctx.rotate(pl.team === 0 ? -1.25 : 1.25);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(0, 10, 15, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(14, 0); ctx.stroke(); // body
    ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(24, -6); ctx.stroke(); // arms
    ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(24, 6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(-22, -5); ctx.stroke(); // legs
    ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(-22, 5); ctx.stroke();
    ctx.fillStyle = '#f2c89b';
    ctx.beginPath(); ctx.arc(27, 0, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 9px Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('1', 0, 0);
    ctx.restore();
    return;
  }
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath(); ctx.ellipse(0, 11, 9, 3.2, 0, 0, Math.PI * 2); ctx.fill();
  // Ball-carrier gold ring.
  if (hasBall) {
    ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(0, 10, 13, 5, 0, 0, Math.PI * 2); ctx.stroke();
  }
  const swing = running ? Math.sin(phase) * 4 : 0;
  const lean = pl.stamina < 25 ? 2 : 0;
  // Legs.
  ctx.strokeStyle = '#1d3557'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-3, 6); ctx.lineTo(-3 + swing, 11); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(3, 6); ctx.lineTo(3 - swing, 11); ctx.stroke();
  // Body (shirt).
  ctx.fillStyle = color;
  rr(ctx, -6.5, -6 + lean, 13, 12, 3); ctx.fill();
  ctx.strokeStyle = dark; ctx.lineWidth = 1;
  rr(ctx, -6.5, -6 + lean, 13, 12, 3); ctx.stroke();
  // Number on the chest.
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 8px Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(pl.num), 0, 0 + lean);
  // Arms.
  ctx.strokeStyle = color; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(-6, -3 + lean); ctx.lineTo(-9, 2 + (running ? swing * 0.5 : 0)); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(6, -3 + lean); ctx.lineTo(9, 2 - (running ? swing * 0.5 : 0)); ctx.stroke();
  // Head.
  ctx.fillStyle = '#f2c89b';
  ctx.beginPath(); ctx.arc(0, -11 + lean, 5.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.restore();

  // Name label + direction arrow for the ball carrier.
  if (hasBall) {
    text(ctx, pl.num + ' ' + pl.name.toUpperCase(), pl.x, pl.y - 26, '900 10px Arial, sans-serif', '#ffffff', '#111111');
    const ax = pl.x + pl.faceX * 20, ay = pl.y - 26 + pl.faceY * 14;
    ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(pl.x + pl.faceX * 12, pl.y - 20); ctx.lineTo(ax, ay); ctx.stroke();
  }
  // Controlled-player marker (gold chevron above head).
  if (pl.controlled && st.phase === 'play') {
    ctx.fillStyle = '#ffd60a';
    ctx.beginPath();
    ctx.moveTo(pl.x - 6, pl.y - 32); ctx.lineTo(pl.x + 6, pl.y - 32); ctx.lineTo(pl.x, pl.y - 26);
    ctx.closePath(); ctx.fill();
  }
}

// ---- comic FX ---------------------------------------------------------------

function drawFx(ctx, st) {
  const b = st.ball;
  // Curved pass trail.
  if (st.fx.passTrail.length >= 2) {
    ctx.strokeStyle = 'rgba(255,214,10,0.9)';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 7]);
    ctx.beginPath();
    const pts = st.fx.passTrail;
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      const mx = (pts[i - 1].x + pts[i].x) / 2;
      const my = (pts[i - 1].y + pts[i].y) / 2 - 34;
      ctx.quadraticCurveTo(mx, my, pts[i].x, pts[i].y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // Speed lines radiating from the ball.
  if (st.fx.speedLines > 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.35;
      const x1 = b.x + Math.cos(a) * 16, y1 = b.y - b.z + Math.sin(a) * 16;
      const x2 = b.x + Math.cos(a) * 46, y2 = b.y - b.z + Math.sin(a) * 46;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
  }
  // Aim arrow (power-shot preset / charging shot).
  if (st.fx.aimX && st.fx.aimY) {
    ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 3;
    ctx.setLineDash([12, 8]);
    ctx.beginPath(); ctx.moveTo(b.x, b.y - b.z); ctx.lineTo(st.fx.aimX, st.fx.aimY); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffd60a';
    ctx.beginPath(); ctx.arc(st.fx.aimX, st.fx.aimY, 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#111111'; ctx.lineWidth = 2; ctx.stroke();
  }
  // Confetti.
  for (const c of st.fx.confetti) {
    ctx.fillStyle = c.color;
    ctx.fillRect(c.x, c.y, 5, 8);
  }
  // Bursts (onomatopoeia).
  for (const burst of st.fx.bursts) {
    ctx.save();
    ctx.translate(burst.x, burst.y);
    ctx.rotate(burst.rot || 0);
    const size = burst.big ? 72 : 30;
    text(ctx, burst.text, 0, 0, '900 ' + size + 'px "Arial Black", Arial, sans-serif', burst.color || '#ffea00', '#111111');
    ctx.restore();
  }
}

// ---- HUD ----------------------------------------------------------------------

function fmtClock(clock) {
  const s = Math.max(0, Math.ceil(clock));
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}

function drawHud(ctx, st) {
  // Top bar.
  ctx.fillStyle = '#0b1530';
  ctx.fillRect(0, 0, W, 58);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(0, 56, W, 2);
  // Team names + dots.
  text(ctx, TEAMS[0].name.toUpperCase(), 150, 24, '900 19px Arial, sans-serif', '#ffffff', null, 'left');
  ctx.fillStyle = TEAMS[0].color;
  ctx.beginPath(); ctx.arc(128, 24, 8, 0, Math.PI * 2); ctx.fill();
  text(ctx, TEAMS[1].name.toUpperCase(), W - 150, 24, '900 19px Arial, sans-serif', '#ffffff', null, 'right');
  ctx.fillStyle = TEAMS[1].color;
  ctx.beginPath(); ctx.arc(W - 128, 24, 8, 0, Math.PI * 2); ctx.fill();
  // Score + clock.
  text(ctx, st.score[0] + ' – ' + st.score[1], W / 2, 22, '900 30px "Arial Black", Arial, sans-serif', '#ffd60a', '#000000');
  text(ctx, fmtClock(st.clock), W / 2, 46, '900 13px Arial, sans-serif', '#ffffff');
  text(ctx, st.clock > 60 ? '1ST HALF' : '2ND HALF', W / 2 + 74, 46, '900 11px Arial, sans-serif', '#8fa3c8');
  // Scorers line under the score.
  const scorers = st.scorers.map((s) => s.name.toUpperCase() + ' ' + s.minute + "'").join('  •  ');
  if (scorers) text(ctx, scorers, W / 2 - 150, 46, '700 11px Arial, sans-serif', '#c8d3e8', null, 'right');
  // Ticker.
  ctx.fillStyle = '#12203f';
  ctx.fillRect(0, 58, W, 24);
  const last = st.events[st.events.length - 1];
  const ticker = last ? last.text : 'SENJA CUP — Final: Garuda Senja FC vs Komodo Biru FC. Kick-off!';
  text(ctx, ticker, 16, 70, '700 13px Arial, sans-serif', '#ffe9a8', null, 'left');
  // SHOTS + POSSESSION (top-right inside the pitch, clear of the hoarding).
  const possTotal = st.possTicks[0] + st.possTicks[1];
  const poss0 = possTotal > 0 ? Math.round((st.possTicks[0] / possTotal) * 100) : 50;
  text(ctx, 'SHOTS ' + st.stats.shots[0] + '–' + st.stats.shots[1] + '  •  POS ' + poss0 + '%–' + (100 - poss0) + '%', PITCH.x + PITCH.w - 12, PITCH.y + 22, '900 13px Arial, sans-serif', '#ffffff', '#0a1128', 'right');
  // TIKI-TAKA counter.
  if (st.stats.tikiNow[0] >= 2 || st.stats.tikiNow[1] >= 2) {
    const team = st.stats.tikiNow[0] >= st.stats.tikiNow[1] ? 0 : 1;
    text(ctx, 'TIKI-TAKA x' + st.stats.tikiNow[team], W / 2, PITCH.y + 26, '900 20px "Arial Black", Arial, sans-serif', '#ffd60a', '#111111');
  }
  // Player card (bottom-left, above the hoarding).
  const ctrl = st.players[st.controlled];
  ctx.fillStyle = 'rgba(11,21,48,0.88)';
  rr(ctx, 44, 598, 250, 56, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1; ctx.stroke();
  text(ctx, '#' + ctrl.num + ' ' + ctrl.name.toUpperCase() + ' — ' + (ctrl.role === 'FW' ? 'ST' : ctrl.role), 56, 612, '900 14px Arial, sans-serif', '#ffffff', null, 'left');
  // Stamina bar.
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  rr(ctx, 56, 626, 150, 9, 4); ctx.fill();
  ctx.fillStyle = ctrl.stamina > 50 ? '#2fa84f' : ctrl.stamina > 25 ? '#ffd60a' : '#e63946';
  rr(ctx, 56, 626, 150 * (ctrl.stamina / 100), 9, 4); ctx.fill();
  text(ctx, 'STAMINA', 212, 631, '700 10px Arial, sans-serif', '#c8d3e8', null, 'left');
  text(ctx, Math.round(ctrl.stamina) + '%', 282, 612, '700 11px Arial, sans-serif', '#ffffff', null, 'right');
  // SHOT POWER big bar (center-bottom) while charging / preset.
  if (st.fx.shotPower > 0) {
    const bw = 220, bx = W / 2 - bw / 2, by = 640;
    text(ctx, 'SHOT POWER', W / 2, by - 12, '900 13px Arial, sans-serif', '#ffd60a', '#111111');
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    rr(ctx, bx - 3, by - 3, bw + 6, 18, 8); ctx.fill();
    const grad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    grad.addColorStop(0, '#ffd60a'); grad.addColorStop(1, '#e63946');
    ctx.fillStyle = grad;
    rr(ctx, bx, by, bw * st.fx.shotPower, 12, 6); ctx.fill();
  }
  // LIVE RADAR (bottom-right).
  const rx = W - 196, ry = 556, rw = 152, rh = 96;
  ctx.fillStyle = 'rgba(11,21,48,0.88)';
  rr(ctx, rx, ry, rw, rh, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 1; ctx.stroke();
  text(ctx, 'LIVE RADAR', rx + rw / 2, ry + 11, '900 10px Arial, sans-serif', '#ffffff');
  const sx = rw / PITCH.w, sy = (rh - 22) / PITCH.h;
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.strokeRect(rx + 8, ry + 20, rw - 16, rh - 28);
  for (const pl of st.players) {
    ctx.fillStyle = pl.role === 'GK' ? '#ffd60a' : TEAMS[pl.team].color;
    ctx.beginPath();
    ctx.arc(rx + 8 + (pl.x - PITCH.x) * sx, ry + 20 + (pl.y - PITCH.y) * sy, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(rx + 8 + (st.ball.x - PITCH.x) * sx, ry + 20 + (st.ball.y - PITCH.y) * sy, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#111111'; ctx.lineWidth = 1; ctx.stroke();
  // Controls hint (one small line).
  text(ctx, 'WASD gerak  •  SPACE umpan  •  J tembak (tahan = power)  •  SHIFT sprint  •  TAB ganti pemain  •  X tekel  •  R main lagi', W / 2, 712, '700 11px Arial, sans-serif', '#8fa3c8');
}

function drawTrophy(ctx, cx, cy, s) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.fillStyle = '#ffd60a';
  ctx.strokeStyle = '#b8960a'; ctx.lineWidth = 2;
  // Cup.
  ctx.beginPath();
  ctx.moveTo(-16, -26); ctx.lineTo(16, -26); ctx.lineTo(12, -6); ctx.quadraticCurveTo(0, 2, -12, -6);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  // Handles.
  ctx.beginPath(); ctx.arc(-18, -18, 7, Math.PI * 0.5, Math.PI * 1.5); ctx.stroke();
  ctx.beginPath(); ctx.arc(18, -18, 7, -Math.PI * 0.5, Math.PI * 0.5); ctx.stroke();
  // Stem + base.
  ctx.fillRect(-3, 0, 6, 12);
  ctx.fillRect(-12, 12, 24, 5);
  ctx.fillRect(-16, 17, 32, 4);
  // Shine.
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillRect(-11, -24, 4, 14);
  ctx.restore();
}

function drawFullTime(ctx, st) {
  const pw = Math.min(704, W * 0.55);
  const ph = 330;
  const px = (W - pw) / 2, py = (H - ph) / 2 - 8;
  ctx.fillStyle = 'rgba(6,10,26,0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#0b1530';
  rr(ctx, px, py, pw, ph, 14); ctx.fill();
  ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, 'FULL TIME', W / 2, py + 34, '900 30px "Arial Black", Arial, sans-serif', '#ffffff', '#000000');
  const winner = st.score[0] > st.score[1] ? 0 : st.score[0] < st.score[1] ? 1 : -1;
  const result = winner >= 0 ? TEAMS[winner].name.toUpperCase() + ' MENANG ' + st.score[0] + '–' + st.score[1] : 'DRAW ' + st.score[0] + '–' + st.score[1];
  text(ctx, result, W / 2, py + 74, '900 22px "Arial Black", Arial, sans-serif', '#ffd60a', '#000000');
  drawTrophy(ctx, W / 2, py + 132, 1.15);
  const s = st.stats;
  const lines = [
    'Tembakan  ' + s.shots[0] + ' – ' + s.shots[1],
    'Umpan  ' + s.passes[0] + ' – ' + s.passes[1],
    'Tekel  ' + s.tackles[0] + ' – ' + s.tackles[1],
    'Tiki-taka terbaik  x' + s.tikiBest[0],
  ];
  const goals = st.scorers.map((g) => g.name.toUpperCase() + ' ' + g.minute + "'").join('   ');
  lines.push('Gol  ' + goals);
  lines.forEach((line, i) => {
    text(ctx, line, W / 2, py + 188 + i * 24, '700 15px Arial, sans-serif', '#e8eefc');
  });
  text(ctx, 'Tekan R untuk main lagi', W / 2, py + ph - 22, '900 14px Arial, sans-serif', '#8fa3c8');
}

export function drawGame(ctx, st) {
  drawBackground(ctx);
  drawStands(ctx, st);
  drawHoardings(ctx);
  drawPitch(ctx);
  drawFx(ctx, st);
  // Players (ball carrier last so the label stays on top).
  const owner = st.ball.owner;
  for (const pl of st.players) {
    if (owner && owner.team === pl.team && owner.idx === pl.idx) continue;
    drawPlayer(ctx, st, pl);
  }
  if (owner) {
    const pl = st.players[owner.team * 5 + owner.idx];
    if (pl) drawPlayer(ctx, st, pl);
  }
  drawBall(ctx, st);
  drawHud(ctx, st);
  // Goal banner (big, centre).
  if (st.goalBanner && st.phase === 'goal') {
    text(ctx, st.goalBanner.text, W / 2, 300, '900 76px "Arial Black", Arial, sans-serif', '#ffea00', '#111111');
    text(ctx, st.goalBanner.sub, W / 2, 352, '900 22px Arial, sans-serif', '#ffffff', '#111111');
  }
  if (st.phase === 'fulltime') drawFullTime(ctx, st);
}
