// v0.10.1 IP1（ユーザーの実機の感想 2026-12-04「各艦艇機銃や砲撃の射出元が艦の中心から全部出ているため不自然です。」）: 艦艇の絵の砲座の表（見せ方の定数。ゲームの強さの値ではない＝
// 撃つ間隔・弾・当たり・射程は data/*.json のまま。世界の弾は今のまま船体の中心から飛び、絵の弾と砲口の閃光だけが砲座から出る＝core/shell-muzzles・core/gun-mounts）。
// 位置は絵の置き方と同じ割合（艦首 0・艦尾 1・x は B の倍で右舷＋）: 駆逐艦・駆潜艇は ship-art-config の SHIP_ART_LAYOUTS（mounts・tubs）、戦艦・重巡は capital-layout-config の
// CAPITAL_DETAILS（casemates・ha・aa3・aa1）、艇は boat-art-config の BOAT_ART_LAYOUTS（guns）。tests/gun-mounts が絵の部品の上にあるかを確かめる。
// 絵に砲の無い物（輸送船の備砲と近くの機銃・大発の 13mm・後からストアで積む 37mm・40mm）はそれらしい甲板の所（設計の既定）。何も import しない。

/**
 * 射界の形: bow 前の砲（艦首 ±150°）・stern 後ろの砲（艦尾 ±150°）・stbd・port 舷の機銃と高角砲（正横 ±100°＝艦首と艦尾の先で両舷が少し重なる）・
 * stbdBeam・portBeam 舷側の砲郭（正横 ±70°）・all 中心線の全周
 */
export type MountArc = 'bow' | 'stern' | 'stbd' | 'port' | 'stbdBeam' | 'portBeam' | 'all';
/** 射界の [中心, 半幅]（艦首から右回りの相対方位の度。右舷＋） */
export const MOUNT_ARCS: Readonly<Record<MountArc, readonly [number, number]>> = {
  bow: [0, 150], stern: [180, 150], stbd: [90, 100], port: [-90, 100], stbdBeam: [90, 70], portBeam: [-90, 70], all: [0, 180],
};

/** 1 つの砲座 [位置（長さの割合）, x（B の倍・右舷＋）, 射界, 砲口までの長さ（世界の m＝絵の単位。砲座の中心から的の方へ＝的へ向けた砲身の先）] */
export type MountSpec = readonly [number, number, MountArc, number];
/** 砲の組: この砲の id（data の guns・close_guns・gun_battery.groups の id）が撃つ砲座の列。表に無い id は 0 番の砲なら最初の組・ほかは最後の組 */
export interface MountGroup {
  readonly guns: readonly string[];
  readonly mounts: readonly MountSpec[];
}

/** 砲座の表の形（艦の絵の形 ship-art-config の ShipArtKind・艇の絵の形 boat-art-config の BoatArtKind・大発） */
export type GunMountKind =
  | 'kagero' | 'fletcher' | 'mutsuki' | 'subchaser' | 'transport' | 'fuso' | 'mogami' | 'kongo' | 'yamato' | 'myoko' | 'nagara' | 'nisshin'
  | 'cleveland' | 'baltimore' | 'northcarolina' | 'curtiss'
  | 'elco80' | 'elco77' | 'higgins78' | 't38' | 't14' | 'h38' | 'sboat' | 'barge';

/** 両舷の 1 組（右舷・左舷の順） */
function sides(f: number, x: number, reach: number): MountSpec[] {
  return [[f, x, 'stbd', reach], [f, -x, 'port', reach]];
}
/** 両舷の組を位置の並びで（[位置, x] の表。capital-layout-config の pair の並びと同じ） */
function sideList(list: readonly (readonly [number, number])[], reach: number): MountSpec[] {
  const out: MountSpec[] = [];
  for (const [f, x] of list) out.push([f, x, x >= 0 ? 'stbd' : 'port', reach]);
  return out;
}
/** 舷側の砲郭の列（capital-plan の casemate と同じ並び: 前 f0・後 f1 の間に片舷 n 門を等分の中ほどへ） */
function casemates(f0: number, f1: number, n: number, x: number, reach: number): MountSpec[] {
  const out: MountSpec[] = [];
  for (const side of [1, -1] as const) for (let j = 0; j < n; j++) out.push([f0 + ((f1 - f0) * (j + 0.5)) / n, side * x, side > 0 ? 'stbdBeam' : 'portBeam', reach]);
  return out;
}

