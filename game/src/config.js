// RIVER TO THE BUTTON — shared sheet geometry and tuning.
// One landscape sheet, ice fills the frame, a single 56px HUD strip on top.
export const W = 1280;
export const H = 720;
export const HUD_H = 56;
export const HACK = { x: 150, y: 388 };
export const HOUSE = { x: 950, y: 388, r: 215 }; // diameter 430px, right of centre
export const STONE_R = 42; // 84px stones: red vs yellow blobs readable at 320px
export const CANAL_W = 70; // melted river drawn 70px thick
export const CANAL_CAPTURE = 44; // a stone this close to the centreline is in the river
export const MELT_PER_STONE = 100; // melt meter budget for one throw
export const ENDS = 4;
export const STONES_PER_END = 4;
export const CAPTION = 'YOUR RIVER. RIVAL SAILS IT NEXT.';
export const TEAM = {
  you: { name: 'YOU', fill: '#e51f26', dark: '#8f0f16', jacket: '#c8161d' },
  rival: { name: 'RIVAL', fill: '#ffc400', dark: '#9a6b00', jacket: '#b8860b' },
};
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
