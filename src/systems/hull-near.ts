// 画面ごとの船体の一覧（systems/wake-fx が作った時に置く。位置・向き・大きさは毎フレーム更新される物をそのまま読む）: 魚雷の命中の水柱（systems/water-spouts）が、当たった船体の舷側から立ち、船体に沿って広がるために使う。
// 見た目だけ。無い画面・遠い所では null。§7: 確保しない。
import type Phaser from 'phaser';
import type { HullWater } from './hull-water';

const lists = new WeakMap<Phaser.Scene, readonly HullWater[]>();

export function registerHulls(scene: Phaser.Scene, hulls: readonly HullWater[]): void {
  lists.set(scene, hulls);
}

const NONE: readonly HullWater[] = [];
/** この画面の船体の一覧（無ければ空） */
export function hullsOf(scene: Phaser.Scene): readonly HullWater[] {
  return lists.get(scene) ?? NONE;
}

/** 点 (x, y) が船体の上か、すぐ脇（船幅の 0.4 倍まで）にある船体。無ければ null */
export function hullAt(scene: Phaser.Scene, x: number, y: number): HullWater | null {
  const list = lists.get(scene);
  if (!list) return null;
  let best: HullWater | null = null;
  let least = Infinity;
  for (let i = 0; i < list.length; i++) {
    const h = list[i]!;
    const dx = x - h.x;
    const dy = y - h.y;
    const p = Math.abs(dx * h.fx + dy * h.fy);
    const q = Math.abs(dy * h.fx - dx * h.fy);
    if (h.alpha <= 0 || p > h.len * 0.55 || q > h.beam * 0.9 || q >= least) continue;
    least = q;
    best = h;
  }
  return best;
}
