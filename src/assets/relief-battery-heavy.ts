// 21 cm の重い砲座（us_07）を立体で置く: 造りかけのコンクリートの砲座（八角の床・厚い胸壁と砲弾の入る凹み・屋根の無い掩体の袖壁と型枠・後ろの土をかぶせた弾薬庫）と、棒で張った擬装網。
// 砲は回る台・長い桁の架台・歩み板・装填の台の上に、段のついた長い砲身と砲口制退器。形の確かめと設計の分かれは config/battery-art-config の頭。1 単位＝1.6 m・海＝北が上。Phaser に依らない。
import type { BatteryLook } from '../config/battery-art-config';
import { batteryDir } from './battery-shape';
import { MAT, type ReliefField } from './relief-field';
import { clods, placeHeap, ramp } from './relief-heap';
import { hash2, softNoise } from './relief-noise';
import type { Steps } from './steps';

const WALL_IN = 30;
const WALL_OUT = 37.5;

/** 八角の輪の角（22.5° ずらして海に平らな面を向ける） */
const corner = (c: number, r: number, k: number): [number, number] => {
  const [ux, uy] = batteryDir(22.5 + k * 45);
  return [c + (ux * r) / Math.cos(Math.PI / 8), c + (uy * r) / Math.cos(Math.PI / 8)];
};

/** 張った擬装網: 四隅の内に編んだ綱と、間引いて結んだ布切れ（下が透ける＝影も網の目に落ちる） */
export function* net(F: ReliefField, c: number, q: readonly (readonly [number, number, number])[], nu = 13, nv = 9): Steps {
  const at = (u: number, v: number): [number, number, number] => {
    const m = (i: 0 | 1 | 2): number => (q[0]![i] * (1 - u) + q[1]![i] * u) * (1 - v) + (q[3]![i] * (1 - u) + q[2]![i] * u) * v;
    return [c + m(0), c + m(1), m(2) - 5.5 * u * (1 - u) * v * (1 - v) * 4];
  };
  for (let i = 0; i <= nu; i++) { for (let j = 0; j <= nv; j++) {
    const a = at(i / nu, j / nv);
    if (i < nu) {
      const b = at((i + 1) / nu, j / nv);
      F.rod(a[0], a[1], b[0], b[1], 0.24, 0.24, a[2], b[2], MAT.bag, 0.9);
    }
    if (j < nv) {
      const b = at(i / nu, (j + 1) / nv);
      F.rod(a[0], a[1], b[0], b[1], 0.24, 0.24, a[2], b[2], MAT.bag, 0.9);
    }
    if (i < nu && j < nv && hash2(i + 3, j + 17) > 0.34) {
      const m = at((i + 0.5) / nu, (j + 0.5) / nv);
      const t = hash2(i, j + 5);
      F.block(m[0], m[1], 2.6 + 2 * t, 1.5 + 1.1 * hash2(j, i), { z0: m[2] - 0.4, h: 0.9, mat: t > 0.72 ? MAT.bag : MAT.canvas, v: 0.78 + 0.5 * hash2(i + 7, j), bevel: 0.5 }, t * 180, 0.7);
    }
  } yield; }
  for (const [x, y, z] of q) F.disc(c + x, c + y, 0.7, 0.7, { z0: 0, h: z + 1.2, mat: MAT.wood, bevel: 0.3 });
}

/** 盛り土 */
export function* heavyBank(F: ReliefField, c: number): Steps {
  // 胸壁に寄せた土と、弾薬庫にかぶせた土（海の側は低く、後ろは厚い。裾は草）
  yield* placeHeap(F, c, c, 60, (x, y, o) => {
    const d = Math.hypot(x, y);
    const n = clods(x, y, 9);
    const north = ramp(0.2, 0.8, -y / Math.max(1, d));
    const wall = (6.2 - 3.4 * north) * ramp(35, 37, d) * (1 - ramp(39, 52 - 4 * north + (n - 0.5) * 14, d)) ** 0.8;
    const ex = Math.hypot(x / 29, (y - 48) / 12.5) + (n - 0.5) * 0.3;
    const h = Math.max(wall * (0.7 + 0.6 * n), 8.6 * (1 - ramp(0.55, 1.05, ex)));
    o[0] = h > 0.1 ? h + (softNoise(x * 1.3, y * 1.3) - 0.5) * 0.8 : 0;
    const grass = softNoise(x * 0.2 + 7, y * 0.2 + 13) * 0.8 + ramp(38, 50, d) * 0.35;
    o[1] = grass > 0.52 ? MAT.bulge : MAT.lino;
    o[2] = 0.74 + 0.56 * softNoise(x * 0.6 + 3, y * 0.6 + 50);
  });
}

