// 岸の 75 mm の砲座（us_03）を立体で置く: 椰子の丸太で土を留めた丸い穴・外の土の堤・海の側の低い土嚢・後ろの出入りの口・丸太の屋根の弾薬の穴・切った葉の擬装と椰子の木。
// 砲は木の車輪・防盾・2 本の管の脚の軽い砲（脚の後ろに駐鋤）。形の確かめと設計の分かれは config/battery-art-config の頭。単位は m・海＝北が上。Phaser に依らない。
import type { BatteryLook } from '../config/battery-art-config';
import { BATTERY_CUT_FRONDS, BATTERY_PALMS, batteryDir } from './battery-shape';
import { MAT, type ReliefField } from './relief-field';
import { hash2, softNoise } from './relief-noise';
import { clods, placeHeap, ramp } from './relief-heap';
import { placeFrond, placePalm } from './relief-palm';
import type { Steps } from './steps';

/** 穴の半径・丸太の壁の半径 */
const PIT_R = 25;
const LOG_R = 28.6;

/** 丸太 1 本（両端に明るい切り口） */
function log(F: ReliefField, x0: number, y0: number, x1: number, y1: number, r: number, z: number, v: number): void {
  F.rod(x0, y0, x1, y1, r, r * 0.92, z, z, MAT.wood, v);
  const l = Math.hypot(x1 - x0, y1 - y0) || 1;
  const [ux, uy] = [(x1 - x0) / l, (y1 - y0) / l];
  for (const [x, y, s] of [[x0, y0, -1], [x1, y1, 1]] as const) F.rod(x + ux * s * r * 0.55, y + uy * s * r * 0.55, x + ux * s * r * 0.8, y + uy * s * r * 0.8, r * 0.7, r * 0.6, z + 0.35, z + 0.2, MAT.house, 0.92);
  F.line(x0, y0, x1, y1, 0.3, 0.78, 0, MAT.wood);
}

/** 盛り土 */
export function* fieldBank(F: ReliefField, c: number): Steps {
  // 土の堤: 丸太の壁の外に盛った土。海の側は低く、後ろの出入りの口は切れる。外の裾は草が戻りかけている
  yield* placeHeap(F, c, c, 58, (x, y, o) => {
    const d = Math.hypot(x, y);
    const n = clods(x, y, 5);
    const north = ramp(0.25, 0.85, -y / Math.max(1, d)); // 海の側
    const gate = 1 - ramp(0.93, 0.985, y / Math.max(1, d)); // 後ろの口
    const outer = 47 - 5 * north + (n - 0.5) * 15;
    const h = (6.4 - 3 * north) * gate * ramp(27.5, 30.5, d) * (1 - ramp(33, outer, d)) ** 0.8;
    o[0] = h * (0.72 + 0.62 * n) + (h > 0.3 ? (softNoise(x * 1.4, y * 1.4) - 0.5) * 0.7 : 0);
    const grass = ramp(0.42, 0.66, softNoise(x * 0.24 + 70, y * 0.24 + 31) + (d - 38) * 0.025);
    o[1] = grass > 0.5 ? MAT.bulge : MAT.lino;
    o[2] = 0.72 + 0.62 * softNoise(x * 0.6 + 3, y * 0.6 + 50);
  });
}

