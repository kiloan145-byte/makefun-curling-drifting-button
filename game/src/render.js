// Rendering: top-down sheet, ice fills ~92% of the frame, one navy HUD
// strip on top, a 430px house, 84px glossy red/yellow stones, and the
// melted river as a thick cyan S-curve with white foam edges. Built to
// survive the 320px shrink test: river + house + two stone colours +
// one caption pill.
import { W, H, HUD_H, HACK, HOUSE, STONE_R, CANAL_W, TEAM, CAPTION } from './config.js';

export function drawScene(ctx, g) {
  drawIce(ctx);
  drawHouse(ctx, g);
  drawRiver(ctx, g);
  drawBrushTrail(ctx, g);
  for (const s of g.stones) if (!s.out) drawStone(ctx, s, g);
  if (g.aiming) drawAim(ctx, g);
  if (g.sweepers.length) drawSweepers(ctx, g);
  drawHud(ctx, g);
  drawCaption(ctx, g.caption || CAPTION);
  if (g.moving && g.moving.team === 'you') drawMeltMeter(ctx, g);
  if (g.banner) drawBanner(ctx, g.banner);
}

function drawIce(ctx) {
  const grad = ctx.createLinearGradient(0, HUD_H, 0, H);
  grad.addColorStop(0, '#eaf6ff'); grad.addColorStop(1, '#cfe9fb');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(70,140,200,0.16)'; ctx.lineWidth = 2;
  for (let x = 80; x < W; x += 80) { ctx.beginPath(); ctx.moveTo(x, HUD_H); ctx.lineTo(x, H); ctx.stroke(); }
  // Hog lines + hack
  ctx.strokeStyle = 'rgba(30,90,180,0.55)'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(330, HUD_H + 8); ctx.lineTo(330, H - 8); ctx.stroke();
  ctx.fillStyle = '#123a63';
  ctx.fillRect(HACK.x - 34, HACK.y - 10, 68, 20);
  ctx.fillStyle = '#123a63'; ctx.font = 'bold 17px Verdana'; ctx.textAlign = 'center';
  ctx.fillText('HACK', HACK.x, HACK.y + 52);
}

function drawHouse(ctx, g) {
  const rings = [[HOUSE.r, '#1c5fd6'], [HOUSE.r * 0.72, '#ffffff'],
                 [HOUSE.r * 0.46, '#e51f26'], [HOUSE.r * 0.2, '#ffffff']];
  for (const [r, fill] of rings) {
    ctx.beginPath(); ctx.arc(HOUSE.x, HOUSE.y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill; ctx.fill();
    ctx.strokeStyle = 'rgba(10,40,90,0.35)'; ctx.lineWidth = 3; ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(HOUSE.x, HOUSE.y, 13, 0, Math.PI * 2);
  ctx.fillStyle = '#123a63'; ctx.fill();
  if (g.counting) for (const s of g.counting) {
    ctx.beginPath(); ctx.arc(s.x, s.y, STONE_R + 12, 0, Math.PI * 2);
    ctx.strokeStyle = '#00a651'; ctx.lineWidth = 7; ctx.stroke();
  }
}

function strokePath(ctx, pts, width, style) {
  if (pts.length < 2) return;
  ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) / 2, my = (pts[i].y + pts[i + 1].y) / 2;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
  }
  ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
  ctx.strokeStyle = style; ctx.lineWidth = width;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
}

function drawRiver(ctx, g) {
  const pts = g.river.points;
  if (pts.length < 2) return;
  strokePath(ctx, pts, CANAL_W + 22, 'rgba(255,255,255,0.95)'); // foam edge
  strokePath(ctx, pts, CANAL_W, '#00b7eb');                        // cyan water
  strokePath(ctx, pts, CANAL_W * 0.45, 'rgba(140,240,255,0.75)');  // bright core
  // Flow chevrons toward the house
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (let i = 4; i < pts.length - 2; i += 7) {
    const a = pts[i], b = pts[i + 2];
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    ctx.save(); ctx.translate(a.x, a.y); ctx.rotate(ang);
    ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-10, -13); ctx.lineTo(-4, 0); ctx.lineTo(-10, 13);
    ctx.closePath(); ctx.fill(); ctx.restore();
  }
  if (g.river.mouth) {
    ctx.fillStyle = '#065a7a'; ctx.font = 'bold 20px Verdana'; ctx.textAlign = 'center';
    ctx.fillText('RIVER MOUTH', g.river.mouth.x, g.river.mouth.y - 58);
  }
  if (g.damStone) {
    ctx.fillStyle = '#7a3b00'; ctx.font = 'bold 24px Verdana'; ctx.textAlign = 'center';
    ctx.fillText('DAM! CURRENT BLOCKED', g.damStone.x, g.damStone.y - 66);
  }
}

function drawBrushTrail(ctx, g) {
  // The brush trail the brief asks for: white-orange foam where sweeping
  // melted the ice, laid over the river edge.
  strokePath(ctx, g.brushTrail, 16, 'rgba(255,140,0,0.85)');
  strokePath(ctx, g.brushTrail, 7, 'rgba(255,255,255,0.95)');
}

