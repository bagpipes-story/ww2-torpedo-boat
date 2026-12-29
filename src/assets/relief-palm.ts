// 椰子の葉と木を立体で置く（高さの地図 relief-field へ）: 垂れる葉軸と両側の細い葉・傾いた幹・切って掛けた葉。沿岸砲の砲座（assets/relief-battery-field）の擬装と日除け。
// 1 枚の葉は軸の筒 3 本と、左右に開く細い葉の筒。片側ごとに明るさを変え、先ほど低く垂れる＝月の光で葉が 1 枚ずつ読める。乱数なし（ハッシュ）。Phaser に依らない。
import { MAT, type ReliefField } from './relief-field';
import { hash2 } from './relief-noise';

/** 葉 1 枚: 付け根 (x, y, z)・向き（ラジアン）・長さ・曲がり（−1〜1）・垂れ・明るさ・素材 */
export function placeFrond(F: ReliefField, x: number, y: number, z: number, ang: number, len: number, bend: number, droop: number, v: number, mat: number = MAT.canvas): void {
  const [ux, uy] = [Math.cos(ang), Math.sin(ang)];
  const at = (t: number): [number, number, number] => {
    const side = bend * len * 0.32 * t * t;
    return [x + ux * len * t - uy * side, y + uy * len * t + ux * side, z + 1.6 * t - droop * t * t];
  };
  const n = Math.max(6, Math.round(len * 0.85));
  for (let i = 0; i < n; i++) {
    const t = 0.16 + (0.84 * (i + 0.5)) / n;
    const [px, py, pz] = at(t);
    const [qx, qy] = at(Math.min(1, t + 0.05));
    const a = Math.atan2(qy - py, qx - px);
    const l = len * 0.36 * Math.sin(Math.PI * (0.2 + 0.72 * t)) ** 0.8;
    for (const s of [-1, 1]) {
      const b = a + s * (0.95 - 0.35 * t);
      F.rod(px, py, px + Math.cos(b) * l, py + Math.sin(b) * l, 0.5, 0.16, pz - 0.2, pz - 1.7, mat, v * (s < 0 ? 1.08 : 0.84) * (0.9 + 0.2 * hash2(i * 7 + s, Math.round(ang * 50))));
    }
  }
  for (let i = 0; i < 4; i++) {
    const [a, b] = [at(i / 4), at((i + 1) / 4)];
    F.rod(a[0], a[1], b[0], b[1], 0.42 - i * 0.06, 0.36 - i * 0.06, a[2] + 0.1, b[2] + 0.1, MAT.bag, v * 0.95);
  }
}

/** 椰子 1 本: 葉の冠の中心 (x, y)・冠の高さ z・葉の長さ・種。幹は南東へ傾いて根元が見える */
export function placePalm(F: ReliefField, x: number, y: number, z: number, len: number, seed: number): void {
  const lean = 0.5 + hash2(seed, 5) * 0.9;
  F.rod(x + Math.cos(lean) * len * 0.62, y + Math.sin(lean) * len * 0.62, x, y, 0.9, 0.6, 1.5, z - 1.5, MAT.wood, 0.9);
  const n = 10;
  for (let layer = 0; layer < 2; layer++) {
    for (let i = layer; i < n; i += 2) {
      const a = ((i + 0.55 * hash2(seed + i, 1)) / n) * Math.PI * 2 + seed;
      placeFrond(F, x, y, z - 1.6 + layer * 1.6, a, len * (0.82 + 0.18 * hash2(seed, i)), hash2(i, seed) * 1.6 - 0.8, 6.5 - layer * 1.4, 0.78 + 0.22 * layer + 0.2 * hash2(seed + 9, i));
    }
  }
  for (let i = 0; i < 4; i++) F.disc(x + Math.cos(i * 1.7 + seed) * 1, y + Math.sin(i * 1.7 + seed) * 1, 0.85, 0.85, { z0: z - 1, h: 1.9, mat: MAT.boatWood, bevel: 0.7 });
}
