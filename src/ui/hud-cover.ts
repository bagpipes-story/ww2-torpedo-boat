// 海の上の字（壕・礁・砲台の名など）が HUD の下に入ったか（v0.13.20。純粋。tests/hud-cover）: 札・一時停止の丸・舵輪・技能の列・兵装の四角に、字の箱がどれだけ掛かるか。
// 掛かった字は、盤の透けた所から切れ端が見えて読めない＝その間は出さない（systems/view-labels）。
import { KEEP } from '../config/hud-sea-config';

/** 掛かる割合 0〜1（四角は互いに重ならないので足す）。x0〜y1 は論理 px、cardRight は左上の札の右端 */
export function hudCover(x0: number, y0: number, x1: number, y1: number, W: number, cardRight: number): number {
  const { card, pause, dial, tubes, gun, column } = KEEP;
  const area = Math.max(1, (x1 - x0) * (y1 - y0));
  let s = part(x0, y0, x1, y1, 0, 0, cardRight, card.y1);
  s += part(x0, y0, x1, y1, 0, pause.y - pause.r, pause.x + pause.r, dial.y - dial.r);
  s += part(x0, y0, x1, y1, dial.x - dial.r, dial.y - dial.r, dial.x + dial.r, dial.y + dial.r);
  s += part(x0, y0, x1, y1, W - column.dx, 0, W, tubes.y - tubes.r);
  s += part(x0, y0, x1, y1, W - tubes.dx - tubes.r, tubes.y - tubes.r, W, 720);
  s += part(x0, y0, x1, y1, W - gun.dx - gun.r, gun.y - gun.r, W - tubes.dx - tubes.r, gun.y + gun.r);
  return Math.min(1, s / area);
}
const part = (x0: number, y0: number, x1: number, y1: number, a0: number, b0: number, a1: number, b1: number): number => Math.max(0, Math.min(x1, a1) - Math.max(x0, a0)) * Math.max(0, Math.min(y1, b1) - Math.max(y0, b0));

/** 隠す・戻す境（行きと帰りで違う＝縁で点滅しない） */
export const HUD_COVER = { hide: 0.3, show: 0.18 } as const;
