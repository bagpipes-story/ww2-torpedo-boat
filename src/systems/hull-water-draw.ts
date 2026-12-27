// 船体 1 隻の水の描く順（下から）: 灯りの反対の側の長い影 → 船体の影 → 通った道の帯（開く波・泡・鶏の尾。systems/hull-water-trail）→ 飛沫の幕か艦首の波 → 船体と泡を分ける暗い溝 → 水線の泡（systems/hull-water-side）。
// どれも帯の絵 1 枚（tex-water-strip）。引いた画面では細部を省く（1 px に満たない物を積まない）。§7: 確保しない。
import { HULL_WATER_PARTS as ON } from '../config/hull-water-config';
import type { HullWater } from './hull-water';
import { drawCurl, drawGap, drawLitShadow, drawShadow, drawSheets, drawWaterline, type LitProbe } from './hull-water-side';
import { drawTrail } from './hull-water-trail';
import type { QuadPen } from './quad-pen';
import { hullsLit } from './ship-lights';

export function drawHullWater(pen: QuadPen, h: HullWater, now: number, probe: LitProbe | null): void {
  if (h.count === 0 && h.alpha <= 0) return;
  if (!pen.near(h.x, h.y, h.cap * h.art.spacingM + h.len)) return;
  const px = pen.scale; // 世界 1 m の画面の px
  const own = h.alpha > 0 && pen.near(h.x, h.y, h.len * 1.6);
  const fine = h.beam * px > 9;
  const self = !hullsLit(); // 船体の絵が影と水線の泡を描けない時（Canvas・切り下げ）だけ、こちらが描く
  if (ON.litShadow && own && probe) drawLitShadow(pen, h, probe);
  if ((ON.shadow || self) && own && fine) drawShadow(pen, h);
  if (ON.trail && (h.k > 0.02 || h.count > 0)) drawTrail(pen, h, now, px < 0.7 ? 3 : px < 1.1 ? 2 : 1);
  if (!own) return;
  if (h.beam * px > 5) {
    if (ON.bow && h.art.planes) drawSheets(pen, h, now);
    else if (ON.bow) drawCurl(pen, h, now);
    if (ON.gap) drawGap(pen, h);
  }
  if ((ON.waterline || self) && fine && !(h.art.planes && h.k > 0.45)) drawWaterline(pen, h); // 滑走する艇の両側は幕（水線の泡は低い速さだけ）
}
