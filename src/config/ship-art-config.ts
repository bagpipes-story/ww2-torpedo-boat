// v0.7.0（アートと音①：コードで描く絵）の艦の絵（駆逐艦・輸送船・卯月）の定数。S2a の assets/destroyer-art・transport-art が起動時に 1 回だけ描く。
// パレットは boat-art-config（敵・輸送船・味方）。ゲームの強さの値ではないので data/*.json には置かない（evac-art-config と同じ考え）。何も import しない。

/**
 * 敵の id → 駆逐艦の絵の鍵（spec-v0700 D3。S2a で world-enemies が shipArtKey(mission.enemyId) を DestroyerGroup の新しい最後の引数で渡し、Destroyer の既存の textureKey に流す。
 * setup には何も足さない＝R15）。表に無い id は SHIP_ART_DEFAULT_KEY（v0.6.11 までの 1 枚）。値は TEXTURE_KEYS の値か、まだ作らない鍵（tests/art-inventory の PLANNED_NEW）
 */
export const SHIP_ART_DEFAULT_KEY = 'tex-destroyer';
export const SHIP_ART_KEY_BY_ENEMY: Readonly<Record<string, string>> = {
  ijn_destroyer: 'tex-destroyer',
  us_destroyer: 'tex-destroyer-us',
  ijn_destroyer_mutsuki_enemy: 'tex-destroyer-mutsuki', // v0.8.1 S2（spec-v0810 §3.6 D-A1）: us_06 の敵の卯月＝睦月型の形を敵の色で（味方の卯月 tex-destroyer-friendly と同じ置き方）
  ijn_subchaser: 'tex-subchaser', // v0.8.1 S2b（D-A2）: us_06 のハードの駆潜艇（第13号型）＝新しい形 'subchaser' を敵の色で（Boot の generatePicketTextures が hard の picket_enemy_id から 1 回）
  // v0.8.2 S2b（spec-v0820 D-A1・D-A2）: us_05 の列の戦艦（扶桑型）と重巡（最上）＝新しい形 'fuso'・'mogami' を敵の色で（Boot の generateColumnTextures が transit.column から 1 回ずつ）
  ijn_battleship_fuso: 'tex-battleship-fuso', ijn_cruiser_mogami: 'tex-cruiser-mogami',
  // v0.10.4 S1: 殴り込みの新しい艦＝新しい形 'kongo'・'yamato'・'myoko'・'nagara' を敵の色で（殴り込みの戦闘の始めに assets/raid-ship-art が 1 回ずつ。S0 は扶桑型・最上・駆逐艦の絵の代用）
  ijn_battleship_kongo: 'tex-battleship-kongo', ijn_battleship_yamato: 'tex-battleship-yamato', ijn_cruiser_myoko: 'tex-cruiser-myoko', ijn_cruiser_nagara: 'tex-cruiser-nagara',
};
export function shipArtKey(enemyId: string): string {
  return SHIP_ART_KEY_BY_ENEMY[enemyId] ?? SHIP_ART_DEFAULT_KEY;
}

/**
 * v0.7.0 IP2b: 艦の絵のテクスチャの密度（1 世界単位の px ＝ RENDER_SCALE × これ。表に無い鍵は 1）。絵は ART_TEX_DENSITY 倍の画素で描き、スプライトは 1 / (RENDER_SCALE × これ) で表示する
 * （世界の大きさは今のまま）。2 の冪に限る: (1/k)/S と w·S は丸めが変わらないので displayWidth・displayHeight（卯月の名前の y・航跡・火災が読む）は S = 1 とビット同一（tests/art-inventory）
 */
