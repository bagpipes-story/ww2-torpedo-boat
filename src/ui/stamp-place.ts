// 命中の印の置き場（v0.13.20。純粋。tests/stamp-place）: 爆発のすぐ上。押す物・自艇・ほかの船に掛かるなら、もっと上・左右・下へ。1 つの印の間は場所（爆発からのずれ）を替えない＝海と一緒に流れる。確保しない。
import { STAMP } from '../config/hud-sea-config';
import { SEA_LABEL, seaCover, type SeaView } from '../core/sea-view';

export interface StampSpot { dx: number; dy: number }
const COVER = 900;
const OWN = 1600;

/** 爆発の画面の点 (x, y) からのずれを out へ。hw・hh は印の箱の半分・prev は前の拍の場所（続けて同じ所に出す） */
export function stampSpot(v: SeaView, W: number, x: number, y: number, hw: number, hh: number, out: StampSpot, prev: StampSpot | null): void {
  let best = Infinity;
  let bx = 0;
  let by = -STAMP.up;
  const side = hw + 74;
  for (let k = 0; k < 7; k++) {
    const dx = k < 3 ? 0 : k < 5 ? (k === 3 ? -side : side) : k === 5 ? -side * 0.7 : side * 0.7;
    const dy = k === 0 ? -STAMP.up : k === 1 ? -STAMP.up - 70 : k === 2 ? STAMP.up : k < 5 ? 0 : -STAMP.up;
    const py = clampY(y + dy, hh);
    const px = clampX(W, x + dx, hw, py + hh);
    let c = k * 24 + Math.hypot(px - x - dx, py - y - dy) * 1.2;
    if (prev !== null) c += Math.hypot(px - x - prev.dx, py - y - prev.dy) * 0.6;
    if (Math.abs(v.boatX - px) < hw + 34 && Math.abs(v.boatY - py) < hh + 34) c += OWN;
    // 当たった艦そのもの（爆発の点を箱の内に持つ）はよけない
    for (let i = 0; i < v.n; i++) if (v.kind[i] !== SEA_LABEL && (Math.abs(v.x[i]! - x) > v.hw[i]! + 26 || Math.abs(v.y[i]! - y) > v.hh[i]! + 26)) c += COVER * seaCover(v, i, px, py, hw, hh);
    if (c >= best) continue;
    best = c;
    bx = px - x;
    by = py - y;
  }
  out.dx = bx;
  out.dy = by;
}
/** bottom は印の下端: 機銃と魚雷の高さまで下がる時は、その左まで */
export const clampX = (W: number, x: number, hw: number, bottom: number): number => Math.min(W - (bottom > STAMP.gunTop ? STAMP.rightLow : STAMP.right) - hw, Math.max(STAMP.left + hw, x));
export const clampY = (y: number, hh: number): number => Math.min(STAMP.bottom - hh, Math.max(STAMP.top + hh * 0.5, y));
