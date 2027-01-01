// RIVER TO THE BUTTON — game state, physics, input and turn flow.
// Open the page and you are already aiming: no menu. Mouse aims, hold and
// release throws, A/D sets curl, and sweeping (fast mouse wiggle or holding
// the mouse while your stone slides) melts the river. The river stays for
// the whole end — and the rival sails it next.
import { W, H, HACK, HOUSE, STONE_R, MELT_PER_STONE, ENDS, STONES_PER_END, clamp, dist } from './config.js';
import { makeRiver } from './river.js';
import { rivalThrow, riverLog } from './ai.js';
import { drawScene } from './render.js';

const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);

const g = {
  river: makeRiver(), stones: [], brushTrail: [], sweepers: [],
  end: 1, hammer: 'you', score: { you: 0, rival: 0 },
  turn: 'you', thrown: { you: 0, rival: 0 },
  aiming: true, aimAngle: -0.06, power: 0.45, charging: false,
  curl: 0, melt: MELT_PER_STONE, moving: null, caption: null,
  banner: null, counting: null, damStone: null, phase: 'aim',
  mouse: { x: 700, y: 388, speed: 0, down: false }, wait: 0,
};
window.__game = g; window.__riverLog = riverLog;

function newStone(team) {
  const s = { team, x: HACK.x, y: HACK.y, vx: 0, vy: 0, spin: 0,
              moving: false, out: false, curl: 0, meltLeft: MELT_PER_STONE };
  g.stones.push(s); return s;
}
function throwStone(s, angle, speed, curl) {
  s.vx = Math.cos(angle) * speed; s.vy = Math.sin(angle) * speed;
  s.curl = curl; s.moving = true; g.moving = s; g.phase = 'slide';
  g.brushTrail = [];
}
function nextTurn() {
  g.moving = null; g.sweepers = []; g.damStone = null;
  if (g.thrown.you >= STONES_PER_END && g.thrown.rival >= STONES_PER_END) return scoreEnd();
  // Non-hammer throws first, then alternate; hammer stone goes last.
  const first = g.hammer === 'you' ? 'rival' : 'you';
  const total = g.thrown.you + g.thrown.rival;
  g.turn = total % 2 === 0 ? first : (first === 'you' ? 'rival' : 'you');
  if (g.turn === 'you') { g.aiming = true; g.phase = 'aim'; g.melt = MELT_PER_STONE;
    g.caption = g.river.length > 260 ? 'YOUR RIVER. RIVAL SAILS IT NEXT.' : null; }
  else { g.aiming = false; g.phase = 'rivalWait'; g.wait = 0.9; }
}
function scoreEnd() {
  const inHouse = g.stones.filter(s => !s.out && dist(s, HOUSE) < HOUSE.r + STONE_R)
    .sort((a, b) => dist(a, HOUSE) - dist(b, HOUSE));
  let pts = 0, winner = null;
  if (inHouse.length) {
    winner = inHouse[0].team;
    for (const s of inHouse) { if (s.team === winner) pts++; else break; }
    g.score[winner] += pts;
    g.counting = inHouse.slice(0, pts);
  }
  g.banner = winner ? `END ${g.end}: ${winner === 'you' ? 'YOU' : 'RIVAL'} SCORE ${pts}` : `END ${g.end}: BLANK`;
  g.phase = 'endBanner'; g.wait = 3.2;
}
function startEnd() {
  g.stones = []; g.river.clear(); g.brushTrail = []; g.counting = null;
  g.thrown = { you: 0, rival: 0 }; g.banner = null; g.caption = null;
  if (g.end > ENDS) { // tiebreak: one hammer stone, nearest wins
    g.banner = g.score.you === g.score.rival ? 'TIED — HAMMER STONE DECIDES'
      : (g.score.you > g.score.rival ? 'YOU WIN THE RIVER!' : 'RIVAL WINS YOUR RIVER');
    g.phase = 'over'; return;
  }
  g.hammer = g.end % 2 === 1 ? 'you' : 'rival'; // hammer moves every end
  nextTurn();
}

