// 沈没の絵（沈む船体・残る油と火・大きい艦と旗艦の最期。v0.13.16）の見せ方の定数。ゲームの強さの値ではない。何も import しない。

// ---- 沈没（systems/sink-fx） ----
/** 沈みの枠（同時に沈む艦と艇）・船体の絵の写しを沈める秒（艦は船幅で伸びる・小艇） */
export const SINK_WRECK_SLOTS = 12;
export const SINK_SHIP_S = 6.5;
export const SINK_SHIP_PER_BEAM_S = 0.055;
export const SINK_BOAT_S = 3.4;
/** 沈み始めてから水が甲板へ上がり始めるまでの秒・片側へ傾いて見える幅の縮み・終わりまでの傾き 度 */
export const SINK_HOLD_S = 0.7;
export const SINK_ROLL = 0.34;
export const SINK_SWING_DEG = 13;
/** 沈む船体の甲板の火: 枠ごとの数（艇は 1 つ・艦は 3 つ・大きい艦はみな）と、直径（船幅の倍）の帯 */
export const SINK_DECK_FIRES = 6;
export const SINK_DECK_FIRE_BEAMS: readonly [number, number] = [0.42, 0.78];
/** 残る油の膜: 燃える油が消えてからの秒・半径 m（船体の長さの倍）・濃さ */
export const SINK_OIL_TAIL_S = 9;
export const SINK_OIL_R = 0.42;
export const SINK_OIL_ALPHA = 0.62;
/** 沈没の爆発の大きさ 1 の船幅 m（駆逐艦。戦艦は約 2.6 倍） */
export const SINK_REF_BEAM_M = 22;
/** 海の上で燃える油の面（systems/oil-fire-fx）: 1 隻の面の数・風下へ流れる速さ m/秒・終わりに縮む秒 */
export const OIL_FIRE_PATCHES = 3;
export const OIL_FIRE_DRIFT = 4;
export const OIL_FIRE_FADE_S = 5;
/** 起こり始めと消え際の色（赤い熾き → そのまま）。薄い黄色の炎が灰の煙に重なると緑に見えた */
export const OIL_FIRE_TINTS: readonly number[] = [0xff5a30, 0xff7a4a, 0xffa57c, 0xffd2b8, 0xffffff];
/** 一番大きい面の長さ m = lengthM + beams × 船幅・広がり（船体の長さの割合。艇は船幅）・燃える秒・面の数（艇＝ガソリンの火 1 つ・艦・大きい艦） */
export interface SinkFireArt {
  readonly lengthM: number;
  readonly beams: number;
  readonly spread: number;
  readonly lastS: number;
  readonly patches: number;
}
export const SINK_FIRE_BOAT: SinkFireArt = { lengthM: 46, beams: 0.6, spread: 1, lastS: 12, patches: 1 };
export const SINK_FIRE_SHIP: SinkFireArt = { lengthM: 18, beams: 2.2, spread: 0.26, lastS: 17, patches: 3 };
export const SINK_FIRE_CAPITAL: SinkFireArt = { lengthM: 30, beams: 2.9, spread: 0.24, lastS: 35, patches: 3 };
/** 大きい艦の煙の柱: 始まりの秒・玉の間隔 秒・玉の半径（船幅の倍）・根元の火の光（海を照らす強さ・届く半径は船体の長さの倍） */
export const PYRE = { fromS: 1.5, everyS: 0.26, beams: 0.95, light: 0.85, reach: 0.72 } as const;

// ---- 大きい艦と旗艦の最期（systems/sink-capital・sink-hull） ----
/** この船幅 m からは大きい艦（戦艦。殴り込みの旗艦は船幅に依らない） */
export const CAPITAL_BEAM_M = 50;
/** 走る爆発: 沈む端からの点（中心から端へ・長さの割合）・間の秒・半径（船幅の倍） */
export const CAPITAL_WALK: readonly number[] = [0.37, 0.13, -0.13, -0.36];
export const CAPITAL_WALK_GAP_S = 0.2;
export const CAPITAL_WALK_BEAMS = 0.9;
/** 一番大きい爆発: 秒・半径（船幅の倍）・海を照らす半径 m・衝撃のうねりの半径 m */
export const CAPITAL_MAIN_S = 0.9;
export const CAPITAL_MAIN_BEAMS = 2.4;
export const CAPITAL_LIGHT_M = 900;
export const CAPITAL_SHOCK_M = 600;
/** 甲板と海の火が燃え始める秒（一番大きい爆発の煙が薄れてから。煙の下の黄色い炎は緑に見えた） */
export const CAPITAL_FIRE_FROM_S = 2.7;
/** 海の上の燃える油が広がり始める秒（折れた船体が開き切ってから） */
export const CAPITAL_OIL_FROM_S = 5.2;
/** 大きい艦の甲板の火の直径（船幅の倍）の帯 */
export const CAPITAL_DECK_FIRE_BEAMS: readonly [number, number] = [0.26, 0.5];
/** 音の無い誘爆の秒（音のある 2 次の爆発 blast-art-config の SINK_BLAST_TIMES_SHIP の間を不揃いに埋める） */
export const CAPITAL_EXTRA_S: readonly number[] = [1.35, 1.75, 2.15, 5.9, 6.8, 7.6];
/** 折れた後の誘爆の大きさの倍（2.5〜6 秒は、折れて開く 2 つの船体を見せる＝大きい火の玉で隠さない） */
export const CAPITAL_LATE_BLAST = 0.5;
/** 折れる秒と、互いに反対へ回る角 度 */
export const SINK_SPLIT_S = 2.5;
export const SINK_SPLIT_DEG = 19;
/** 折れ目が開き切るまでの秒と、開く幅（片側・船体の長さの割合）＝引いた画面でも 2 つの船体に見える */
export const SINK_SPLIT_OPEN_S = 2.2;
export const SINK_SPLIT_GAP = 0.055;
/** 沈み切った所に湧く泡の半径（船幅の倍）と秒 */
export const CAPITAL_BOIL_BEAMS = 1.2;
export const CAPITAL_BOIL_S = 4;