/** 25 mm（扶桑型の三連装・単装。capital-layout-config の CAPITAL_DETAILS.fuso.aa3・aa1 の並び） */
const FUSO_AA: readonly (readonly [number, number])[] = [
  [0.375, 0.36], [0.375, -0.36], [0.455, 0.37], [0.455, -0.37], [0.535, 0.36], [0.535, -0.36], [0.66, 0.36], [0.66, -0.36],
  [0.25, 0.36], [0.25, -0.36], [0.62, 0.38], [0.62, -0.38], [0.72, 0.31], [0.72, -0.31], [0.79, 0.34], [0.79, -0.34],
];
/** 25 mm（最上の三連装・単装。CAPITAL_DETAILS.mogami.aa3・aa1 の並び。v0.10.4 IP2 で甲板の内へ寄せた位置） */
const MOGAMI_AA: readonly (readonly [number, number])[] = [
  [0.29, 0.345], [0.29, -0.345], [0.33, 0.355], [0.33, -0.355], [0.5, 0.15], [0.5, -0.15], [0.545, 0.36], [0.545, -0.36], [0.95, 0.24], [0.95, -0.24],
  [0.11, 0.18], [0.11, -0.18], [0.15, 0.24], [0.15, -0.24], [0.6, 0.385], [0.6, -0.385], [0.62, 0.385], [0.62, -0.385],
];

/** v0.10.4 S1 の殴り込みの艦の高角砲と 25 mm（raid-capital-art-config の RAID_CAPITAL_ART の ha と aa3・aa1 の並び） */
const KONGO_HA: readonly (readonly [number, number])[] = [[0.35, 0.33], [0.35, -0.33], [0.4, 0.34], [0.4, -0.34], [0.49, 0.33], [0.49, -0.33]];
const KONGO_AA: readonly (readonly [number, number])[] = [
  [0.27, 0.33], [0.27, -0.33], [0.445, 0.34], [0.445, -0.34], [0.535, 0.33], [0.535, -0.33], [0.66, 0.36], [0.66, -0.36], [0.745, 0.36], [0.745, -0.36],
  [0.135, 0.18], [0.135, -0.18], [0.225, 0.31], [0.225, -0.31], [0.575, 0.36], [0.575, -0.36], [0.86, 0.28], [0.86, -0.28], [0.9, 0.22], [0.9, -0.22],
];
const YAMATO_HA: readonly (readonly [number, number])[] = [
  [0.44, 0.4], [0.44, -0.4], [0.465, 0.4], [0.465, -0.4], [0.49, 0.4], [0.49, -0.4], [0.515, 0.35], [0.515, -0.35], [0.545, 0.35], [0.545, -0.35], [0.575, 0.35], [0.575, -0.35],
];
const YAMATO_AA: readonly (readonly [number, number])[] = [
  [0.225, 0.3], [0.225, -0.3], [0.395, 0.36], [0.395, -0.36], [0.61, 0.36], [0.61, -0.36], [0.645, 0.4], [0.645, -0.4], [0.685, 0.42], [0.685, -0.42], [0.77, 0.36], [0.77, -0.36],
  [0.81, 0.3], [0.81, -0.3], [0.185, 0.22], [0.185, -0.22], [0.255, 0.4], [0.255, -0.4], [0.32, 0.42], [0.32, -0.42], [0.665, 0.36], [0.665, -0.36], [0.84, 0.36], [0.84, -0.36],
];
const MYOKO_AA: readonly (readonly [number, number])[] = [
  [0.3, 0.34], [0.3, -0.34], [0.445, 0.36], [0.445, -0.36], [0.7, 0.33], [0.7, -0.33], [0.84, 0.28], [0.84, -0.28],
  [0.12, 0.17], [0.12, -0.17], [0.145, 0.21], [0.145, -0.21], [0.6, 0.4], [0.6, -0.4], [0.86, 0.285], [0.86, -0.285],
];
const NAGARA_AA: readonly (readonly [number, number])[] = [
  [0.3, 0.28], [0.3, -0.28], [0.6, 0.24], [0.6, -0.24], [0.68, 0.26], [0.68, -0.26],
  [0.265, 0.3], [0.265, -0.3], [0.515, 0.36], [0.515, -0.36], [0.8, 0.3], [0.8, -0.3], [0.84, 0.26], [0.84, -0.26],
];
/** v0.10.4 S2c: 水上機母艦 日進の 25 mm 三連装（raid-capital-art-config の RAID_CAPITAL_ART.nisshin.aa3 の並び） */
const NISSHIN_AA: readonly (readonly [number, number])[] = [
  [0.315, 0.36], [0.315, -0.36], [0.475, 0.4], [0.475, -0.4], [0.62, 0.41], [0.62, -0.41], [0.95, 0.2], [0.95, -0.2],
];

