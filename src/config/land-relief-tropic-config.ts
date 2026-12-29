// 熱帯の島の丘の形（v0.13.17。assets/land-spine が高さを計算する）: 長い尾根と、そこから枝分かれする小さな尾根・石灰岩の丸い丘。黒い染みでなく、遠くから見ても長い筋に読める低い明暗にする。型だけを import する。
import type { LandRelief } from './land-relief-config';

/** 枝分かれする尾根。長さは m */
export interface LandSpine {
  /** down＝奥から岸へ下る尾根・along＝岸に平行な尾根（ずれながら重なる） */
  readonly axis: 'down' | 'along';
  /** 尾根の間隔・頂の高さ・頂の波打ち（峰と鞍部）の間隔と深さ 0〜1 */
  readonly everyM: number;
  readonly height: number;
  readonly saddleM: number;
  readonly saddle: number;
  /** 尾根の線の曲がり（間隔に対する割合） */
  readonly sway: number;
  /** 枝の尾根の間隔・高さ・枝が岸の側へ傾く m */
  readonly spurM: number;
  readonly spur: number;
  readonly lean: number;
}
/** 石灰岩の丸い丘: 升の大きさ・半径 [最小, 最大]・高さ */
export interface LandKnolls { readonly cellM: number; readonly rM: readonly [number, number]; readonly height: number }

const NONE: readonly number[] = [];
const FLAT = { ridgeM: [900, 700], ridge: 0, spurM: [320, 300], spur: 0, steps: NONE, step: 0 } as const;
export const TROPIC_RELIEFS = {
  /** フォン半島: 岸に平行な段と、段を刻む谷（段は想定: 記録のある隆起サンゴの段丘はもっと北東の岸） */
  terraces: { ridgeM: [640, 460], ridge: 26, spurM: [250, 210], spur: 16, skew: 0.25, rise: [60, 460], steps: [190, 440, 720], step: 40, light: 0.95,
    spine: { axis: 'down', everyM: 340, height: 84, saddleM: 420, saddle: 0.4, sway: 0.5, spurM: 130, spur: 10, lean: 60 } },
  /** コロンバンガラ島・カミギン島: 火山の頂から岸へ下る長い尾根と、その間の谷 */
  volcano: { ...FLAT, skew: 0.12, rise: [30, 330], light: 1, spine: { axis: 'down', everyM: 250, height: 150, saddleM: 460, saddle: 0.45, sway: 0.75, spurM: 120, spur: 26, lean: 90 } },
  /** ガダルカナル島: 平野のすぐ後ろから立ち上がる、斜めの険しい尾根と深い谷 */
  ridges: { ...FLAT, skew: 0.7, rise: [120, 330], light: 0.95, spine: { axis: 'down', everyM: 370, height: 130, saddleM: 300, saddle: 0.45, sway: 0.7, spurM: 105, spur: 44, lean: 70 } },
  /** レイテ島の西岸: 岸に平行に重なる長い暗い尾根 */
  ranges: { ...FLAT, skew: 0, rise: [90, 260], light: 1, spine: { axis: 'along', everyM: 230, height: 180, saddleM: 620, saddle: 0.7, sway: 0.42, spurM: 118, spur: 26, lean: 60 } },
  /** ボホール島の南東: 石灰岩の丸い小さな丘の並び（形と間隔は想定） */
  karst: { ridgeM: [620, 520], ridge: 26, spurM: [260, 220], spur: 8, skew: 0.2, rise: [50, 190], steps: NONE, step: 0, light: 1, knolls: { cellM: 128, rM: [42, 104], height: 104 } },
} as const satisfies Record<string, LandRelief>;