export const ART_TEX_DENSITY: Readonly<Record<string, number>> = {
  'tex-destroyer': 2, 'tex-destroyer-us': 2, 'tex-destroyer-friendly': 2, 'tex-transport': 2, 'tex-transport-friendly': 2,
  'tex-destroyer-mutsuki': 2, // v0.8.1 S2（D-A1。敵の卯月）
  'tex-subchaser': 2, // v0.8.1 S2b（D-A2。ハードの駆潜艇）
  'tex-battleship-fuso': 2, 'tex-cruiser-mogami': 2, // v0.8.2 S2b（D-A1・D-A2。us_05 の戦艦・重巡）
  'tex-battleship-kongo': 2, 'tex-battleship-yamato': 2, 'tex-cruiser-myoko': 2, 'tex-cruiser-nagara': 2, // v0.10.4 S1（殴り込みの戦艦・重巡・軽巡）
  // v0.7.0 IP3（実機 3 回目の U10「自機（魚雷艇）と大発も視覚的なクオリティを上げてください」）: 艇 5 枚・敵の米PT・大発 2 枚。表示は game-config の artImageScale
  'tex-boat-us_elco80': 2, 'tex-boat-us_elco77': 2, 'tex-boat-jp_t38': 2, 'tex-boat-jp_t14': 2, 'tex-boat-jp_h38_hayabusa': 2, 'tex-pt-boat': 2, 'tex-barge': 2, 'tex-barge-friendly': 2,
  // v0.8.5 S2（us_07）: 初期の Higgins・S ボート・味方のフレッチャー級（フィッチとコリー）
  'tex-boat-us_higgins78': 2, 'tex-sboat': 2, 'tex-destroyer-ally-us': 2,
};
export function artTexDensity(key: string): number {
  return ART_TEX_DENSITY[key] ?? 1;
}

/**
 * 艦の当たりの形（R22）: 当たりは船幅の円を軸に並べたカプセル（core/torpedo-solver。艦首・艦尾まで船幅いっぱい）。絵の輪郭が当たりより痩せないよう、
 * 長さの SHIP_FULL_BEAM_FROM〜TO の間は幅 ≥ SHIP_FULL_BEAM_SHARE × B、艦首の先は画素の 0 行目、艦尾は長さの SHIP_STERN_MIN_SHARE 以上まで描く
 */
export const SHIP_FULL_BEAM_FROM = 0.2;
export const SHIP_FULL_BEAM_TO = 0.85;
export const SHIP_FULL_BEAM_SHARE = 0.92;
export const SHIP_STERN_MIN_SHARE = 0.98;
/**
 * v0.10.4 IP1（ユーザーの実機の感想 2026-12-09「艦のフォルムが大和型、金剛型、扶桑型ともにデフォルメしすぎて見分けにくい」）: R22 の例外＝戦艦 3 形は実艦の平面形（艦首と艦尾へ曲線で細る）。
 * 当たりは今のカプセルのまま（世界は同じ）なので、絵は艦首と艦尾の近くで当たりより細い（金剛型の長さの 0.19 で片舷 約 5 m）。中央部 SHIP_TRUE_FORM_MID は外の輪郭が船幅いっぱい、
 * 長さの SHIP_FULL_BEAM_FROM〜TO は船幅の SHIP_TRUE_FORM_MIN_SHARE 以上（tests/ship-art）
 */
export const SHIP_TRUE_FORM_KINDS: readonly ShipArtKind[] = ['fuso', 'kongo', 'yamato'];
export const SHIP_TRUE_FORM_MID: readonly [number, number] = [0.37, 0.62];
export const SHIP_TRUE_FORM_MIN_SHARE = 0.65;
/** 大発の艇首の道板の幅（船幅に対して。v0.4.2 の placeholder の輪郭＝平たい艇首が見分けの鍵） */
export const BARGE_RAMP_BEAM_SHARE = 0.76;

/** 艦の絵の乱れの乱数の種（絵だけ。ゲームの乱数とは別） */
export const ART_SEED_SHIP = 7101;

/**
 * 艦の絵の形の種類（S2a。spec §4.2）と、鍵 → 形の表。陽炎型（敵の駆逐艦）・フレッチャー級（jp_06 の米駆逐艦）・睦月型（卯月）・輸送船（敵と味方の 2 枚は同じ形で色だけ違う）・駆潜艇（v0.8.1 S2b）・
 * 戦艦の扶桑型と重巡の最上（v0.8.2 S2b。置き方は assets/capital-plan・細部は capital-art-config）・殴り込みの戦艦 金剛型・大和型・重巡 妙高型・軽巡 長良型（v0.10.4 S1。細部は raid-capital-art-config）
 */
