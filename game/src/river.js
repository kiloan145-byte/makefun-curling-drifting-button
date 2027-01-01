// The river: sweeping melts a permanent canal into the ice for the whole end.
// A stone inside the canal loses most friction, stops curling, and the current
// drags it along the canal toward the house. The canal belongs to nobody:
// the rival may sail it on the very next throw. A stone parked in the canal
// is a dam — it blocks the current for everything behind it until taken out.
import { CANAL_CAPTURE, HOUSE, dist } from './config.js';

export function makeRiver() {
  return { points: [], // {x,y,s} centreline, s = arc length from the mouth
    mouth: null,      // first melted point: where a rival stone enters
    add(x, y) {
      const last = this.points[this.points.length - 1];
      if (last && Math.hypot(x - last.x, y - last.y) < 16) return false;
      const s = last ? last.s + Math.hypot(x - last.x, y - last.y) : 0;
      this.points.push({ x, y, s });
      if (!this.mouth) this.mouth = { x, y };
      return true;
    },
    clear() { this.points = []; this.mouth = null; },
    get length() { const p = this.points[this.points.length - 1]; return p ? p.s : 0; },
    // Nearest centreline point to a stone: {d, s, tx, ty} tangent points
    // toward the house end of the canal (increasing s).
    project(p) {
      let best = null;
      for (let i = 0; i < this.points.length; i++) {
        const q = this.points[i];
        const d = Math.hypot(p.x - q.x, p.y - q.y);
        if (!best || d < best.d) {
          const n = this.points[Math.min(i + 1, this.points.length - 1)];
          const b = this.points[Math.max(i - 1, 0)];
          let tx = n.x - b.x, ty = n.y - b.y;
          const m = Math.hypot(tx, ty) || 1; tx /= m; ty /= m;
          // Current always runs toward the house, whichever way it was dug.
          if ((HOUSE.x - q.x) * tx + (HOUSE.y - q.y) * ty < 0) { tx = -tx; ty = -ty; }
          best = { d, s: q.s, tx, ty, x: q.x, y: q.y };
        }
      }
      return best;
    },
    inCanal(p) {
      if (this.points.length < 3) return null;
      const pr = this.project(p);
      return pr && pr.d <= CANAL_CAPTURE ? pr : null;
    },
    // A stopped stone sitting in the canal ahead of `stone` dams the flow.
    damAhead(stone, stones) {
      const mine = this.inCanal(stone);
      if (!mine) return null;
      for (const other of stones) {
        if (other === stone || other.moving || other.out) continue;
        const pr = this.inCanal(other);
        if (!pr) continue;
        const ahead = (other.x - stone.x) * mine.tx + (other.y - stone.y) * mine.ty;
        if (ahead > 30 && ahead < 520) return other; // the dam stone
      }
      return null;
    },
    // Force the current applies to a moving stone this frame, or null.
    // Blocked entirely when a dam stone sits downstream.
    currentOn(stone, stones) {
      const pr = this.inCanal(stone);
      if (!pr) return null;
      if (this.damAhead(stone, stones)) return { blocked: true, pr };
      const pull = 260; // px/s^2 along the canal toward the house
      return { blocked: false, pr, ax: pr.tx * pull, ay: pr.ty * pull,
               nearHouse: dist(stone, HOUSE) < HOUSE.r + 60 };
    },
  };
}
