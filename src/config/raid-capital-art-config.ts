// v0.10.4 S1（殴り込みの新しい艦の絵。S0 は扶桑型・最上・駆逐艦の絵で代用）: 戦艦 金剛型（1944 年の金剛・榛名）・大和型（1944 年 10 月の大和）・重巡 妙高型（1944 年）・
// 軽巡 長良型（1944 年の阿武隈）の細部の置き方と、木甲板・防波堤・主砲塔の耳。骨組み（船体の輪郭・主砲塔の位置と向き・塔の足元・煙突・マスト）は ship-art-config の SHIP_ART_LAYOUTS、
// 描き方は 13 任務の扶桑型・最上と同じ（assets/capital-plan・capital-paint・capital-detail-paint。読み口は assets/capital-kinds）。13 任務は読まない（殴り込みの戦闘の始めに 1 回＝assets/raid-ship-art）。
// 位置は 1944 年の並び（資料は CHANGELOG の v0.10.4 S1）。ゲームの強さの値ではないので data/*.json には置かない。型だけを import する（実行時は何も import しない）。乱数なし。
import type { CapitalDetail, TowerRow } from './capital-layout-config';

export type RaidCapitalKind = 'kongo' | 'yamato' | 'myoko' | 'nagara';
/** 1 隻の絵の細部と、木甲板の範囲（長さの割合）・艦首の防波堤（艦首からの割合 2 つと幅の割合）・主砲塔の耳（砲塔の幅の割合） */
export interface RaidCapitalArt {
  readonly detail: CapitalDetail;
  readonly plank: readonly [number, number];
  readonly breakwater: readonly [number, number, number];
  readonly ears: number;
}
const pair = (f: number, x: number): [number, number][] => [[f, x], [f, -x]];