export function* fieldBase(F: ReliefField, c: number): Steps {
  // 踏み固めた砂の床
  F.disc(c, c, LOG_R - 0.4, LOG_R - 0.4, { z0: 0, h: 5, mat: MAT.lino, bevel: 0.4, wall: 0.5, floor: 0.5, floorMat: MAT.steelDeck });
  F.block(c, c + 31, 11, 16, { z0: 0, h: 5.5, mat: MAT.lino, bevel: 0.4, wall: 0.4, floor: 0.6, floorMat: MAT.steelDeck, v: 0.92 }, 0, 3);
  for (let i = 0; i < 26; i++) {
    const [ux, uy] = batteryDir(hash2(i, 21) * 360);
    const q = PIT_R * Math.sqrt(hash2(i, 22));
    F.stain(c + ux * q, c + uy * q, 3 + 5 * hash2(i, 23), 2.4 + 3 * hash2(i, 24), hash2(i, 25) > 0.45 ? 0.8 : 1.14, MAT.steelDeck);
  }
  yield;
  for (const s of [-1, 1]) { // 脚の駐鋤が回った溝・車輪の跡
    for (let k = 0; k < 14; k++) {
      const [a, b] = [batteryDir(180 + (k - 7) * 9), batteryDir(180 + (k - 6) * 9)];
      const r = 21 + s * 1.1;
      F.line(c + a[0] * r, c + a[1] * r, c + b[0] * r, c + b[1] * r, 0.8, s > 0 ? 0.72 : 1.14, 0, MAT.steelDeck);
    }
  }
  yield;
  // 丸太の壁: 左右と後ろに 2 段（継ぎ目をずらす）・内側に立つ杭
  for (const tier of [0, 1]) {
    for (let i = 0; i < 9; i++) {
      for (const s of [-1, 1]) {
        const a0 = 52 + i * 13 + tier * 5;
        if (a0 + 13.6 > 172) continue;
        const [p, q] = [batteryDir(s * a0), batteryDir(s * (a0 + 13.6))];
        const r = LOG_R + tier * 1.7;
        log(F, c + p[0] * r, c + p[1] * r, c + q[0] * r, c + q[1] * r, 1.5 - tier * 0.15, 4 + tier * 2.2, 0.86 + 0.3 * hash2(i * s, tier + 31));
        if (tier === 0 && i % 2 === 0) F.disc(c + p[0] * (r - 1.9), c + p[1] * (r - 1.9), 0.95, 0.95, { z0: 0, h: 7.4, mat: MAT.house, v: 0.8, bevel: 0.3 });
      }
    }
  }
  for (const s of [-1, 1]) log(F, c + s * 6.2, c + 27, c + s * 7, c + 38, 1.4, 5.4, 1);
  yield;
  // 海の側の低い土嚢（砲身はこの上を回る）
  for (const tier of [0, 1]) {
    const n = 15 - tier;
    for (let i = 0; i < n; i++) {
      const deg = -52 + (104 * (i + 0.5 + tier * 0.5)) / 15;
      const [ux, uy] = batteryDir(deg);
      const r = LOG_R + 0.6 + tier * 1.6;
      F.block(c + ux * r, c + uy * r, 5.4, 3.5 - tier * 0.6, { z0: tier * 1.6, h: 3 , mat: MAT.hatch, v: 0.82 + 0.34 * hash2(i, tier + 41), bevel: 1.3, drop: 1.6 }, deg + 6 * hash2(i, 43) - 3, 1.1);
    }
  }
  yield;
  // 丸太の屋根の弾薬の穴（後ろの左）と、箱と並べた弾（後ろの右）
  for (let i = 0; i < 9; i++) {
    const x = c - 27 + i * 2.3;
    F.rod(x, c + 21 + i * 1.3, x + 5, c + 32 + i * 1.1, 1.2, 1.1, 8.2, 8.4, MAT.wood, 0.8 + 0.36 * hash2(i, 51));
  }
  F.disc(c - 24, c + 31, 7.5, 5.5, { z0: 6, h: 5, mat: MAT.lino, bevel: 5, drop: 4 });
  for (const [x, y, a] of [[17, 17.5, 32], [20.5, 13, 22], [14, 21.4, 48]] as const) {
    F.block(c + x, c + y, 6, 3.6, { z0: 0.5, h: 2.6, mat: MAT.boatWood, bevel: 0.35, edge: 0.3 }, a, 0.3);
    const r = (a * Math.PI) / 180;
    for (const e of [-1.6, 1.6]) F.line(c + x + Math.cos(r) * e - Math.sin(r) * -1.7, c + y + Math.sin(r) * e + Math.cos(r) * -1.7, c + x + Math.cos(r) * e - Math.sin(r) * 1.7, c + y + Math.sin(r) * e + Math.cos(r) * 1.7, 0.5, 0.6);
  }
  // 擬装: 切った葉を堤に掛け、椰子の木が左右と後ろから覆う
  for (const [i, [deg, q, len, off]] of BATTERY_CUT_FRONDS.entries()) {
    yield;
    const [ux, uy] = batteryDir(deg);
    placeFrond(F, c + ux * q - Math.cos(((deg + off - 90) * Math.PI) / 180) * len * 0.5, c + uy * q - Math.sin(((deg + off - 90) * Math.PI) / 180) * len * 0.5, 8.6, ((deg + off - 90) * Math.PI) / 180, len, hash2(i, 61) - 0.5, 2.4, 0.86 + 0.4 * hash2(i, 63), i % 4 === 1 ? MAT.bag : MAT.canvas);
  }
  for (const [deg, q, len, seed] of BATTERY_PALMS) {
    const [ux, uy] = batteryDir(deg);
    placePalm(F, c + ux * q, c + uy * q, 13 + 3 * hash2(seed, 71), len, seed);
    yield;
  }
}

