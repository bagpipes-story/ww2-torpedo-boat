// 沿岸砲の砲台と砲を立体で置く（高さの地図 relief-field へ。艦と同じ描き方）: 土を盛った堤・2 段に積んだ土嚢の輪（後ろに出入りの口）・コンクリートの床と一段低い砲の座・軌条の輪・弾薬の置き場・外の草木と擬装の塊。
// 砲は敵の艦の主砲と同じ赤の系統の装甲（回る絵）＝土の色の中で一番明るく、敵と読める。形の置き方は assets/battery-shape（真上から・海＝北が上・単位 m）。Phaser に依らない。
import {
  ART_SEED_BATTERY, BATTERY_BAG_RING_R, BATTERY_GUN_LEN_M, BATTERY_GUN_TAIL_M, BATTERY_GUN_W_M, BATTERY_MATS, BATTERY_MUZZLE_W_M, BATTERY_PAD_R, BATTERY_PIT_R, BATTERY_RAIL_R, BATTERY_SHIELD_R,
} from '../config/blast-art-config';
import { RELIEF_PALETTES, SHORE_GUN_COLORS, type MatColor } from '../config/relief-art-config';
import { batteryBags, batteryNet } from './battery-shape';
import type { ReliefWork } from './relief-bake';
import { maskDistance, newDistance } from './relief-edge';
import { MAT, ReliefField } from './relief-field';
import { hash2 } from './relief-noise';

/** 敵の素材の表の、陸の物だけを土・土嚢・コンクリート・草木に替えた表 */
function landPalette(): readonly MatColor[] {
  const p = RELIEF_PALETTES.enemy.slice();
  for (const [k, c] of Object.entries(BATTERY_MATS)) p[MAT[k as keyof typeof MAT]] = c;
  return p;
}
/** 回る砲の表: 装甲と砲身を深い赤に */
function gunPalette(): readonly MatColor[] {
  const p = landPalette().slice();
  for (const [k, c] of Object.entries(SHORE_GUN_COLORS)) p[MAT[k as keyof typeof SHORE_GUN_COLORS]] = c;
  return p;
}
const done = (F: ReliefField): ReliefWork => {
  const dist = newDistance(F);
  maskDistance(F, dist);
  return { F, dist };
};

/** 砲台（一辺 size m の正方形の真ん中） */
export function reliefBatteryBase(size: number, d: number, w: number, h: number, pad: number): ReliefWork {
  const F = new ReliefField(w, h, d, pad, landPalette());
  const c = size / 2;
  const net = batteryNet(ART_SEED_BATTERY);
  const blob = (x: number, y: number, r: number, k: number, z: number): void => {
    F.disc(c + x, c + y, r, r * 0.92, { z0: z, h: 3 + r * 0.24, mat: MAT.canvas, v: 0.8 + 0.2 * k, bevel: r * 0.9, drop: 2.6 + r * 0.2 });
    for (let i = 0; i < 4; i++) { // 葉の塊のでこぼこ
      const a = hash2(Math.round(x * 7) + i, Math.round(y * 5)) * Math.PI * 2;
      const q = r * (0.3 + 0.28 * hash2(i, Math.round(x * 3)));
      F.disc(c + x + Math.cos(a) * r * 0.46, c + y + Math.sin(a) * r * 0.46, q, q, { z0: z, h: 4.2 + r * 0.3, mat: MAT.canvas, v: 0.76 + 0.34 * hash2(i, k), bevel: q * 0.9, drop: 2.4 });
    }
  };
  for (const b of net) blob(b.x, b.y, b.r * 0.94, b.color, 0);
  // 土の堤 → 土嚢 2 段 → コンクリートの胸壁と床
  const R = BATTERY_BAG_RING_R;
  F.disc(c, c, R + 6.5, R + 6.5, { z0: 0, h: 3.2, mat: MAT.wood, bevel: 8, drop: 3 });
  for (const tier of [0, 1]) for (const b of batteryBags()) {
    const k = 1 - tier * 0.045;
    const turn = tier * 0.07; // 上の段は半分ずらす
    const [x, y] = [(b.x * Math.cos(turn) - b.y * Math.sin(turn)) * k, (b.x * Math.sin(turn) + b.y * Math.cos(turn)) * k];
    if (tier === 1 && y > R * 0.72) continue;
    F.block(c + x, c + y, b.len * 0.96, b.thick * (tier ? 0.66 : 0.92), { z0: 1, h: 4.2 + tier * 2.2, mat: MAT.hatch, v: 0.9 + 0.2 * hash2(Math.round(b.ang * 20), tier), bevel: 1.9, drop: 2 }, ((b.ang + turn) * 180) / Math.PI, 1.6);
  }
  F.disc(c, c, BATTERY_PAD_R, BATTERY_PAD_R, { z0: 0, h: 7.4, mat: MAT.house, bevel: 0.7, edge: 0.24, wall: 2.6, floor: 3, floorMat: MAT.steelDeck });
  F.disc(c, c, BATTERY_PIT_R, BATTERY_PIT_R, { z0: 2, h: 1.7, mat: MAT.house, v: 0.8, bevel: 0.4, wall: 1.6, floor: 0.4, floorMat: MAT.steelDeck });
  F.disc(c, c, BATTERY_RAIL_R, BATTERY_RAIL_R, { z0: 2, h: 1.5, mat: MAT.dark, v: 1.6, bevel: 0.3, wall: 1, floor: 0.4, floorMat: MAT.steelDeck });
  // 床の継ぎ目・弾薬の置き場（後ろの左右と真後ろの口の両脇）
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    F.line(c + Math.cos(a) * BATTERY_PIT_R, c + Math.sin(a) * BATTERY_PIT_R, c + Math.cos(a) * (BATTERY_PAD_R - 2.6), c + Math.sin(a) * (BATTERY_PAD_R - 2.6), 0.5, 0.7);
  }
  for (const s of [-1, 1]) {
    F.block(c + s * 9, c + 23.4, 8, 4.6, { z0: 3, h: 2.6, mat: MAT.boatWood, bevel: 0.5, edge: 0.2 }, s * 20, 0.4);
    for (let i = 0; i < 4; i++) F.rod(c + s * (20.5 + (i % 2) * 0.4), c + 9 + i * 1.9, c + s * 25, c + 7.6 + i * 1.9, 0.8, 0.5, 4, 4, MAT.barrel, 0.92); // 並べた砲弾
  }
  // 陸の側の擬装の網（土嚢に掛かる）
  for (const b of net) if (b.y > 24) blob(b.x * 0.9, b.y * 0.9, b.r * 0.6, b.color, 3);
  return done(F);
}

