// 魚雷艇の銃座・砲・人・発射管と架台の魚雷を立体で置く（assets/relief-boat が使う。高さの地図 relief-field へ）。画面で 80 × 21 画素の絵でも「左右の連装 .50」が読めるように、明るい丸い枠と、枠から前へ長く出る 2 本の暗い銃身を太めに。
// 位置は config/boat-art-config の表のまま（砲口の表 gun-mount-art-config と合う）。Phaser に依らない。
import type { BoatGunStyle } from '../config/boat-paint-config';
import { MAT, type ReliefField } from './relief-field';

/** 人（肩と鉄かぶと。寄った時だけ読める大きさ） */
export function crew(F: ReliefField, x: number, y: number, z: number): void {
  F.disc(x, y + 0.1, 0.72, 0.5, { z0: z, h: 1, mat: MAT.dark, v: 1.2, bevel: 0.3 });
  F.disc(x, y, 0.44, 0.44, { z0: z, h: 1.7, mat: MAT.hatch, v: 1.1, bevel: 0.35, dome: 0.2 });
}

/** 銃座 1 つ。aft は艇尾向き・side は舷（右 1・左 −1）・ink は銃身の素材（明るい発射管の上で黒く読める物） */
export function boatGun(F: ReliefField, style: BoatGunStyle, x: number, y: number, r: number, side: number, aft: boolean, z: number, ink: number): void {
  const fy = aft ? 1 : -1;
  if (style === 'dc') {
    F.disc(x, y, r * 1.1, r * 1.1, { z0: z, h: 1.6, mat: MAT.dark, v: 1.25, bevel: 0.45 });
    F.disc(x, y, r * 0.5, r * 0.5, { z0: z, h: 1.8, mat: MAT.tube, v: 0.8, bevel: 0.2 });
    return;
  }
  if (style === 'twin50') {
    // 連装 .50: 高い白い枠・灰色の中（暗くすると黒い銃身が溶ける）・前へ少し開いた 2 本の長い黒い銃身と太い機関部
    const R = r * 1.5;
    F.disc(x, y, R, R, { z0: z, h: 2.5, mat: MAT.turret, bevel: 0.35, wall: 0.62, floor: 1.3, floorMat: MAT.house });
    // 2 本はほぼ平行に前へ・先へ少し開く（小さな絵でも 1 本の帯に溶けない間）
    for (const o of [-0.9, 0.9]) {
      const [ux, uy] = o * side > 0 ? [side * 0.12, -0.99] : [side * 0.03, -1];
      const [px, py] = [x + o, y + 0.6];
      F.rod(px, py, px + ux * 2.4, py + uy * 2.4, 0.52, 0.48, z + 2.3, z + 2.4, ink, 1.1);
      F.rod(px + ux * 2.2, py + uy * 2.2, px + ux * (R + 4.4), py + uy * (R + 4.4), 0.42, 0.4, z + 2.4, z + 2.5, ink, 0.9);
    }
    return;
  }
  if (style === 'bofors') {
    // 40 mm: 丸い甲板の輪・四角い砲尾と盾・太い砲身・左右の照準手
    const R = r * 1.55;
    F.disc(x, y, R, R, { z0: z, h: 1.2, mat: MAT.roof, v: 0.97, bevel: 0.35, wall: 0.55, floor: 0.6, floorMat: MAT.hatch });
    F.block(x, y - fy * 0.3, r * 0.95, r * 1.7, { z0: z, h: 2.8, mat: MAT.turret, v: 0.96, bevel: 0.4 }, 0, 0.4);
    F.block(x, y + fy * r * 0.55, r * 1.9, 0.75, { z0: z, h: 3, mat: MAT.turret, bevel: 0.25 }, 0, 0.2);
    F.rod(x, y + fy * r * 0.5, x, y + fy * (r + 3.4), 0.56, 0.44, z + 2.6, z + 3.2, ink);
    F.rod(x, y + fy * (r + 3), x, y + fy * (r + 3.5), 0.66, 0.66, z + 3.2, z + 3.2, ink, 0.8);
    return;
  }
  // 20 mm・13 mm・25 mm: 台・小さな盾・銃身（25 mm は連装）
  const n = style === 'mg25' ? 2 : 1;
  F.disc(x, y, r * 1.2, r * 1.2, { z0: z, h: 0.8, mat: MAT.roof, v: 0.9, bevel: 0.35, edge: 0.1 });
  crew(F, x, y - fy * r * 0.6, z + 0.5);
  F.block(x, y + fy * r * 0.42, r * 1.5, 0.6, { z0: z, h: 2.3, mat: MAT.turret, bevel: 0.2 }, 0, 0.2);
  for (let i = 0; i < n; i++) {
    const o = n === 2 ? (i === 0 ? -0.52 : 0.52) : 0;
    F.rod(x + o, y - fy * 0.4, x + o, y + fy * (r + (style === 'mg13' ? 1.7 : 2.3)), 0.46, 0.36, z + 2.2, z + 2.7, ink);
  }
}

/** 米の発射管: 艇首へ少し開いた太い筒・暗い口・帯・後ろの丸い蓋・2 つの台 */
export function launchTube(F: ReliefField, x: number, y0: number, y1: number, r: number, toe: number, z: number): void {
  for (const t of [0.24, 0.74]) F.block(x + toe * (1 - 2 * t), y0 + (y1 - y0) * t, r * 2.5, 1, { z0: z - 0.3, h: 1.1, mat: MAT.dark, v: 1.2, bevel: 0.2 });
  const za = z + r * 0.95;
  const at = (t: number): [number, number] => [x + toe * (1 - 2 * t), y0 + (y1 - y0) * t];
  const [ax, ay] = at(0.06);
  const [bx, by] = at(0.93);
  F.rod(ax, ay, bx, by, r * 0.98, r, za, za, MAT.tube);
  F.rod(...at(0.02), ...at(0.05), r * 1.1, r * 1.1, za, za, MAT.dark, 0.9);
  F.rod(...at(0.94), ...at(0.98), r * 0.86, r * 0.6, za, za, MAT.tube, 0.8);
  for (const t of [0.12, 0.5, 0.88]) {
    const [cx, cy] = at(t);
    F.rod(cx, cy - 0.28, cx, cy + 0.28, r * 1.1, r * 1.1, za, za, MAT.tube, 0.9);
  }
}

/** 架台の魚雷: 丸い頭・胴・細る尾と舵、2 つの暗い架台 */
export function rackTorpedo(F: ReliefField, x: number, y0: number, y1: number, r: number, z: number): void {
  for (const t of [0.24, 0.7]) F.block(x, y0 + (y1 - y0) * t, r * 3, 0.9, { z0: z - 0.3, h: r + 0.9, mat: MAT.dark, v: 1.15, bevel: 0.2 });
  const za = z + r + 0.35;
  F.rod(x, y0 + r, x, y0 + (y1 - y0) * 0.76, r, r, za, za, MAT.tube);
  F.rod(x, y0 + (y1 - y0) * 0.74, x, y1 - 0.5, r, r * 0.4, za, za, MAT.tube, 0.94);
  F.line(x - r, y0 + (y1 - y0) * 0.2, x + r, y0 + (y1 - y0) * 0.2, 0.42, 0.7);
  F.block(x, y1 - 0.45, r * 2, 0.7, { z0: z, h: r + 0.9, mat: MAT.dark, v: 1.3, bevel: 0.2 });
}