export type ShipArtKind = 'kagero' | 'fletcher' | 'mutsuki' | 'transport' | 'subchaser' | 'fuso' | 'mogami' | 'kongo' | 'yamato' | 'myoko' | 'nagara';
export const SHIP_ART_KIND_BY_KEY: Readonly<Record<string, ShipArtKind>> = {
  'tex-destroyer': 'kagero', 'tex-destroyer-us': 'fletcher', 'tex-destroyer-friendly': 'mutsuki', 'tex-transport': 'transport', 'tex-transport-friendly': 'transport',
  'tex-destroyer-mutsuki': 'mutsuki', // v0.8.1 S2（D-A1。敵の卯月）
  'tex-subchaser': 'subchaser', // v0.8.1 S2b（D-A2。ハードの駆潜艇）
  'tex-battleship-fuso': 'fuso', 'tex-cruiser-mogami': 'mogami', // v0.8.2 S2b（D-A1・D-A2）
  'tex-destroyer-ally-us': 'fletcher', // v0.8.5 S2（us_07）: 味方のフィッチとコリー＝フレッチャー級の形を味方の色で（Gleaves 型の代わり。2 本煙突で似る＝spec §9 の 9）
  'tex-battleship-kongo': 'kongo', 'tex-battleship-yamato': 'yamato', 'tex-cruiser-myoko': 'myoko', 'tex-cruiser-nagara': 'nagara', // v0.10.4 S1（殴り込み）
};
export const SHIP_ART_DEFAULT_KIND: ShipArtKind = 'kagero';
export function shipArtKind(key: string): ShipArtKind {
  return SHIP_ART_KIND_BY_KEY[key] ?? SHIP_ART_DEFAULT_KIND;
}

/**
 * 艦の絵の置き方（位置はすべて長さの割合: 艦首 0・艦尾 1。幅は B の倍・大きさは世界単位か長さの割合）。
 * hull: [割合, 半幅（B/2 の倍）] を艦首から艦尾へ（最初は艦首の先 [0, 0]・最後は艦尾。R22: 長さの 0.19〜0.86 は幅いっぱい＝当たりのカプセルを細らせない）。
 * forecastle: 船首楼の段 [位置, 'line'（明るい横線）| 'notch'（切れ込み＝暗い帯）]。null は平甲板。
 * bridge: [前, 後, 幅] 艦橋（上部構造の色の角丸の塊。上面は明るい）。
 * funnels: [位置, 幅（B 倍）, 長さ（割合）] 煙突（暗い楕円に明るい縁）。
 * mounts: [位置, 幅（B 倍）, 砲身の向き 1＝前・−1＝後] 砲。幅 ≥ SHIP_TWIN_MIN_B なら連装の箱（砲身 2 本）、未満は単装の丸い台（砲身 1 本）。
 * tubes: [位置, 幅（B 倍）] 魚雷の発射管の台（中央に明るい筋）。tubs: [位置, 中心の x（B 倍）] 機銃の丸い台。
 * hatches: [前, 後, 幅] 船倉のハッチ（明るい縁の暗い矩形。輸送船）。masts: 位置（明るい点）。derricks: [前, 後] 荷役の腕（中心線の 2 単位の線）。
 */
