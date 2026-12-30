// DRIFTING BUTTON — landscape curling where the house will not sit still.
// The whole house rides a slow tide across a wide sheet while you play.
// A yellow GHOST RING marks where the button will be when your stone
// arrives, so every shot is a prediction, not a point. The hammer team
// owns one ANCHOR: chain the house to the ice and freeze the drift for
// the rest of the end. Top-down full-frame sheet, big house, big stones,
// brush trail, two sweepers, AI rival, 4 ends x 4 stones, hammer moves.

const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot') || '';

const SHEET_HALF = 3.75;         // half width of the wide sheet, metres
const HOUSE_R = 2.8;             // outer ring radius (heroic, readable)
const STONE_R = 0.55;            // visual stone radius
const HACK_Z = 1.2;              // delivery point
const HOUSE_Z = 19.0;            // mean button position down the sheet
const ENDS = 4, STONES_EACH = 4;
const SCALE = 52;                // px per metre, uniform top-down

let state;
function freshMatch() {
  return {
    t: 0, end: 1, score: { you: 0, rival: 0 }, hammer: 'you',
    stones: [], thrown: { you: 0, rival: 0 }, turn: 'rival',
    phase: 'aim', aimX: 0, power: 0, charging: false, spin: 0,
    anchored: false, anchorUsed: { you: false, rival: false },
    msg: 'Aim at the ghost ring, not the button.',
    sweepHeat: 0, lastMouse: null, aiTimer: 0, endTimer: 0,
    trail: [], particles: [], shake: 0, winner: '',
  };
}
state = freshMatch();

// ---------- the drifting house ----------
function houseAt(time) {
  if (state.anchored && state.anchorPos) return state.anchorPos;
  const tide = state.end * 1.7;
  return {
    x: Math.sin(time * 0.32 + tide) * 0.95,
    z: HOUSE_Z + Math.cos(time * 0.23 + tide * 0.6) * 1.05,
  };
}
function houseVel(time) {
  const a = houseAt(time), b = houseAt(time + 0.1);
  return { x: (b.x - a.x) * 10, z: (b.z - a.z) * 10 };
}
function ghostHouse() { return houseAt(state.t + 4.2); }

// ---------- projection: world (z down-sheet -> screen x, x across -> y) ----------
function proj(x, z) {
  return { x: 34 + z * SCALE, y: H / 2 + 12 + x * SCALE, s: SCALE };
}

// ---------- audio: tiny synthesized clicks, no files ----------
let audio = null;
function blip(freq, dur, gain = 0.05) {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = freq; o.type = 'sine';
    g.gain.setValueAtTime(gain, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + dur);
    o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + dur);
  } catch (e) { /* sound is decoration */ }
}