export const RAID_CAPITAL_ART: Readonly<Record<RaidCapitalKind, RaidCapitalArt>> = {
  // 金剛型（1944 年）: 主砲塔 1・2（2 が背負い式）・塔の艦橋・煙突 2・後檣・3 番（後ろ向き）・カタパルト・4 番（後ろ向き）、舷側の砲郭・連装の高角砲・25 mm
  kongo: {
    detail: {
      turret: [0.04, 0.053, 2.2, 3.4], lifts: [0, 1, 0, 0], tower: 'kongo', aftHouse: [0.56, 0.6, 0.32], aftTower: 'kongoAft', stack: [0.36, 0.058, false],
      casemates: [0.25, 0.56, 4],
      ha: [[0.4, 0.33, 1], [0.4, -0.33, 1], [0.47, 0.34, 1], [0.47, -0.34, 1], [0.545, 0.33, -1], [0.545, -0.33, -1]], haSize: [0.12, 0.02, 0.016, 1, 1.5],
      aa3: [...pair(0.36, 0.36), ...pair(0.5, 0.37), ...pair(0.6, 0.35), ...pair(0.7, 0.36)],
      aa1: [...pair(0.24, 0.36), ...pair(0.64, 0.38), ...pair(0.86, 0.34), ...pair(0.9, 0.3)],
      tubes: [], tubeSize: [0, 0, 0],
      catapults: [[0.735, 0, 0]], catapultSize: [0.085, 3.4],
      planes: [[0.735, 0, 0, 1]], deck: null, deckPlanes: [],
      cranes: [[0.585, 0, 0.66, 0.22]],
      boats: [...pair(0.49, 0.3), ...pair(0.62, 0.3)], boatSize: [5, 14],
      lockers: [[0.12, 0.3], [0.12, -0.3], [0.975, 0.1]], yardHalfB: 0.28,
    },
    plank: [0.15, 0.88], breakwater: [0.15, 0.18, 0.78], ears: 0.1,
  },
  // 大和（1944 年 10 月）: 三連装の主砲塔 1・2（2 が背負い式）・前の 15.5 cm 三連装（高い台）・塔の艦橋・後ろへ傾いた煙突・後檣・後ろの 15.5 cm・3 番（後ろ向き）・艦尾の飛行甲板とカタパルト 2・クレーン、
  // 連装の高角砲 片舷 6・25 mm 三連装
  yamato: {
    detail: {
      turret: [0.06, 0.053, 2.8, 7], lifts: [0, 1, 0], tower: 'yamato', aftHouse: [0.57, 0.6, 0.3], aftTower: 'yamatoAft', stack: [0.3, 0.06, true],
      casemates: null,
      ha: [[0.41, 0.33, 1], [0.41, -0.33, 1], [0.45, 0.35, 1], [0.45, -0.35, 1], [0.49, 0.35, 1], [0.49, -0.35, 1],
        [0.53, 0.35, -1], [0.53, -0.35, -1], [0.57, 0.35, -1], [0.57, -0.35, -1], [0.61, 0.33, -1], [0.61, -0.33, -1]], haSize: [0.12, 0.018, 0.014, 0.9, 1.6],
      aa3: [...pair(0.21, 0.32), ...pair(0.38, 0.4), ...pair(0.43, 0.42), ...pair(0.51, 0.42), ...pair(0.55, 0.42), ...pair(0.59, 0.42), ...pair(0.7, 0.36), ...pair(0.74, 0.38)],
      aa1: [...pair(0.17, 0.3), ...pair(0.27, 0.42), ...pair(0.66, 0.42), ...pair(0.8, 0.4)],
      tubes: [], tubeSize: [0, 0, 0],
      catapults: [[0.88, 0.25, 6], [0.88, -0.25, -6]], catapultSize: [0.07, 3.4],
      planes: [[0.88, 0.25, 6, 0], [0.88, -0.25, -6, 0]], deck: null, deckPlanes: [],
      cranes: [[0.97, 0, 0.93, -0.2]],
      boats: [...pair(0.665, 0.32)], boatSize: [5, 14],
      lockers: [[0.1, 0.25], [0.1, -0.25], [0.985, 0.1]], yardHalfB: 0.26,
      style: 'triple',
      sec: { at: [[0.365, 1, 2], [0.625, -1, 1]], size: [0.22, 0.026, 0.027, 1.1, 3.2], ears: 0.14 },
    },
    plank: [0.16, 0.78], breakwater: [0.13, 0.17, 0.8], ears: 0.05,
  },
  // 妙高型（1944 年）: 連装の主砲塔 1・2・3（2 が背負い式）・艦橋・前の太い煙突と後ろの煙突・カタパルト 2・後檣・4 番（背負い式・後ろ向き）・5 番（後ろ向き）、連装の高角砲 4・四連装の発射管 片舷 2
  myoko: {
    detail: {
      turret: [0.035, 0.037, 1.5, 2.4], lifts: [0, 1, 0, 1, 0], tower: 'myoko', aftHouse: null, stack: [0.34, 0.07, true],
      casemates: null,
      ha: [[0.43, 0.33, 1], [0.43, -0.33, 1], [0.47, 0.34, -1], [0.47, -0.34, -1]], haSize: [0.17, 0.02, 0.011, 0.8, 1.3],
      aa3: [...pair(0.33, 0.36), ...pair(0.52, 0.38), ...pair(0.66, 0.36)],
      aa1: [...pair(0.11, 0.22), ...pair(0.6, 0.42), ...pair(0.86, 0.3)],
      tubes: [...pair(0.51, 0.34), ...pair(0.56, 0.34)], tubeSize: [0.2, 0.045, 4],
      catapults: [[0.58, 0.12, 4], [0.58, -0.12, -4]], catapultSize: [0.07, 3.4],
      planes: [[0.6, 0, 0, 0]], deck: null, deckPlanes: [],
      cranes: [[0.62, 0, 0.66, -0.3]],
      boats: pair(0.37, 0.34), boatSize: [4, 11],
      lockers: [[0.05, 0.12], [0.05, -0.12], [0.975, 0.1]], yardHalfB: 0.3,
    },
    plank: [0.07, 0.6], breakwater: [0.07, 0.095, 0.7], ears: 0.06,
  },
  // 長良型（1944 年の阿武隈）: 単装 14 cm の 1・2（2 が背負い式）・艦橋と三脚の前檣・舷側の 3・4 番・煙突 3・後檣・5・6 番（後ろ向き）・艦尾の連装の高角砲（7 番の跡）・発射管
  nagara: {
    detail: {
      turret: [0.028, 0.031, 1.1, 0], lifts: [0, 1, 0, 0], tower: 'nagara', aftHouse: null, stack: [0.3, 0.04, false],
      casemates: null,
      ha: [[0.9, 0, -1]], haSize: [0.36, 0.024, 0.016, 0.8, 1.3],
      aa3: [...pair(0.56, 0.3), ...pair(0.62, 0.3)],
      aa1: [...pair(0.27, 0.36), ...pair(0.5, 0.38), ...pair(0.7, 0.36), ...pair(0.78, 0.36)],
      tubes: [...pair(0.66, 0.3)], tubeSize: [0.24, 0.05, 4],
      catapults: [], catapultSize: [0, 0],
      planes: [], deck: null, deckPlanes: [],
      cranes: [],
      boats: pair(0.44, 0.28), boatSize: [3.6, 9],
      lockers: [[0.05, 0.12], [0.05, -0.12], [0.97, 0.1]], yardHalfB: 0.32,
      style: 'single12', wing: [[0.245, 0.29, 1], [0.245, -0.29, 1]], funnel: 'plain',
    },
    plank: [0.12, 0.84], breakwater: [0.06, 0.09, 0.7], ears: 0,
  },
};

