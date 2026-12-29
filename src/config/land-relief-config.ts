// 丘の形（v0.13.17。assets/land-relief が高さと光を計算する）。高さの単位は m に近い絵の値。熱帯の島の丘（枝分かれする長い尾根・丸い丘）は land-relief-tropic-config。
import { TROPIC_RELIEFS, type LandKnolls, type LandSpine } from './land-relief-tropic-config';
export type LandReliefId = keyof typeof TROPIC_RELIEFS | 'low' | 'flat' | 'motobu';
export interface LandRelief {
  /** 大きな尾根の間隔 [岸に沿って, 奥へ] m と高さ・その間の小さな谷の間隔と高さ */
  readonly ridgeM: readonly [number, number];
  readonly ridge: number;
  readonly spurM: readonly [number, number];
  readonly spur: number;
  /** 尾根が斜めに走る割合（奥へ 1 m で横へ何 m） */
  readonly skew: number;
  /** 立ち上がり: 水からの距離 m [始まり, 終わり] */
  readonly rise: readonly [number, number];
  /** 岸に平行な段（隆起サンゴ）の距離 m と 1 段の高さ */
  readonly steps: readonly number[];
  readonly step: number;
  /** 明暗の強さ 0〜1（0 は平ら） */
  readonly light: number;
  /** 足す形: 枝分かれする尾根・丸い丘（assets/land-spine） */
  readonly spine?: LandSpine;
  readonly knolls?: LandKnolls;
}
const NONE: readonly number[] = [];
export const LAND_RELIEFS: Readonly<Record<LandReliefId, LandRelief>> = {
  ...TROPIC_RELIEFS,
  /** 屋我地島・アランデル島・ギゾ島: 低い台地 */
  low: { ridgeM: [620, 500], ridge: 30, spurM: [260, 220], spur: 14, skew: 0.2, rise: [30, 420], steps: NONE, step: 0, light: 0.6 },
  /** 本部半島の運天: 港のすぐ後ろから立ち上がる丘と谷 */
  motobu: { ridgeM: [470, 330], ridge: 128, spurM: [180, 150], spur: 46, skew: 0.35, rise: [50, 330], steps: NONE, step: 0, light: 1 },
  /** ウェーク島・ノルマンディーの低い岸 */
  flat: { ridgeM: [900, 700], ridge: 18, spurM: [320, 300], spur: 8, skew: 0.1, rise: [120, 700], steps: NONE, step: 0, light: 0.4 },
};
/** 平らな所の明るさ（丘の光の側はこれより明るく、陰の側は下限まで暗い） */
export const LAND_LIGHT_FLAT = 0.86;
export const LAND_LIGHT_RANGE: readonly [number, number] = [0.52, 1.16];
/** 陰の色（暗い所はこの色へ寄る） */
export const LAND_SHADE_RGB: readonly [number, number, number] = [6, 13, 22];
/** 落ちる影の長さの倍と濃さ・斜面の明暗の強さ */
export const LAND_CAST: readonly [number, number, number] = [0.62, 0.5, 1.15];
