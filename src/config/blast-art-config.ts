// v0.7.0 IP1b（実機 1 回目の直し②。ユーザーの U3「もっと派手な演出、数でも大丈夫」・U4「沿岸砲もリメイク」）: 火花と鉄片・沈没の段の 2 次の爆発・
// 輪の絵（tex-shockwave＝聴音の輪）の定数（沿岸砲の絵は config/battery-art-config。v0.13.17）。v0.13.16 から爆発・砲口・煙・炎は config/fire-art-config、水は config/water-art-config、重ねる順は config/fx-depth-config。ゲームの強さの値ではないので data/*.json には置かない（evac-art-config と同じ考え）。
// 数はすべて世界の作成時に確保するプールの大きさ（update の中で new しない＝CLAUDE.md §7）。何も import しない。見える物の予算は U3 の lead の門（基準 +150）。

/** 衝撃波の絵（tex-shockwave。k に依らない固定 px）: 一辺・輪の半径・輪の柔らかい幅 */
export const SHOCK_TEX_PX = 128;
export const SHOCK_TEX_RING_PX = 56;
export const SHOCK_TEX_WIDTH_PX = 6;

/**
 * 火花（systems/spark-fx。tex-spark の frame p0＝細長い火の筋。尽きたら一番古いもの）。1 回の数: 砲口の火花（大砲・機銃）
 */
export const SPARK_HOT_POOL = 72;
/** 鉄片のプール（v0.13.16） */
export const SPARK_CHUNK_POOL = 28;
export const SPARK_MUZZLE_BIG = 4;
export const SPARK_MUZZLE_SMALL = 2;
/** 種類ごとの動き（速さ m/秒の帯・寿命 秒の帯・上へ跳ぶ初速 m/秒の帯・筋の長さ m・tint）。重さ（下へ）と空気の抵抗は共通 */
export interface SparkKindArt {
  readonly speed: readonly [number, number];
  readonly life: readonly [number, number];
  readonly lift: readonly [number, number];
  readonly size: readonly [number, number];
  readonly tint: number;
}
export const SPARK_KINDS: Readonly<Record<'debris' | 'muzzle' | 'ember' | 'chunk' | 'ricochet' | 'clang' | 'clod', SparkKindArt>> = {
  debris: { speed: [70, 230], life: [0.5, 1.25], lift: [25, 70], size: [8, 24], tint: 0xffb060 },
  muzzle: { speed: [35, 80], life: [0.14, 0.3], lift: [0, 8], size: [7, 12], tint: 0xfff0b0 },
  ember: { speed: [3, 9], life: [0.7, 1.3], lift: [6, 14], size: [5, 8], tint: 0xff9a40 },
  /** v0.13.16: 飛び散る鉄片・船体に当たって跳ね返る火花 */
  chunk: { speed: [40, 120], life: [0.8, 1.5], lift: [35, 80], size: [5, 12], tint: 0xffffff },
  ricochet: { speed: [50, 130], life: [0.16, 0.38], lift: [4, 20], size: [8, 18], tint: 0xffc878 },
  /** 不発の魚雷が鋼に当たって散る火花（小さくても読める長さ） */
  clang: { speed: [70, 150], life: [0.3, 0.6], lift: [14, 40], size: [16, 28], tint: 0xffcf8a },
  /** 陸への着弾で飛び散る土くれ */
  clod: { speed: [24, 80], life: [0.5, 0.95], lift: [25, 60], size: [4, 8], tint: 0xb09070 },
};
/** 重さ（上へ跳んだ高さを戻す m/秒²）・空気の抵抗（1/秒）・高さの見せ方（画面の上へずらす割合＝真上から見た弧） */
export const SPARK_GRAVITY = 95;
export const SPARK_DRAG = 2.2;
export const SPARK_LIFT_SHOW = 0.6;
/** 火花の絵の px（frame 1 枚。p0 は横長の筋・p1 は丸） */
export const SPARK_TEX_W = 32;
export const SPARK_TEX_H = 12;
/** 火災の火の粉（燃えている間・見えている発生源だけ）: 出す間隔 秒 */
export const EMBER_INTERVAL_S = 0.22;

/**
 * 沈没の段（systems/sink-fx。fire-fx の沈没の始まりから）: 2 次の爆発の時刻 秒（艦・小艇）と船体の長さに対するずれ
 */
export const SINK_BLAST_TIMES_SHIP: readonly number[] = [0.35, 1.0, 1.8, 2.9, 4.2];
export const SINK_BLAST_TIMES_BOAT: readonly number[] = [0.4, 1.3];
export const SINK_BLAST_SPREAD = 0.42;

/** 絵だけの乱数の種（ゲームの乱数とは別＝R30）: 火花・沈没の段 */
export const ART_SEED_SPARK = 7311;
export const ART_SEED_SINK = 7313;