export interface ShipArtLayout {
  readonly hull: readonly (readonly [number, number])[];
  /** v0.10.4 IP1: 甲板の縁（張り出し＝バルジのある戦艦だけ。hull は張り出しを含む外の輪郭＝当たりの船幅）。無ければ hull が甲板の縁 */
  readonly deckEdge?: readonly (readonly [number, number])[];
  readonly forecastle: readonly [number, 'line' | 'notch'] | null;
  readonly bridge: readonly [number, number, number];
  readonly funnels: readonly (readonly [number, number, number])[];
  readonly mounts: readonly (readonly [number, number, 1 | -1])[];
  readonly tubes: readonly (readonly [number, number])[];
  readonly tubs: readonly (readonly [number, number])[];
  readonly hatches: readonly (readonly [number, number, number])[];
  readonly masts: readonly number[];
  readonly derricks: readonly (readonly [number, number])[];
}
export const SHIP_ART_LAYOUTS: Readonly<Record<ShipArtKind, ShipArtLayout>> = {
  // 陽炎型の簡略（us_01・us_02）: クリッパー艦首・船首楼の段 30%・連装砲塔 A 15%・艦橋 23〜31%・煙突 2（37%・52%）・四連装の発射管 2（45%・62%）・機銃の台 69%・連装砲塔 X・Y（78%・86%）・丸い艦尾
  kagero: {
    hull: [[0, 0], [0.03, 0.26], [0.08, 0.56], [0.14, 0.8], [0.19, 1], [0.86, 1], [0.93, 0.8], [0.975, 0.56], [1, 0.3]],
    forecastle: [0.3, 'line'], bridge: [0.23, 0.31, 0.6], funnels: [[0.37, 0.4, 0.05], [0.52, 0.4, 0.05]],
    mounts: [[0.15, 0.5, 1], [0.78, 0.5, -1], [0.86, 0.5, -1]], tubes: [[0.45, 0.55], [0.62, 0.55]], tubs: [[0.69, 0.22], [0.69, -0.22]],
    hatches: [], masts: [0.34, 0.57], derricks: [],
  },
  // フレッチャー級（jp_06 の米駆逐艦。新しい鍵 tex-destroyer-us）: 平甲板・単装 5 インチ 5 基（11%・19%・72%・80%・88%）・艦橋 24〜31%・煙突 2（38%・50%）・五連装の発射管 2（56%・64%）・40 mm の台 68%・角のある艦尾
  fletcher: {
    hull: [[0, 0], [0.03, 0.24], [0.08, 0.52], [0.14, 0.78], [0.19, 1], [0.86, 1], [0.95, 0.9], [0.985, 0.72], [1, 0.55]],
    forecastle: null, bridge: [0.24, 0.31, 0.55], funnels: [[0.38, 0.34, 0.045], [0.5, 0.34, 0.045]],
    mounts: [[0.11, 0.36, 1], [0.19, 0.36, 1], [0.72, 0.36, -1], [0.8, 0.36, -1], [0.88, 0.36, -1]], tubes: [[0.56, 0.5], [0.64, 0.5]], tubs: [[0.68, 0.22], [0.68, -0.22]],
    hatches: [], masts: [0.335], derricks: [],
  },
  // 睦月型（卯月。寸法は厳守＝名前の y）: 匙形の艦首・単装 12 cm 4 基（12%・36.5%・70%・88%）・艦橋 19〜26%・船首楼の後ろの切れ込み 27.5%・煙突 2（30%・48%）・三連装の発射管 2（41.5%・58%）
  mutsuki: {
    hull: [[0, 0], [0.02, 0.3], [0.06, 0.62], [0.12, 0.86], [0.19, 1], [0.86, 1], [0.93, 0.82], [0.975, 0.58], [1, 0.3]],
    forecastle: [0.275, 'notch'], bridge: [0.19, 0.26, 0.6], funnels: [[0.3, 0.4, 0.04], [0.48, 0.4, 0.04]],
    mounts: [[0.12, 0.34, 1], [0.365, 0.34, 1], [0.7, 0.34, -1], [0.88, 0.34, -1]], tubes: [[0.415, 0.5], [0.58, 0.5]], tubs: [[0.66, 0.2], [0.66, -0.2]],
    hatches: [], masts: [0.165], derricks: [],
  },
  // 駆潜艇（第13号型。v0.8.1 S2b の D-A2。us_06 のハード。51 × 6.7 m の小艦）: 船首楼の段 38%・前に盾つきの単装の 8 cm 高角砲 1（15%）・小さな艦橋 25〜34%・マスト 35.5%・煙突 1（44%）・
  // 13.2 mm の台 2（56%）と艦尾の爆雷の投射機の台（中心線 74%。爆雷の軌条と爆雷の山は destroyer-art-config）・角に近い艦尾
  subchaser: {
    hull: [[0, 0], [0.03, 0.3], [0.08, 0.6], [0.14, 0.85], [0.19, 1], [0.86, 1], [0.94, 0.88], [0.98, 0.72], [1, 0.6]],
    forecastle: [0.38, 'line'], bridge: [0.25, 0.34, 0.6], funnels: [[0.44, 0.4, 0.055]],
    mounts: [[0.15, 0.36, 1]], tubes: [], tubs: [[0.56, 0.22], [0.56, -0.22], [0.74, 0]],
    hatches: [], masts: [0.355], derricks: [],
  },
  // 戦艦 扶桑型（v0.8.2 S2b の D-A1。us_05 の山城・扶桑。212.75 × 33.1 m＝425.5 × 66.2 単位）: 細い艦首・船首楼の段 49%・丸い艦尾。v0.8.2 S2c（ユーザーの実機の感想「もう少しディティールに」）で
  // 山城の 1944 年の並び（資料は scratchpad の facts-S2c）に直した: 連装の主砲塔 6＝1 番 21.5%・2 番 28.5%（前向き。2 は背負い式）・塔の艦橋の足元 32〜43%・3 番 46%（後ろ向き）・煙突 56.5%・
  // 4 番 61.5%（後ろ向き）・後檣 71%・5 番 76.5%・6 番 83.5%（後ろ向き。5 は背負い式）。背負い式の砲身は下の砲塔の上を越える（capital-art-config の砲身・tests/capital-art）
  // v0.10.4 IP1（ユーザーの実機の感想 2026-12-09「艦のフォルムが大和型、金剛型、扶桑型ともにデフォルメしすぎて見分けにくい」）: 平面形を実艦に寄せた（曲線は scratchpad の forms＝CHANGELOG）。
  // 外の輪郭 hull は張り出し（バルジ）を含む水線（33.1 m＝当たりの船幅）、甲板の縁 deckEdge は改装前の船幅 28.65 m（0.866 B）。艦首は凸の曲線で 0.29 から甲板いっぱい・艦尾は 0.74 から U 字（端 0.24）。
  fuso: {
    hull: [[0, 0], [0.01, 0.067], [0.02, 0.13], [0.035, 0.22], [0.05, 0.304], [0.07, 0.406], [0.09, 0.497], [0.11, 0.577], [0.13, 0.646], [0.15, 0.706], [0.17, 0.755], [0.19, 0.794], [0.21, 0.836], [0.23, 0.881], [0.25, 0.921], [0.27, 0.955], [0.29, 0.982], [0.31, 0.998], [0.33, 1], [0.65, 1], [0.67, 0.999], [0.69, 0.99], [0.71, 0.975], [0.73, 0.955], [0.75, 0.933], [0.77, 0.91], [0.79, 0.889], [0.81, 0.869], [0.83, 0.85], [0.85, 0.832], [0.87, 0.807], [0.89, 0.77], [0.91, 0.719], [0.93, 0.651], [0.95, 0.564], [0.965, 0.484], [0.98, 0.391], [0.99, 0.32], [1, 0.242]],
    deckEdge: [[0, 0], [0.01, 0.067], [0.02, 0.13], [0.035, 0.22], [0.05, 0.304], [0.07, 0.406], [0.09, 0.497], [0.11, 0.577], [0.13, 0.646], [0.15, 0.706], [0.17, 0.755], [0.19, 0.794], [0.21, 0.825], [0.23, 0.846], [0.25, 0.859], [0.27, 0.865], [0.29, 0.866], [0.75, 0.866], [0.77, 0.865], [0.79, 0.863], [0.81, 0.858], [0.83, 0.849], [0.85, 0.832], [0.87, 0.807], [0.89, 0.77], [0.91, 0.719], [0.93, 0.651], [0.95, 0.564], [0.965, 0.484], [0.98, 0.391], [0.99, 0.32], [1, 0.242]],
    forecastle: [0.49, 'line'], bridge: [0.32, 0.43, 0.5], funnels: [[0.565, 0.3, 0.05]],
    mounts: [[0.215, 0.4, 1], [0.285, 0.4, 1], [0.46, 0.4, -1], [0.615, 0.4, -1], [0.765, 0.4, -1], [0.835, 0.4, -1]], tubes: [], tubs: [],
    hatches: [], masts: [0.71], derricks: [],
  },
  // 重巡 最上（v0.8.2 S2b の D-A2。1944 年の航空巡洋艦。200.6 × 20.2 m＝401.2 × 40.4 単位）: 前部の連装の主砲塔 3（13%・20.5%・27.5%。S2c: 3 番が背負い式）・艦橋 30〜35.5%・
  // 傾いた太い煙突 1（S2c: 39.5〜47.5%）・船首楼の段 50%・前檣 36.5%（S2c）と主檣 51%（後部の飛行甲板 60〜95.5%・カタパルト・高角砲は capital-layout-config）
  mogami: {
    hull: [[0, 0], [0.025, 0.24], [0.07, 0.52], [0.12, 0.76], [0.16, 0.92], [0.19, 1], [0.86, 1], [0.93, 0.86], [0.975, 0.66], [1, 0.42]],
    forecastle: [0.5, 'line'], bridge: [0.3, 0.355, 0.5], funnels: [[0.435, 0.36, 0.08]],
    mounts: [[0.13, 0.42, 1], [0.205, 0.42, 1], [0.275, 0.42, 1]], tubes: [], tubs: [],
    hatches: [], masts: [0.365, 0.51], derricks: [],
  },
  // v0.10.4 S1（殴り込みの新しい艦。細部は raid-capital-art-config。並び〔向き・背負い式・数〕は資料、位置〔長さの割合〕は図面と模型の記述からの推定＝CHANGELOG の v0.10.4 S1）
  // 金剛型（1944 年。222 × 31 m＝444 × 62 単位）: 長い船首楼（56.5% で一段下がる）・主砲塔 1・2（前向き。2 は背負い式）・塔の艦橋 28〜36%・太い前の煙突 39% と細い後ろの煙突 48%・
  // 三脚の後檣 52%・3 番（60%。後ろ向き・甲板の高さ）・中心線のカタパルト（3・4 番の間）・4 番（80%。後ろ向き）・延ばした丸い艦尾
  // v0.10.4 IP1: 巡洋戦艦の細く長い艦首（0.35 から甲板いっぱい）と延長した細い艦尾（0.66 から・端 0.16）。外の輪郭は張り出しを含む水線（31 m）、甲板の縁は改装前の船幅 28.04 m（0.904 B）
  kongo: {
    hull: [[0, 0], [0.01, 0.045], [0.02, 0.089], [0.035, 0.152], [0.05, 0.214], [0.07, 0.293], [0.09, 0.368], [0.11, 0.439], [0.13, 0.505], [0.15, 0.568], [0.17, 0.626], [0.19, 0.679], [0.21, 0.728], [0.23, 0.771], [0.25, 0.822], [0.27, 0.878], [0.29, 0.927], [0.31, 0.963], [0.33, 0.987], [0.35, 0.998], [0.37, 1], [0.62, 1], [0.63, 0.999], [0.65, 0.994], [0.67, 0.985], [0.69, 0.972], [0.71, 0.956], [0.73, 0.935], [0.75, 0.909], [0.77, 0.877], [0.79, 0.84], [0.81, 0.801], [0.83, 0.763], [0.85, 0.721], [0.87, 0.671], [0.89, 0.614], [0.91, 0.55], [0.93, 0.478], [0.95, 0.398], [0.965, 0.333], [0.98, 0.263], [0.99, 0.214], [1, 0.163]],
    deckEdge: [[0, 0], [0.01, 0.045], [0.02, 0.089], [0.035, 0.152], [0.05, 0.214], [0.07, 0.293], [0.09, 0.368], [0.11, 0.439], [0.13, 0.505], [0.15, 0.568], [0.17, 0.626], [0.19, 0.679], [0.21, 0.728], [0.23, 0.771], [0.25, 0.81], [0.27, 0.842], [0.29, 0.869], [0.31, 0.889], [0.33, 0.902], [0.35, 0.904], [0.67, 0.904], [0.69, 0.902], [0.71, 0.896], [0.73, 0.887], [0.75, 0.873], [0.77, 0.855], [0.79, 0.83], [0.81, 0.8], [0.83, 0.763], [0.85, 0.721], [0.87, 0.671], [0.89, 0.614], [0.91, 0.55], [0.93, 0.478], [0.95, 0.398], [0.965, 0.333], [0.98, 0.263], [0.99, 0.214], [1, 0.163]],
    forecastle: [0.565, 'line'], bridge: [0.28, 0.36, 0.5], funnels: [[0.39, 0.3, 0.058], [0.48, 0.25, 0.05]],
    mounts: [[0.185, 0.42, 1], [0.25, 0.42, 1], [0.6, 0.42, -1], [0.8, 0.42, -1]], tubes: [], tubs: [],
    hatches: [], masts: [0.52], derricks: [],
  },
  // 大和（1944 年 10 月。263 × 38.9 m＝526 × 77.8 単位）: 強い舷の張り出しの艦首・三連装の主砲塔 1（28%）・2（35%。背負い式）・前の 15.5 cm 三連装（41%。高い台）・塔の艦橋 42.5〜49%・
  // 探照灯の台に囲まれた後ろへ傾いた煙突 53%・後檣 58%・後ろの射撃指揮所・後ろの 15.5 cm（65%）・3 番（72%。後ろ向き）・75.5% から一段低い航空機の甲板・幅の広い丸い艦尾
  // v0.10.4 IP1: 張り出しの無い幅広の船体（甲板の縁＝外の輪郭）・強い舷の張り出し（フレア）でふくらんだ艦首（0.29 から甲板いっぱい）・幅の広い U 字の艦尾（0.66 から・端 0.35）
  yamato: {
    hull: [[0, 0], [0.01, 0.097], [0.02, 0.187], [0.035, 0.311], [0.05, 0.421], [0.07, 0.549], [0.09, 0.657], [0.11, 0.746], [0.13, 0.818], [0.15, 0.875], [0.17, 0.919], [0.19, 0.951], [0.21, 0.973], [0.23, 0.987], [0.25, 0.995], [0.27, 0.999], [0.29, 1], [0.69, 1], [0.71, 0.999], [0.73, 0.997], [0.75, 0.994], [0.77, 0.987], [0.79, 0.978], [0.81, 0.963], [0.83, 0.943], [0.85, 0.915], [0.87, 0.88], [0.89, 0.835], [0.91, 0.778], [0.93, 0.71], [0.95, 0.627], [0.965, 0.556], [0.98, 0.474], [0.99, 0.414], [1, 0.35]],
    forecastle: [0.755, 'line'], bridge: [0.425, 0.49, 0.44], funnels: [[0.533, 0.26, 0.05]],
    mounts: [[0.28, 0.48, 1], [0.35, 0.48, 1], [0.72, 0.48, -1]], tubes: [], tubs: [],
    hatches: [], masts: [0.58], derricks: [],
  },
  // 妙高型（1944 年の那智。203.8 × 20.7 m＝407.6 × 41.4 単位）: 平甲板・主砲塔 1（17%）・2（21.5%。背負い式）・3（25.5%。艦橋へ向く後ろ向き＝見分けの鍵）・艦橋 29〜35%・
  // 二つの煙路を合わせた太い前の煙突 41% と細い後ろの煙突 51%（どちらも後ろへ傾く）・三脚の後檣 55.5%・航空機の甲板・4 番（72.5%。後ろ向き・背負い式）・5 番（77.5%。後ろ向き）
  myoko: {
    hull: [[0, 0], [0.025, 0.24], [0.07, 0.52], [0.12, 0.76], [0.16, 0.92], [0.19, 1], [0.86, 1], [0.93, 0.84], [0.975, 0.62], [1, 0.38]],
    forecastle: null, bridge: [0.29, 0.35, 0.5], funnels: [[0.41, 0.34, 0.08], [0.51, 0.24, 0.04]],
    mounts: [[0.17, 0.41, 1], [0.215, 0.41, 1], [0.255, 0.41, -1], [0.725, 0.41, -1], [0.775, 0.41, -1]], tubes: [], tubs: [],
    hatches: [], masts: [0.355, 0.555], derricks: [],
  },
  // 長良型（1944 年の阿武隈。162.1 × 14.2 m＝324.2 × 28.4 単位）: 単装 14 cm の 1（11.5%）・2（16.5%。艦橋の前の高い台）・艦橋 18〜24.5% と三脚の前檣・
  // 前の発射管の跡の切れ込み 27%・煙突 3（34.5・42・49.5%）・後檣 64%・6 番（74%。後ろ向き・後部の甲板室の上）。5 番（1943 年に撤去）・カタパルト（1944 年 3 月に撤去）は無い
  nagara: {
    hull: [[0, 0], [0.02, 0.28], [0.06, 0.58], [0.12, 0.84], [0.19, 1], [0.86, 1], [0.93, 0.84], [0.975, 0.62], [1, 0.36]],
    forecastle: [0.27, 'notch'], bridge: [0.18, 0.228, 0.42], funnels: [[0.345, 0.3, 0.045], [0.42, 0.3, 0.045], [0.495, 0.3, 0.045]],
    mounts: [[0.115, 0.3, 1], [0.165, 0.3, 1], [0.74, 0.3, -1]], tubes: [], tubs: [],
    hatches: [], masts: [0.232, 0.64], derricks: [],
  },
  // 輸送船（敵は灰赤・味方は薄い青。味方の 1 枚は寸法を厳守＝名前と状態の行の y）: 丸い艦首と艦尾・船倉のハッチ 4（前 2・後ろ 2）・中央やや後ろの船橋 50〜62% と煙突 66%・マスト 2 と荷役の腕
  transport: {
    hull: [[0, 0], [0.015, 0.4], [0.04, 0.7], [0.09, 0.9], [0.15, 0.98], [0.19, 1], [0.86, 1], [0.92, 0.92], [0.97, 0.7], [1, 0.4]],
    forecastle: null, bridge: [0.5, 0.62, 0.6], funnels: [[0.66, 0.3, 0.045]], mounts: [], tubes: [], tubs: [],
    hatches: [[0.16, 0.24, 0.5], [0.3, 0.38, 0.5], [0.7, 0.78, 0.5], [0.82, 0.9, 0.5]], masts: [0.27, 0.8], derricks: [[0.2, 0.26], [0.28, 0.35], [0.73, 0.79], [0.81, 0.88]],
  },
};
/** 側の暗い帯（リムの内側。幅 10 単位以上の艦だけ）: 幅（単位）と長さの範囲 */
export const SHIP_SIDE_BAND_UNITS = 2;
export const SHIP_SIDE_BAND_FROM = 0.12;
export const SHIP_SIDE_BAND_TO = 0.9;
/** 中心線の明るい筋（枕の陰影。回転に依らない）: 長さの範囲・半幅（B 倍）・濃さ */
export const SHIP_CENTER_FROM = 0.08;
export const SHIP_CENTER_TO = 0.95;
export const SHIP_CENTER_HALF_W_OF_B = 0.15;
export const SHIP_CENTER_ALPHA = 0.22;
/** 砲: 連装の箱の長さ（割合）・砲身の長さ（割合。単装は 0.025）・砲身の幅（単位）・連装とみなす幅（B 倍）・連装の砲身の間隔（中心から、単位） */
export const SHIP_MOUNT_LEN_SHARE = 0.04;
export const SHIP_BARREL_LEN_SHARE_TWIN = 0.03;
export const SHIP_BARREL_LEN_SHARE_SINGLE = 0.022;
export const SHIP_BARREL_UNITS = 2;
export const SHIP_TWIN_MIN_B = 0.4;
export const SHIP_TWIN_BARREL_DX = 2;
/** 発射管の台の長さ（割合）・機銃の台の半径・マストの点の半径・煙突の明るい縁（単位）・ハッチの明るい縁（単位）・角の丸み・船首楼の段の帯の高さ・艦橋の上面の内寄せと濃さ・荷役の腕の幅 */
export const SHIP_TUBE_LEN_SHARE = 0.035;
export const SHIP_TUB_R = 1.8;
export const SHIP_MAST_R = 1.2;
export const SHIP_FUNNEL_RING_UNITS = 1.5;
export const SHIP_HATCH_BORDER_UNITS = 2;
export const SHIP_CORNER_UNITS = 1.5;
export const SHIP_FORECASTLE_UNITS = 2;
export const SHIP_BRIDGE_TOP_INSET = 2;
export const SHIP_BRIDGE_TOP_ALPHA = 0.5;
export const SHIP_DERRICK_UNITS = 2;
/** 明るい点（砲塔・台の中心）の半径と濃さ */
export const SHIP_DOT_R = 1.2;
export const SHIP_DOT_ALPHA = 0.9;

/** 大発（spec §4.2。輪郭は v0.4.2 の placeholder のまま: 艇首の道板 0.76B・道板の長さ 0.08L・艇尾は角）: 荷台（暗い内側）・荷の点・艇尾の機関と操舵の塊 */
export const BARGE_RAMP_LEN_SHARE = 0.08;
export const BARGE_WELL_INSET_UNITS = 2;
export const BARGE_WELL_FROM = 0.2;
export const BARGE_WELL_TO = 0.66;
export const BARGE_CARGO_DOTS: readonly (readonly [number, number])[] = [[0.3, -0.6], [0.42, 0.6], [0.54, -0.6]];
export const BARGE_CARGO_DOT_R = 1;
export const BARGE_STERN_FROM = 0.72;
export const BARGE_STERN_TO = 0.92;
export const BARGE_STERN_INSET_UNITS = 1.9;
