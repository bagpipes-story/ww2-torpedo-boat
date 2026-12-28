// 火の絵（砲口・爆発・炎・煙・光。v0.13.16）の見せ方の定数（沈没は config/sink-art-config）。ゲームの強さの値ではない。重ね順は config/fx-depth-config。何も import しない。

/** 熱 0〜1 → 炎の色 [熱, r, g, b, 煙を隠す濃さ]。頂は生成り（真っ白にしない＝ユーザーの言葉「フラッシュのような白色や輝度は落ち着かせてください」） */
export const FIRE_RAMP: readonly (readonly [number, number, number, number, number])[] = [
  [0, 0, 0, 0, 0],
  [0.16, 34, 9, 4, 0.1],
  [0.3, 112, 34, 12, 0.42],
  [0.45, 200, 78, 22, 0.8],
  [0.6, 246, 126, 34, 1],
  [0.76, 255, 174, 66, 1],
  [0.9, 255, 212, 124, 1],
  [1, 255, 232, 176, 1],
];

/** 砲口の絵の原点（砲口の先）の横の位置（幅の割合） */
export const MUZZLE_ORIGIN_X = 0.12;

// ---- 絵の束（assets/fire-atlas）。2 枚とも 2 の累乗の大きさ＝縮んだ絵（mipmap）を作れる（殴り込みの引き 0.32 でちらつかない） ----
/** 束 A（爆発）・束 B（砲口・煙・炎・光・油と泡・小物） */
export const FIRE_TEX_A = 'tex-fire-a';
export const FIRE_TEX_B = 'tex-fire-b';
export const FIRE_A_W = 2048;
export const FIRE_A_H = 1024;
export const FIRE_B_W = 2048;
export const FIRE_B_H = 1024;
/** 絵だけの乱数の種（組ごと。形の好みで選んだ） */
export const FIRE_SEEDS = { blast: [2, 7], smoke: [25, 26, 27, 29], muzzle: [5, 9, 12, 21], mg: [15, 16, 17], flame: [35, 36, 37], patch: [41] } as const;
/** 爆発: 一辺 px・コマの始まりの秒の表（終わりの秒が最後。初めほど細かい） */
export const BLAST_PX = 192;
export const BLAST_AT_S: readonly number[] = [0, 0.018, 0.038, 0.062, 0.092, 0.13, 0.175, 0.23, 0.295, 0.37, 0.455, 0.55, 0.655, 0.77, 0.9, 1.05, 1.22, 1.42, 1.65];
export const BLAST_N = BLAST_AT_S.length - 1;
/** 火の玉の半径（広がり切った時）が絵の一辺に占める割合＝世界の半径 m から倍を出す */
export const BLAST_BODY = 0.36;
/** 煙の玉: 一辺 px・コマ数・体の半径の割合 */
export const SMOKE_PX = 128;
export const SMOKE_N = 8;
export const SMOKE_BODY = 0.36;
/** 大砲の砲口: 幅 × 高さ px・コマの始まりの秒の表（初めの 0.12 秒に 6 コマ・火が消えていく 0.1〜0.27 秒に 4 コマ） */
export const MUZZLE_W = 200;
export const MUZZLE_H = 120;
export const MUZZLE_AT_S: readonly number[] = [0, 0.017, 0.034, 0.053, 0.076, 0.1, 0.128, 0.162, 0.205, 0.27, 0.42, 0.75, 1.15];
export const MUZZLE_N = MUZZLE_AT_S.length - 1;
/** 機銃の砲口: 幅 × 高さ px・コマの始まりの秒の表 */
export const MG_W = 96;
export const MG_H = 56;
export const MG_AT_S: readonly number[] = [0, 0.017, 0.034, 0.055, 0.09];
export const MG_N = MG_AT_S.length - 1;
/** 燃え続ける炎: 幅 × 高さ px・輪のコマ数・1 周の秒・火元の縦の位置 */
export const FLAME_W = 96;
export const FLAME_H = 128;
export const FLAME_N = 12;
export const FLAME_LOOP_S = 0.95;
export const FLAME_BASE_Y = 0.74;
/** 炎の体の幅 px（世界の直径 m から倍を出す） */
export const FLAME_BODY_PX = 48;
/** 海の上で燃える油の面（真上から。風下＝絵の右へなびく低い炎の群れ）: 幅 × 高さ px・輪のコマ数・1 周の秒 */
export const PATCH_W = 192;
export const PATCH_H = 96;
export const PATCH_N = 10;
export const PATCH_LOOP_S = 0.95;
/** 船体に掛かる丸い光の一辺（足すだけの光。海の上の光は水の絵＝systems/sea-light の addSeaLights） */
export const GLOW_PX = 128;
/** 飛び散る破片 */
export const CHUNK_PX = 24;
export const CHUNK_N = 4;
/** 船体の命中の焦げ（破れた穴と煤。SOOT_N 枚） */
export const SOOT_PX = 64;
export const SOOT_N = 2;
/** 油の膜（OIL_N 枚） */
export const OIL_PX = 128;
export const OIL_N = 3;

