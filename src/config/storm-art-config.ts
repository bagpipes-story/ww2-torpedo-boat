// 暴風の絵の見せ方の定数（v0.13.4。ユーザーの要望 2026-12-23「あと暴風のグラフィックと…プロのゲームクリエイターとして改良して欲しいです」）。ゲームの強さの値ではない（帯の範囲・速さ・倍率は data と core/storm のまま）。何も import しない。
// 画素の式は assets/storm-*-shape・テクスチャは assets/storm-art・持ち主は systems/storm-fx（帯）と systems/storm-spray-fx（自艇の水しぶき）。
// 約束: 南の縁と北の縁の白い泡は規則の縁の線の上か外側（0〜STORM_LIP_OUT_M）にだけ出る（安全に見えて叩かれる所を作らない。tests/storm-art が全部の列を確かめる）。
// 向き: 雨・泡の筋・雲の尾はみな同じ風（東へ 180・南へ 520 の割合）。

/** 風の傾き（南へ 1 m につき東へ何 m） */
export const STORM_WIND_SLOPE = 180 / 520;

/** 波のタイル: px・1 px の m（周期 1,331 × 666 m＝画面 2,080 m の中で同じ波が 2 回並ばない） */
export const STORM_SEA_W = 1024;
export const STORM_SEA_H = 512;
export const STORM_SEA_M_PER_PX = 1.3;
/** 南の縁の泡の帯（1 px = 1 m。横に繰り返す）: 縁の線の行・縁の線から外へ出る最大 m */
export const STORM_FRONT_W = 1024;
export const STORM_FRONT_H = 128;
export const STORM_FRONT_LINE = 112;
export const STORM_LIP_OUT_M = 12;
/** 北の縁の泡の帯（1 px = 1 m） */
export const STORM_REAR_H = 128;
export const STORM_REAR_LINE = 36;
export const STORM_REAR_OUT_M = 7;
/** 雲（棚雲）の帯: px・1 px の m（周期 1,638 m） */
export const STORM_CLOUD_W = 1024;
export const STORM_CLOUD_H = 160;
export const STORM_CLOUD_M_PER_PX = 1.6;

/** 深さ: 波は礁の底の絵（−0.2）の下＝礁は暴風の中でも見える。格子の線（0）は全部の上。船・航跡・魚雷（4〜10）は隠さない。雨の筋だけ船の上 */
export const STORM_DEPTH = {
  sea: -0.21,
  shade: -0.046,
  lee: -0.045,
  cap: -0.04,
  edge: -0.03,
  foam: -0.02,
  rag: -0.012,
  rear: -0.011,
  roll: -0.01,
  label: 3.05,
  spray: 10.4,
  slam: 10.5,
  /** game-config の DEPTH.rain と同じ（ここは何も import しない。tests/storm-art が同じ値かを見る） */
  rain: 13,
} as const;

/** 光（data の moon）ごとの色と濃さ。夜明けの段で day へ線形に寄せる（段が変わった時だけ書く）。昼は昼の海より暗い（嵐の下は暗い） */
export interface StormLight {
  readonly sea: number;
  readonly foam: number;
  readonly cloud: number;
  readonly rain: number;
  readonly seaA: number;
  readonly foamA: number;
  readonly cloudA: number;
  readonly shadeA: number;
  readonly rainA: number;
  readonly clearA: number;
  readonly leeA: number;
}
export const STORM_LIGHT: Readonly<Record<'dark' | 'half' | 'full' | 'day', StormLight>> = {
  dark: { sea: 0x8296b4, foam: 0xb8cae2, cloud: 0xa4b4d0, rain: 0xb8cae2, seaA: 0.94, foamA: 0.9, cloudA: 0.94, shadeA: 0.74, rainA: 0.62, clearA: 0.07, leeA: 0.5 },
  half: { sea: 0x90a4c2, foam: 0xccdcf0, cloud: 0xbccce6, rain: 0xc8d6ea, seaA: 0.94, foamA: 0.94, cloudA: 0.95, shadeA: 0.74, rainA: 0.64, clearA: 0.09, leeA: 0.5 },
  full: { sea: 0x9cb0cc, foam: 0xd2e0f2, cloud: 0xc8d8f0, rain: 0xcedcf0, seaA: 0.94, foamA: 0.94, cloudA: 0.95, shadeA: 0.72, rainA: 0.64, clearA: 0.09, leeA: 0.5 },
  day: { sea: 0xc4d2de, foam: 0xf2f7fa, cloud: 0xd6dfe6, rain: 0xeaf1f6, seaA: 0.94, foamA: 0.95, cloudA: 0.93, shadeA: 0.5, rainA: 0.62, clearA: 0.1, leeA: 0.36 },
};

