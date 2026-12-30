// 舵輪の下に入った海の物（v0.13.20。純粋。tests/dial-under）: 画面に出ている敵の船・見越し点・味方の船（僚艇・輸送船・フィッチ）・沿岸砲が舵輪の円に掛かるか。掛かれば ui/helm-face がガラスと縁を透かす。
// 見る物は core/sea-view の写しだけ＝今の画面に出ていない敵は入らない（透け方から見えない敵が分からない）。確保しない。
import { SEA_LABEL, type SeaView } from './sea-view';

/** 円（真ん中 cx・cy、半径 r）に掛かる物があるか。leadR は見越し点の輪の半径 */
export function seaUnder(v: SeaView, cx: number, cy: number, r: number, leadR: number): boolean {
  if (v.leadOn && Math.hypot(v.leadX - cx, v.leadY - cy) < r + leadR) return true;
  for (let i = 0; i < v.n; i++) {
    if (v.kind[i] === SEA_LABEL) continue;
    const dx = Math.max(0, Math.abs(v.x[i]! - cx) - v.hw[i]!);
    const dy = Math.max(0, Math.abs(v.y[i]! - cy) - v.hh[i]!);
    if (dx * dx + dy * dy < r * r) return true;
  }
  return false;
}
/** 0〜1 の値を、決まった秒で端まで寄せる */
export const slide01 = (a: number, on: boolean, inS: number, outS: number, dt: number): number => (on ? Math.min(1, a + dt / inS) : Math.max(0, a - dt / outS));