// ---- 光（systems/light-fx が枠を持つ。海の上の見せ方は config/water-art-config の FIRE_SEA_*） ----
/** 瞬く光（砲口・爆発・命中）の枠と、燃え続ける火（傷んだ艦・燃える艇・沈んだ所の火）の枠 */
export const LIGHT_SLOTS = 26;
export const LIGHT_STEADY_SLOTS = 48;
/** 光がともるまでの秒（1 フレームで真っ明るくしない）・近くの光とまとめる距離（半径の割合） */
export const LIGHT_ATTACK_S = 0.045;
export const LIGHT_MERGE = 0.3;
/** この秒の内に続けて光った物は 1 つの斉射とみなす */
export const LIGHT_SALVO_S = 0.1;
/** 船体に掛かる光: 海の光に対する濃さ（船体の側は弱く＝明るい船体の色が飛ばない）・同じ所に重なった光の合計の上限（赤い船も青い船も色の系統が残る） */
export const LIGHT_AIR_SHARE = 0.27;
export const LIGHT_AIR_CAP = 0.35;
/** 船体に掛かる光の色（海の光より深い橙＝赤い船も青い船も白けず、火に照らされた色になる） */
export const LIGHT_AIR_TINT = 0xff8a44;
/** 光の色（波頭に掛かる色。淡いと波が白茶けて見えるので深めに）: 砲口（琥珀）・爆発（橙）・燃える火（赤みの橙）・水中の爆発（淡い緑青） */
export const LIGHT_GUN = 0xffa850;
export const LIGHT_BLAST = 0xff9040;
export const LIGHT_FIRE = 0xff7e34;
export const LIGHT_DEEP = 0x7fc8b4;
/** この口径 mm からは主砲の光（枠の種類 mainGun。船体に当てる側が広く届かせる） */
export const LIGHT_MAIN_FROM_MM = 200;
/** 燃え続ける火のゆらぎ [周波数 Hz, 振れ幅]（2 つの和で ±12%・3〜5 Hz。またたきにしない） */
export const LIGHT_FLICKER: readonly (readonly [number, number])[] = [[3.1, 0.07], [4.7, 0.05]];