function drawStone(ctx, s, g) {
  const t = TEAM[s.team];
  ctx.beginPath(); ctx.ellipse(s.x + 6, s.y + 10, STONE_R, STONE_R * 0.92, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(10,50,100,0.25)'; ctx.fill();
  const grad = ctx.createRadialGradient(s.x - 14, s.y - 16, 8, s.x, s.y, STONE_R);
  grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.35, t.fill); grad.addColorStop(1, t.dark);
  ctx.beginPath(); ctx.arc(s.x, s.y, STONE_R, 0, Math.PI * 2);
  ctx.fillStyle = grad; ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 3; ctx.stroke();
  // Handle
  ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.spin || 0);
  ctx.fillStyle = '#22262b'; ctx.fillRect(-26, -8, 52, 16);
  ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2); ctx.fillStyle = '#3a4048'; ctx.fill();
  ctx.restore();
  if (s.moving && g.river.inCanal(s)) { // wake while surfing
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(s.x, s.y, STONE_R + 9, 0.4, 2.6); ctx.stroke();
  }
}

function drawSweepers(ctx, g) {
  for (const sw of g.sweepers) {
    ctx.save(); ctx.translate(sw.x, sw.y);
    ctx.fillStyle = TEAM[sw.team].jacket; // jacket blob ~110px tall
    ctx.beginPath(); ctx.ellipse(0, 0, 30, 52, sw.lean, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -56, 19, 0, Math.PI * 2); ctx.fillStyle = '#f2c79b'; ctx.fill();
    ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 8; // brush handle to the ice
    ctx.beginPath(); ctx.moveTo(10, -10); ctx.lineTo(sw.bx, sw.by); ctx.stroke();
    ctx.fillStyle = '#ff8c00'; ctx.fillRect(sw.bx - 24, sw.by - 7, 48, 14);
    ctx.restore();
  }
}

function drawAim(ctx, g) {
  const a = g.aimAngle;
  ctx.strokeStyle = 'rgba(229,31,38,0.9)'; ctx.lineWidth = 7; ctx.setLineDash([18, 12]);
  ctx.beginPath(); ctx.moveTo(HACK.x, HACK.y);
  ctx.lineTo(HACK.x + Math.cos(a) * 560, HACK.y + Math.sin(a) * 560); ctx.stroke();
  ctx.setLineDash([]);
  // Power bar under the hack stone
  ctx.fillStyle = 'rgba(10,40,80,0.85)'; ctx.fillRect(HACK.x - 90, H - 64, 260, 30);
  ctx.fillStyle = g.power > 0.8 ? '#e51f26' : '#00b7eb';
  ctx.fillRect(HACK.x - 84, H - 58, 248 * g.power, 18);
  ctx.fillStyle = '#123a63'; ctx.font = 'bold 19px Verdana'; ctx.textAlign = 'left';
  ctx.fillText('HOLD + RELEASE TO THROW · A/D CURL', HACK.x + 190, H - 40);
}

function drawHud(ctx, g) {
  ctx.fillStyle = '#0b2440'; ctx.fillRect(0, 0, W, HUD_H);
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'left'; ctx.font = 'bold 30px Verdana';
  ctx.fillText('RIVER TO THE BUTTON', 22, 39);
  ctx.textAlign = 'right'; ctx.font = 'bold 26px Verdana';
  const hammer = g.hammer === 'you' ? 'YOU' : 'RIVAL';
  ctx.fillText(`END ${g.end}/4 · HAMMER: ${hammer} · YOU ${g.score.you} — ${g.score.rival} RIVAL`, W - 22, 38);
}

function drawCaption(ctx, text) {
  ctx.font = 'bold 28px Verdana';
  const w = ctx.measureText(text).width + 44;
  ctx.fillStyle = 'rgba(6,42,74,0.92)';
  ctx.beginPath(); ctx.roundRect(22, H - 122, w, 50, 25); ctx.fill();
  ctx.fillStyle = '#aee9ff'; ctx.textAlign = 'left';
  ctx.fillText(text, 44, H - 87);
}

function drawMeltMeter(ctx, g) {
  ctx.fillStyle = 'rgba(10,40,80,0.88)'; ctx.fillRect(W - 330, H - 64, 308, 34);
  ctx.fillStyle = '#00b7eb'; ctx.fillRect(W - 322, H - 56, 292 * (g.melt / 100), 18);
  ctx.fillStyle = '#065a7a'; ctx.font = 'bold 18px Verdana'; ctx.textAlign = 'left';
  ctx.fillText('SWEEP TO MELT!', W - 322, H - 72);
}

function drawBanner(ctx, text) {
  ctx.font = 'bold 44px Verdana'; ctx.textAlign = 'center';
  const w = ctx.measureText(text).width + 70;
  ctx.fillStyle = 'rgba(6,42,74,0.94)';
  ctx.beginPath(); ctx.roundRect(W / 2 - w / 2, 84, w, 72, 18); ctx.fill();
  ctx.fillStyle = '#ffe14d'; ctx.fillText(text, W / 2, 134);
}
