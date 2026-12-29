// DRIFTING BUTTON — a 3D curling game where the house will not sit still.
//
// The one idea: in ordinary curling the button is fixed, so you aim at a
// place. Here the whole house rides a slow tide across the sheet while you
// play. A translucent GHOST RING marks where the button will be when a
// well-weighted stone arrives, so every shot is a prediction, not a point.
// The hammer team owns one ANCHOR: before its last stone it may chain the
// house to the ice and freeze the drift for the rest of the end — spend it
// early to protect a good house, or hold it and gamble on the tide.
//
// Rendering is a true oblique 3D projection drawn on canvas: the sheet is a
// raised slab with side walls, stones are shaded cylinders with handles and
// cast shadows, the house rings are painted on the ice and slide with the
// tide, and sweepers skate beside a moving stone leaving a brush trail.

const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot') || '';

const SHEET_HALF = 2.55;          // half width of the sheet, metres
const HOUSE_R = 1.83;             // outer ring radius
const STONE_R = 0.30;             // visual stone radius (slightly heroic)
const HACK_Z = 2.0;               // where stones are delivered from
const HOUSE_Z = 33.5;             // mean button position down the sheet
const ENDS = 4, STONES_EACH = 4;

let state;
function freshMatch() {
  return {
    t: 0, end: 1, score: { you: 0, rival: 0 }, hammer: 'you',
    stones: [], thrown: { you: 0, rival: 0 }, turn: 'rival',
    phase: 'aim',               // aim | charge | slide | aiwait | endscore | over
    aimX: 0, power: 0, charging: false, spin: 0,
    anchored: false, anchorUsed: { you: false, rival: false },
    msg: 'Aim at the ghost ring, not the button.',
    sweepHeat: 0, lastMouse: null, aiTimer: 0, endTimer: 0,
    trail: [], particles: [], shake: 0, winner: '',
  };
}
state = freshMatch();

// ---------- the drifting house ----------
function houseAt(time) {
  if (state.anchored) return state.anchorPos;
  const tide = state.end * 1.7;
  return {
    x: Math.sin(time * 0.32 + tide) * 0.95,
    z: HOUSE_Z + Math.cos(time * 0.23 + tide * 0.6) * 1.15,
  };
}
function houseVel(time) {
  const a = houseAt(time), b = houseAt(time + 0.1);
  return { x: (b.x - a.x) * 10, z: (b.z - a.z) * 10 };
}
// Where the button will be when a stone thrown now arrives (~4.6 s).
function ghostHouse() { return houseAt(state.t + 4.6); }

// ---------- projection: world (x across, z down-sheet) -> screen ----------
function proj(x, z, lift = 0) {
  const taper = 82 - z * 0.92;                 // far ice is narrower
  return {
    x: W / 2 + x * taper,
    y: 742 - z * 15.4 - lift,
    s: taper / 82,                              // size scale at this depth
  };
}
function ringPath(cx, cz, r) {
  const c = proj(cx, cz);
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, r * (82 - cz * 0.92), r * 15.4, 0, 0, Math.PI * 2);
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
function currentThrower() { return state.turn; }
function isHammerStone(team) {
  return state.hammer === team && stonesLeft(team) === 1;
}
function nextTurn() {
  const other = state.turn === 'you' ? 'rival' : 'you';
  if (stonesLeft(other) > 0) state.turn = other;
  else if (stonesLeft(state.turn) === 0) return scoreEnd();
  state.phase = state.turn === 'you' ? 'aim' : 'aiwait';
  state.aiTimer = 1.1;
  state.power = 0; state.spin = 0;
  state.msg = state.turn === 'you'
    ? (isHammerStone('you') && !state.anchorUsed.you
        ? 'HAMMER STONE — press H to anchor the house, then throw.'
        : 'Your stone. Lead the ghost ring.')
    : 'Rival is reading the tide…';
}
function throwStone(team, aimX, power, spin) {
  const speed = 4.6 + power * 4.4;                    // m/s down the sheet
  const dx = aimX - 0, dz = HOUSE_Z - HACK_Z;
  const len = Math.hypot(dx, dz);
  state.stones.push({
    team, x: 0, z: HACK_Z,
    vx: (dx / len) * speed, vz: (dz / len) * speed,
    spin, moving: true, rot: Math.random() * 6.28,
  });
  state.thrown[team]++;
  state.phase = 'slide';
  state.trail = [];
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
    points = inHouse.filter(s => s.team === scorer &&
      (!bestOther || s.d < bestOther.d)).length;
    state.score[scorer] += points;
    // Hammer passes to the team that did not score (blank end keeps it).
    state.hammer = scorer === 'you' ? 'rival' : 'you';
  }
  state.phase = 'endscore'; state.endTimer = 3.2;
  state.msg = scorer
    ? `End ${state.end}: ${scorer === 'you' ? 'YOU' : 'RIVAL'} score ${points}.`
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
  state.end++;
  state.stones = []; state.thrown = { you: 0, rival: 0 };
  state.anchored = false; state.anchorPos = null;
  state.anchorUsed = { you: false, rival: false };
  state.turn = state.hammer === 'you' ? 'rival' : 'you';  // hammer throws last
  state.phase = state.turn === 'you' ? 'aim' : 'aiwait';
  state.aiTimer = 1.1;
  state.msg = `End ${state.end}. The tide has turned — watch the ghost ring.`;
}

