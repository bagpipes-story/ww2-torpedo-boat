// 海の面の格子の線（世界に固定した SEA_SURFACE_STEP_M ごとの線と、世界の縁）: いつもの海（systems/sea-surface）と、灯りに照らされた海（systems/sea-pool-sheet）が同じ線で割る＝模様の曲がりが同じで、灯りの中の波が外の波とずれない。§7: 確保しない。
import { SEA_BEYOND, SEA_SURFACE_STEP_M } from '../config/sea-art-config';

/** 線の数の上限（世界の広さ 60 km まで） */
export const GRID_MAX = 480;

/** 見えている lo〜hi m に掛かる線の位置を out へ（戻り＝数）。世界は 0〜size。pad ＞ 0 なら、縁の外の pad m までの升も */
export function gridLines(out: Float64Array, lo: number, hi: number, size: number, pad: number): number {
  const G = SEA_SURFACE_STEP_M;
  const last = Math.ceil(size / G);
  const b = Math.min(last, Math.ceil(hi / G));
  let n = 0;
  if (pad > 0 && lo < 0) out[n++] = -pad;
  for (let i = Math.max(0, Math.floor(lo / G)); i <= b && n < GRID_MAX - 1; i++) out[n++] = Math.min(size, i * G);
  if (pad > 0 && hi > size) out[n++] = size + pad;
  return n;
}

/** 同じ格子の線を、世界の縁の外の past m まで（見えていれば 0 と size の線もある） */
export function openGridLines(out: Float64Array, lo: number, hi: number, size: number, past: number): number {
  const G = SEA_SURFACE_STEP_M;
  const far = Math.ceil(past / G);
  let n = 0;
  for (let k = Math.min(far, Math.ceil(-lo / G)); k > 0; k--) out[n++] = -k * G;
  const last = Math.ceil(size / G);
  for (let i = Math.max(0, Math.floor(lo / G)), b = Math.min(last, Math.ceil(hi / G)); i <= b && n < GRID_MAX; i++) out[n++] = Math.min(size, i * G);
  for (let k = Math.max(1, Math.floor((lo - size) / G)), b = Math.min(far, Math.ceil((hi - size) / G)); k <= b && n < GRID_MAX; k++) out[n++] = size + k * G;
  return n;
}

/** 世界の縁の外の点の海の濃さの割合（縁の線のすぐ外 SEA_BEYOND.share → fadeM で 0） */
export function beyondShare(x: number, y: number, W: number, H: number): number {
  const dx = Math.max(-x, 0, x - W);
  const dy = Math.max(-y, 0, y - H);
  const t = Math.min(1, Math.sqrt(dx * dx + dy * dy) / SEA_BEYOND.fadeM);
  return SEA_BEYOND.share * (1 - t) * (1 - t);
}
