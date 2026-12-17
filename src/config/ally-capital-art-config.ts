// v0.13.1 S2（殴り込みの友軍艦の改装の段。ユーザーの要望 2026-12-17「１スロットずつ軽巡→重巡→戦艦or水上機母艦とグレードアップできるようにしてください。友軍艦をストアで育てていく体験を」）:
// 米の友軍艦 4 艦の絵の細部の置き方（軽巡 クリーブランド級・重巡 ニューオーリンズ級・戦艦 ノースカロライナ級〔ワシントン〕・水上機母艦 カーチス）と、木甲板・防波堤・主砲塔の耳。
// 骨組み（船体の輪郭・主砲塔の位置と向き・艦橋の足元・煙突・マスト）は ship-art-config の SHIP_ART_LAYOUTS、描き方は殴り込みの敵の艦と同じ（assets/capital-*。読み口は assets/capital-kinds）。
// 色は味方の青（assets/ally-tier-art が PALETTE_ALLY の地の色で描く＝味方のフレッチャー級と同じ見え方）。米の艦橋は塔（パゴダ）でなく、低い箱の艦橋と丸い射撃指揮装置（段の少ない塔の表）。
// 並び（主砲塔の数と向き・背負い式・煙突の数・カタパルトと格納庫）は資料（scratchpad の research-ships・CHANGELOG の v0.13.1 S2）、位置（長さの割合）はどれも推定（設計の既定）。
// ゲームの強さの値ではないので data/*.json には置かない。型だけを import する（実行時は何も import しない）。乱数なし。
import type { TowerRow } from './capital-layout-config';
import type { RaidCapitalArt } from './raid-capital-art-config';

export type AllyCapitalKind = 'cleveland' | 'neworleans' | 'northcarolina' | 'curtiss';
const pair = (f: number, x: number): [number, number][] => [[f, x], [f, -x]];