// ---- 風と煙（systems/smoke-field・ship-smoke-fx・fire-fx） ----
/** 夜の風は 1 つ（どの煙も同じ向きへ流れる）: 向き 度（北 0・右回り）と速さ m/実秒 */
export const WIND_DEG = 65;
export const WIND_MPS = 21;
/** 煙の種類: 大砲の火薬・爆発の黒煙・燃えた海の油煙・沈んだ大きい艦の上に立つ煙の柱（油煙の太い柱）・その根元を下の火が照らす玉 */
export const SMOKE_GUN = 0;
export const SMOKE_BLAST = 1;
export const SMOKE_OIL = 2;
export const SMOKE_PYRE = 3;
export const SMOKE_PYRE_LIT = 4;
/** 中小口径の砲の薄い煙（走る艦の脇に 1 発ずつ残る玉が、足跡や染みに見えないよう、薄くやわらかく早く広がって隣と溶け合う） */
export const SMOKE_THIN = 5;
/** 命中した弾の煙（大砲 1 発と、小艇への命中）: 走る艇の後ろの海へ 1 つずつ流れていく＝縁のほどけた玉から始めて、風下へ引き伸ばし、3 秒で消す（丸い茶色の塊が残ると、海に浮いた岩やごみに見えた） */
export const SMOKE_HIT = 6;
/** 陸に落ちた弾の土煙と、その半径（水に落ちた時の柱の高さの割合） */
export const SMOKE_EARTH = 7;
export const EARTH_SHARE = 0.23;
/** 砲口の火の幅がこの m より大きい砲（主砲）から、濃い砲煙を残す */
export const SMOKE_GUN_FROM_M = 150;
export interface SmokeKind {
  readonly lifeS: number;
  /** 半径 m（生まれた時・消える時） */
  readonly r0: number;
  readonly r1: number;
  readonly alpha: number;
  /** 風に乗る割合・画面の上へ昇る速さ m/秒 */
  readonly wind: number;
  readonly rise: number;
  /** 年の割合ごとの色（等しい刻みで進む） */
  readonly tints: readonly number[];
  /** 下の炎に照らされた玉（絵を上下に返す） */
  readonly under?: boolean;
  /** 始めのコマの割合（縁のほどけたやわらかいコマから始める） */
  readonly from?: number;
  /** 終わりに風下へ引き伸ばす倍（1 つだけ離れて流れる玉。無ければ丸いまま） */
  readonly long?: number;
  /** 灯りに照らされた海の上で、冷たい灰（SMOKE_LIT_TINT）へ寄せる割合の上限（同じ割合だけ薄くもなる）: 照らされた海で一番暗い所にならない */
  readonly cool?: number;
}
/** 色の並びは寿命の SMOKE_TINT_SHARE までに進む（火の色は初めの 1 割だけ＝茶色の玉が甲板に残らない） */
export const SMOKE_TINT_SHARE = 0.42;
export const SMOKE_KINDS: readonly SmokeKind[] = [
  { lifeS: 6, r0: 0.75, r1: 2.3, alpha: 0.3, wind: 0.85, rise: 0, tints: [0x7f828c, 0x737c8d, 0x6a7488, 0x626d83], cool: 0.7 },
  { lifeS: 10, r0: 0.62, r1: 3, alpha: 0.6, wind: 1, rise: 3, tints: [0x8c4834, 0x5c4a4a, 0x4c4a54, 0x444a5a, 0x424b60], cool: 0.5 },
  { lifeS: 11, r0: 0.55, r1: 2.4, alpha: 0.72, wind: 1, rise: 2, tints: [0x8c4c36, 0x5c4a4a, 0x4c4a55, 0x475064] },
  { lifeS: 14, r0: 0.62, r1: 2.3, alpha: 0.95, wind: 0.9, rise: 40, tints: [0xf07038, 0xc85434, 0x964034, 0x6a3a36, 0x54383a, 0x483c42, 0x443f4a, 0x464654, 0x4c5062] },
  { lifeS: 14, r0: 0.6, r1: 2.1, alpha: 0.95, wind: 0.9, rise: 40, under: true, tints: [0xff8040, 0xf46434, 0xe04c2c, 0xc0442c, 0x8c382c, 0x663434, 0x503a40, 0x484450, 0x4a4c5c] },
  { lifeS: 5, r0: 1, r1: 3.9, alpha: 0.17, wind: 0.85, rise: 0, tints: [0x7c8698, 0x6c778c, 0x606c84], from: 0.45, cool: 0.7 },
  { lifeS: 2.9, r0: 0.8, r1: 2.5, alpha: 0.4, wind: 1.15, rise: 2, tints: [0x94604a, 0x66605f, 0x5c6470, 0x5a6780], from: 0.4, long: 2.1, cool: 0.85 },
  { lifeS: 2.6, r0: 0.72, r1: 2.2, alpha: 0.82, wind: 0.6, rise: 9, tints: [0x9c7c54, 0xb0946c, 0xa48f70, 0x948670] },
];
/** 灯りに照らされた海の上の煙の色（照らされた水の体より明るい、冷たい灰）と、寄せる段の数 */
export const SMOKE_LIT_TINT = 0xa9bacb;
export const SMOKE_LIT_STEPS = 4;
/** 昼の光の中の煙（夜の黒煙のままでは、明るい海の上で黒い岩に見えた）: 色をこの色へ寄せる割合・縁のほどけたコマから始める割合・濃さの倍 */
export const SMOKE_DAY_TINT = 0xc2c9d1;
export const SMOKE_DAY_SHARE = 0.6;
export const SMOKE_DAY_FROM = 0.32;
export const SMOKE_DAY_ALPHA = 0.82;
/** 共有の煙の玉の数（任務・殴り込み） */
export const SMOKE_FIELD_POOL = 120;
/** 塗り重ねの重さ（systems/fire-view）: 画面の上の煙の玉がこの数を超えたら、画面の半径がこの px より小さい玉は出さず、艦の煙の間隔をこの倍に延ばす */
export const FIRE_SMOKE_BUSY = 60;
export const FIRE_SMOKE_MIN_PX = 6;
export const FIRE_SMOKE_BUSY_STRETCH = 1.5;