// ---------- match flow ----------
function stonesLeft(team) { return STONES_EACH - state.thrown[team]; }
function isHammerStone(team) { return state.hammer === team && stonesLeft(team) === 1; }
function nextTurn() {
  const other = state.turn === 'you' ? 'rival' : 'you';
  if (stonesLeft(other) > 0) state.turn = other;
  else if (stonesLeft(state.turn) === 0) return scoreEnd();
  state.phase = state.turn === 'you' ? 'aim' : 'aiwait';
  state.aiTimer = 1.1; state.power = 0; state.spin = 0;
  state.msg = state.turn === 'you'
    ? (isHammerStone('you') && !state.anchorUsed.you
        ? 'HAMMER STONE — press H to anchor the house, then throw.'
        : 'Your stone. Lead the ghost ring.')
    : 'Rival is reading the tide…';
}
function throwStone(team, aimX, power, spin) {
  const speed = 2.6 + power * 3.4;
  const dx = aimX, dz = HOUSE_Z - HACK_Z, len = Math.hypot(dx, dz);
  state.stones.push({
    team, x: 0, z: HACK_Z,
    vx: (dx / len) * speed, vz: (dz / len) * speed,
    spin, moving: true, rot: Math.random() * 6.28,
  });
  state.thrown[team]++; state.phase = 'slide'; state.trail = [];
  blip(220, 0.15, 0.04);
}
function scoreEnd() {
  const house = houseAt(state.t);
  const inHouse = state.stones
    .map(s => ({ team: s.team, d: Math.hypot(s.x - house.x, s.z - house.z) }))
    .filter(s => s.d <= HOUSE_R + STONE_R)
    .sort((a, b) => a.d - b.d);
  let points = 0, scorer = null;
  if (inHouse.length) {
    scorer = inHouse[0].team;
    const bestOther = inHouse.find(s => s.team !== scorer);
    points = inHouse.filter(s => s.team === scorer && (!bestOther || s.d < bestOther.d)).length;
    state.score[scorer] += points;
    state.hammer = scorer === 'you' ? 'rival' : 'you';
  }
  state.phase = 'endscore'; state.endTimer = 3.4;
  state.msg = scorer
    ? `End ${state.end}: ${scorer === 'you' ? 'YOU' : 'RIVAL'} score ${points}!`
    : `End ${state.end}: blank — nobody held the drifting house.`;
  blip(scorer === 'you' ? 660 : 330, 0.35, 0.06);
}
function nextEnd() {
  if (state.end >= ENDS) {
    state.phase = 'over';
    state.winner = state.score.you === state.score.rival ? 'DRAWN MATCH'
      : state.score.you > state.score.rival ? 'YOU WIN THE TIDE CUP' : 'RIVAL TAKES THE TIDE CUP';
    state.msg = `${state.winner} — press R to play again.`;
    return;
  }
  state.end++; state.stones = []; state.thrown = { you: 0, rival: 0 };
  state.anchored = false; state.anchorPos = null;
  state.anchorUsed = { you: false, rival: false };
  state.turn = state.hammer === 'you' ? 'rival' : 'you';
  state.phase = state.turn === 'you' ? 'aim' : 'aiwait'; state.aiTimer = 1.1;
  state.msg = `End ${state.end}. The tide has turned — watch the ghost ring.`;
}
function aiThrow() {
  const ghost = ghostHouse(), house = houseAt(state.t), skill = 0.42;
  const err = () => (Math.random() + Math.random() - 1) * skill;
  const yours = state.stones.filter(s => s.team === 'you')
    .sort((a, b) => Math.hypot(a.x - house.x, a.z - house.z) -
                    Math.hypot(b.x - house.x, b.z - house.z))[0];
  let aimX = ghost.x + err(), power = 0.55 + err() * 0.3;
  if (yours && Math.hypot(yours.x - house.x, yours.z - house.z) < 1.6 && Math.random() < 0.55) {
    aimX = yours.x + err() * 0.5; power = 0.82 + Math.random() * 0.1;
    state.msg = 'Rival calls the takeout!';
  }
  if (isHammerStone('rival') && !state.anchorUsed.rival && Math.random() < 0.6) anchorHouse('rival');
  throwStone('rival', aimX, Math.max(0.15, Math.min(1, power)), err() * 1.4);
}
function anchorHouse(team) {
  state.anchorPos = houseAt(state.t); state.anchored = true;
  state.anchorUsed[team] = true; state.shake = 6;
  state.msg = team === 'you'
    ? '⚓ ANCHORED — the house is chained. It cannot drift now.'
    : '⚓ Rival anchors the house!';
  blip(140, 0.4, 0.08);
}