export function* heavyBase(F: ReliefField, c: number): Steps {
  F.block(c, c + 47, 40, 15, { z0: 0, h: 9.6, mat: MAT.house, v: 0.86, bevel: 1.2, facet: true, edge: 0.2 }, 0, 3);
  yield;
  yield* placeHeap(F, c - 2, c + 48, 20, (x, y, o) => { // 屋根にかぶせた土と草（縁のコンクリートがところどころ見える）
    const n = clods(x, y, 31);
    const q = Math.max(Math.abs(x) / 17, Math.abs(y + 0.4) / 6.4) + (n - 0.5) * 0.75;
    o[0] = q < 0.95 && x < 15 ? 9.5 + 2.2 * (1 - q) + softNoise(x * 1.2, y * 1.2) * 0.9 : 0;
    o[1] = softNoise(x * 0.3 + 5, y * 0.4 + 2) > 0.42 ? MAT.bulge : MAT.lino;
    o[2] = 0.7 + 0.5 * softNoise(x * 0.7, y * 0.7 + 9);
  });
  F.block(c + 16.4, c + 46.5, 3.6, 3.6, { z0: 8, h: 4, mat: MAT.house, bevel: 0.4, edge: 0.3, wall: 0.8, floor: 1, floorMat: MAT.boot }); // 換気の口
  yield;
  // 造りかけの掩体の袖壁（屋根は無い）: 頂の鉄筋・外の型枠の板・打ち継ぎの線
  for (const s of [-1, 1]) {
    F.block(c + s * 41.5, c + 9, 8.4, 36, { z0: 0, h: 11, mat: MAT.house, v: 0.95, bevel: 0.5, edge: 0.22 }, 0, 0.6);
    for (let i = 0; i < 8; i++) {
      const y = c - 6.6 + i * 4.4;
      for (const e of [-2.6, 2.6]) { // 頂から突き出た鉄筋（少しずつ曲がっている）
        const [x, a] = [c + s * 41.5 + e, hash2(i * 3 + e, s + 5) * 6.28];
        F.rod(x, y, x + Math.cos(a) * 1.7, y + Math.sin(a) * 1.7, 0.26, 0.2, 11.4, 13.4, MAT.dark, 1.25);
      }
      if (i % 2 === 0) F.line(c + s * 41.5 - 4.2, y + 2, c + s * 41.5 + 4.2, y + 2, 0.45, 0.78, -0.2, MAT.house);
    }
    for (let i = 0; i < 6; i++) F.block(c + s * 46.6, c - 5 + i * 5.7, 1.3, 5.2, { z0: 0, h: 9 - 2.4 * hash2(i, s + 11), mat: MAT.wood, v: 0.8 + 0.4 * hash2(i, s + 13), bevel: 0.2 });
  }
  // 八角の床と、海の側が低い厚い胸壁
  yield;
  F.prism(Array.from({ length: 8 }, (_, k) => corner(c, WALL_OUT, k)), { z0: 0, h: 1.6, mat: MAT.house, v: 0.92, bevel: 0.5 });
  F.prism(Array.from({ length: 8 }, (_, k) => corner(c, WALL_IN, k)), { z0: 0, h: 2, mat: MAT.house, wall: 0.3, floor: 1, floorMat: MAT.steelDeck });
  for (let k = 0; k < 8; k++) {
    const deg = 45 + k * 45;
    const front = deg === 360 || deg === 45 || deg === 315;
    const [i0, i1, o0, o1] = [corner(c, WALL_IN, k), corner(c, WALL_IN, k + 1), corner(c, WALL_OUT, k), corner(c, WALL_OUT, k + 1)];
    if (deg === 180) continue; // 後ろは弾薬庫への通路
    F.prism([i0, i1, o1, o0], { z0: 0, h: front ? 4 : 6.6, mat: MAT.house, v: front ? 1.04 : 1, bevel: 0.7, drop: 0.9, edge: 0.3 });
    if (front) continue;
    const [ux, uy] = batteryDir(deg);
    const r = WALL_IN + 1.5;
    for (const e of [-7, 7]) { // 砲弾の凹み（暗い口の中に弾の頭が並ぶ）
      const [x, y] = [c + ux * r - uy * e, c + uy * r + ux * e];
      F.block(x, y, 7.4, 3.8, { z0: 0, h: 6.7, mat: MAT.house, bevel: 0.2, wall: 0.5, floor: 1.6, floorMat: MAT.boot }, deg, 0.2);
      for (let i = -1; i <= 1; i++) F.disc(x - uy * i * 2, y + ux * i * 2, 0.8, 0.8, { z0: 1, h: 2.4, mat: MAT.dark, v: 1.7, bevel: 0.6 });
    }
  }
  yield;
  // 床の目地・歩いた跡・油の染み・台の輪の軌条とボルト
  for (let k = 0; k < 8; k++) {
    const [a, b] = [batteryDir(22.5 + k * 45), corner(c, WALL_IN - 0.6, k)];
    F.line(c + a[0] * 21, c + a[1] * 21, b[0], b[1], 0.55, 0.62, -0.15, MAT.steelDeck);
  }
  for (let i = 0; i < 22; i++) {
    const [ux, uy] = batteryDir(hash2(i, 21) * 360);
    const q = 14 + 15 * hash2(i, 22);
    F.stain(c + ux * q, c + uy * q, 2 + 5 * hash2(i, 23), 2 + 3 * hash2(i, 24), hash2(i, 25) > 0.4 ? 0.78 : 1.12, MAT.steelDeck);
  }
  yield;
  for (let i = 0; i < 46; i++) { // 胸壁と袖壁の雨だれ・欠け・型枠の跡
    const [ux, uy] = batteryDir(hash2(i, 61) * 360);
    const q = 31 + 12 * hash2(i, 62);
    F.stain(c + ux * q, c + uy * q, 1 + 3.4 * hash2(i, 63), 1 + 3 * hash2(i, 64), 0.68 + 0.4 * hash2(i, 65), MAT.house);
  }
  // 雨だれと苔: 壁の頂から外へ流れた暗い筋・打ち継ぎの線・右下の角の緑
  for (let i = 0; i < 64; i++) {
    const [ux, uy] = batteryDir(hash2(i, 71) * 360), q = 30.5 + 4 * hash2(i, 72), l = 2 + 4.5 * hash2(i, 73);
    F.line(c + ux * q, c + uy * q, c + ux * (q + l), c + uy * (q + l), 0.5 + 0.9 * hash2(i, 74), 0.66 + 0.24 * hash2(i, 75), -0.2, MAT.house, true);
  }
  for (const s of [-1, 1]) for (let i = 0; i < 16; i++) F.stain(c + s * 41.5 + 6.6 * (hash2(i, 81 + s) - 0.5), c - 8 + 34 * hash2(i, 83 + s), 1.2 + 2.6 * hash2(i, 85), 2 + 4 * hash2(i, 87), 0.62 + 0.3 * hash2(i, 89 + s), MAT.house);
  F.disc(c, c, 21.5, 21.5, { z0: 0.4, h: 1.5, mat: MAT.house, v: 0.84, bevel: 0.3, wall: 0.9, floor: 0.4, floorMat: MAT.steelDeck });
  F.disc(c, c, 17.8, 17.8, { z0: 0.4, h: 1.5, mat: MAT.dark, v: 1.25, bevel: 0.3, wall: 1.1, floor: 0.5, floorMat: MAT.steelDeck });
  for (let i = 0; i < 24; i++) {
    const [ux, uy] = batteryDir(i * 15 + 7);
    F.disc(c + ux * 20, c + uy * 20, 0.55, 0.55, { z0: 0.6, h: 1.2, mat: MAT.dark, v: 1.5, bevel: 0.3 });
  }
  yield;
  // 弾を運ぶ軌条が通路から弾薬庫へ
  F.block(c, c + 35.4, 11, 9, { z0: 0, h: 1.3, mat: MAT.steelDeck, v: 0.94, bevel: 0.3 });
  for (const e of [-1.7, 1.7]) F.rod(c + e, c + 23, c + e, c + 40, 0.35, 0.35, 1.3, 1.5, MAT.dark, 1.5);
  // 擬装網（後ろの右と左の袖に）と、資材: 型枠の板の山・袋の山
  yield* net(F, c, [[16, 20, 13], [52, 12, 11], [54, 46, 10], [20, 50, 14]]);
  yield* net(F, c, [[-54, 20, 10], [-26, 25, 13], [-24, 52, 14], [-52, 48, 9]]);
  for (let i = 0; i < 5; i++) F.block(c - 50 + i * 0.4, c - 18 + i * 1.5, 11, 1.2, { z0: 0, h: 1.4 + 0.5 * i, mat: MAT.wood, v: 0.86 + 0.3 * hash2(i, 91), bevel: 0.2 }, 6);
  for (let i = 0; i < 9; i++) F.block(c + 47 + (i % 3) * 3.4, c - 21 + Math.floor(i / 3) * 2.4, 3.1, 2.2, { z0: 0, h: 1.8 + hash2(i, 93), mat: MAT.hatch, v: 0.88 + 0.26 * hash2(i, 95), bevel: 0.8 }, 4 * hash2(i, 97), 0.5);
}

