// ストアの図の艇の置き方（v0.13.7。v0.13.9 から 1 隻だけ＝主力の Elco 80 の形）: 横から見た形の表。描き方は assets/store-boat-paint。何も import しない。
// 単位は艇の長さ 800（1 単位 約 3 cm）・原点は艇尾の喫水線・y は上へ。位置と形は見分けの決まりに寄せた推定（図面の再現ではない）:
// 角のある操舵室・連装の機銃の銃座は操舵室の前と後ろに 1 つずつ・魚雷は架台。

type P = readonly [x: number, y: number];
export interface BoatPlan {
  /** 船体の地の色と操舵室の色 */
  readonly hull: number;
  readonly house: number;
  /** 艇首の線（甲板の先 798 から喫水線へ。3 次の曲線の 2 つの引きと終わり） */
  readonly stem: readonly [P, P, P];
  /** 操舵室の塊（奥から手前へ） */
  readonly blocks: readonly (readonly P[])[];
  /** 屋根の縁に当たる灯りの線 */
  readonly eaves: readonly (readonly [P, P])[];
  /** 窓 [x, y（上端）, 幅, 高さ] */
  readonly windows: readonly (readonly [number, number, number, number])[];
  /** 風防 */
  readonly screen: readonly P[];
  /** 銃座 [x, 床の y, 向き（1 ＝艇首へ）] */
  readonly tubs: readonly (readonly [number, number, 1 | -1])[];
  /** 艦橋の 2 人の足元 [x, y, 倍率] */
  readonly men: readonly (readonly [number, number, number])[];
}

export const BOAT_PLAN: BoatPlan = {
  hull: 0x3b4a57,
  house: 0x566672,
  stem: [[786, 72], [758, 28], [734, 0]],
  blocks: [
    [[322, 54], [329, 100], [406, 106], [406, 54]],
    [[476, 58], [480, 112], [497, 111], [563, 102], [588, 70], [588, 58]],
    [[399, 56], [403, 133], [479, 135], [499, 109], [499, 56]],
  ],
  eaves: [[[330, 100], [404, 106]], [[404, 133], [478, 135]], [[499, 110.5], [562, 102]]],
  windows: [[340, 92, 17, 9], [368, 94, 17, 9], [514, 98, 17, 10], [540, 95, 14, 10], [420, 98, 13, 13]],
  screen: [[470, 146], [494, 112], [486, 110], [462, 146]],
  tubs: [[298, 60, -1], [518, 78, 1]],
  men: [[430, 127, 0.92], [456, 127, 0.86]],
};