// ---------- physics ----------
function stepPhysics(dt) {
  let anyMoving = false;
  for (const s of state.stones) {
    if (!s.moving) continue;
    anyMoving = true;
    const speed = Math.hypot(s.vx, s.vz);
    if (speed < 0.06) { s.moving = false; s.vx = s.vz = 0; continue; }
    const swept = s.team === 'you' && state.sweepHeat > 0.25;
    const friction = swept ? 0.36 : 0.55;
    const curl = s.spin * (swept ? 0.08 : 0.24) * Math.min(1, speed / 3);
    s.vx += curl * dt;
    const dec = Math.max(0, speed - friction * dt) / speed;
    s.vx *= dec; s.vz *= dec;
    s.x += s.vx * dt; s.z += s.vz * dt; s.rot += s.spin * dt * 2;
    if (Math.abs(s.x) > SHEET_HALF + 0.5 || s.z > 24.5 || s.z < -0.5) {
      s.moving = false; s.dead = true;
    }
    state.trail.push({ x: s.x, z: s.z, heat: swept ? 1 : 0.35 });
    if (state.trail.length > 260) state.trail.shift();
  }
  for (let i = 0; i < state.stones.length; i++) {
    for (let j = i + 1; j < state.stones.length; j++) {
      const a = state.stones[i], b = state.stones[j];
      if (a.dead || b.dead) continue;
      const dx = b.x - a.x, dz = b.z - a.z;
      const d = Math.hypot(dx, dz), min = STONE_R * 2;
      if (d > 0 && d < min) {
        const nx = dx / d, nz = dz / d, push = (min - d) / 2;
        a.x -= nx * push; a.z -= nz * push; b.x += nx * push; b.z += nz * push;
        const rel = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
        if (rel < 0) {
          a.vx += rel * nx; a.vz += rel * nz; b.vx -= rel * nx; b.vz -= rel * nz;
          a.moving = b.moving = true; state.shake = Math.min(5, -rel * 2);
          blip(900 + Math.random() * 300, 0.08, 0.07);
          for (let k = 0; k < 12; k++) state.particles.push({
            x: (a.x + b.x) / 2, z: (a.z + b.z) / 2,
            vx: (Math.random() - 0.5) * 2, vz: (Math.random() - 0.5) * 2, life: 0.5,
          });
        }
      }
    }
  }
  state.stones = state.stones.filter(s => !s.dead);
  if (state.phase === 'slide' && !anyMoving) nextTurn();
}

