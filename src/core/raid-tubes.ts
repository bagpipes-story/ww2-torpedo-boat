// 殴り込みモード（v0.10.1 IP2）の駆逐艦の発射管（味方の駆逐艦と護衛の駆逐艦が同じ物を使う）: 発射管は中心線の上の旋回式で、左右どちらかの舷へ向けて撃つ
// （ユーザーの要望 2026-12-05「駆逐艦の魚雷発射が魚雷艇と同じく正面から発射しているため、通常の駆逐艦と同じく両舷から射出するようにしてください。」。フレッチャー級の 5 連装 2 基・陽炎型の 4 連装 2 基）。
// 射界は艦首から左右どちらかの舷へ測った [下, 上] の度（data の tube_arc_deg）・発射点は発射管の位置（船体の中心から艦首へ m）の舷側。純粋な関数・乱数なし・確保しない。
import { degToRad, wrapDeg180 } from './units';

/** 見越しの方位 aimDeg が艦首 headingDeg から見て発射管の射界 arcDeg（左右どちらかの舷）に入っていれば撃つ舷（+1 右舷・−1 左舷）、入っていなければ 0 */
export function raidTubeSide(headingDeg: number, aimDeg: number, arcDeg: readonly [number, number]): number {
  const rel = wrapDeg180(aimDeg - headingDeg);
  const a = Math.abs(rel);
  if (a < arcDeg[0] || a > arcDeg[1]) return 0;
  return rel >= 0 ? 1 : -1;
}

/** 射界の外の見越しの方位を近い方の正横へ回す針路（右舷に近ければ右舷の正横・左舷なら左舷の正横） */
export function raidBeamHeading(headingDeg: number, aimDeg: number): number {
  return aimDeg - (wrapDeg180(aimDeg - headingDeg) >= 0 ? 90 : -90);
}

/** 発射点（艦 (x, y)・艦首 headingDeg から、艦首へ alongM・舷 side（+1 右舷・−1 左舷）へ halfBeamM）を out へ */
export function raidTubePoint(x: number, y: number, headingDeg: number, alongM: number, side: number, halfBeamM: number, out: { x: number; y: number }): { x: number; y: number } {
  const h = degToRad(headingDeg);
  const s = Math.sin(h);
  const c = Math.cos(h);
  // 艦首の向き (sin, −cos)・右舷の向き (cos, sin)
  out.x = x + s * alongM + c * side * halfBeamM;
  out.y = y - c * alongM + s * side * halfBeamM;
  return out;
}
