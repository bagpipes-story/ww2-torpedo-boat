// 21 cm の簡単な砲座（us_07 のハードで増える 2 門＝ゲームの想定の砲台）を立体で置く: 丸く掘った穴・打ったばかりの丸い砲床・土嚢と板で留めた壁・盛った土・左右の弾の置き場・後ろの口・棒に張った網 1 枚。
// コンクリートの袖壁も弾薬庫も無い（史実の露天の砲座〔assets/relief-battery-heavy〕と見分ける）。1 単位＝1.6 m・海＝北が上。Phaser に依らない。
import { batteryDir } from './battery-shape';
import { net } from './relief-battery-heavy';
import { MAT, type ReliefField } from './relief-field';
import { clods, placeHeap, ramp } from './relief-heap';
import { hash2, softNoise } from './relief-noise';
import type { Steps } from './steps';

/** 穴の半径・土嚢の輪の半径・後ろの口の半分の角 度 */
const PIT_R = 28;
const BAG_R = 30;
const GATE_DEG = 17;

/** 盛り土: 掘った土をまわりへ（海の側は低い・口は切れる・右の後ろが厚い） */
export function* pitBank(F: ReliefField, c: number): Steps {
  yield* placeHeap(F, c, c, 50, (x, y, o) => {
    const d = Math.hypot(x, y), n = clods(x, y, 17), a = Math.atan2(x, -y);
    const north = ramp(0.25, 0.85, -y / Math.max(1, d)), gate = ramp(0.16, 0.34, Math.abs(Math.PI - Math.abs(a)));
    const wide = 43 - 5 * north + 6 * Math.sin(a * 2 + 0.8) + (n - 0.5) * 15;
    const h = (6.6 - 3 * north) * gate * ramp(30, 35, d) * (1 - ramp(33, wide, d)) ** 0.8;
    o[0] = h * (0.7 + 0.62 * n) + (h > 0.3 ? (softNoise(x * 1.35, y * 1.35) - 0.5) * 0.9 : 0);
    if (o[0]! < 0.7) o[0] = 0; // 裾の切れ端を残さない
    o[1] = softNoise(x * 0.22 + 27, y * 0.22 + 3) + (d - 40) * 0.03 > 0.66 ? MAT.bulge : MAT.lino; // 掘ったばかり＝草は裾だけ
    o[2] = 0.74 + 0.58 * softNoise(x * 0.55 + 9, y * 0.55 + 21);
  });
}

export function* pitBase(F: ReliefField, c: number): Steps {
  F.disc(c, c, PIT_R, PIT_R, { z0: 0, h: 4.6, mat: MAT.lino, bevel: 0.4, wall: 0.5, floor: 0.5, floorMat: MAT.lino, v: 0.8 }); // 踏まれた土の床
  F.block(c, c + 35, 13, 16, { z0: 0, h: 1, mat: MAT.lino, v: 0.8, bevel: 0.3 }, 0, 3);
  for (let i = 0; i < 40; i++) {
    const [ux, uy] = batteryDir(hash2(i, 121) * 360), q = 19 + 9 * hash2(i, 122);
    F.stain(c + ux * q, c + uy * q, 2 + 4 * hash2(i, 123), 1.6 + 2.6 * hash2(i, 124), hash2(i, 125) > 0.5 ? 0.72 : 1.22, MAT.lino);
  }
  yield;
  // 丸い砲床（コンクリートの輪と回る台の軌条）
  F.disc(c, c, 20.5, 20.5, { z0: 0, h: 1.6, mat: MAT.house, v: 0.9, bevel: 0.6 });
  F.disc(c, c, 16.6, 16.6, { z0: 0.4, h: 1.7, mat: MAT.dark, v: 1.2, bevel: 0.3, wall: 1, floor: 0.6, floorMat: MAT.steelDeck });
  for (let i = 0; i < 26; i++) {
    const [ux, uy] = batteryDir(hash2(i, 131) * 360), q = 18 * Math.sqrt(hash2(i, 132));
    F.stain(c + ux * q, c + uy * q, 1.4 + 3.4 * hash2(i, 133), 1.2 + 2.6 * hash2(i, 134), 0.7 + 0.36 * hash2(i, 135));
  }
  for (let i = 0; i < 18; i++) { const [ux, uy] = batteryDir(i * 20 + 5); F.disc(c + ux * 18.7, c + uy * 18.7, 0.5, 0.5, { z0: 0.6, h: 1.4, mat: MAT.dark, v: 1.5, bevel: 0.3 }); }
  yield;
  // 土嚢の壁: 2 段（継ぎ目をずらす）。海の側は 1 段
  for (const tier of [0, 1]) for (let i = 0; i < 44; i++) {
    const deg = 180 + GATE_DEG + tier * 4 + ((360 - 2 * GATE_DEG) * (i + 0.5)) / 44, off = Math.abs(((deg + 180) % 360) - 180);
    if ((tier === 1 && off < 58) || deg > 540 - GATE_DEG) continue;
    const [ux, uy] = batteryDir(deg), r = BAG_R + tier * 1.4 + 0.5 * hash2(i, tier + 141);
    F.block(c + ux * r, c + uy * r, 4.5, 3.3 - tier * 0.4, { z0: tier * 1.8, h: 6.2 - (off < 58 ? 2.2 : 0), mat: MAT.hatch, v: 0.8 + 0.34 * hash2(i, tier + 143), bevel: 1.2, drop: 1.5 }, deg + 8 * hash2(i, 145) - 4, 1);
  }
  yield;
  // 左右の弾の置き場: 丸太を渡した低い屋根と土・前に積んだ箱
  for (const s of [-1, 1]) {
    const [ux, uy] = batteryDir(s * 112), [x, y] = [c + ux * 37, c + uy * 37];
    for (let i = 0; i < 7; i++) F.block(x - uy * (i - 3) * 2.1, y + ux * (i - 3) * 2.1, 9.4 + hash2(i, 151 + s), 1.9, { z0: 2, h: 7 + 0.5 * hash2(i, 153 + s), mat: MAT.wood, v: 0.8 + 0.36 * hash2(i, 155 + s), bevel: 0.7 }, s * 112 - 90);
    F.block(c + ux * 31.4, c + uy * 31.4, 2, 9, { z0: 0, h: 3.4, mat: MAT.boot, bevel: 0.2 }, s * 112 - 90);
  }
  for (const [x, y, a] of [[-17, 23, 38], [-21, 18.5, 50], [19, 21, -44], [15, 25, -30], [22.5, 15.5, -58]] as const) {
    F.block(c + x, c + y, 5.6, 3, { z0: 0.4, h: 2.4, mat: MAT.boatWood, v: 0.9 + 0.2 * hash2(x, y), bevel: 0.35, edge: 0.3 }, a, 0.3);
  }
  yield;
  yield* net(F, c, [[-44, 14, 9], [-22, 20, 12], [-20, 42, 12], [-40, 42, 8]], 9, 8);
}