// ---------- drawing: landscape, sheet fills the frame ----------
function rr(x, y, w, h, r) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
}
function drawArena() {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#0b3556'); grad.addColorStop(0.5, '#0e4a73');
  grad.addColorStop(1, '#07263f');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  // Crowd banks top and bottom: rows of dots in team colours.
  const cols = ['#ff5d5d', '#ffd23f', '#7fd4ff', '#e8f6ff', '#3f7fbf'];
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = cols[(i * 7 + row * 3) % cols.length];
      ctx.globalAlpha = 0.5;
      ctx.beginPath(); ctx.arc(14 + i * 14.2, 118 + row * 13, 4.4, 0, 6.29); ctx.fill();
      ctx.beginPath(); ctx.arc(14 + i * 14.2, H - 118 - row * 13, 4.4, 0, 6.29); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  // The ice slab: full-width band with wooden boards.
  const top = proj(-SHEET_HALF, 0).y, bot = proj(SHEET_HALF, 0).y;
  ctx.fillStyle = '#5a3a22'; ctx.fillRect(0, top - 16, W, 16); ctx.fillRect(0, bot, W, 16);
  ctx.fillStyle = '#7a4f2c'; ctx.fillRect(0, top - 16, W, 5); ctx.fillRect(0, bot + 11, W, 5);
  const ice = ctx.createLinearGradient(0, top, 0, bot);
  ice.addColorStop(0, '#dff4ff'); ice.addColorStop(0.5, '#f4fcff'); ice.addColorStop(1, '#cfeeff');
  ctx.fillStyle = ice; ctx.fillRect(0, top, W, bot - top);
  // Pebble sparkle, deterministic.
  ctx.fillStyle = 'rgba(120,190,230,0.5)';
  for (let i = 0; i < 420; i++) {
    const px = (i * 137.5) % W, py = top + ((i * 89.3) % (bot - top));
    ctx.fillRect(px, py, 2.4, 2.4);
  }
  // Sheet lines: hog lines, tee line, centre line, hack.
  ctx.strokeStyle = 'rgba(30,110,180,0.75)'; ctx.lineWidth = 4;
  for (const z of [5.2, 15.4, 22.6]) {
    const p = proj(0, z); ctx.beginPath(); ctx.moveTo(p.x, top); ctx.lineTo(p.x, bot); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(30,110,180,0.45)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(0, H / 2 + 12); ctx.lineTo(W, H / 2 + 12); ctx.stroke();
  const hack = proj(0, HACK_Z);
  ctx.fillStyle = '#20303c';
  ctx.fillRect(hack.x - 8, hack.y - 46, 16, 30); ctx.fillRect(hack.x - 8, hack.y + 16, 16, 30);
  ctx.fillStyle = '#14608f'; ctx.font = 'bold 17px Verdana'; ctx.textAlign = 'center';
  ctx.fillText('HOG LINE', proj(0, 5.2).x, top + 26);
  ctx.fillText('BACK LINE', proj(0, 22.6).x, top + 26);
  ctx.fillStyle = 'rgba(20,96,143,0.16)'; ctx.font = 'bold 54px Verdana';
  ctx.fillText('❄ TIDE RINK ❄', 430, H / 2 + 92);
}
function drawHouse() {
  const house = houseAt(state.t), ghost = ghostHouse();
  const c = proj(house.x, house.z), g = proj(ghost.x, ghost.z);
  // Tide wake behind the moving house.
  ctx.strokeStyle = 'rgba(40,160,220,0.35)'; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.moveTo(c.x - 190, c.y + 26);
  ctx.quadraticCurveTo(c.x - 90, c.y - 34, c.x - 12, c.y); ctx.stroke();
  // Ghost ring: where the button will be on arrival.
  if (!state.anchored) {
    ctx.strokeStyle = '#ffb400'; ctx.lineWidth = 6; ctx.setLineDash([16, 11]);
    ctx.beginPath(); ctx.arc(g.x, g.y, HOUSE_R * SCALE, 0, 6.29); ctx.stroke();
    ctx.setLineDash([]);
    // Drift arrow from button to ghost.
    ctx.strokeStyle = '#ffb400'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(g.x, g.y); ctx.stroke();
    const ang = Math.atan2(g.y - c.y, g.x - c.x);
    ctx.fillStyle = '#ffb400'; ctx.beginPath();
    ctx.moveTo(g.x, g.y);
    ctx.lineTo(g.x - 24 * Math.cos(ang - 0.42), g.y - 24 * Math.sin(ang - 0.42));
    ctx.lineTo(g.x - 24 * Math.cos(ang + 0.42), g.y - 24 * Math.sin(ang + 0.42));
    ctx.fill();
  }
  // House rings, big and glossy.
  const rings = [[HOUSE_R, '#1d6fd1'], [HOUSE_R * 0.72, '#ffffff'],
                 [HOUSE_R * 0.46, '#e33b3b'], [HOUSE_R * 0.2, '#ffffff']];
  for (const [r, col] of rings) {
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(c.x, c.y, r * SCALE, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(10,50,90,0.35)'; ctx.lineWidth = 3; ctx.stroke();
  }
  ctx.fillStyle = '#e33b3b'; ctx.beginPath(); ctx.arc(c.x, c.y, 9, 0, 6.29); ctx.fill();
  if (!state.anchored) {
    // Ghost ring again on top so the prediction reads at thumbnail size.
    ctx.strokeStyle = '#ffb400'; ctx.lineWidth = 7; ctx.setLineDash([18, 12]);
    ctx.beginPath(); ctx.arc(g.x, g.y, HOUSE_R * SCALE, 0, 6.29); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#b97a00'; ctx.font = 'bold 20px Verdana'; ctx.textAlign = 'center';
    ctx.fillText('GHOST RING · button on arrival', Math.min(g.x, W - 240), proj(-SHEET_HALF, 0).y + 30);
  }
  if (state.anchored) {
    // Anchor chain from house to a bollard on the board.
    ctx.strokeStyle = '#33424f'; ctx.lineWidth = 7; ctx.setLineDash([12, 7]);
    ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(c.x + 60, proj(SHEET_HALF, 0).y - 8); ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = '44px Verdana'; ctx.textAlign = 'center';
    ctx.fillText('⚓', c.x + 60, proj(SHEET_HALF, 0).y - 18);
    ctx.fillStyle = '#b97a00'; ctx.font = 'bold 20px Verdana';
    ctx.fillText('ANCHORED — drift frozen', c.x, proj(-SHEET_HALF, 0).y + 30);
  }
}
function drawTrailAndSweepers() {
  if (state.trail.length > 2) {
    ctx.lineCap = 'round';
    for (let i = 1; i < state.trail.length; i++) {
      const a = proj(state.trail[i - 1].x, state.trail[i - 1].z);
      const b = proj(state.trail[i].x, state.trail[i].z);
      ctx.strokeStyle = state.trail[i].heat > 0.6
        ? 'rgba(0,170,255,0.85)' : 'rgba(0,170,255,0.4)';
      ctx.lineWidth = 26;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
  const moving = state.stones.find(s => s.moving);
  if (!moving) return;
  const p = proj(moving.x, moving.z);
  for (const side of [-1, 1]) {
    const sx = p.x + 34, sy = p.y + side * 62;
    // legs, body, head, brush to the ice in front of the stone
    ctx.strokeStyle = '#1c2b38'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(sx, sy + 16); ctx.lineTo(sx - 13, sy + 42); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx, sy + 16); ctx.lineTo(sx + 15, sy + 42); ctx.stroke();
    ctx.fillStyle = moving.team === 'you' ? '#e33b3b' : '#f2b705';
    rr(sx - 13, sy - 22, 26, 42, 10); ctx.fill();
    ctx.fillStyle = '#f2c79b'; ctx.beginPath(); ctx.arc(sx, sy - 34, 12, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#1c2b38'; ctx.beginPath(); ctx.arc(sx, sy - 40, 12, Math.PI, 6.29); ctx.fill();
    ctx.strokeStyle = '#7a4f2c'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(sx + 8, sy - 6); ctx.lineTo(p.x + 40, p.y + side * 14); ctx.stroke();
    ctx.fillStyle = '#ffb400';
    ctx.fillRect(p.x + 30, p.y + side * 14 - 7, 24, 14);
  }
}
function drawStone(s) {
  const p = proj(s.x, s.z), r = STONE_R * SCALE;
  ctx.fillStyle = 'rgba(20,60,100,0.35)';
  ctx.beginPath(); ctx.ellipse(p.x + 6, p.y + 9, r, r * 0.92, 0, 0, 6.29); ctx.fill();
  const body = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.4, r * 0.2, p.x, p.y, r);
  body.addColorStop(0, '#f2f7fa'); body.addColorStop(0.55, '#aebfc9'); body.addColorStop(1, '#5d707d');
  ctx.fillStyle = body; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#40525f'; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.78, 0, 6.29); ctx.stroke();
  // Handle in team colour, rotated by the stone's spin.
  const col = s.team === 'you' ? '#e33b3b' : '#f2b705';
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(s.rot || 0);
  ctx.fillStyle = col; rr(-r * 0.62, -r * 0.24, r * 1.24, r * 0.48, r * 0.22); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)'; rr(-r * 0.62, -r * 0.24, r * 1.24, r * 0.16, r * 0.08); ctx.fill();
  ctx.restore();
}
function drawAim() {
  if (state.phase !== 'aim' && state.phase !== 'charge') return;
  const from = proj(0, HACK_Z), ghost = ghostHouse();
  const to = proj(state.aimX, HOUSE_Z);
  ctx.strokeStyle = '#e33b3b'; ctx.lineWidth = 5; ctx.setLineDash([14, 10]);
  ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(to.x, to.y); ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = '#e33b3b'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(to.x, to.y, 17, 0, 6.29); ctx.stroke();
  drawStone({ team: 'you', x: 0, z: HACK_Z, rot: 0.4 });
  ctx.fillStyle = '#14608f'; ctx.font = 'bold 18px Verdana'; ctx.textAlign = 'center';
  ctx.fillText(state.spin < -0.1 ? '◀ CURL' : state.spin > 0.1 ? 'CURL ▶' : 'A/D curl',
               from.x + 10, from.y + 92);
}
function drawParticles() {
  ctx.fillStyle = 'rgba(230,250,255,0.95)';
  for (const pt of state.particles) {
    const p = proj(pt.x, pt.z);
    ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, 6.29); ctx.fill();
  }
}
function panel(x, y, w, h) {
  ctx.fillStyle = 'rgba(4,28,48,0.88)'; rr(x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(140,220,255,0.65)'; ctx.lineWidth = 2.5; rr(x, y, w, h, 14); ctx.stroke();
}
function drawHud() {
  panel(16, 14, 470, 96);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#bfeaff'; ctx.font = 'bold 34px Verdana';
  ctx.fillText('DRIFTING BUTTON', 34, 54);
  ctx.font = 'bold 23px Verdana';
  ctx.fillStyle = '#ff5d5d'; ctx.fillText(`YOU ${state.score.you}`, 34, 90);
  ctx.fillStyle = '#d9f4ff'; ctx.fillText('·', 150, 90);
  ctx.fillStyle = '#ffd23f'; ctx.fillText(`RIVAL ${state.score.rival}`, 176, 90);
  ctx.fillStyle = '#d9f4ff'; ctx.font = '19px Verdana';
  ctx.fillText(`End ${state.end}/${ENDS} · Hammer: ${state.hammer.toUpperCase()} · Stones ${stonesLeft('you')}–${stonesLeft('rival')}`, 330, 90);
  panel(W - 486, 14, 470, 96);
  const vel = houseVel(state.t), spd = Math.hypot(vel.x, vel.z);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 27px Verdana';
  ctx.fillText(state.anchored ? '⚓ HOUSE ANCHORED' : `HOUSE DRIFT ${spd.toFixed(2)} m/s`, W - 34, 54);
  ctx.fillStyle = '#d9f4ff'; ctx.font = '18px Verdana';
  ctx.fillText('Ghost ring = button on arrival', W - 34, 84);
  ctx.fillText(state.anchorUsed.you ? 'Anchor hammer: spent' : 'Anchor hammer: ready (H)', W - 34, 104 - 0);
  // Bottom: controls, message, power bar.
  panel(16, H - 92, 560, 78);
  ctx.textAlign = 'left'; ctx.fillStyle = '#d9f4ff'; ctx.font = '18px Verdana';
  ctx.fillText('Mouse aim · hold + release throw · A/D curl', 34, H - 58);
  ctx.fillText('Move mouse fast to sweep · H anchor · R restart', 34, H - 30);
  panel(592, H - 92, 430, 78);
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 20px Verdana'; ctx.textAlign = 'center';
  wrapText(state.msg, 807, H - 60, 400, 24);
  // Power bar.
  panel(1038, H - 92, 226, 78);
  ctx.fillStyle = '#d9f4ff'; ctx.font = 'bold 16px Verdana';
  ctx.fillText('POWER', 1151, H - 66);
  ctx.fillStyle = '#12344d'; rr(1056, H - 52, 190, 24, 8); ctx.fill();
  const pw = state.phase === 'charge' ? state.power : 0;
  if (pw > 0) {
    const pg = ctx.createLinearGradient(1056, 0, 1246, 0);
    pg.addColorStop(0, '#35d07f'); pg.addColorStop(0.6, '#ffd23f'); pg.addColorStop(1, '#ff5d5d');
    ctx.fillStyle = pg; rr(1056, H - 52, 190 * pw, 24, 8); ctx.fill();
  }
  if (state.phase === 'over') {
    panel(W / 2 - 330, H / 2 - 90, 660, 150);
    ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 42px Verdana'; ctx.textAlign = 'center';
    ctx.fillText(state.winner, W / 2, H / 2 - 18);
    ctx.fillStyle = '#fff'; ctx.font = '24px Verdana';
    ctx.fillText(`Final ${state.score.you} – ${state.score.rival} · press R`, W / 2, H / 2 + 30);
  }
}
function wrapText(text, cx, y, maxW, lh) {
  const words = text.split(' '); let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW && line) {
      ctx.fillText(line.trim(), cx, yy); line = ''; yy += lh;
    }
    line += w + ' ';
  }
  ctx.fillText(line.trim(), cx, yy);
}
function draw() {
  ctx.save();
  if (state.shake > 0.2) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  }
  drawArena(); drawHouse(); drawTrailAndSweepers();
  const sorted = [...state.stones].sort((a, b) => a.x - b.x);
  for (const s of sorted) drawStone(s);
  drawAim(); drawParticles();
  ctx.restore();
  drawHud();
}