export const ALLY_CAPITAL_ART: Readonly<Record<AllyCapitalKind, RaidCapitalArt>> = {
  // 軽巡 クリーブランド級（1943〜44 年）: 6 インチ三連装 1・2（2 が背負い式）・中心線の 5 インチ連装（2 番の上へ）・艦橋と前檣・煙突 2・舷の 5 インチ連装 片舷 2・短艇・
  // 主檣・後部の上部構造と後ろの射撃指揮装置・中心線の 5 インチ連装（3 番の上へ）・3 番（背負い式）・4 番（後ろ向き）・艦尾の両舷のカタパルト 2 と水上機（SOC の形）1・艦尾のクレーン、
  // 40 mm 四連装（25 mm 三連装の形で 8）・20 mm 単装 4
  cleveland: {
    detail: {
      turret: [0.048, 0.032, 1.2, 2.8], lifts: [0, 1, 1, 0], tower: 'cleveland', aftHouse: [0.585, 0.637, 0.42], aftTower: 'clevelandAft', stack: [0.28, 0.05, false],
      casemates: null,
      ha: [[0.43, 0.32, 1], [0.43, -0.32, 1], [0.56, 0.32, -1], [0.56, -0.32, -1]], haSize: [0.24, 0.028, 0.022, 0.9, 1.4],
      aa3: [...pair(0.138, 0.16), ...pair(0.36, 0.36), ...pair(0.615, 0.36), ...pair(0.835, 0.36)],
      aa1: [...pair(0.3, 0.38), ...pair(0.67, 0.38)],
      tubes: [], tubeSize: [0, 0, 0],
      catapults: [[0.875, 0.235, 8], [0.875, -0.235, -8]], catapultSize: [0.065, 3.4],
      planes: [[0.935, 0, 0, 1]], deck: null, deckPlanes: [],
      cranes: [[0.988, 0.06, 0.97, -0.14]],
      boats: pair(0.495, 0.31), boatSize: [4, 11],
      lockers: [[0.12, 0.1], [0.12, -0.1]], yardHalfB: 0.3,
      style: 'triple', funnel: 'plain',
      sec: { at: [[0.317, 1, 2], [0.655, -1, 2]], size: [0.26, 0.03, 0.022, 0.9, 1.4], ears: 0, style: 'twin' },
    },
    plank: [0.15, 0.86], breakwater: [0.1, 0.12, 0.7], ears: 0.05,
  },
  // 重巡 ニューオーリンズ級（1942〜44 年）: 8 インチ三連装 1・2（2 が背負い式）・艦橋と前檣・煙突 2・5 インチ単装 片舷 4（艦橋と煙突の両舷）・中央の両舷のカタパルト 2 と右舷の水上機
  // （SOC の形 1。両舷に載せると中心線で翼が重なる）・格納庫と後ろの射撃指揮所・左舷のクレーン・短艇・3 番（後ろ向き）、40 mm 四連装 6・20 mm 単装 6
  neworleans: {
    detail: {
      turret: [0.05, 0.036, 1.3, 2.8], lifts: [0, 1, 0], tower: 'neworleans', aftHouse: [0.575, 0.645, 0.5], aftTower: 'neworleansAft', stack: [0.3, 0.05, false],
      casemates: null,
      ha: [[0.335, 0.36, 1], [0.335, -0.36, 1], [0.375, 0.37, 1], [0.375, -0.37, 1], [0.435, 0.37, -1], [0.435, -0.37, -1], [0.475, 0.36, -1], [0.475, -0.36, -1]],
      haSize: [0.16, 0.017, 0.018, 0.8, 0], haStyle: 'single5',
      aa3: [...pair(0.15, 0.17), ...pair(0.585, 0.37), ...pair(0.81, 0.3)],
      aa1: [...pair(0.42, 0.42), ...pair(0.69, 0.35), ...pair(0.9, 0.2)],
      tubes: [], tubeSize: [0, 0, 0],
      catapults: [[0.54, 0.25, 5], [0.54, -0.25, -5]], catapultSize: [0.068, 3.4],
      planes: [[0.54, 0.155, 5, 1]], deck: null, deckPlanes: [],
      cranes: [[0.64, -0.2, 0.67, -0.33]],
      boats: pair(0.62, 0.35), boatSize: [4, 11],
      lockers: [[0.12, 0.1], [0.12, -0.1], [0.975, 0.08]], yardHalfB: 0.3,
      style: 'triple', funnel: 'plain',
    },
    plank: [0.14, 0.86], breakwater: [0.1, 0.12, 0.7], ears: 0.05,
  },
  // 戦艦 ノースカロライナ級（1942 年のワシントン）: 16 インチ三連装 1・2（2 が背負い式）・塔の艦橋と前檣・煙突 2・5 インチ連装 片舷 5（前 3 は前向き・後ろ 2 は後ろ向き）・短艇・
  // 主檣・後部の上部構造と後ろの射撃指揮装置・3 番（後ろ向き）・艦尾の両舷のカタパルト 2 と右舷の水上機（OS2U の形 1）・艦尾のクレーン、40 mm 四連装 10・20 mm 単装 6
  northcarolina: {
    detail: {
      turret: [0.063, 0.06, 2.6, 6.2], lifts: [0, 1, 0], tower: 'northcarolina', aftHouse: [0.635, 0.7, 0.34], aftTower: 'northcarolinaAft', stack: [0.24, 0.055, false],
      casemates: null,
      ha: [[0.4, 0.33, 1], [0.4, -0.33, 1], [0.455, 0.33, 1], [0.455, -0.33, 1], [0.51, 0.33, 1], [0.51, -0.33, 1], [0.565, 0.33, -1], [0.565, -0.33, -1], [0.62, 0.33, -1], [0.62, -0.33, -1]],
      haSize: [0.15, 0.024, 0.02, 1, 1.6],
      aa3: [...pair(0.15, 0.18), ...pair(0.4275, 0.42), ...pair(0.5375, 0.42), ...pair(0.66, 0.36), ...pair(0.845, 0.3)],
      aa1: [...pair(0.2, 0.3), ...pair(0.3, 0.42), ...pair(0.72, 0.38)],
      tubes: [], tubeSize: [0, 0, 0],
      catapults: [[0.89, 0.2, 5], [0.89, -0.2, -5]], catapultSize: [0.07, 3.4],
      planes: [[0.89, 0.155, 5, 0]], deck: null, deckPlanes: [],
      cranes: [[0.975, 0, 0.945, -0.14]],
      boats: pair(0.535, 0.22), boatSize: [4.4, 13],
      lockers: [[0.12, 0.12], [0.12, -0.12]], yardHalfB: 0.26,
      style: 'triple', funnel: 'plain',
    },
    plank: [0.17, 0.9], breakwater: [0.115, 0.135, 0.75], ears: 0.08,
  },
  // 水上機母艦 カーチス（1942〜43 年）: 5 インチ単装 1・2（2 が高い台）・艦橋と前檣・大きな煙突 1・中央の格納庫（短艇と 20 mm が両舷）・格納庫の後ろの両舷のクレーン 2・
  // 5 インチ単装 3（高い台・後ろ向き）・4（後ろ向き）・艦尾の水上機の甲板（レール 2）に小さな水陸両用機（J2F の形を複葉 1）・艦尾のクレーン、40 mm 6・20 mm 4。
  // 飛行艇（PBY）は甲板に描かない（翼幅 31.7 m が船幅 21.1 m の外へ出る。史実でも PBY は母艦の脇のブイにつないだ）
  curtiss: {
    detail: {
      turret: [0.026, 0.022, 0.9, 0], lifts: [0, 1, 1, 0], tower: 'curtiss', aftHouse: [0.435, 0.635, 0.62], aftTower: 'curtissHangar', stack: [0.32, 0.065, false],
      casemates: null,
      ha: [], haSize: [0.12, 0.02, 0.016, 1, 1.5],
      aa3: [...pair(0.3, 0.36), ...pair(0.42, 0.4), ...pair(0.66, 0.2)],
      aa1: [...pair(0.55, 0.42), ...pair(0.6, 0.42)],
      tubes: [], tubeSize: [0, 0, 0],
      catapults: [], catapultSize: [0, 0],
      planes: [], deck: [0.75, 0.95, 0.78, 0.56, 2], deckPlanes: [1],
      cranes: [[0.625, 0.25, 0.7, 0.4], [0.625, -0.25, 0.7, -0.4], [0.97, 0, 0.935, 0.14]],
      boats: pair(0.5, 0.37), boatSize: [4, 11],
      lockers: [[0.095, 0.1], [0.095, -0.1]], yardHalfB: 0.3,
      style: 'single5', funnel: 'plain',
    },
    plank: [0.12, 0.64], breakwater: [0.06, 0.075, 0.6], ears: 0,
  },
};

