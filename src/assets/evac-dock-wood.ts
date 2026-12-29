// ドックの崖の裾と上の木（v0.13.17 IP1。jp_03。Phaser に依らない）: まわりの陸の絵と同じ部品（assets/land-kit の琉球松・椎・下の茂み）を、同じ間隔・同じ順・同じ影で植える＝どこからがドックの絵か分からない。
// 林の縁は雑音でふぞろい。奥と左右の端では木をまばらにして、下の陸の絵の木と混ぜる（外の輪郭を作らない）。
import { EVAC_ART_SEED } from '../config/evac-art-config';
import { DOCK_PX_PER_M, PORTAL, WOOD, type DockSpec } from '../config/evac-dock-art-config';
import { PIECE_SHADOW_RGB, type PieceId } from '../config/land-kit-config';
import type { SeededRng } from '../core/rng';
import { OX } from './evac-dock-mouth';
import type { RockSheet } from './evac-rock';
import { LandKit } from './land-kit';
import { lerp, smooth } from './land-noise';
import { blit } from './land-sprite';

/** 部品は 3 つのドックで 1 回だけ作る（任務の絵を下ろす時に捨てる） */
let kit: LandKit | null = null;
export const dropDockKit = (): void => { kit = null; };

export function* dockWood(sh: RockSheet, d: DockSpec, rng: SeededRng): Generator<void> {
  const k = (kit ??= new LandKit(DOCK_PX_PER_M, EVAC_ART_SEED + 91)), s = DOCK_PX_PER_M;
  yield* k.need(WOOD.pieces, s, WOOD.leaf);
  const mid = d.portal === 'vault' ? PORTAL.back + 7 : WOOD.midM;
  /** 林の縁から奥へ m（崖と坑口の側は負） */
  const inside = (x: number, y: number): number => {
    const ax = Math.abs(x), edge = ax < OX + 8 ? mid : lerp(mid, WOOD.sideM, smooth(OX + 8, WOOD.sideX, ax));
    return y - edge + 26 * (sh.soft.at(x + 40, y * 0.6) - 0.5);
  };
  /** 絵の奥と左右の端 0〜1（1 はまばら＝下の陸の木に任せる） */
  const thin = (x: number, y: number): number => Math.max(smooth(74, 90, y + 18 * (sh.soft.at(x, y + 200) - 0.5)), smooth(94, 114, Math.abs(x) + 14 * (sh.soft.at(x + 300, y) - 0.5)));
  // 木の下の暗がり
  yield* sh.each(-124, 24, 124, 100, (x, y, o) => sh.over(o, PIECE_SHADOW_RGB, 0.5 * smooth(-2, 9, inside(x, y)) * (1 - thin(x, y))));
  const plant = (id: PieceId, x: number, y: number, long: boolean): void => {
    const p = k.get(id, s, WOOD.leaf);
    blit(sh.out, p.sprites[Math.floor(rng.next() * p.sprites.length)]!, (x - sh.x0) * s, (y - sh.y0) * s, long);
  };
  // 下の茂み → 高い木（陸の絵と同じく右下から）
  for (const [cell, tall] of [[7.5, false], [10, true]] as const) for (let j = Math.floor(92 / cell); j * cell > 26; j--) {
    for (let i = Math.floor(116 / cell); i * cell > -116; i--) {
      const x = (i + rng.next() - 0.5) * cell, y = (j + rng.next() - 0.5) * cell, e = inside(x, y), u = rng.next(), v = rng.next();
      if (Math.abs(x) > 113 || y > 91) continue; // 葉と影が絵の端で切れない
      if (e < (tall ? 5 : 0)) { // 崖の棚の低い木
        if (!tall && e > -30 && y > 34 + 0.12 * Math.abs(x) && u < 0.34 * smooth(-30, -4, e) && !(Math.abs(x) < OX + 14 && y < mid + 2)) plant('fukugi', x, y, true);
      } else if (u > thin(x, y)) plant(!tall ? 'under' : v < 0.56 + 0.8 * (sh.soft.at(x * 0.4, y * 0.4) - 0.5) ? 'ryuPine' : 'itajii', x, y, !tall);
    }
    yield;
  }
}
