// 塔の艦橋・後ろの射撃指揮所・格納庫と、煙突・マストを立体で置く（高さの地図 relief-field へ）。塔は config/relief-tower-config の艦級ごとの積み方のまま、煙突は艦尾へ傾いた筒
// （前へ出た裾 → 見える胴 → 明るい冠 → 真っ暗な口）、妙高型と最上の前の煙突は 2 つの煙路が 1 本に合わさる曲がった太い筒。大きさと位置は assets/capital-plan・destroyer-plan の部品のまま。Phaser に依らない。
import { RELIEF_TOWERS, type TowerMat, type TowerSolid } from '../config/relief-tower-config';
import type { DestroyerPart } from './destroyer-plan';
import { MAT, type ReliefField } from './relief-field';
import type { PartScale } from './relief-turret';

type Part<K extends DestroyerPart['t']> = Extract<DestroyerPart, { t: K }>;
const M: Readonly<Record<TowerMat, number>> = { s: MAT.steelDeck, h: MAT.house, r: MAT.roof, t: MAT.turret, m: MAT.mount, d: MAT.dark, g: MAT.glass, c: MAT.canvas };

/** 探照灯: 台の上の明るい枠と、前を向く硝子 */
export function lamp(F: ReliefField, x: number, y: number, r: number, z: number): void {
  F.disc(x, y, r * 1.16, r * 1.16, { z0: z - 0.6, h: 1.2, mat: MAT.house, v: 0.8, bevel: 0.3 });
  F.disc(x, y, r, r, { z0: z, h: r * 1.3, mat: MAT.turret, v: 0.94, bevel: r * 0.4, drop: r * 0.4, wall: r * 0.36, floor: r * 0.9, floorMat: MAT.glass });
}
/** 測距儀: 太い腕と、両端の四角い対物の箱 */
function rangefinder(F: ReliefField, cx: number, y: number, half: number, r: number, z: number): void {
  F.rod(cx - half + r, y, cx + half - r, y, r * 0.86, r * 0.86, z, z, MAT.turret, 0.94);
  for (const s of [-1, 1]) F.block(cx + s * (half - r * 0.9), y, r * 1.8, r * 2.9, { z0: z - r, h: r * 2.1, mat: MAT.turret, bevel: 0.45, facet: true, edge: 0.2 }, 0, 0.5);
}

/** 高い段ほど明るい（下の段は甲板に近い暗さ・頂へ向けて明るく＝塔が艦の中で一番目を引く重なりに見える） */
const rise = (top: number): number => 0.74 + 0.6 * Math.min(1, top / 13);

function solid(F: ReliefField, q: TowerSolid, cx: number, cy: number, z: number, u: number): void {
  if (q[0] === 'b') {
    const [, x, y, w, l, zb, h, m, v, cut] = q;
    for (const s of x === 0 ? [1] : [1, -1]) F.block(cx + s * x, cy + y, w, l, { z0: z + zb * u - 0.4, h: h * u + 0.4, mat: M[m], v: m === 'h' || m === 'r' ? v * rise(zb + h) : v, bevel: Math.min(0.75, l * 0.2), drop: 0.8, facet: true, edge: 0.3 }, 0, cut);
  } else if (q[0] === 'd') {
    const [, x, y, rx, ry, zb, h, m, v] = q;
    for (const s of x === 0 ? [1] : [1, -1]) F.disc(cx + s * x, cy + y, rx, ry, { z0: z + zb * u, h: h * u, mat: M[m], v, bevel: Math.min(rx, ry) * 0.42, drop: 1, dome: 0.4, edge: 0.12 });
  } else if (q[0] === 'a') rangefinder(F, cx, cy + q[1], q[2], q[3], z + q[4] * u);
  else if (q[0] === 'l') for (const s of [1, -1]) lamp(F, cx + s * q[1], cy + q[2], q[3], z + q[4] * u);
  else if (q[0] === 'w') F.line(cx - q[2], cy + q[1], cx + q[2], cy + q[1], 0.75, 1, -0.3, -1, false, MAT.window);
  else if (q[0] === 'r') for (const s of [1, -1]) F.rod(cx + s * q[1], cy + q[2], cx + s * q[3], cy + q[4], q[5], q[5], z + q[6] * u, z + q[7] * u, MAT.roof, 0.9);
  else {
    const [, x, y, r, zb] = q;
    for (const s of [1, -1]) {
      F.disc(cx + s * x, cy + y, r, r, { z0: z + zb * u - 0.4, h: 1.7 * u, mat: MAT.house, v: 1.1, bevel: 0.3, wall: 0.5, floor: 0.8 * u, floorMat: MAT.dark });
      F.rod(cx + s * x, cy + y, cx + s * (x + r * 1.5), cy + y, 0.5, 0.36, z + (zb + 1.8) * u, z + (zb + 2.2) * u, MAT.barrel, 1);
    }
  }
}
/** 塔: 積み方の表のまま（表の無い名は低い箱だけ） */
export function placeTower(F: ReliefField, p: Part<'pagoda'>, k: PartScale): void {
  const z = F.at(p.cx, p.cy);
  for (const q of RELIEF_TOWERS[p.style] ?? []) solid(F, q, p.cx, p.cy, z, k.u);
}