// --- physics -------------------------------------------------------------
export function stepPhysics(dt) {
  let anyMoving = false;
  for (const s of g.stones) {
    if (!s.moving || s.out) continue;
    anyMoving = true;
    const speed = Math.hypot(s.vx, s.vy);
    const cur = g.river.currentOn(s, g.stones);
    if (cur && !cur.blocked) {           // surfing: current drags to house
      s.vx += cur.ax * dt; s.vy += cur.ay * dt;
      // Banks hold the stone in the channel: spring toward the centreline.
      s.vx += (cur.pr.x - s.x) * 16 * dt;
      s.vy += (cur.pr.y - s.y) * 16 * dt;
      // steer velocity toward the canal direction so it rides the bend
      const sp = Math.hypot(s.vx, s.vy);
      s.vx += (cur.pr.tx * sp - s.vx) * Math.min(1, 9 * dt);
      s.vy += (cur.pr.ty * sp - s.vy) * Math.min(1, 9 * dt);
      // The river carries, it does not launch: cap surf speed, and the
      // water shallows near the button so stones settle instead of flying out.
      const cap = dist(s, HOUSE) < 190 ? 150 : 350;
      const sp2 = Math.hypot(s.vx, s.vy);
      if (sp2 > cap) { s.vx *= cap / sp2; s.vy *= cap / sp2; }
      s.surfed = (s.surfed || 0) + speed * dt;
    } else if (cur && cur.blocked) {
      g.damStone = g.river.damAhead(s, g.stones);
    } else if (s.curl && speed > 40) {   // curl only on dry ice
      const px = -s.vy / speed, py = s.vx / speed;
      s.vx += px * s.curl * 26 * dt; s.vy += py * s.curl * 26 * dt;
    }
    const friction = cur && !cur.blocked ? 34 : 92; // river: friction -63%
    const ns = Math.max(0, speed - friction * dt);
    if (speed > 0) { s.vx *= ns / speed; s.vy *= ns / speed; }
    s.x += s.vx * dt; s.y += s.vy * dt; s.spin += dt * (s.curl || 0.4);
    if (s.x > W + 60 || s.y < 30 || s.y > H - 10 || s.x < 20) { s.out = true; s.moving = false; }
    if (ns < 9 && !(cur && !cur.blocked)) { s.moving = false; s.vx = s.vy = 0; }
    if (ns < 9 && cur && !cur.blocked && dist(s, HOUSE) > 60) {
      // current keeps a surfed stone creeping until it nears the button
      s.vx = cur.pr.tx * 46; s.vy = cur.pr.ty * 46;
    }
  }
  // stone-stone collisions (elastic, equal mass): takeouts work, dams move
  for (let i = 0; i < g.stones.length; i++) for (let j = i + 1; j < g.stones.length; j++) {
    const a = g.stones[i], b = g.stones[j];
    if (a.out || b.out) continue;
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d > 0 && d < STONE_R * 2) {
      const nx = dx / d, ny = dy / d, push = (STONE_R * 2 - d) / 2;
      a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
      const va = a.vx * nx + a.vy * ny, vb = b.vx * nx + b.vy * ny;
      a.vx += (vb - va) * nx; a.vy += (vb - va) * ny;
      b.vx += (va - vb) * nx; b.vy += (va - vb) * ny;
      if (Math.abs(vb - va) > 12) { a.moving = b.moving = true; anyMoving = true; }
    }
  }
  return anyMoving;
}

function sweepMelt(dt) {
  const s = g.moving;
  if (!s || s.team !== 'you' || g.melt <= 0) { g.sweepers = []; return; }
  const sweeping = g.mouse.down || g.mouse.speed > 900;
  if (!sweeping) { g.sweepers = []; return; }
  g.melt = Math.max(0, g.melt - dt * 26);
  const ahead = { x: s.x + s.vx * 0.12, y: s.y + s.vy * 0.12 };
  if (g.river.add(ahead.x, ahead.y)) g.brushTrail.push({ ...ahead });
  const t = performance.now() / 90;
  g.sweepers = [-1, 1].map(side => ({
    team: 'you', x: s.x + 66, y: s.y + side * 86, lean: side * 0.24,
    bx: -40 + Math.sin(t + side) * 26, by: side * -52,
  }));
}

// --- input: demo is playable the moment the page opens -------------------
canvas.addEventListener('mousemove', e => {
  const r = canvas.getBoundingClientRect();
  const x = (e.clientX - r.left) * W / r.width, y = (e.clientY - r.top) * H / r.height;
  g.mouse.speed = Math.hypot(x - g.mouse.x, y - g.mouse.y) * 60;
  g.mouse.x = x; g.mouse.y = y;
  if (g.aiming) g.aimAngle = clamp(Math.atan2(y - HACK.y, x - HACK.x), -0.42, 0.42);
});
canvas.addEventListener('mousedown', () => { g.mouse.down = true; if (g.aiming) g.charging = true; });
addEventListener('mouseup', () => {
  g.mouse.down = false;
  if (g.aiming && g.charging) {
    g.charging = false; g.aiming = false;
    const s = newStone('you'); g.thrown.you++;
    throwStone(s, g.aimAngle, 330 + g.power * 560, g.curl);
    g.caption = 'SWEEP! MELT YOUR RIVER';
  }
});
addEventListener('keydown', e => {
  if (e.key === 'a' || e.key === 'A') g.curl = -1;
  if (e.key === 'd' || e.key === 'D') g.curl = 1;
  if (e.key === 'r' || e.key === 'R') { g.end = 1; g.score = { you: 0, rival: 0 }; startEnd(); }
});