// ---- 爆発・砲口・命中（systems/fire-kit） ----
export const BLAST_POOL = 40;
export const GUN_POOL = 44;
export const MG_POOL = 28;
/** 爆発 1 つの秒: 半径 m に対する寿命（絵の終わりの秒に掛ける割合 [0 m の時, 1 m ごと]。大きい火の玉ほどゆっくり） */
export const BLAST_PACE: readonly [number, number] = [0.5, 0.0062];
/** 大砲の砲口の秒の倍 [12.7 cm の幅の時, 1 m ごと]（46 cm で約 1.25 倍） */
export const MUZZLE_PACE: readonly [number, number] = [0.8, 0.0015];
/** 砲口の火の幅 m（絵の幅）＝ MUZZLE_M_PER × 口径 mm ^ MUZZLE_POW（12.7mm 28・127mm 125・203mm 171・356mm 247・460mm 292） */
export const MUZZLE_M_PER = 5.2;
export const MUZZLE_POW = 0.657;
/** 引いた画面（殴り込みのズーム 0.4 より外）で大砲の火をこの倍に（艦の長さの半分もある火が旗艦の形を隠さない）: [ズームの始まり, 終わり, 終わりの倍] */
export const MUZZLE_BIG_FAR: readonly [number, number, number] = [0.85, 0.45, 0.82];
/** この口径 mm から大砲の絵（煙が残る）。下は機銃の絵 */
export const MUZZLE_BIG_FROM_MM = 60;
/** 機銃の砲口の幅の倍（見える閃光は約 19 m＝艇の長さの 4 割。1.4 では艇が燃えているように見えた）と、引いた画面で大きく見せる倍の上限（1 / ズーム。殴り込みの引きでも撃っているのが見える） */
export const MUZZLE_MG_BOOST = 0.85;
export const MUZZLE_MG_FAR = 1.8;
/** 機銃の砲口の光: 半径 m・頂・消えるまでの秒・船体の側の割合（白い甲板が暖かく照る。撃ち続ける間は消え切らずに脈打つ＝またたかない） */
export const MG_LIGHT_R_M = 58;
export const MG_LIGHT_PEAK = 0.34;
export const MG_LIGHT_S = 0.26;
export const MG_LIGHT_AIR = 0.75;
/** 連装の砲身の間（左右へ交互に撃つ。m）と、これより細い弾だけ */
export const MG_BARREL_M = 1.3;
export const MG_TWIN_TO_MM = 30;
/** 主砲の砲口の前で押しつぶされる海: 幅と高さ（砲口の火の幅の割合）・秒・濃さ・色 */
export const GUN_SHOCK_SHARE: readonly [number, number] = [0.8, 0.42];
export const GUN_SHOCK_S = 0.42;
export const GUN_SHOCK_ALPHA = 0.5;
export const GUN_SHOCK_TINT = 0xd8c8b0;
export const SEA_SHOCK_SLOTS = 20;
/** 船体に残る命中の跡（systems/hull-wounds）: 跡の数・焦げの秒・燃え残りの直径 m と秒・魚雷の穴の炎の数と秒 */
export const WOUND_SLOTS = 40;
export const WOUND_SOOT_S = 40;
export const WOUND_EMBER_M = 13;
export const WOUND_EMBER_S = 1.8;
export const WOUND_FLAMES = 8;
export const WOUND_FLAME_S = 16;
/** 穴の炎の光: 届く半径（炎の直径の倍）・明るさ */
export const WOUND_LIGHT = { reach: 3.4, level: 0.27 } as const;
/** 魚雷の穴の炎から煙の玉を出す間隔 秒 */
export const WOUND_SMOKE_S = 0.75;
/** 船体への命中の火の玉の半径 m = min(上限, 初め + 1 mm ごと × 口径)（25 mm 10・127 mm 20・203 mm 28・356 mm 44・460 mm 54）と、燃え残りの出る口径 */
export const HIT_R_M: readonly [number, number, number] = [7, 0.105, 54];
export const HIT_EMBER_FROM_MM = 100;
/** 口径 mm → 砲口の火の幅 m */
export const muzzleWidthM = (calMm: number): number => MUZZLE_M_PER * Math.pow(calMm, MUZZLE_POW);
/** 砲の id（main_356mm・25mm_type96・skoda_21cm）→ 口径 mm（読めなければ 0） */
export function gunCaliberMm(id: string | undefined): number {
  if (!id) return 0;
  const m = /(\d+(?:\.\d+)?)(mm|cm|cal)/.exec(id);
  if (!m) return 0;
  const v = Number(m[1]);
  return m[2] === 'cm' ? v * 10 : m[2] === 'cal' ? v * 0.254 : v;
}
/** 大きい爆発の火の玉の半径 m（大きさ 1）と、誘爆とみなす大きさ（火の柱が立つ） */
export const BLAST_BIG_R_M = 72;
export const BLAST_TORP_R_M = 58;
export const BLAST_PILLAR_FROM = 1.8;
/** 小艇（自艇・僚艇・PT・大発）の爆発の大きさの倍（49 m の艇に半径 41 m の火の玉。1 では隣の艇まで隠れた） */
export const BOAT_BLAST_SIZE = 0.5;

