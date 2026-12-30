// 命中の印の置き場（v0.13.20。純粋。tests/plate-place）: 爆発のすぐ上。押す物・自艇・ほかの船に掛かるなら、もっと上・左右・下へ。1 つの印の間は場所（爆発からのずれ）を替えない＝海と一緒に流れる。
// 爆発が画面の外（長い距離の雷撃・遠い旗艦）なら、海の上の印ではなく知らせ＝その方の空いた所に止めて出す（自艇のまわりは広めに空ける。カメラが向きを替えても自艇に掛かりにくい）。確保しない。
import { STAMP } from '../config/hud-sea-config';
import { SEA_LABEL, seaCover, type SeaView } from '../core/sea-view';

/** fixed なら dx・dy は画面の点そのもの（海と一緒に流れない） */
export interface StampSpot { dx: number; dy: number; fixed: boolean }
const COVER = 900;
const OWN = 1600;
/** 画面の縁からこれより外の爆発は知らせに px。知らせと自艇の間 px */
const OUT = 40;
const NOTICE_CLEAR = 150;
const GAME_H = 720;

/** 爆発の画面の点 (x, y) からのずれを out へ。hw・hh は印の箱の半分・prev は前の拍の場所（続けて同じ所に出す） */
export function stampSpot(v: SeaView, W: number, x: number, y: number, hw: number, hh: number, out: StampSpot, prev: StampSpot | null): void {
  if (x < -OUT || x > W + OUT || y < -OUT || y > GAME_H + OUT) return notice(v, W, x, y, hw, hh, out, prev);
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
    if (prev !== null && !prev.fixed) c += Math.hypot(px - x - prev.dx, py - y - prev.dy) * 0.6;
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
  out.fixed = false;
}
/** 画面の外の爆発の知らせ: 上・中・下の 3 段 × 爆発の側・真ん中の 2 列から、自艇と船から離れて爆発の側に近い所 */
function notice(v: SeaView, W: number, x: number, y: number, hw: number, hh: number, out: StampSpot, prev: StampSpot | null): void {
  out.fixed = true;
  if (prev !== null && prev.fixed && (Math.abs(v.boatX - prev.dx) > hw + 40 || Math.abs(v.boatY - prev.dy) > hh + 40)) {
    out.dy = clampY(prev.dy, hh);
    out.dx = clampX(W, prev.dx, hw, out.dy + hh);
    return; // 続きの拍は同じ所
  }
  let best = Infinity;
  let bx = 0;
  let by = 0;
  for (let k = 0; k < 6; k++) {
    const py = clampY(k < 2 ? 0 : k < 4 ? 360 : 500, hh);
    const px = clampX(W, k % 2 === 0 ? x : W / 2, hw, py + hh);
    let c = Math.abs(px - Math.min(W, Math.max(0, x))) * 0.5 + Math.abs(py - Math.min(GAME_H, Math.max(0, y))) * 0.5;
    c += 8 * Math.max(0, Math.min(hw + NOTICE_CLEAR - Math.abs(v.boatX - px), hh + NOTICE_CLEAR - Math.abs(v.boatY - py))); // 自艇の広い囲いに入った深さ
    for (let i = 0; i < v.n; i++) if (v.kind[i] !== SEA_LABEL) c += COVER * seaCover(v, i, px, py, hw, hh);
    if (c >= best) continue;
    best = c;
    bx = px;
    by = py;
  }
  out.dx = bx;
  out.dy = by;
}
/** bottom は印の下端: 機銃と魚雷の高さまで下がる時は、その左まで */
export const clampX = (W: number, x: number, hw: number, bottom: number): number => Math.min(W - (bottom > STAMP.gunTop ? STAMP.rightLow : STAMP.right) - hw, Math.max(STAMP.left + hw, x));
export const clampY = (y: number, hh: number): number => Math.min(STAMP.bottom - hh, Math.max(STAMP.top + hh * 0.5, y));