/** 塔の段の表（capital-layout-config の CAPITAL_TOWER_ROWS と同じ形: [幅, 長さ, 中心のずれ, 形 0 箱・1 八角・2 測距儀の腕・3 丸い方位盤, 探照灯の数]。下の段から上へ・最上段がいちばん小さい） */
export const RAID_TOWER_ROWS: Readonly<Record<'kongo' | 'kongoAft' | 'yamato' | 'yamatoAft' | 'myoko' | 'nagara', readonly TowerRow[]>> = {
  kongo: [
    [0.76, 1, 0, 0, 0], [1, 0.34, 0.05, 0, 2], [0.62, 0.64, -0.04, 1, 0], [0.84, 0.22, -0.08, 0, 2], [0.5, 0.48, -0.1, 1, 0],
    [0.72, 0.08, -0.13, 2, 0], [0.4, 0.3, -0.12, 1, 0], [0.2, 0.14, -0.13, 3, 0],
  ],
  kongoAft: [[1, 1, 0, 0, 0], [0.8, 0.34, 0.1, 0, 2], [0.6, 0.5, -0.06, 1, 0], [0.26, 0.2, -0.06, 3, 0]],
  yamato: [
    [0.8, 1, 0, 0, 0], [1, 0.32, 0.08, 0, 2], [0.66, 0.7, -0.02, 1, 0], [0.9, 0.2, 0.04, 0, 2], [0.52, 0.56, -0.04, 1, 0],
    [0.96, 0.1, -0.02, 2, 0], [0.42, 0.34, -0.06, 1, 0], [0.22, 0.16, -0.08, 3, 0],
  ],
  yamatoAft: [[1, 1, 0, 0, 0], [0.72, 0.5, -0.05, 1, 0], [0.9, 0.12, -0.05, 2, 0], [0.24, 0.18, -0.05, 3, 0]],
  myoko: [[0.92, 1, 0, 0, 0], [1, 0.4, -0.04, 0, 2], [0.66, 0.6, -0.08, 1, 0], [0.52, 0.36, -0.14, 0, 0], [0.82, 0.1, -0.15, 2, 0], [0.26, 0.16, -0.16, 3, 0]],
  nagara: [[0.9, 1, 0, 0, 0], [0.7, 0.6, -0.08, 1, 2], [0.7, 0.14, -0.14, 2, 0], [0.3, 0.22, -0.14, 3, 0]],
};