/** 煙突: 前へ出た裾から艦尾へ傾く筒・明るい冠の輪・真っ暗な口（奥の仕切りはほとんど見えない）・前の蒸気管・煤の跡 */
export function placeFunnel(F: ReliefField, cx: number, cy: number, rx: number, ry: number, k: PartScale, H: number): void {
  const { u } = k;
  const z = F.at(cx, cy);
  const h = H * u;
  const [mx, my] = [rx * 0.84, ry * 0.76]; // 口の外の大きさ（胴の裾より小さい）
  const cyTop = cy + ry * 0.2;
  const rake = ry * 0.62;
  F.disc(cx, cy - ry * 0.06, rx * 1.08, ry * 1.06, { z0: z - 0.4, h: 1.4 * u + 0.4, mat: MAT.house, v: 0.92, bevel: 0.6, edge: 0.18 });
  const n = Math.max(6, Math.ceil(rake * 2.2));
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    F.disc(cx, cyTop - rake * (1 - t), mx * (1.14 - 0.14 * t), my * (1.1 - 0.1 * t), { z0: z, h: h * (0.3 + 0.66 * t), mat: MAT.funnel, v: 1.18, bevel: mx * 0.7, drop: h * 0.3 });
  }
  F.disc(cx, cyTop, mx, my, { z0: z, h, mat: MAT.roof, v: 0.96, bevel: 0.5, drop: 0.5, wall: Math.max(0.95, mx * 0.17), floor: h * 0.36, floorMat: MAT.soot });
  for (const q of [-0.36, 0.36]) F.rod(cx - mx * 0.76, cyTop + my * q, cx + mx * 0.76, cyTop + my * q, 0.3, 0.3, z + h * 0.72, z + h * 0.72, MAT.soot, 3);
  for (const s of [-1, 1]) F.rod(cx + s * mx * 0.4, cyTop - rake - my * 0.96, cx + s * mx * 0.4, cyTop - my * 0.96, 0.48, 0.48, z + h * 0.5, z + h * 0.96, MAT.roof, 1);
  F.stain(cx, cyTop + ry * 1.9, rx * 1.3, ry * 1.7, 0.66);
}

export function placeStack(F: ReliefField, p: Part<'stack'>, k: PartScale): void {
  const { u } = k;
  const z = F.at(p.cx, p.cy);
  if (p.trunk) {
    // 前の缶の煙路が低い所から後ろへ曲がって上がり、後ろの煙突に合わさる 1 本の太い形（前の煙路の口は無い）
    const [hw, h] = [p.w / 2, p.len / 2];
    F.block(p.cx, p.cy, p.w * 1.04, p.len, { z0: z - 0.5, h: 1.8 * u + 0.5, mat: MAT.house, v: 0.86, bevel: 0.6, facet: true, edge: 0.18 }, 0, 2);
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      F.disc(p.cx, p.cy - h * 0.66 + h * 0.86 * t, hw * (0.62 + 0.16 * t), h * 0.26, { z0: z, h: (3 + 6 * t * (2 - t)) * u, mat: MAT.funnel, v: 1.16, bevel: hw * 0.44, drop: 2.4 * u });
    }
    for (const t of [0.16, 0.44]) F.line(p.cx - hw * 0.62, p.cy - h * 0.66 + h * 0.86 * t, p.cx + hw * 0.62, p.cy - h * 0.66 + h * 0.86 * t, 0.55, 1.4, 0.05, MAT.funnel);
    placeFunnel(F, p.cx, p.cy + h * 0.42, hw * 0.94, h * 0.54, k, 10.5);
    return;
  }
  F.block(p.cx, p.cy, p.w, p.len, { z0: z - 0.5, h: 2.6 * u + 0.5, mat: MAT.house, v: 0.86, bevel: 0.6, facet: true, edge: 0.2 }, 0, 2.6);
  const big = p.w > 22;
  const r = big ? 2.3 : 1.7;
  for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) lamp(F, p.cx + sx * (p.w / 2 - r * 1.25), p.cy + sy * (p.len / 2 - r * 1.3), r, z + 2.6 * u);
  placeFunnel(F, p.cx, p.cy, p.fw / 2, p.flen / 2, k, 9);
}

/** 三脚のマストと桁（高い筋は影が長くなりすぎるので低めに） */
export function placeMast(F: ReliefField, p: Part<'mast'>, k: PartScale): void {
  const { u } = k;
  const z = F.at(p.cx, p.cy);
  const zt = z + 5.4 * u;
  for (const s of [-1, 1]) F.rod(p.cx, p.cy, p.cx + s * 2.9 * u, p.cy + 4.4 * u, 0.5, 0.5, zt, z + 0.6, MAT.roof, 0.86);
  F.rod(p.cx - p.w * 0.42, p.cy, p.cx + p.w * 0.42, p.cy, 0.44, 0.44, zt, zt, MAT.barrel, 0.95);
  F.disc(p.cx, p.cy, 1.3 * u, 1.3 * u, { z0: z, h: 6.8 * u, mat: MAT.roof, v: 1.06, bevel: 0.5, dome: 0.4 });
}
