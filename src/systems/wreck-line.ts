// 沈む船体の切れ端が海に呑まれる線（v0.13.16。systems/wreck-foam が描く）: 甲板は水へ向けて濡れて暗く沈み、切れ目の上を、うねりながら動く濃い泡の帯が覆う＝真っ直ぐ切った板に見えない。
// 泡は航跡と同じ帯の絵（tex-water-strip）。ゆらぎは時計と枠の番の決まった式（乱数なし）。§7: 確保しない。
import { STRIP_PAD, WRECK_LINE_ALPHA, WRECK_LINE_DEEP, WRECK_LINE_ROWS, WRECK_LINE_SWAY, WRECK_LINE_THICK, WRECK_LINE_WET, WRECK_WET_ALPHA, WRECK_WET_TINTS, WRECK_FOAM_TINT, stripU } from '../config/water-art-config';
import { mixRgb } from '../assets/sea-shape';
import { packTint, type QuadPen } from './quad-pen';
import { shipDay } from './ship-lights';

const [CH0, CH1] = stripU('churn');
const [BR0, BR1] = stripU('broken');
const [FL0, FL1] = stripU('flat', STRIP_PAD + 4);

/** 線の横の位置 q（−1〜1＝船体の幅）での、甲板の側（+）へのうねり −1〜1 */
function sway(q: number, t: number, seed: number): number {
  return 0.5 * Math.sin(q * 3.1 + t * 1.3 + seed) + 0.32 * Math.sin(q * 7.3 - t * 1.9 + seed * 2.3) + 0.18 * Math.sin(q * 13.7 + t * 2.7 + seed * 5.1);
}

/**
 * 呑まれる線 1 本: 線の中心 (x, y)・残っている船体へ向かう単位の向き (ux, uy)・線での船体の半幅 half m・船幅 beam m・濃さ・時計・枠の番
 */
export function drawWreckLine(pen: QuadPen, x: number, y: number, ux: number, uy: number, half: number, beamM: number, level: number, t: number, seed: number): void {
  const beam = Math.max(half * 2, beamM * 0.34); // 細った艦首と艦尾の近くでは、泡も細かく
  const n = WRECK_LINE_ROWS;
  const rx = -uy;
  const ry = ux;
  // 濡れて暗い甲板: 線の外から、甲板の上へ WET m で消える
  const wet = packTint(mixRgb(WRECK_WET_TINTS[0], WRECK_WET_TINTS[1], shipDay.t), WRECK_WET_ALPHA * level);
  const dry = packTint(WRECK_WET_TINTS[0], 0);
  const w = half * 0.97;
  pen.cut();
  for (let i = 0; i <= n; i++) {
    const q = -1 + (2 * i) / n;
    const s = sway(q, t, seed) * WRECK_LINE_SWAY * beam;
    const b = WRECK_LINE_WET * beam + s * 1.6;
    pen.row(x + rx * q * w, y + ry * q * w, FL0, 0.5, wet, x + rx * q * w + ux * b, y + ry * q * w + uy * b, FL1, 0.5, dry);
  }
  // 泡の帯: ほどけた広い泡 → 濃い泡。両端は船体の両脇を、沈んだ側へ回り込む
  for (let layer = 0; layer < 2; layer++) {
    const u0 = layer === 0 ? BR0 : CH0;
    const u1 = layer === 0 ? BR1 : CH1;
    const thick = WRECK_LINE_THICK[layer]! * beam;
    const reach = layer === 0 ? 1.42 : 1.07;
    pen.cut();
    for (let i = 0; i <= n; i++) {
      const q = (-1 + (2 * i) / n) * reach;
      const e = Math.max(0, Math.abs(q) - 0.86);
      const s = sway(q, t, seed) * WRECK_LINE_SWAY * beam - e * e * beam * WRECK_LINE_DEEP - (layer === 0 ? 0.1 * beam : 0);
      const th = thick * (0.8 + 0.3 * Math.sin(q * 5.3 + t * 1.1 + seed * 3.7)) * (1 - 0.5 * Math.min(1, e * 2));
      const fade = Math.min(1, (reach - Math.abs(q)) / 0.3);
      const tint = packTint(WRECK_FOAM_TINT, WRECK_LINE_ALPHA[layer]! * level * fade);
      const cx = x + rx * q * half + ux * s;
      const cy = y + ry * q * half + uy * s;
      const v = (q * half) / (beam * (layer === 0 ? 2.2 : 1.15)) + seed * 0.37 + layer * 0.41 + t * 0.03;
      pen.row(cx - ux * th * 0.5, cy - uy * th * 0.5, u0, v, tint, cx + ux * th * 0.5, cy + uy * th * 0.5, u1, v, tint);
    }
  }
}
