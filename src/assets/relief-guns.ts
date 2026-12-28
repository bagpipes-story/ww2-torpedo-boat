// 主砲塔のほかの兵装を立体で置く（高さの地図 relief-field へ）: 魚雷の発射管・25 mm と 40 mm の機銃の台・舷側の砲郭。砲塔は assets/relief-turret。
// 主砲塔だけが一番明るい素材・機銃と高角砲は 1 段暗い＝引いた画面で主砲塔の数が数えられる。位置と大きさは assets/destroyer-plan・capital-plan の部品のまま（砲口の表と合う）。Phaser に依らない。
import type { DestroyerPart } from './destroyer-plan';
import { MAT, type ReliefField } from './relief-field';
import type { PartScale } from './relief-turret';

type Part<K extends DestroyerPart['t']> = Extract<DestroyerPart, { t: K }>;

/** 発射管: 旋回台の上に並ぶ筒と、前の盾（中央の箱） */
export function placeTubes(F: ReliefField, p: Part<'tubes'>, k: PartScale): void {
  const z = F.at(p.cx, p.cy);
  const { u } = k;
  F.disc(p.cx, p.cy, p.w * 0.46, Math.min(p.w * 0.46, p.len * 0.4), { z0: z, h: 1.1 * u, mat: MAT.house, v: 0.7, bevel: 0.4 });
  const pitch = p.w / p.n;
  const r = pitch * 0.46;
  const za = z + 1.2 * u + r;
  for (let i = 0; i < p.n; i++) {
    const x = p.cx - p.w / 2 + pitch * (i + 0.5);
    F.rod(x, p.cy - p.len / 2 + r, x, p.cy + p.len / 2 - r, r, r, za, za, MAT.tube);
    F.rod(x, p.cy - p.len / 2 + r * 0.4, x, p.cy - p.len / 2 + r * 0.9, r * 1.06, r * 1.06, za, za, MAT.dark);
    F.line(x - r, p.cy + p.len * 0.38, x + r, p.cy + p.len * 0.38, 0.4, 0.6);
  }
  if (p.shield) {
    F.block(p.cx, p.cy + p.len * 0.1, p.w + 0.9, p.len * 0.36, { z0: z, h: 3.6 * u + r, mat: MAT.turret, v: 0.92, bevel: Math.min(1.6, p.w * 0.16), drop: 1.6 * u, facet: true }, 0, 1.4);
    F.block(p.cx, p.cy + p.len * 0.1, p.w * 0.32, p.len * 0.16, { z0: z, h: 4.3 * u + r, mat: MAT.roof, bevel: 0.35 }, 0, 0.4);
  }
}

/** 機銃の台: 三連装は張り出した丸い枠（中は暗く窪む）と舷へ向く銃身の束・単装は甲板に近い暗さの低い台（点々に見えない） */
export function placeAa(F: ReliefField, cx: number, cy: number, r: number, n: number, side: number, k: PartScale): void {
  const { u } = k;
  const z = F.at(cx, cy);
  if (n === 1 && u >= 1) return; // 大きな艦の単装は 3 画素に満たない点になるので描かない（砲口の光だけがそこから出る）
  if (n === 1) {
    F.disc(cx, cy, r, r, { z0: z, h: 0.8 * u, mat: MAT.house, v: 0.62, bevel: 0.5 });
    F.rod(cx - side * r * 0.6, cy, cx + side * r * 1.9, cy, 0.42, 0.32, z + 1.2 * u, z + 1.4 * u, MAT.barrel, 0.56);
    return;
  }
  const R = r * 1.24;
  F.disc(cx, cy, R, R, { z0: z - 0.4, h: 2.1 * u + 0.4, mat: MAT.house, v: 1.06, bevel: 0.3, wall: 0.55, floor: 0.9 * u, floorMat: MAT.dark });
  const zg = z + 2.6 * u;
  for (let i = -1; i <= 1; i++) F.rod(cx - side * r * 0.2, cy + i * r * 0.42, cx + side * r * 1.75, cy + i * r * 0.42, 0.4, 0.32, zg, zg + 0.6, MAT.barrel);
  F.block(cx - side * r * 0.22, cy, r * 0.8, r * 1.3, { z0: z, h: 2.9 * u, mat: MAT.mount, v: 0.92, bevel: 0.35 });
}

/** 舷側の砲郭の列: 甲板の縁の長い覆いと、舷の外へ向く太く短い砲身 */
export function placeCasemate(F: ReliefField, p: Part<'casemate'>, k: PartScale): void {
  const { u } = k;
  const step = p.len / p.n;
  for (let j = 0; j < p.n; j++) {
    const y = p.cy - p.len / 2 + step * (j + 0.5);
    const z = F.at(p.cx, y);
    F.rod(p.cx, y, p.cx + p.side * (p.w * 0.98), y - 1.2, 0.85, 0.66, z + 0.6 * u, z + 0.4 * u, MAT.barrel, 0.94);
    F.block(p.cx, y, p.w * 0.86, Math.min(10, step * 0.62), { z0: z - 0.6, h: 1.8 * u + 0.6, mat: MAT.house, v: 0.86, bevel: 1, drop: 1, facet: true, edge: 0.2 }, 0, p.w * 0.24);
  }
}