/** 架台: 回る台・2 本の深い桁・歩み板・装填の台と起重機 */
export function heavyMount(F: ReliefField, cx: number, cy: number, l: BatteryLook): void {
  F.disc(cx, cy, 12.4, 12.4, { z0: 0.4, h: 1.8, mat: MAT.steelDeck, bevel: 0.6, edge: 0.4 });
  for (let i = 0; i < 12; i++) {
    const [ux, uy] = batteryDir(i * 30);
    F.line(cx + ux * 5, cy + uy * 5, cx + ux * 11.8, cy + uy * 11.8, 0.45, 0.66, 0, MAT.steelDeck);
  }
  F.block(cx, cy + 11.5, 21, 15, { z0: 1.6, h: 1.6, mat: MAT.steelDeck, v: 1.2, bevel: 0.4, edge: 0.45 }, 0, 1.6); // 装填の台
  for (let i = 0; i < 6; i++) F.line(cx - 10, cy + 6 + i * 2.3, cx + 10, cy + 6 + i * 2.3, 0.4, 0.74, 0, MAT.steelDeck);
  for (const s of [-1, 1]) {
    F.prism([[cx + s * 4, cy - 11], [cx + s * 6.4, cy - 11], [cx + s * 8.6, cy - 4], [cx + s * 8.6, cy + 8], [cx + s * 7, cy + 17], [cx + s * 4, cy + 17]], { z0: 1.6, h: 6.6, mat: MAT.turret, bevel: 1, drop: 1.6, facet: true, edge: 0.3 }); // 桁
    F.disc(cx + s * 6.4, cy, 2.6, 3, { z0: 6, h: 4.4, mat: MAT.roof, bevel: 0.8, edge: 0.3 }); // 砲耳
    F.block(cx + s * 10.6, cy - 1.5, 3.4, 5, { z0: 2, h: 5, mat: MAT.turret, v: 0.9, bevel: 0.7, facet: true, edge: 0.3 }, 0, 0.7); // 照準の席
  }
  F.rod(cx + 8.4, cy + 15, cx + 2, cy + l.tail - 1.6, 0.7, 0.5, 8.6, 9.4, MAT.barrel); // 起重機の腕
  F.disc(cx + 8.4, cy + 15, 1.5, 1.5, { z0: 2, h: 7, mat: MAT.mount, v: 1.3, bevel: 0.5 });
  F.block(cx, cy - 9.6, 9, 3, { z0: 2, h: 5, mat: MAT.mount, v: 1.2, bevel: 0.7, facet: true, edge: 0.3 }, 0, 0.8);
}