/** 動き m/秒: 波（風下へ）・縁の泡の横のずれ（南・北）・雲の横のずれ（前・後ろ・北の切れ端） */
export const STORM_SEA_DRIFT_MPS = 14;
export const STORM_FRONT_SLIDE_MPS = -8;
export const STORM_REAR_SLIDE_MPS = 5;
export const STORM_ROLL_SLIDE_MPS = 12;
export const STORM_ROLL2_SLIDE_MPS = -7;
export const STORM_RAG_SLIDE_MPS = 9;

/** 雲の置き方: 前の雲の先が縁の線から何 m 北か・後ろの雲はさらに何 m・画面の中心からの距離 1 m あたりの傾き（雲は海より高い）と上限 m */
export const STORM_ROLL_BACK_M = 26;
export const STORM_ROLL2_BACK_M = 50;
export const STORM_LEAN = 0.1;
export const STORM_LEAN_MIN_M = -28;
export const STORM_LEAN_MAX_M = 46;
/** 前の影の長さ m・北の晴れ間の明かりの長さ m*/
export const STORM_SHADE_M = 150;
export const STORM_CLEAR_M = 150;

/** 雨の筋（1 枚に離れた 2 本。全面の雨の幕は波が白くかすみ、塊の幕は探照灯の光の筋に見えたので、筋だけにした）: 数・3 つの速さ m/秒・長さの倍率・濃さの倍率 */
export const STORM_RAIN_COUNT = 90;
export const STORM_RAIN_SPEED: readonly [number, number, number] = [470, 600, 780];
export const STORM_RAIN_SCALE: readonly [number, number, number] = [0.85, 1.15, 1.6];
export const STORM_RAIN_DIM: readonly [number, number, number] = [0.7, 0.88, 1];
export const STORM_RAIN_TEX: readonly [number, number] = [64, 128];
/** 砕ける波頭（白波）: 数・寿命 秒・大きさの倍率・風下へ m/秒・画面の上から出さない割合（HUD の字の下に湧かない） */
export const STORM_CAPS = 28;
export const STORM_CAP_LIFE_S: readonly [number, number] = [1.9, 3.4];
export const STORM_CAP_SCALE: readonly [number, number] = [0.75, 1.6];
export const STORM_CAP_RUN_MPS = 13;
export const STORM_CAP_TOP_SHARE = 0.2;
export const STORM_CAP_TEX: readonly [number, number] = [96, 56];
export const STORM_CAP_FRAMES = 5;
export const STORM_CAP_PX_PER_M = 1.8;

/** 自艇: 中にいる時の足もとの静かな水の大きさ m・叩きつけの絵（px・1 m の px・寿命 秒）・速すぎる時の舳先の水しぶき（間隔・寿命 秒） */
export const STORM_LEE_M: readonly [number, number] = [150, 170];
export const STORM_SLAM_TEX: readonly [number, number] = [192, 160];
export const STORM_SLAM_STEM: readonly [number, number] = [96, 52];
export const STORM_SLAM_PX_PER_M = 1.5;
export const STORM_SLAM_LIFE_S = 0.66;
export const STORM_SLAM_WASH_S = 1.9;
export const STORM_SLAM_SLOTS = 3;
export const STORM_SPRAY_EVERY_S = 0.17;
export const STORM_SPRAY_LIFE_S = 0.42;
export const STORM_SPRAY_SLOTS = 4;
/** 叩きつけの横揺れの蹴り: 度・減り方 1/秒・速さ rad/秒 */
export const STORM_KICK_DEG = 5;
export const STORM_KICK_DECAY = 6;
export const STORM_KICK_RAD_S = 18;

/** 「暴風」の字: 縁の線の何 m 南・自艇との差がこの間で消える m */
export const STORM_LABEL_AHEAD_M = 18;
export const STORM_LABEL_FADE_M: readonly [number, number] = [45, 115];
export const STORM_LABEL_COLOR = '#d6e2f4';

/** 絵だけの乱数の種（7441〜7448。75xx は効果音・76xx は曲）。波のタイルの種は 7450〜7497 のうち泡の塊が一番目立たない物（同じ塊が 1,331 m おきに並ぶのが見えにくい） */
export const ART_SEED_STORM = 7441;
export const ART_SEED_STORM_SEA = 7468;
