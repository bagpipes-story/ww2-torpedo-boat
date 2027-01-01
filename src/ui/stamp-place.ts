// 命中の印の置き場（v0.13.20。純粋。tests/plate-place）: 爆発のすぐ上。押す物・自艇・ほかの船に掛かるなら、もっと上・左右・下へ。1 つの印の間は場所（爆発からのずれ）を替えない＝海と一緒に流れる。
// 爆発が画面の外（撃って離れる時・遠い旗艦）か、縁のすぐ内でどこに置いても自艇に掛かるなら、海の上の印ではなく知らせ＝爆発の側の空いた所か、自艇のすぐ横に出す（反対側へ離すより、見ている所のそば）。自艇の横は自艇と一緒に動き、ほかは画面に止まる（自艇のまわりは広めに空ける）。
// どちらの方で起きたかは、印に付く金の矢印が言う（ui/stamp）。確保しない。
import { STAMP } from '../config/hud-sea-config';
import { SEA_LABEL, seaCover, type SeaView } from '../core/sea-view';

/** fixed なら dx・dy は画面の点そのもの（海と一緒に流れない）・own なら自艇からのずれ（画面の外の爆発の知らせ） */
export interface StampSpot { dx: number; dy: number; fixed: boolean; own: boolean }
const COVER = 900;
const OWN = 1600;
/** 画面の縁からこれより外の爆発は知らせに px。知らせと自艇の間 px（画面に止める所・自艇の横） */
export const STAMP_OUT = 40;
const NOTICE_CLEAR = 150;
const BESIDE = 84;
/** 自艇の横のひいき */
const NEAR_OWN = 80;
const GAME_H = 720;

/** 爆発の画面の点 (x, y) からのずれを out へ。hw・hh は印の箱の半分・up は爆発から字まで・prev は前の拍の場所（続けて同じ所に出す） */
export function stampSpot(v: SeaView, W: number, x: number, y: number, hw: number, hh: number, up: number, out: StampSpot, prev: StampSpot | null): void {
  if (stampAway(W, x, y)) return notice(v, W, x, y, hw, hh, out, prev);
  let best = Infinity;
  let bx = 0;
  let by = -up;
  let hides = false;
  const side = hw + 74;
  for (let k = 0; k < 7; k++) {
    const dx = k < 3 ? 0 : k < 5 ? (k === 3 ? -side : side) : k === 5 ? -side * 0.7 : side * 0.7;
    const dy = k === 0 ? -up : k === 1 ? -up - 70 : k === 2 ? STAMP.up : k < 5 ? 0 : -up;
    const py = clampY(y + dy, hh);
    const px = clampX(W, x + dx, hw, py + hh);
    let c = k * 24 + Math.hypot(px - x - dx, py - y - dy) * 1.2;
    if (prev !== null && !prev.fixed && !prev.own) c += Math.hypot(px - x - prev.dx, py - y - prev.dy) * 0.6;
    const own = Math.abs(v.boatX - px) < hw + 34 && Math.abs(v.boatY - py) < hh + 34;
    if (own) c += OWN;
    // 当たった艦そのもの（爆発の点を箱の内に持つ）はよけない
    for (let i = 0; i < v.n; i++) if (v.kind[i] !== SEA_LABEL && (Math.abs(v.x[i]! - x) > v.hw[i]! + 26 || Math.abs(v.y[i]! - y) > v.hh[i]! + 26)) c += COVER * seaCover(v, i, px, py, hw, hh);
    if (c >= best) continue;
    best = c;
    hides = own;
    bx = px - x;
    by = py - y;
  }
  if (hides) return notice(v, W, x, y, hw, hh, out, prev); // 縁のすぐ内の爆発: どの所も同じ高さへ押されて自艇に掛かる
  out.dx = bx;
  out.dy = by;
  out.fixed = out.own = false;
}
/** 撃沈の印の高さ: ふだん STAMP.upSunk。縦を向いて沈む長い船なら、名の行の下の端（字の真ん中から 76 px）が船体の上の端より上へ出るまで高く（STAMP.upMax まで） */
export function sunkUp(v: SeaView, x: number, y: number): number {
  let up: number = STAMP.upSunk;
  for (let i = 0; i < v.n; i++) if (v.kind[i] !== SEA_LABEL && Math.abs(v.x[i]! - x) <= v.hw[i]! + 26 && Math.abs(v.y[i]! - y) <= v.hh[i]! + 26) up = Math.max(up, y - (v.y[i]! - v.hh[i]!) + 84);
  return Math.min(STAMP.upMax, up);
}
/** 画面の外の爆発か */
export const stampAway = (W: number, x: number, y: number): boolean => x < -STAMP_OUT || x > W + STAMP_OUT || y < -STAMP_OUT || y > GAME_H + STAMP_OUT;
/** 画面の外（か、縁のすぐ内）の爆発の知らせ: 自艇の左右と、上・中・下の 3 段 × 爆発の側・真ん中の 2 列から、自艇と船に掛からず爆発の側に近い所 */
function notice(v: SeaView, W: number, x: number, y: number, hw: number, hh: number, out: StampSpot, prev: StampSpot | null): void {
  const near = prev !== null && (prev.fixed || prev.own);
  if (near && (Math.abs(v.boatX - (prev.own ? v.boatX + prev.dx : prev.dx)) > hw + 40 || Math.abs(v.boatY - (prev.own ? v.boatY + prev.dy : prev.dy)) > hh + 40)) {
    out.fixed = prev.fixed;
    out.own = prev.own;
    out.dx = prev.dx;
    out.dy = prev.dy;
    return; // 続きの拍は同じ所
  }
  const tx = Math.min(W, Math.max(0, x));
  const ty = Math.min(GAME_H, Math.max(0, y));
  let best = Infinity;
  let own = false;
  let bx = 0;
  let by = 0;
  for (let k = 0; k < 8; k++) {
    const beside = k >= 6;
    const py = clampY(beside ? v.boatY : k < 2 ? 0 : k < 4 ? 360 : 500, hh);
    const px = clampX(W, beside ? v.boatX + (k === 6 ? -1 : 1) * (hw + BESIDE) : k % 2 === 0 ? x : W / 2, hw, py + hh);
    const clear = beside ? BESIDE - 16 : NOTICE_CLEAR;
    let c = Math.abs(px - tx) * 0.5 + Math.abs(py - ty) * 0.5 - (beside ? NEAR_OWN : 0);
    c += 8 * Math.max(0, Math.min(hw + clear - Math.abs(v.boatX - px), hh + clear - Math.abs(v.boatY - py))); // 自艇の囲いに入った深さ
    for (let i = 0; i < v.n; i++) if (v.kind[i] !== SEA_LABEL) c += COVER * seaCover(v, i, px, py, hw, hh);
    if (c >= best) continue;
    best = c;
    own = beside;
    bx = px;
    by = py;
  }
  out.fixed = !own;
  out.own = own;
  out.dx = own ? bx - v.boatX : bx;
  out.dy = own ? by - v.boatY : by;
}
/** bottom は印の下端: 機銃と魚雷の高さまで下がる時は、その左まで */
export const clampX = (W: number, x: number, hw: number, bottom: number): number => Math.min(W - (bottom > STAMP.gunTop ? STAMP.rightLow : STAMP.right) - hw, Math.max(STAMP.left + hw, x));
export const clampY = (y: number, hh: number): number => Math.min(STAMP.bottom - hh, Math.max(STAMP.top + hh * 0.5, y));