// ---------- input ----------
function mouseWorld(e) {
  const r = canvas.getBoundingClientRect();
  const mx = (e.clientX - r.left) * W / r.width;
  const my = (e.clientY - r.top) * H / r.height;
  return { x: (my - H / 2 - 12) / SCALE, z: (mx - 34) / SCALE, mx, my };
}
canvas.addEventListener('mousemove', e => {
  const m = mouseWorld(e);
  if (state.phase === 'aim' || state.phase === 'charge') {
    state.aimX = Math.max(-SHEET_HALF, Math.min(SHEET_HALF, m.x));
  }
  if (state.lastMouse) {
    const d = Math.hypot(e.clientX - state.lastMouse.x, e.clientY - state.lastMouse.y);
    state.sweepHeat = Math.min(1, state.sweepHeat + d / 260);
  }
  state.lastMouse = { x: e.clientX, y: e.clientY };
});
canvas.addEventListener('mousedown', () => {
  if (state.phase === 'aim') { state.phase = 'charge'; state.charging = true; state.power = 0; }
});
window.addEventListener('mouseup', () => {
  if (state.phase === 'charge') {
    throwStone('you', state.aimX, Math.max(0.12, state.power), state.spin);
    state.charging = false;
  }
});
window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (k === 'a') state.spin = Math.max(-1.6, state.spin - 0.4);
  if (k === 'd') state.spin = Math.min(1.6, state.spin + 0.4);
  if (k === 'h' && state.phase === 'aim' && isHammerStone('you') && !state.anchorUsed.you) anchorHouse('you');
  if (k === 'r') { state = freshMatch(); state.turn = 'you'; state.phase = 'aim'; }
});