/** 砲身: 太い尾栓・3 段に細くなる長い砲身・両脇の駐退復座の筒・穴の並ぶ砲口制退器 */
export function heavyBarrel(F: ReliefField, cx: number, cy: number, l: BatteryLook): void {
  const tip = cy - l.gunLen;
  F.block(cx, cy + l.breech - 3.4, 8.4, 6.4, { z0: 6, h: 7.4, mat: MAT.roof, v: 1.06, bevel: 1.2, facet: true, edge: 0.3 }, 0, 1.4);
  F.rod(cx, cy + l.breech - 6, cx, cy - 11, 3.5, 3.3, 8.6, 8.6, MAT.barrel, 0.88);
  F.rod(cx, cy - 10, cx, cy - 24, 2.6, 2.4, 8.8, 9, MAT.barrel, 0.98);
  F.rod(cx, cy - 23, cx, tip + 6, 1.95, 1.65, 9, 9.2, MAT.barrel, 1.08);
  for (const s of [-1, 1]) F.rod(cx + s * 2.1, cy + 3, cx + s * 2.1, cy - 15, 1.05, 1.05, 11.4, 11.4, MAT.turret, 1);
  F.block(cx, cy - 15, 7, 1.9, { z0: 8, h: 4.8, mat: MAT.roof, bevel: 0.6 }, 0, 0.6);
  F.rod(cx, tip + 7.2, cx, tip + 2.9, 2.6, 2.6, 9.2, 9.2, MAT.barrel, 1);
  for (let i = 0; i < 3; i++) F.line(cx - 2.8, tip + 2.7 + i * 2, cx + 2.8, tip + 2.7 + i * 2, 0.7, 0.36);
  F.stain(cx, tip + 3, 4, 8, 0.72); // 砲口の煤
}