/**
 * 形ごとの砲の組（組の順に、表に無い id の砲の行き先を決める: 0 番の砲は最初の組・ほかは最後の組）。砲口までの長さは絵の砲塔の半分＋砲身（destroyer-art-config・capital-layout-config・
 * boat-art-config の寸法から）。主砲と高角砲は的へ向いた砲身の先・機銃は台の縁の少し外
 */
export const GUN_MOUNT_GROUPS: Readonly<Record<GunMountKind, readonly MountGroup[]>> = {
  // 陽炎型（tex-destroyer。us_01・us_02・殴り込みの護衛）: 連装砲塔 A（前）・X・Y（後）と、2 本目の煙突の後ろの 25 mm の台（両舷）
  kagero: [
    { guns: ['main_127mm', 'main_140mm'], mounts: [[0.15, 0, 'bow', 12], [0.78, 0, 'stern', 12], [0.86, 0, 'stern', 12]] },
    { guns: ['aa_25mm', 'aa_40mm_20mm'], mounts: sides(0.69, 0.22, 3) },
  ],
  // フレッチャー級（jp_06 の米駆逐艦・us_07 のフィッチ・殴り込みの味方の駆逐艦）: 単装 5 インチ 5 基（前 2・後 3）と 40 mm の台（両舷）
  fletcher: [
    { guns: ['main_127mm'], mounts: [[0.11, 0, 'bow', 11], [0.19, 0, 'bow', 11], [0.72, 0, 'stern', 11], [0.8, 0, 'stern', 11], [0.88, 0, 'stern', 11]] },
    { guns: ['aa_40mm_20mm', 'aa_25mm'], mounts: sides(0.68, 0.22, 3) },
  ],
  // 睦月型（jp_04 の味方の卯月・us_06 の敵の卯月）: 単装 12 cm 4 基（1・2 番は前・3・4 番は後）と 25 mm の台（両舷）
  mutsuki: [
    { guns: ['main_120mm'], mounts: [[0.12, 0, 'bow', 8], [0.365, 0, 'bow', 8], [0.7, 0, 'stern', 8], [0.88, 0, 'stern', 8]] },
    { guns: ['aa_25mm'], mounts: sides(0.66, 0.2, 3) },
  ],
  // 駆潜艇（us_06 のハード）: 前の 8 cm 高角砲と 13.2 mm の台（両舷。艦尾の中心線の台は爆雷の投射機＝撃たない）
  subchaser: [
    { guns: ['aa_76mm'], mounts: [[0.15, 0, 'bow', 5]] },
    { guns: ['aa_13mm'], mounts: sides(0.56, 0.22, 2.5) },
  ],
  // 輸送船（絵は砲台でない＝砲を描かない。設計の既定）: 備砲は艦首と艦尾の甲板、近くの機銃（close_guns）は船橋の両翼
  transport: [
    { guns: ['deck_gun_76mm'], mounts: [[0.06, 0, 'bow', 4], [0.95, 0, 'stern', 4]] },
    { guns: ['mg_13mm'], mounts: sides(0.52, 0.3, 2) },
  ],
  // 戦艦 扶桑型（us_05 の山城・扶桑・殴り込みの旗艦）: 副砲＝舷側の砲郭 片舷 7・連装の高角砲 4（両舷）・25 mm（両舷）。
  // 主砲塔 6 基（v0.10.1 IP2。記録の ship_guns＝殴り込みで味方の駆逐艦だけを撃つ。ship-art-config の mounts の位置・前向きの 1・2 番は艦首の射界・後ろ向きの 3〜6 番は艦尾の射界。
  // 砲口までは砲塔の半分＋砲身＝capital-layout-config の turret の (0.042 / 2 + 0.055) × 絵の長さ 425.5）。13 任務は主砲を撃たない（guns に無い）
  fuso: [
    { guns: ['main_356mm'], mounts: [[0.215, 0, 'bow', 32], [0.285, 0, 'bow', 32], [0.46, 0, 'stern', 32], [0.615, 0, 'stern', 32], [0.765, 0, 'stern', 32], [0.835, 0, 'stern', 32]] },
    { guns: ['sec_152mm'], mounts: casemates(0.22, 0.6, 7, 0.35, 3) }, // v0.10.4 IP1: 甲板の縁（改装前の船幅）から＝0.432 → 0.35
    { guns: ['aa_127mm'], mounts: [[0.335, 0.31, 'stbd', 10], [0.335, -0.31, 'port', 10], [0.41, 0.33, 'stbd', 10], [0.41, -0.33, 'port', 10]] },
    { guns: ['aa_25mm'], mounts: sideList(FUSO_AA, 3) },
  ],
  // 重巡 最上（us_05・殴り込みの 3 面の旗艦）: 連装の高角砲 4（両舷）と 25 mm（両舷）。data の sec_127mm は高角砲。
  // 主砲塔 3 基（v0.10.1 IP2。記録の ship_guns＝殴り込みで味方の駆逐艦だけを撃つ。前部の 3 基＝艦首の射界。砲口までは (0.036 / 2 + 0.038) × 絵の長さ 401.2）
  mogami: [
    { guns: ['main_203mm'], mounts: [[0.13, 0, 'bow', 22], [0.205, 0, 'bow', 22], [0.275, 0, 'bow', 22]] },
    { guns: ['sec_127mm', 'aa_127mm'], mounts: [[0.4, 0.32, 'stbd', 8], [0.4, -0.32, 'port', 8], [0.44, 0.32, 'stbd', 8], [0.44, -0.32, 'port', 8]] },
    { guns: ['aa_25mm'], mounts: sideList(MOGAMI_AA, 3) },
  ],
  // v0.10.4 S1（殴り込みの新しい艦。位置は ship-art-config の SHIP_ART_LAYOUTS の mounts と raid-capital-art-config の細部。砲口までは砲塔の半分＋砲身 × 絵の長さ）
  // 金剛型: 主砲塔 4 基（1・2 番は艦首・3・4 番は艦尾の射界。(0.04 / 2 + 0.053) × 444）・舷側の砲郭 片舷 4・連装の高角砲 6・25 mm
  kongo: [
    { guns: ['main_356mm'], mounts: [[0.185, 0, 'bow', 32], [0.25, 0, 'bow', 32], [0.6, 0, 'stern', 32], [0.8, 0, 'stern', 32]] },
    { guns: ['sec_152mm'], mounts: casemates(0.32, 0.55, 4, 0.375, 3) },
    { guns: ['aa_127mm'], mounts: sideList(KONGO_HA, 10) },
    { guns: ['aa_25mm'], mounts: sideList(KONGO_AA, 3) },
  ],
  // 大和型: 主砲塔 3 基（1・2 番は艦首・3 番は艦尾の射界。(0.06 / 2 + 0.053) × 526）・中心線の 15.5 cm 三連装 2 基（前・後ろ。(0.026 / 2 + 0.03) × 526）・連装の高角砲 片舷 6・25 mm
  yamato: [
    { guns: ['main_460mm'], mounts: [[0.28, 0, 'bow', 44], [0.35, 0, 'bow', 44], [0.72, 0, 'stern', 44]] },
    { guns: ['sec_155mm'], mounts: [[0.41, 0, 'bow', 23], [0.65, 0, 'stern', 23]] },
    { guns: ['aa_127mm'], mounts: sideList(YAMATO_HA, 10) },
    { guns: ['aa_25mm'], mounts: sideList(YAMATO_AA, 3) },
  ],
  // 妙高型: 主砲塔 5 基（1・2 番は艦首・後ろ向きの 3 番と 4・5 番は艦尾の射界。(0.035 / 2 + 0.037) × 407.6）・連装の高角砲 4・25 mm。data の sec_127mm は高角砲
  myoko: [
    { guns: ['main_203mm'], mounts: [[0.17, 0, 'bow', 22], [0.215, 0, 'bow', 22], [0.255, 0, 'stern', 22], [0.725, 0, 'stern', 22], [0.775, 0, 'stern', 22]] },
    { guns: ['sec_127mm', 'aa_127mm'], mounts: [[0.37, 0.33, 'stbd', 8], [0.37, -0.33, 'port', 8], [0.5, 0.34, 'stbd', 8], [0.5, -0.34, 'port', 8]] },
    { guns: ['aa_25mm'], mounts: sideList(MYOKO_AA, 3) },
  ],
  // 長良型: 単装 14 cm（1・2 番は艦首・艦橋の両舷の 3・4 番は舷・6 番は艦尾の射界。(0.028 / 2 + 0.031) × 324.2）・艦尾の連装の高角砲・25 mm
  nagara: [
    { guns: ['main_140mm'], mounts: [[0.115, 0, 'bow', 15], [0.165, 0, 'bow', 15], [0.24, 0.255, 'stbd', 15], [0.24, -0.255, 'port', 15], [0.74, 0, 'stern', 15]] },
    { guns: ['aa_127mm'], mounts: [[0.89, 0, 'stern', 9]] },
    { guns: ['aa_25mm'], mounts: sideList(NAGARA_AA, 3) },
  ],
  // v0.10.4 S2c: 水上機母艦 日進: 14 cm 連装砲塔 3 基（前部＝艦首の射界。(0.03 / 2 + 0.031) × 385）・25 mm 三連装 8。高角砲は無い
  nisshin: [
    { guns: ['main_140mm'], mounts: [[0.125, 0, 'bow', 18], [0.2, 0, 'bow', 18], [0.275, 0, 'bow', 18]] },
    { guns: ['aa_25mm'], mounts: sideList(NISSHIN_AA, 3) },
  ],
  // v0.13.1 S2: 殴り込みの米の友軍艦（位置は ship-art-config の mounts と ally-capital-art-config の細部。砲口までは砲塔の半分＋砲身 × 絵の長さ）
  // 軽巡 クリーブランド級: 6 インチ三連装 4（前 2 は艦首・後ろ 2 は艦尾の射界。(0.048 / 2 + 0.032) × 371.8）・5 インチ連装＝舷の 4 と中心線の 2（前は艦首・後ろは艦尾の射界）
  cleveland: [
    { guns: ['main_152mm'], mounts: [[0.205, 0, 'bow', 21], [0.27, 0, 'bow', 21], [0.705, 0, 'stern', 21], [0.77, 0, 'stern', 21]] },
    { guns: ['sec_127mm'], mounts: [[0.317, 0, 'bow', 14], [0.43, 0.32, 'stbd', 13], [0.43, -0.32, 'port', 13], [0.56, 0.32, 'stbd', 13], [0.56, -0.32, 'port', 13], [0.655, 0, 'stern', 14]] },
  ],
  // 重巡 バルチモア級（v0.13.1 IP1）: 8 インチ三連装 3（前 2 は艦首・後ろ 1 は艦尾の射界。(0.05 / 2 + 0.036) × 410.6）・5 インチ連装＝舷の 4 と中心線の 2（前は艦首・後ろは艦尾の射界）
  baltimore: [
    { guns: ['main_203mm'], mounts: [[0.2, 0, 'bow', 25], [0.265, 0, 'bow', 25], [0.765, 0, 'stern', 25]] },
    { guns: ['sec_127mm'], mounts: [[0.31, 0, 'bow', 15], [0.425, 0.32, 'stbd', 14], [0.425, -0.32, 'port', 14], [0.55, 0.32, 'stbd', 14], [0.55, -0.32, 'port', 14], [0.7, 0, 'stern', 15]] },
  ],
  // 戦艦 ノースカロライナ級: 16 インチ三連装 3（前 2 は艦首・後ろ 1 は艦尾の射界。(0.063 / 2 + 0.06) × 444.2）・5 インチ連装 片舷 5
  northcarolina: [
    { guns: ['main_406mm'], mounts: [[0.26, 0, 'bow', 41], [0.35, 0, 'bow', 41], [0.77, 0, 'stern', 41]] },
    { guns: ['sec_127mm'], mounts: sideList([0.4, 0.455, 0.51, 0.565, 0.62].flatMap((f): [number, number][] => [[f, 0.33], [f, -0.33]]), 14) },
  ],
  // 水上機母艦 カーチス: 5 インチ単装 4（前 2 は艦首・後ろ 2 は艦尾の射界。(0.026 / 2 + 0.022) × 321.4）
  curtiss: [{ guns: ['main_127mm'], mounts: [[0.115, 0, 'bow', 11], [0.165, 0, 'bow', 11], [0.66, 0, 'stern', 11], [0.71, 0, 'stern', 11]] }],
  // Elco 80（us_02・us_06 の自艇・敵の米PT・殴り込みの艇）: 艇尾の 40 mm（ストアの 37mm も）と、左右の連装 .50 の銃座・艇首の 20 mm
  elco80: [
    { guns: ['40mm_37mm', '40mm_bofors', '37mm_m4'], mounts: [[0.86, 0, 'stern', 4]] },
    { guns: ['20mm_12.7mm', '12.7mm_twin_x2', 'pt_50cal_20mm'], mounts: [...sides(0.53, 0.28, 3), [0.12, 0, 'bow', 3.5]] },
  ],
  // Elco 77（us_01 の自艇）: 左右の連装 .50 の銃座。ストアの 37mm は艇首（PT-109 の甲板の 37mm の所）・40mm は艇尾（絵には無い＝設計の既定）
  elco77: [
    { guns: ['12.7mm_twin_x2', '20mm_12.7mm'], mounts: sides(0.53, 0.28, 3) },
    { guns: ['37mm_m4'], mounts: [[0.1, 0, 'bow', 3.5]] },
    { guns: ['40mm_bofors', '40mm_37mm'], mounts: [[0.88, 0, 'stern', 4]] },
  ],
  // 初期の Higgins 78（us_07 の自艇）: 艇尾の 40 mm と、左右の連装 .50・艇首の 20 mm
  higgins78: [
    { guns: ['40mm_37mm', '40mm_bofors', '37mm_m4'], mounts: [[0.87, 0, 'stern', 4]] },
    { guns: ['20mm_12.7mm', '12.7mm_twin_x2'], mounts: [...sides(0.52, 0.28, 3), [0.12, 0, 'bow', 3.5]] },
  ],
  // T-38（jp_06・jp_03 の 18 隻）: 船室の上の機銃（全周）
  t38: [{ guns: ['25mm_type96'], mounts: [[0.475, 0, 'all', 2.5]] }],
  // T-14（jp_05）: 船室の上の 13 mm（全周）
  t14: [{ guns: ['13mm_type93'], mounts: [[0.55, 0, 'all', 2.5]] }],
  // 隼艇 H-38（jp_01 のハード）: 前と後ろの 25 mm
  h38: [{ guns: ['25mm_type96'], mounts: [[0.22, 0, 'bow', 3.5], [0.78, 0, 'stern', 3.5]] }],
  // S ボート（us_07 の敵）: 艇首の 20 mm と中央の 20 mm 連装（全周）
  sboat: [{ guns: ['sboat_20mm'], mounts: [[0.04, 0, 'bow', 2.5], [0.55, 0, 'all', 3]] }],
  // 大発（us_03。絵に機銃は無い＝設計の既定）: 機関の覆いの前の 13 mm（全周）
  barge: [{ guns: ['mg_13mm'], mounts: [[0.7, 0, 'all', 2]] }],
};
