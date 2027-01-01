// Rival brain. The rival reads the river you melted and uses it: when a
// canal runs toward the house, the rival aims straight at the canal mouth
// and sails your river to the button. When your counting stone sits in the
// house it calls the takeout; otherwise it draws. Every decision is logged
// to window.__riverLog so a play-test can prove the rival steals the river.
import { HACK, HOUSE, dist } from './config.js';

export const riverLog = [];
function log(entry) {
  riverLog.push(entry);
  if (typeof window !== 'undefined') window.__riverLog = riverLog;
  console.log('[rival]', entry);
}

// state: { river, stones, thrownByRival, stonesPerEnd }
export function rivalThrow(state) {
  const { river, stones } = state;
  const yourBest = stones.filter(s => s.team === 'you' && !s.out && !s.moving)
    .sort((a, b) => dist(a, HOUSE) - dist(b, HOUSE))[0];
  const riverRunsToHouse = river.length > 260 &&
    river.points.length > 8 &&
    dist(river.points[river.points.length - 1], HOUSE) < HOUSE.r + 190;

  // 1) Sail your river: aim at the mouth, throw soft, let the current work.
  if (riverRunsToHouse && river.mouth) {
    const mouth = river.mouth;
    const angle = Math.atan2(mouth.y - HACK.y, mouth.x - HACK.x);
    log(`SAIL_RIVER mouth=(${Math.round(mouth.x)},${Math.round(mouth.y)}) riverLen=${Math.round(river.length)}`);
    return { kind: 'sail', angle, speed: 385, curl: 0, target: { ...mouth },
             say: 'RIVAL STOLE YOUR RIVER' };
  }
  // 2) Take out your counting stone.
  if (yourBest && dist(yourBest, HOUSE) < HOUSE.r) {
    const angle = Math.atan2(yourBest.y - HACK.y, yourBest.x - HACK.x);
    log(`TAKEOUT target=(${Math.round(yourBest.x)},${Math.round(yourBest.y)})`);
    return { kind: 'takeout', angle, speed: 780, curl: 0, target: { x: yourBest.x, y: yourBest.y },
             say: 'RIVAL CALLS THE TAKEOUT' };
  }
  // 3) Plain draw to the button, slight curl around centre guards.
  const guard = stones.find(s => !s.out && !s.moving && s.x > 480 && s.x < 760 && Math.abs(s.y - HOUSE.y) < 70);
  const aimY = HOUSE.y + (guard ? (guard.y < HOUSE.y ? 95 : -95) : 0);
  const angle = Math.atan2(aimY - HACK.y, HOUSE.x - HACK.x);
  log(`DRAW aimY=${Math.round(aimY)}`);
  return { kind: 'draw', angle, speed: 585, curl: guard ? (guard.y < HOUSE.y ? -1 : 1) : 0,
           target: { x: HOUSE.x, y: aimY }, say: 'RIVAL DRAWS TO THE BUTTON' };
}