// ---------- deterministic screenshot scenes ----------
function seedShot(kind) {
  state = freshMatch();
  state.end = 2; state.score = { you: 3, rival: 2 }; state.hammer = 'you';
  state.t = 6.4;
  const house = houseAt(state.t);
  const put = (team, dx, dz, rot) => state.stones.push({
    team, x: house.x + dx, z: house.z + dz, vx: 0, vz: 0, spin: 0, moving: false, rot,
  });
  put('rival', -1.5, -1.2, 0.7); put('you', 0.7, 0.9, 2.1);
  put('rival', 1.8, -0.4, 1.2); put('you', -0.4, 1.7, 0.2);
  state.thrown = { you: 2, rival: 2 };
  if (kind === 'start') {
    state.turn = 'you'; state.phase = 'aim'; state.aimX = ghostHouse().x;
    state.power = 0.55; state.msg = 'Aim at the ghost ring, not the button.';
  } else if (kind === 'play') {
    state.turn = 'you'; state.phase = 'slide'; state.sweepHeat = 1;
    const s = { team: 'you', x: -0.5, z: 11.5, vx: 0.1, vz: 2.4, spin: 0.5, moving: true, rot: 1.1 };
    state.stones.push(s);
    for (let i = 0; i <= 26; i++) {
      const f = i / 26;
      state.trail.push({ x: -0.5 + Math.sin(f * 2.2) * 0.35, z: 3 + f * 8.5, heat: 1 });
    }
    state.msg = 'SWEEP! Brush trail bends the stone to the ghost ring.';
  } else if (kind === 'anchor') {
    state.turn = 'you'; state.phase = 'aim'; state.thrown = { you: 3, rival: 4 };
    anchorHouse('you'); state.aimX = house.x;
    state.msg = '⚓ ANCHORED — the house is chained. Hammer stone!';
  } else if (kind === 'end') {
    put('you', 0.25, -0.3, 2.8); put('rival', -2.2, 1.1, 0.4);
    state.phase = 'endscore'; state.score = { you: 5, rival: 2 };
    state.msg = 'End 2: YOU score 2 — closest to the button!';
  }
}
if (SHOT) seedShot(SHOT);
else { state.turn = 'you'; state.phase = 'aim'; }

// ---------- main loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!SHOT) {
    state.t += dt;
    state.sweepHeat = Math.max(0, state.sweepHeat - dt * 1.6);
    state.shake *= Math.pow(0.001, dt);
    if (state.phase === 'charge') state.power = Math.min(1, state.power + dt * 0.85);
    if (state.phase === 'aiwait') {
      state.aiTimer -= dt; if (state.aiTimer <= 0) aiThrow();
    }
    if (state.phase === 'endscore') {
      state.endTimer -= dt; if (state.endTimer <= 0) nextEnd();
    }
    stepPhysics(dt);
    for (const pt of state.particles) {
      pt.x += pt.vx * dt; pt.z += pt.vz * dt; pt.life -= dt;
    }
    state.particles = state.particles.filter(p => p.life > 0);
  }
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