/**
 * 米の艦橋の段の表（capital-layout-config の CAPITAL_TOWER_ROWS と同じ形: [幅, 長さ, 中心のずれ, 形 0 箱・1 八角・2 測距儀の腕・3 丸い方位盤, 探照灯の数]。下の段から上へ・最上段がいちばん小さい）。
 * 日本の塔（段が多く高い）と違い、段は 3〜5（低い箱の艦橋・八角の操舵室・射撃指揮装置の測距儀と丸い指揮装置）
 */
export type AllyTowerName = 'cleveland' | 'clevelandAft' | 'neworleans' | 'neworleansAft' | 'northcarolina' | 'northcarolinaAft' | 'curtiss' | 'curtissHangar';
export const ALLY_TOWER_ROWS: Readonly<Record<AllyTowerName, readonly TowerRow[]>> = {
  cleveland: [[1, 1, 0, 0, 0], [0.86, 0.6, -0.12, 0, 0], [0.56, 0.42, -0.14, 1, 0], [0.64, 0.14, -0.1, 2, 0], [0.3, 0.24, -0.1, 3, 0]],
  clevelandAft: [[1, 1, 0, 0, 0], [0.74, 0.56, 0.04, 0, 0], [0.6, 0.14, 0.02, 2, 0], [0.3, 0.26, 0.02, 3, 0]],
  neworleans: [[0.94, 1, 0, 0, 0], [1, 0.42, -0.08, 0, 2], [0.6, 0.5, -0.1, 1, 0], [0.66, 0.15, -0.1, 2, 0], [0.3, 0.24, -0.1, 3, 0]],
  // 格納庫（前の大きな箱）の後ろの端の射撃指揮所
  neworleansAft: [[1, 1, 0, 0, 0], [0.7, 0.36, 0.22, 0, 0], [0.56, 0.12, 0.24, 2, 0], [0.28, 0.2, 0.24, 3, 0]],
  northcarolina: [[0.9, 1, 0, 0, 0], [1, 0.36, -0.04, 0, 2], [0.62, 0.6, -0.04, 1, 0], [0.74, 0.16, -0.06, 2, 0], [0.32, 0.24, -0.06, 3, 0]],
  northcarolinaAft: [[1, 1, 0, 0, 0], [0.8, 0.56, -0.04, 0, 0], [0.84, 0.14, -0.04, 2, 0], [0.36, 0.24, -0.04, 3, 0]],
  curtiss: [[1, 1, 0, 0, 0], [0.84, 0.56, -0.1, 0, 2], [0.52, 0.36, -0.12, 1, 0], [0.3, 0.22, -0.1, 3, 0]],
  // 中央の格納庫（平らな屋根と前の端の小さな探照灯の台）
  curtissHangar: [[1, 1, 0, 0, 0], [0.84, 0.9, 0.02, 0, 0], [0.3, 0.12, -0.36, 0, 2]],
};