/** 砲架: 木の車輪・車軸・前に立つ防盾・揺架・2 本の管の脚と駐鋤 */
export function fieldMount(F: ReliefField, cx: number, cy: number, l: BatteryLook): void {
  for (const s of [-1, 1]) {
    F.rod(cx + s * 3.4, cy - 1, cx + s * 2.8, cy + l.tail - 2.4, 1.6, 1.3, 3.6, 1.8, MAT.mount, 1.3);
    F.block(cx + s * 9.6, cy + 2.4, 4.2, 19, { z0: 0.4, h: 7.4, mat: MAT.dark, v: 1.05, bevel: 1.6, drop: 3 }, 0, 2); // 車輪（上から見た太い帯・鉄の輪の縁・桟）
    for (let i = -3; i <= 3; i++) F.line(cx + s * 9.6 - 1.9, cy + 2.4 + i * 2.6, cx + s * 9.6 + 1.9, cy + 2.4 + i * 2.6, 0.55, 0.6);
    for (const e of [-1, 1]) F.line(cx + s * 9.6 + e * 1.45, cy - 6, cx + s * 9.6 + e * 1.45, cy + 10.8, 0.5, 1.6);
    F.disc(cx + s * 12.2, cy + 2.4, 1.3, 1.8, { z0: 3, h: 3.2, mat: MAT.roof, bevel: 0.6 });
  }
  F.block(cx, cy + l.tail - 2.2, 8.6, 3, { z0: 0.6, h: 3, mat: MAT.mount, v: 1.3, bevel: 0.8, edge: 0.3 }, 0, 0.6);
  F.rod(cx - 3, cy + 13.5, cx + 3, cy + 13.5, 0.9, 0.9, 3, 3, MAT.mount, 1.2);
  F.rod(cx - 11, cy + 2.4, cx + 11, cy + 2.4, 1.4, 1.4, 3.8, 3.8, MAT.mount, 1.1);
  F.block(cx, cy + 2, 7.2, 17, { z0: 2, h: 4.6, mat: MAT.mount, v: 1.3, bevel: 0.9, edge: 0.2 }, 0, 1);
  // 防盾: 車輪の前に立つ平らな板。左右の袖はわずかに引く（引きすぎると飛行機の翼に見える）
  F.prism([[cx - 6.6, cy - 10.6], [cx + 6.6, cy - 10.6], [cx + 6.6, cy - 6.6], [cx - 6.6, cy - 6.6]], { z0: 1, h: 6, mat: MAT.turret, bevel: 0.6, drop: 1, facet: true, edge: 0.3, slope: 0.7, slopeAt: cy - 10.6, cap: 9.4 });
  for (const s of [-1, 1]) {
    F.prism([[cx + s * 6, cy - 10.6], [cx + s * 14.6, cy - 9.4], [cx + s * 14.6, cy - 5.6], [cx + s * 6, cy - 6.6]], { z0: 1, h: 5.6, mat: MAT.turret, v: 0.93, bevel: 0.6, drop: 1, facet: true, edge: 0.3, slope: 0.7, slopeAt: cy - 10.6, cap: 9 });
    F.line(cx + s * 6.3, cy - 10.4, cx + s * 6.3, cy - 6.4, 0.6, 0.45);
  }
  F.disc(cx - 5.2, cy + 1, 1.5, 1.5, { z0: 4, h: 4.8, mat: MAT.roof, bevel: 0.5 }); // 照準器
}

/** 砲身: 尾栓・被筒・細くなる砲身・砲口の輪 */
export function fieldBarrel(F: ReliefField, cx: number, cy: number, l: BatteryLook): void {
  const tip = cy - l.gunLen;
  F.block(cx, cy + l.breech - 3.2, 7.4, 6, { z0: 5, h: 5.2, mat: MAT.roof, v: 1.05, bevel: 1, facet: true, edge: 0.3 }, 0, 1.2);
  F.rod(cx, cy + l.breech - 4, cx, cy - 14, 3.4, 3.1, 7.4, 7.4, MAT.barrel, 0.92);
  F.rod(cx, cy - 13, cx, tip + 3, 2.6, 2.15, 7.4, 7.4, MAT.barrel, 1.04);
  F.rod(cx, tip + 5, cx, tip + 2.9, 2.9, 2.9, 7.4, 7.4, MAT.barrel, 1);
  F.line(cx - 3.6, cy - 13.8, cx + 3.6, cy - 13.8, 0.8, 0.5);
  F.line(cx - 1.8, tip + 0.6, cx + 1.8, tip + 0.6, 1.1, 0.25);
}