// --- staged scenes for the four screenshots (real renders of this code) --
function digRiver(points) { g.river.clear(); for (const [x, y] of points) g.river.add(x, y); }
function sCurve(x1, amp) {
  const pts = [];
  for (let x = 300; x <= x1; x += 26) {
    const t = (x - 300) / (950 - 300);
    pts.push([x, 388 + Math.sin(t * Math.PI * 1.7) * amp * (1 - t * 0.55)]);
  }
  return pts;
}
function place(team, x, y, extra = {}) {
  const s = newStone(team); Object.assign(s, { x, y }, extra); return s;
}
function stageShot(name) {
  g.end = 3; g.hammer = 'you'; g.score = { you: 4, rival: 3 };
  if (name === 'aim') {
    digRiver(sCurve(640, 120));
    place('you', HACK.x, HACK.y); place('rival', 700, 300); place('you', 880, 470);
    g.aiming = true; g.aimAngle = 0.1; g.power = 0.62;
    g.caption = 'YOUR RIVER. RIVAL SAILS IT NEXT.';
  } else if (name === 'surf') {
    digRiver(sCurve(950, 130));
    const s = place('you', 638, 421, { moving: true, vx: 300, vy: -60 });
    g.moving = s; g.aiming = false; g.melt = 58; g.phase = 'slide';
    g.brushTrail = g.river.points.filter((_, i) => i % 2 === 0).map(p => ({ x: p.x, y: p.y + 30 }));
    g.sweepers = [-1, 1].map(side => ({ team: 'you', x: s.x + 66, y: s.y + side * 86,
      lean: side * 0.24, bx: -52, by: side * -52 }));
    place('rival', 905, 330); place('you', 1010, 455);
    g.caption = 'SWEEP! MELT YOUR RIVER';
  } else if (name === 'steal') {
    digRiver(sCurve(950, 130));
    const y = place('rival', 352, 428, { moving: true, vx: 320, vy: -40 });
    g.moving = y; g.aiming = false; g.phase = 'slide';
    const dam = place('you', 690, 383); g.damStone = dam;
    g.brushTrail = g.river.points.filter((_, i) => i % 2 === 0).map(p => ({ x: p.x, y: p.y + 30 }));
    place('rival', 905, 330); place('you', 985, 420);
    g.caption = 'RIVAL STOLE YOUR RIVER';
  } else if (name === 'score') {
    digRiver(sCurve(950, 130));
    place('you', 928, 372); place('you', 990, 428); place('rival', 872, 452); place('rival', 1045, 330);
    g.counting = g.stones.slice(0, 2); g.aiming = false;
    g.banner = 'END 3: YOU SCORE 2';
    g.caption = 'YOUR RIVER. RIVAL SAILS IT NEXT.';
  }
}

// --- self-test (?test=1): proves rival sails the river and the dam blocks -
function runSelfTest() {
  const out = [];
  digRiver(sCurve(950, 130));
  const plan = rivalThrow({ river: g.river, stones: [] });
  out.push('rivalPlan=' + plan.kind + ' log=' + riverLog.join(' | '));
  const s = place('rival', HACK.x, HACK.y);
  throwStone(s, plan.angle, plan.speed, plan.curl);
  let maxSurf = 0;
  for (let i = 0; i < 60 * 25 && s.moving; i++) { stepPhysics(1 / 60); maxSurf = Math.max(maxSurf, s.surfed || 0); }
  out.push(`rivalEnd=(${Math.round(s.x)},${Math.round(s.y)}) distHouse=${Math.round(dist(s, HOUSE))} surfedPx=${Math.round(maxSurf)}`);
  // Dam test: park a red stone in the canal, send yellow in behind it.
  g.stones = []; digRiver(sCurve(950, 130));
  const damPt = g.river.points[Math.floor(g.river.points.length * 0.55)];
  place('you', damPt.x, damPt.y);
  const y = place('rival', HACK.x, HACK.y);
  const plan2 = rivalThrow({ river: g.river, stones: g.stones });
  throwStone(y, plan2.angle, plan2.speed, plan2.curl);
  let blockedSeen = false;
  for (let i = 0; i < 60 * 25 && y.moving; i++) {
    if (g.river.currentOn(y, g.stones)?.blocked) blockedSeen = true;
    stepPhysics(1 / 60);
  }
  out.push(`damBlockedCurrent=${blockedSeen} rivalStoppedAt=(${Math.round(y.x)},${Math.round(y.y)}) damAt=(${Math.round(damPt.x)},${Math.round(damPt.y)})`);
  document.body.textContent = 'SELFTEST ' + out.join(' ;; ');
}

// --- main loop -------------------------------------------------------------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000); last = now;
  if (!params.has('shot')) {
    if (g.charging) g.power = clamp(g.power + dt * 0.55, 0.1, 1);
    if (g.phase === 'slide') {
      sweepMelt(dt);
      if (!stepPhysics(dt)) { g.caption = null; nextTurn(); }
    } else if (g.phase === 'rivalWait') {
      g.wait -= dt;
      if (g.wait <= 0) {
        const plan = rivalThrow({ river: g.river, stones: g.stones });
        g.caption = plan.say;
        const s = newStone('rival'); g.thrown.rival++;
        throwStone(s, plan.angle, plan.speed, plan.curl);
      }
    } else if (g.phase === 'endBanner') {
      g.wait -= dt;
      if (g.wait <= 0) { g.end++; startEnd(); }
    }
    g.mouse.speed *= 0.8;
  }
  drawScene(ctx, g);
  requestAnimationFrame(frame);
}
if (params.has('test')) runSelfTest();
else if (params.has('shot')) stageShot(params.get('shot'));
else startEnd();
requestAnimationFrame(frame);