// ---- 飛ぶ弾（assets/fire-tracer-art） ----
/** 機銃の曳光弾と大砲の弾の幅・長さ m（光の暈と尾を含む）・頭の位置（長さの割合） */
export const TRACER_W_M = 8;
export const TRACER_L_M = 64;
export const SHELL_W_M = 16;
export const SHELL_L_M = 104;
export const TRACER_HEAD = 0.1;
/** 自艇の機銃の曳光弾の強弱（systems/mount-shells の dressTracers）: 3 発に 1 発の幅と長さの倍・ほかの幅と長さの倍と濃さ */
export const TRACER_BRIGHT: readonly [number, number] = [1.8, 1.25];
export const TRACER_DIM: readonly [number, number, number] = [1.1, 0.8, 1];
/** 色を付けるための白い大砲の弾（味方の艦の薄い青） */
export const SHELL_WHITE_KEY = 'tex-shell-white';
/** 敵の機銃の曳光弾（光の尾）。前の鍵 tex-tracer は一色の帯のまま残す（空襲の爆撃進路と米PT の突撃の予告の線が伸ばして使う） */
export const TRACER_GLOW_KEY = 'tex-tracer-glow';
/** 大砲の弾の大きさの倍（15.5 cm を 1 に。12.7 cm 0.9・20.3 cm 1.16・35.6 cm 1.58・46 cm 1.82） */
export const shellScale = (calMm: number): number => (calMm > 0 ? Math.pow(calMm / 155, 0.55) : 1);

// ---- 艇の火災（systems/fire-fx） ----
/** 炎の大きさの倍（船幅 × 0.8 の体に）・海の光の直径 m と濃さ・煙の半径 m（生まれた時・消える時）と濃さと色 */
export const BOAT_FIRE_SCALE = 1.75;
export const BOAT_FIRE_GLOW_M = 190;
export const BOAT_FIRE_GLOW_ALPHA = 0.62;
export const BOAT_SMOKE_R_M: readonly [number, number] = [7, 31];
export const BOAT_SMOKE_ALPHA = 0.64;
export const BOAT_SMOKE_TINTS: readonly number[] = [0xe07c40, 0xa4604a, 0x7c6260, 0x6e686e, 0x676a77, 0x5e667a];
/** 走る艇の煙: 前の玉からこの m だけ走れば次を出す（間はこの秒まで）・玉の間を埋める伸びの上限・速い時の寿命の倍（間隔だけでは玉が数珠に並んで見えた） */
export const BOAT_SMOKE_STEP_M = 17;
export const BOAT_SMOKE_MIN_S = 0.17;
export const BOAT_SMOKE_STRETCH = 2.4;
export const BOAT_SMOKE_FAST_LIFE = 0.72;