// ---------- AI rival: aims at the ghost, imperfectly ----------
function aiThrow() {
  const ghost = ghostHouse();
  const skill = 0.34;
  const err = () => (Math.random() + Math.random() - 1) * skill;
  // Sometimes take out the player's best stone instead of drawing.
  const house = houseAt(state.t);
  const yours = state.stones.filter(s => s.team === 'you')
    .sort((a, b) => Math.hypot(a.x - house.x, a.z - house.z) -
                    Math.hypot(b.x - house.x, b.z - house.z))[0];
  let aimX = ghost.x + err(), power = 0.52 + err() * 0.35;
  if (yours && Math.hypot(yours.x - house.x, yours.z - house.z) < 1.1 && Math.random() < 0.55) {
    aimX = yours.x + err() * 0.5; power = 0.78 + Math.random() * 0.12;
    state.msg = 'Rival calls the takeout!';
  }
  if (isHammerStone('rival') && !state.anchorUsed.rival && Math.random() < 0.6) {
    anchorHouse('rival');
  }
  throwStone('rival', aimX, Math.max(0.15, Math.min(1, power)), err() * 1.4);
}
function anchorHouse(team) {
  state.anchorPos = houseAt(state.t);
  state.anchored = true;
  state.anchorUsed[team] = true;
  state.shake = 6;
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
    // Sweeping (player stones only) melts a film: less friction, less curl.
    const swept = s.team === 'you' && state.sweepHeat > 0.25;
    const friction = swept ? 0.34 : 0.52;
    const curl = s.spin * (swept ? 0.10 : 0.30) * Math.min(1, speed / 3);
    s.vx += curl * dt;
    const dec = Math.max(0, speed - friction * dt) / speed;
    s.vx *= dec; s.vz *= dec;
    s.x += s.vx * dt; s.z += s.vz * dt;
    s.rot += s.spin * dt * 2;
    if (Math.abs(s.x) > SHEET_HALF + 0.4 || s.z > 40 || s.z < 0) {
      s.moving = false; s.dead = true;
    }
    if (s.team === 'you' || state.phase === 'slide') {
      state.trail.push({ x: s.x, z: s.z, heat: swept ? 1 : 0.35 });
      if (state.trail.length > 240) state.trail.shift();
    }
  }
  // Stone-on-stone: equal masses, elastic, with a click and a spark of ice.
  for (let i = 0; i < state.stones.length; i++) {
    for (let j = i + 1; j < state.stones.length; j++) {
      const a = state.stones[i], b = state.stones[j];
      if (a.dead || b.dead) continue;
      const dx = b.x - a.x, dz = b.z - a.z;
      const d = Math.hypot(dx, dz), min = STONE_R * 2;
      if (d > 0 && d < min) {
        const nx = dx / d, nz = dz / d, push = (min - d) / 2;
        a.x -= nx * push; a.z -= nz * push;
        b.x += nx * push; b.z += nz * push;
        const rel = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
        if (rel < 0) {
          a.vx += rel * nx; a.vz += rel * nz;
          b.vx -= rel * nx; b.vz -= rel * nz;
          a.moving = b.moving = true;
          state.shake = Math.min(5, -rel * 2);
          blip(900 + Math.random() * 300, 0.08, 0.07);
          for (let k = 0; k < 10; k++) state.particles.push({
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

// ---------- drawing ----------
function drawArena() {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#0a2e4a'); grad.addColorStop(0.55, '#0d3d5c');
  grad.addColorStop(1, '#062033');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  // Crowd banks: rows of dim dots in team colours.
  for (let row = 0; row < 5; row++) {
    for (let i = 0; i < 90; i++) {
      const x = (i * 53 + row * 29) % W, y = 18 + row * 17;
      ctx.fillStyle = ['#274b63', '#7a3b3b', '#77683a', '#2c5f7a'][(i + row) % 4];
      ctx.beginPath(); ctx.arc(x, y, 5, 0, 6.29); ctx.fill();
    }
  }
  ctx.fillStyle = 'rgba(255,255,255,.85)';
  ctx.font = 'bold 19px Verdana'; ctx.textAlign = 'center';
  ctx.fillText('❄ TIDE RINK ❄', W / 2, 112);
  // The raised ice slab: top face, then side walls for real depth.
  const tl = proj(-SHEET_HALF - 0.7, 39), tr = proj(SHEET_HALF + 0.7, 39);
  const bl = proj(-SHEET_HALF - 0.7, -1.5), br = proj(SHEET_HALF + 0.7, -1.5);
  ctx.fillStyle = '#5d87a3';
  ctx.beginPath();
  ctx.moveTo(bl.x, bl.y); ctx.lineTo(br.x, br.y);
  ctx.lineTo(br.x, br.y + 26); ctx.lineTo(bl.x, bl.y + 26); ctx.closePath(); ctx.fill();
  const ice = ctx.createLinearGradient(0, tl.y, 0, bl.y);
  ice.addColorStop(0, '#cfeaf7'); ice.addColorStop(0.6, '#eaf7fd'); ice.addColorStop(1, '#ffffff');
  ctx.fillStyle = ice;
  ctx.beginPath();
  ctx.moveTo(tl.x, tl.y); ctx.lineTo(tr.x, tr.y);
  ctx.lineTo(br.x, br.y); ctx.lineTo(bl.x, bl.y); ctx.closePath(); ctx.fill();
  // Pebble sparkle + sheet lines.
  ctx.fillStyle = 'rgba(120,180,215,.35)';
  for (let i = 0; i < 260; i++) {
    const x = ((i * 197) % 500) / 100 - 2.5, z = ((i * 89) % 3900) / 100;
    const p = proj(x, z); ctx.fillRect(p.x, p.y, 2.4, 1.4);
  }
  ctx.strokeStyle = 'rgba(40,110,160,.55)'; ctx.lineWidth = 2;
  for (const z of [6, 12, 24, 30.2, 36.8]) {
    const a = proj(-SHEET_HALF, z), b = proj(SHEET_HALF, z);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  const c1 = proj(0, -1), c2 = proj(0, 39);
  ctx.strokeStyle = 'rgba(40,110,160,.35)';
  ctx.beginPath(); ctx.moveTo(c1.x, c1.y); ctx.lineTo(c2.x, c2.y); ctx.stroke();
  // Hack blocks at the delivery end.
  for (const hx of [-0.35, 0.35]) {
    const p = proj(hx, HACK_Z - 0.5);
    ctx.fillStyle = '#20303c';
    ctx.fillRect(p.x - 16, p.y - 8, 32, 12);
    ctx.fillStyle = '#3d5a6e'; ctx.fillRect(p.x - 16, p.y - 13, 32, 6);
  }
}
function drawHouse() {
  const house = houseAt(state.t), ghost = ghostHouse();
  // Ghost ring: where the button will be on arrival — the game's core read.
  if (!state.anchored) {
    ctx.save();
    ctx.setLineDash([9, 7]); ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(255,210,63,.95)';
    ringPath(ghost.x, ghost.z, HOUSE_R); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,210,63,.55)';
    ringPath(ghost.x, ghost.z, 0.61); ctx.stroke();
    ctx.setLineDash([]);
    const gp = proj(ghost.x, ghost.z);
    ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 15px Verdana'; ctx.textAlign = 'center';
    ctx.fillText('GHOST RING · button on arrival', gp.x, gp.y - 52);
    // Drift arrow from button toward ghost.
    const hp = proj(house.x, house.z);
    ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(hp.x, hp.y - 18); ctx.lineTo(gp.x, gp.y - 18); ctx.stroke();
    const ang = Math.atan2(gp.y - hp.y, gp.x - hp.x);
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.moveTo(gp.x, gp.y - 18);
    ctx.lineTo(gp.x - 14 * Math.cos(ang - 0.45), gp.y - 18 - 14 * Math.sin(ang - 0.45));
    ctx.lineTo(gp.x - 14 * Math.cos(ang + 0.45), gp.y - 18 - 14 * Math.sin(ang + 0.45));
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // Painted rings, sliding with the tide.
  const rings = [
    [HOUSE_R, '#2b6cb0'], [1.22, '#ffffff'], [0.61, '#d64545'], [0.20, '#ffffff'],
  ];
  for (const [r, col] of rings) {
    ctx.fillStyle = col; ringPath(house.x, house.z, r); ctx.fill();
    ctx.strokeStyle = 'rgba(20,60,90,.5)'; ctx.lineWidth = 1.5; ctx.stroke();
  }
  const bp = proj(house.x, house.z);
  if (state.anchored) {
    // Anchor chains from the button to both boards.
    ctx.strokeStyle = '#33424f'; ctx.lineWidth = 5; ctx.setLineDash([7, 5]);
    for (const side of [-SHEET_HALF - 0.6, SHEET_HALF + 0.6]) {
      const a = proj(side, house.z);
      ctx.beginPath(); ctx.moveTo(bp.x, bp.y); ctx.lineTo(a.x, a.y); ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.font = '34px Verdana'; ctx.fillText('⚓', bp.x, bp.y - 34);
  }
}
function drawTrailAndSweepers() {
  // Brush trail: the swept path stays polished on the ice behind the stone.
  for (let i = 1; i < state.trail.length; i++) {
    const a = proj(state.trail[i - 1].x, state.trail[i - 1].z);
    const b = proj(state.trail[i].x, state.trail[i].z);
    ctx.strokeStyle = `rgba(90,190,240,${0.16 + state.trail[i].heat * 0.4})`;
    ctx.lineWidth = 13 * b.s + 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  const moving = state.stones.find(s => s.moving);
  if (!moving) return;
  // Two sweepers skating beside the stone, brooms working the brush trail.
  for (const side of [-1, 1]) {
    const p = proj(moving.x + side * 0.62, moving.z + 0.55);
    const bob = Math.sin(state.t * 14 + side) * 3;
    ctx.strokeStyle = '#173a52'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); // legs
    ctx.moveTo(p.x, p.y - 26 * p.s);
    ctx.lineTo(p.x - 9 * p.s, p.y); ctx.moveTo(p.x, p.y - 26 * p.s);
    ctx.lineTo(p.x + 10 * p.s, p.y + bob * 0.3); ctx.stroke();
    ctx.fillStyle = moving.team === 'you' ? '#d64545' : '#e8b400';
    ctx.beginPath(); // torso
    ctx.ellipse(p.x, p.y - 38 * p.s, 10 * p.s, 15 * p.s, side * 0.25, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#f2c49b';
    ctx.beginPath(); ctx.arc(p.x, p.y - 58 * p.s, 8 * p.s, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#173a52';
    ctx.beginPath(); ctx.arc(p.x, p.y - 62 * p.s, 8 * p.s, Math.PI, 6.29); ctx.fill();
    const bp = proj(moving.x + side * 0.22, moving.z + 0.95);
    ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(p.x, p.y - 40 * p.s); ctx.lineTo(bp.x, bp.y); ctx.stroke();
    ctx.fillStyle = '#ffd23f';
    ctx.fillRect(bp.x - 13 * p.s, bp.y - 3, 26 * p.s, 7 * p.s + 2);
  }
}
function drawStone(s) {
  const p = proj(s.x, s.z);
  const rx = STONE_R * (82 - s.z * 0.92), ry = STONE_R * 15.4;
  const hgt = 17 * p.s + 4;
  ctx.fillStyle = 'rgba(20,50,80,.30)';           // cast shadow
  ctx.beginPath(); ctx.ellipse(p.x + 7, p.y + 5, rx, ry, 0, 0, 6.29); ctx.fill();
  const body = ctx.createLinearGradient(p.x - rx, 0, p.x + rx, 0);
  body.addColorStop(0, '#5b6b78'); body.addColorStop(0.45, '#aebfcc');
  body.addColorStop(1, '#46545f');
  ctx.fillStyle = body;                            // cylinder wall
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI);
  ctx.lineTo(p.x - rx, p.y - hgt);
  ctx.ellipse(p.x, p.y - hgt, rx, ry, 0, Math.PI, 0, true);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#d7e3ec';                       // polished top
  ctx.beginPath(); ctx.ellipse(p.x, p.y - hgt, rx, ry, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(30,60,90,.45)'; ctx.stroke();
  const col = s.team === 'you' ? '#d64545' : '#e8b400';
  ctx.fillStyle = col;                             // team band + handle
  ctx.beginPath(); ctx.ellipse(p.x, p.y - hgt, rx * 0.62, ry * 0.62, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = col; ctx.lineWidth = 5 * p.s + 2; ctx.lineCap = 'round';
  const hx = Math.cos(s.rot) * rx * 0.4, hy = Math.sin(s.rot) * ry * 0.4;
  ctx.beginPath();
  ctx.moveTo(p.x - hx, p.y - hgt - hy);
  ctx.quadraticCurveTo(p.x, p.y - hgt - 15 * p.s - 5, p.x + hx, p.y - hgt + hy);
  ctx.stroke();
}
function drawAim() {
  if (state.phase !== 'aim' && state.phase !== 'charge') return;
  const ghost = ghostHouse();
  // Predicted path with curl, ending at the ghost ring.
  ctx.save(); ctx.setLineDash([6, 8]); ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(215,69,69,.85)';
  ctx.beginPath();
  for (let i = 0; i <= 40; i++) {
    const f = i / 40;
    const z = HACK_Z + (ghost.z - HACK_Z) * f;
    const x = state.aimX * f + state.spin * 1.5 * f * f;
    const p = proj(x, z);
    i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y);
  }
  ctx.stroke(); ctx.restore();
  const hp = proj(0, HACK_Z);
  drawStone({ team: 'you', x: 0, z: HACK_Z, rot: 0.6 });
  ctx.fillStyle = '#173a52'; ctx.font = 'bold 15px Verdana'; ctx.textAlign = 'center';
  ctx.fillText(state.spin < -0.2 ? '◀ CURL' : state.spin > 0.2 ? 'CURL ▶' : 'STRAIGHT',
    hp.x, hp.y + 34);
}
function drawParticles() {
  ctx.fillStyle = 'rgba(255,255,255,.9)';
  for (const p of state.particles) {
    const s = proj(p.x, p.z);
    ctx.fillRect(s.x, s.y - 6, 3, 3);
  }
}
function draw() {
  ctx.save();
  if (state.shake > 0.2) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  }
  drawArena();
  drawHouse();
  drawTrailAndSweepers();
  const sorted = [...state.stones].sort((a, b) => b.z - a.z);
  for (const s of sorted) drawStone(s);
  drawAim();
  drawParticles();
  if (state.phase === 'over' || state.phase === 'endscore') {
    ctx.fillStyle = 'rgba(4,24,40,.72)';
    ctx.fillRect(W / 2 - 330, 300, 660, 150);
    ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3;
    ctx.strokeRect(W / 2 - 330, 300, 660, 150);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
    ctx.font = 'bold 40px Verdana';
    ctx.fillText(state.phase === 'over' ? state.winner : `END ${state.end} SCORED`,
      W / 2, 362);
    ctx.font = '24px Verdana'; ctx.fillStyle = '#bfeaff';
    ctx.fillText(`YOU ${state.score.you}  ·  RIVAL ${state.score.rival}` +
      (state.phase === 'over' ? '  ·  press R' : ''), W / 2, 408);
  }
  ctx.restore();
  drawHudCanvas();
  updateHud();
}
// The scoreboard is painted on the canvas itself, so it is part of the
// game frame wherever the game is rendered: end, hammer and score on screen.
function drawHudCanvas() {
  const panel = (x, y, w, h) => {
    ctx.fillStyle = 'rgba(4,24,40,.82)';
    ctx.strokeStyle = 'rgba(140,220,255,.6)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill(); ctx.stroke();
  };
  panel(16, 16, 372, 118);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#bfeaff'; ctx.font = 'bold 30px Verdana';
  ctx.fillText('DRIFTING BUTTON', 32, 54);
  ctx.fillStyle = '#ffe9a8'; ctx.font = '13px Verdana';
  ctx.fillText('The house is moving. Aim where it will be.', 32, 76);
  ctx.font = 'bold 20px Verdana';
  ctx.fillStyle = '#ff5d5d'; ctx.fillText(`YOU ${state.score.you}`, 32, 106);
  ctx.fillStyle = '#fff'; ctx.fillText('·', 128, 106);
  ctx.fillStyle = '#ffd23f'; ctx.fillText(`RIVAL ${state.score.rival}`, 148, 106);
  ctx.fillStyle = '#d9f4ff'; ctx.font = '14px Verdana';
  ctx.fillText(`End ${state.end}/${ENDS} · Hammer: ${state.hammer.toUpperCase()} · ` +
    `Stones ${stonesLeft('you')}–${stonesLeft('rival')}`, 32, 126);
  panel(W - 356, 16, 340, 92);
  ctx.textAlign = 'right';
  const v = houseVel(state.t);
  ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 22px Verdana';
  ctx.fillText(state.anchored ? '⚓ HOUSE ANCHORED'
    : `HOUSE DRIFT ${v.x < -0.05 ? '◀◀' : v.x > 0.05 ? '▶▶' : '·'} ${Math.abs(v.x).toFixed(2)} m/s`,
    W - 32, 52);
  ctx.fillStyle = '#d9f4ff'; ctx.font = '14px Verdana';
  ctx.fillText('Ghost ring = button on arrival', W - 32, 76);
  ctx.fillText(state.anchored ? 'Anchor hammer: spent'
    : `Anchor hammer: ${state.anchorUsed.you ? 'spent' : 'ready (H)'}`, W - 32, 96);
  // Message bar + power meter.
  ctx.font = 'bold 19px Verdana';
  const mw = ctx.measureText(state.msg).width + 44;
  panel(W / 2 - mw / 2, H - 64, mw, 44);
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
  ctx.fillText(state.msg, W / 2, H - 35);
  panel(W - 62, H - 390, 42, 300);
  const ph = state.power * 284;
  const pg = ctx.createLinearGradient(0, H - 98, 0, H - 382);
  pg.addColorStop(0, '#35d07f'); pg.addColorStop(0.6, '#ffd23f'); pg.addColorStop(1, '#ff5d5d');
  ctx.fillStyle = pg;
  ctx.fillRect(W - 54, H - 98 - ph, 26, ph);
  ctx.fillStyle = '#fff'; ctx.font = '11px Verdana';
  ctx.fillText('POWER', W - 41, H - 398);
}
function updateHud() {
  document.getElementById('line').innerHTML =
    `<span class="you">YOU ${state.score.you}</span> &nbsp;·&nbsp; ` +
    `<span class="rival">RIVAL ${state.score.rival}</span>`;
  document.getElementById('meta').textContent =
    `End ${state.end}/${ENDS} · Hammer: ${state.hammer.toUpperCase()} · ` +
    `Stones left ${stonesLeft('you')}–${stonesLeft('rival')} · ` +
    `Throwing: ${state.turn.toUpperCase()}`;
  const v = houseVel(state.t);
  const arrow = state.anchored ? '⚓ ANCHORED'
    : `HOUSE DRIFT ${v.x < -0.05 ? '◀◀' : v.x > 0.05 ? '▶▶' : '·'} ` +
      `${Math.abs(v.x).toFixed(2)} m/s`;
  document.getElementById('drift').textContent = arrow;
  document.getElementById('anchor').textContent = state.anchored
    ? 'Anchor hammer: SPENT — house chained'
    : `Anchor hammer: ${state.anchorUsed.you ? 'spent' : 'ready (H on hammer stone)'}`;
  document.getElementById('msg').textContent = state.msg;
  document.getElementById('power').style.height =
    `${Math.round(state.power * 100)}%`;
}

// ---------- input ----------
function mouseWorldX(e) {
  const r = canvas.getBoundingClientRect();
  const sx = (e.clientX - r.left) * (W / r.width);
  return (sx - W / 2) / (82 - HOUSE_Z * 0.92);
}
canvas.addEventListener('mousemove', e => {
  state.aimX = Math.max(-2.4, Math.min(2.4, mouseWorldX(e)));
  if (state.lastMouse) {
    const dx = e.clientX - state.lastMouse.x, dy = e.clientY - state.lastMouse.y;
    state.sweepHeat = Math.min(1, state.sweepHeat + Math.hypot(dx, dy) / 260);
  }
  state.lastMouse = { x: e.clientX, y: e.clientY };
});
canvas.addEventListener('mousedown', () => {
  if (state.phase === 'aim' && state.turn === 'you') {
    state.phase = 'charge'; state.charging = true; state.power = 0;
  }
});
window.addEventListener('mouseup', () => {
  if (state.phase === 'charge' && state.charging) {
    state.charging = false;
    throwStone('you', state.aimX, Math.max(0.12, state.power), state.spin);
  }
});
window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (k === 'a') state.spin = Math.max(-1, state.spin - 0.34);
  if (k === 'd') state.spin = Math.min(1, state.spin + 0.34);
  if (k === 'r') { state = freshMatch(); state.turn = 'rival'; state.phase = 'aiwait'; state.aiTimer = 0.8; }
  if (k === 'h' && state.turn === 'you' && isHammerStone('you') &&
      !state.anchorUsed.you && (state.phase === 'aim' || state.phase === 'charge')) {
    anchorHouse('you');
  }
  if (k === ' ') state.sweepHeat = 1;
});

// ---------- deterministic screenshot scenes ----------
function seedShot(kind) {
  state = freshMatch();
  state.t = 7.4; state.end = 2; state.score = { you: 3, rival: 2 };
  state.hammer = 'you'; state.turn = 'you'; state.phase = 'aim';
  state.thrown = { you: 2, rival: 3 };
  const house = houseAt(state.t);
  const place = (team, dx, dz) => state.stones.push({
    team, x: house.x + dx, z: house.z + dz, vx: 0, vz: 0,
    spin: 0, moving: false, rot: dx * 3,
  });
  place('you', 0.35, 0.25); place('rival', -0.85, -0.5);
  place('you', 1.25, -0.9); place('rival', 0.9, 0.95);
  place('rival', -1.7, 1.4);
  state.aimX = ghostHouse().x + 0.3; state.spin = 0.34; state.power = 0.62;
  if (kind === 'play') {
    state.phase = 'slide'; state.sweepHeat = 1;
    state.stones.push({ team: 'you', x: 0.45, z: 21, vx: 0.2, vz: 3.4,
      spin: 0.4, moving: true, rot: 1.2 });
    for (let i = 0; i < 90; i++) {
      const f = i / 90;
      state.trail.push({ x: 0.45 * f * f, z: 2 + 19 * f, heat: 0.4 + f * 0.6 });
    }
    state.msg = 'SWEEP! Brush trail bends the stone toward the ghost ring.';
  }
  if (kind === 'anchor') {
    state.thrown = { you: 3, rival: 4 };
    anchorHouse('you');
    state.msg = '⚓ ANCHOR HAMMER — the drifting house is chained for the last stone.';
  }
  if (kind === 'end') {
    state.end = 4; state.score = { you: 6, rival: 4 };
    state.phase = 'over'; state.winner = 'YOU WIN THE TIDE CUP';
    state.msg = 'YOU WIN THE TIDE CUP — press R to play again.';
  }
}
if (SHOT) seedShot(SHOT);

// ---------- main loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!SHOT) {
    state.t += dt;
    state.sweepHeat = Math.max(0, state.sweepHeat - dt * 1.6);
    state.shake = Math.max(0, state.shake - dt * 14);
    if (state.phase === 'charge') {
      state.power = Math.min(1, state.power + dt * 0.85);
    }
    if (state.phase === 'aiwait') {
      state.aiTimer -= dt;
      if (state.aiTimer <= 0) aiThrow();
    }
    if (state.phase === 'endscore') {
      state.endTimer -= dt;
      if (state.endTimer <= 0) nextEnd();
    }
    stepPhysics(dt);
    for (const p of state.particles) {
      p.x += p.vx * dt; p.z += p.vz * dt; p.life -= dt;
    }
    state.particles = state.particles.filter(p => p.life > 0);
  }
  draw();
  requestAnimationFrame(frame);
}
if (!SHOT) { state.phase = 'aiwait'; state.aiTimer = 1.0; }
requestAnimationFrame(frame);
