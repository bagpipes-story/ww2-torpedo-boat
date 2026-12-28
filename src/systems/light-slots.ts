// 火の光の枠の読み口（v0.13.16）: 戦闘の光（砲口・爆発・命中・燃える船体）の持ち主は systems/light-fx だけ。光を絵にする側（海＝systems/sea-light の addSeaLights・船体＝systems/hull-lights）は、この枠を毎フレーム読むだけ
// ＝同じ砲口が 2 通りの模様で 2 回海を照らさない。配列は作る時に 1 回だけ（読む側も書く側も確保しない）。Phaser に依らない。

/** 光の種類（船体に当てる側が、届く高さと冷める色を選ぶ）: 大きい爆発・小さい爆発と命中・主砲の砲口・ほかの砲口と機銃・燃え続ける火・水の中の爆発 */
export const LIGHT_KIND = { blast: 0, pop: 1, mainGun: 2, gun: 3, fire: 4, deep: 5 } as const;
export type LightKind = (typeof LIGHT_KIND)[keyof typeof LIGHT_KIND];

export interface LightSlots {
  /** 枠の数（now が 0 の枠は消えている） */
  readonly n: number;
  /** 中心（世界の m）・届く半径 m */
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly r: Float32Array;
  /** 細長い光（燃える船体）: 短い半径 ÷ 長い半径（丸い光は 1）と、長い半径の向き（世界の単位ベクトル） */
  readonly squash: Float32Array;
  readonly dx: Float32Array;
  readonly dy: Float32Array;
  /** 色 0xrrggbb・今の明るさ 0〜1（またたき・昼の弱めも入った値） */
  readonly rgb: Uint32Array;
  readonly now: Float32Array;
  readonly kind: Uint8Array;
  /** 冷め具合 0〜1（ともった時 0・消える時 1。燃え続ける火は 0）と、船体を照らす灯の点（燃える艦は一番大きい炎の所。ほかは中心と同じ） */
  readonly u: Float32Array;
  readonly hx: Float32Array;
  readonly hy: Float32Array;
}
