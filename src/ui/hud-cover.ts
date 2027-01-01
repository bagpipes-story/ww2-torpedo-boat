// 海の上の字（壕・礁・砲台の名など）が HUD の下に入ったか（v0.13.20。純粋。tests/hud-cover）: 字の箱のうち、札・上の行の字・一時停止と 4 つの丸・舵輪・技能の丸・兵装の下になる割合。
// 掛かった字は、盤の透けた所から切れ端が見えて読めない（「…の壕 空き 3/3」）＝その間は出さない（systems/view-labels）。箱の中の点を並べて数える＝丸の角の外は掛かったとしない。
import { CONTROL_TOGGLES, CONTROL_TOGGLE_PAUSE_R, CONTROL_TOGGLE_PAUSE_X, CONTROL_TOGGLE_PAUSE_Y, CONTROL_TOGGLE_R, controlToggleRing } from '../config/control-toggle-config';
import { DIAL_STATE_R, DIAL_X, DIAL_Y, PAD_FAN, PAD_GUN, PAD_SKILL, PAD_TORPEDO } from '../config/hud-dial-config';
import { MAG_RING, TUBE } from '../config/hud-pad-config';
import { KEEP } from '../config/hud-sea-config';

/** 今の画面にある物（ui/battle-hud が Registry に置く。札の右端は 3 列目の有無で替わる） */
export interface HudRoom {
  cardRight: number;
  /** 技能の丸の y（下から） */
  readonly skills: readonly number[];
  readonly torpedo: boolean;
  readonly gun: boolean;
  readonly fan: boolean;
  /** ［任務］の行と、その下の知らせ: 左右の端と下の端（無ければ y が 0。省けば無し） */
  readonly rows?: readonly [HudRow, HudRow];
}
export interface HudRow { x0: number; x1: number; y: number }
export const REGISTRY_KEY_HUD_ROOM = 'hudRoom';
/** まだ HUD が無い時 */
export const HUD_ROOM_FULL: HudRoom = { cardRight: KEEP.card.x1, skills: [404, 304, 204, 104], torpedo: true, gun: true, fan: true };

const DOTS = controlToggleRing(CONTROL_TOGGLES.length);
/** 丸の縁の外の柔らかい影の分 */
const EDGE = 2;
const inside = (x: number, y: number, cx: number, cy: number, r: number): boolean => (x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r;

/** 点 (x, y) が HUD の物の下か */
export function underHud(x: number, y: number, W: number, h: HudRoom): boolean {
  if (h.rows) for (let i = 0; i < 2; i++) if (y < h.rows[i]!.y && x > h.rows[i]!.x0 && x < h.rows[i]!.x1) return true;
  if (x < W / 2) {
    if (x <= h.cardRight && y <= KEEP.card.y1) return true;
    if (inside(x, y, DIAL_X, DIAL_Y, DIAL_STATE_R + EDGE)) return true;
    if (inside(x, y, CONTROL_TOGGLE_PAUSE_X, CONTROL_TOGGLE_PAUSE_Y, CONTROL_TOGGLE_PAUSE_R + EDGE)) return true;
    for (let i = 0; i < DOTS.length; i++) if (inside(x, y, DOTS[i]!.x, DOTS[i]!.y, CONTROL_TOGGLE_R + EDGE)) return true;
    return false;
  }
  for (let i = 0; i < h.skills.length; i++) if (inside(x, y, W - PAD_SKILL.dx, h.skills[i]!, PAD_SKILL.r + EDGE)) return true;
  if (h.torpedo && inside(x, y, W - PAD_TORPEDO.dx, PAD_TORPEDO.y, TUBE.r + TUBE.w / 2)) return true;
  if (h.gun && inside(x, y, W - PAD_GUN.dx, PAD_GUN.y, MAG_RING.r + MAG_RING.w / 2 + EDGE)) return true;
  return h.fan && Math.abs(x - (W - PAD_FAN.dx)) <= PAD_FAN.w / 2 && Math.abs(y - PAD_FAN.y) <= PAD_FAN.h / 2;
}

/** 数える点の数（横・縦） */
const NX = 20;
const NY = 3;
/** 掛かる割合 0〜1。x0〜y1 は論理 px */
export function hudCover(x0: number, y0: number, x1: number, y1: number, W: number, h: HudRoom): number {
  let n = 0;
  for (let i = 0; i < NX; i++) {
    const x = x0 + ((i + 0.5) / NX) * (x1 - x0);
    for (let j = 0; j < NY; j++) if (underHud(x, y0 + ((j + 0.5) / NY) * (y1 - y0), W, h)) n++;
  }
  return n / (NX * NY);
}

/** 隠す・戻す境（行きと帰りで違う＝縁で点滅しない） */
export const HUD_COVER = { hide: 0.08, show: 0.03 } as const;

/** 横へ滑らせる刻み px・盤の縁から空ける px・今と反対の側へ替えるのをためらう分 */
const SLIDE = { step: 8, gap: 13, keep: 30 } as const;
/**
 * 名札を横へどれだけずらせば掛からないか（px。自分の幅まで。どこにも無ければ NaN）。was は今のずらし＝同じ側をひいきする。滑る時は余白まで 1 つも掛からない所まで（字が丸の縁に触れない）を 1 px まで詰める
 */
export function slideClear(x0: number, y0: number, x1: number, y1: number, W: number, h: HudRoom, was: number): number {
  const free = (d: number): boolean => { const c = (x0 + x1) / 2 + d; return c >= 0 && c <= W && hudCover(x0 + d - SLIDE.gap, y0, x1 + d + SLIDE.gap, y1, W, h) === 0; };
  if ((x0 + x1) / 2 >= 0 && (x0 + x1) / 2 <= W && hudCover(x0, y0, x1, y1, W, h) <= (was === 0 ? HUD_COVER.show : 0)) return 0; // 滑っている間は、すっかり離れるまで戻らない
  const w = x1 - x0;
  let best = NaN;
  let cost = Infinity;
  for (let s = -1; s <= 1; s += 2) {
    for (let d: number = SLIDE.step; d <= w; d += SLIDE.step) {
      if (!free(s * d)) continue;
      let lo = d - SLIDE.step;
      let hi = d;
      while (hi - lo > 1) {
        const m = (lo + hi) / 2;
        if (free(s * m)) hi = m;
        else lo = m;
      }
      const c = hi + (was !== 0 && Math.sign(was) !== s ? SLIDE.keep : 0);
      if (c < cost) {
        cost = c;
        best = s * hi;
      }
      break;
    }
  }
  return best;
}