/** 回る砲: 面取りの装甲の箱・太い砲身と制退器・後ろの尾栓。上が砲口・回り軸は箱の中心（原点の y は battery-art の gunOriginY） */
export function reliefBatteryGun(width: number, d: number, w: number, h: number, pad: number): ReliefWork {
  const F = new ReliefField(w, h, d, pad, gunPalette());
  const cx = width / 2;
  const cy = BATTERY_GUN_LEN_M + 0.5;
  const [R, r] = [BATTERY_SHIELD_R, BATTERY_GUN_W_M / 2];
  F.rod(cx, cy, cx, cy + BATTERY_GUN_TAIL_M - 2.6, 2.6, 2.3, 5, 5, MAT.barrel, 0.9);
  F.block(cx, cy + BATTERY_GUN_TAIL_M - 2.4, 7, 4, { z0: 2, h: 5.6, mat: MAT.mount, bevel: 1, facet: true, edge: 0.2 }, 0, 1);
  F.rod(cx, cy - R * 0.6, cx, 22, r * 1.1, r, 6.4, 6.8, MAT.barrel, 0.96);
  F.rod(cx, 23, cx, 5, r * 0.86, r * 0.74, 6.8, 7.2, MAT.barrel, 1.04);
  F.rod(cx, 4.6, cx, 2.2, BATTERY_MUZZLE_W_M / 2, BATTERY_MUZZLE_W_M / 2, 7, 7, MAT.barrel, 0.86);
  F.line(cx - 3.4, 3.6, cx + 3.4, 3.6, 0.7, 0.4);
  const [y0, y1] = [cy - R + 0.4, cy + R - 0.4];
  F.prism([[cx - R * 0.56, y0], [cx + R * 0.56, y0], [cx + R * 0.98, cy - R * 0.3], [cx + R * 0.98, cy + R * 0.42], [cx + R * 0.6, y1], [cx - R * 0.6, y1], [cx - R * 0.98, cy + R * 0.42], [cx - R * 0.98, cy - R * 0.3]],
    { z0: 1, h: 5, mat: MAT.turret, bevel: 2.6, drop: 2.8, facet: true, edge: 0.22, slope: 0.6, slopeAt: y0, cap: 10 });
  F.rod(cx, cy - R + 1, cx, cy - R - 3, r * 1.7, r * 1.3, 6.2, 6.4, MAT.bag);
  F.line(cx - R * 0.7, cy + 1.6, cx + R * 0.7, cy + 1.6, 0.5, 0.66, -0.1);
  for (const s of [-1, 1]) F.block(cx + s * R * 0.5, cy - 1.6, 2.2, 2.6, { z0: 7, h: 4, mat: MAT.roof, v: 0.84, bevel: 0.5 }, 0, 0.5);
  F.disc(cx, cy + R * 0.5, 1.7, 1.7, { z0: 7, h: 4, mat: MAT.roof, bevel: 0.7, dome: 0.4 });
  return done(F);
}
