// 艦と艇を照らす光の、GPU へ渡す表（絵だけ。世界は読むだけ・乱数なし）。光の持ち主はほかの 2 つ＝火は systems/light-fx の枠・探照灯と照明弾は systems/sea-light の灯りの束で、systems/hull-lights が毎フレームここへ並べる
// ＝同じ光が海と船体で違う所から来ない・同じ爆発が船体を 2 回照らさない。橙の光（火）は強い順に SHIP_LIGHT_WARM 個、冷たい光（探照灯・照明弾）は SHIP_LIGHT_COOL 個（数の取り合いで、探照灯に捕まった艇が爆発のたびに暗くならない）。
// 数に入る・外れる境では、次に強い光との差で濃さを決める＝ぱっと消えない（SHIP_LIGHT_EASE）。Phaser を import しない（世界の試験が読める）。§7: 配列は 1 回だけ作り、毎フレームは書くだけ。
import { GFX_FEW_LIGHTS, SHIP_LIGHT_COOL, SHIP_LIGHT_EASE, SHIP_LIGHT_MAX, SHIP_LIGHT_WARM } from '../config/ship-light-config';
import { gfxLevel } from './gfx-level';

/** 艦と艇の絵の持ち主が setPipeline に渡す名（描画の側は ship-light-pipeline） */
export const SHIP_LIGHT = 'ShipLight';
/** 夜明けの明るさ（0 夜 〜 1 昼。海の色の段と同じ物を描画の側が読む） */
export const shipDay = { t: 0 };

/** GPU へ渡す値（前から橙の光 SHIP_LIGHT_WARM 個、続けて冷たい光 SHIP_LIGHT_COOL 個。どちらも強い順）: [x, y, 高さ, 半径]・[R, G, B, 筋の半角の cos（−2 は全方向）]・[筋の向き x, y, 近すぎる距離, 橙に染める（1）か色を変えない（0）] */
export const LIGHT_POS = new Float32Array(SHIP_LIGHT_MAX * 4);
export const LIGHT_COL = new Float32Array(SHIP_LIGHT_MAX * 4);
export const LIGHT_DIR = new Float32Array(SHIP_LIGHT_MAX * 4);
/** 詰め直した回（描く側が 1 フレームに 1 回だけ送る印）・泡の揺れの時計（見た目の秒）・光の描画が使えるか（pipeline が作れた時に真） */
export const LIGHT_STATE = { version: 0, time: 0, ready: false };

/** 船体の絵が光を受けているか（偽なら焼いた 1 枚の絵＝船体の光は LightFx の重ねる玉が代わる） */
export const hullsLit = (): boolean => LIGHT_STATE.ready && !gfxLevel.flat;

const SCORE = new Float32Array(SHIP_LIGHT_MAX);
const OWNER = new Int32Array(SHIP_LIGHT_MAX).fill(-1);
/** 数に入らなかった中で一番強い光（橙・冷たい） */
const NEXT = new Float32Array(2);
let cx = 0;
let cy = 0;
let reach = 1;

/** 詰め直しの始まり: カメラの中心・見えている半分の対角 m */
export function shipLightsBegin(x: number, y: number, seen: number): void {
  cx = x;
  cy = y;
  reach = seen;
  SCORE.fill(0);
  OWNER.fill(-1);
  NEXT.fill(0);
  LIGHT_COL.fill(0);
}

/**
 * 光を 1 つ並べる。weight は強さの倍（冷たい光は照らしている船体の数で）・owner は持ち主の番号（−1 は無し。選ばれた濃さを後で shipLightShare が返す）。見えている所に届かない光は並べない
 */
export function shipLightOffer(warm: boolean, weight: number, owner: number, x: number, y: number, z: number, r: number, cr: number, cg: number, cb: number, cos = -2, dx = 0, dy = 0, min = 0): void {
  const d = Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy));
  if (d > r + reach) return;
  const s = (weight * (cr + cg + cb)) / (1 + d / (reach + r * 0.5));
  if (s <= 0) return;
  const a = warm ? 0 : SHIP_LIGHT_WARM;
  const b = warm ? SHIP_LIGHT_WARM : SHIP_LIGHT_MAX;
  const g = warm ? 0 : 1;
  let k = b;
  while (k > a && s > SCORE[k - 1]!) k--;
  if (k >= b) {
    NEXT[g] = Math.max(NEXT[g]!, s);
    return;
  }
  NEXT[g] = Math.max(NEXT[g]!, SCORE[b - 1]!);
  for (let q = b - 1; q > k; q--) {
    SCORE[q] = SCORE[q - 1]!;
    OWNER[q] = OWNER[q - 1]!;
    for (let c = 0; c < 4; c++) {
      LIGHT_POS[q * 4 + c] = LIGHT_POS[q * 4 - 4 + c]!;
      LIGHT_COL[q * 4 + c] = LIGHT_COL[q * 4 - 4 + c]!;
      LIGHT_DIR[q * 4 + c] = LIGHT_DIR[q * 4 - 4 + c]!;
    }
  }
  SCORE[k] = s;
  OWNER[k] = owner;
  const o = k * 4;
  LIGHT_POS[o] = x; LIGHT_POS[o + 1] = y; LIGHT_POS[o + 2] = z; LIGHT_POS[o + 3] = r;
  LIGHT_COL[o] = cr; LIGHT_COL[o + 1] = cg; LIGHT_COL[o + 2] = cb; LIGHT_COL[o + 3] = cos;
  LIGHT_DIR[o] = dx; LIGHT_DIR[o + 1] = dy; LIGHT_DIR[o + 2] = min; LIGHT_DIR[o + 3] = warm ? 1 : 0;
}

/** 詰め直しの終わり: 境の近くの光を薄め（次に強い光と同じ強さなら 0）、時計を進める */
export function shipLightsEnd(realDt: number): void {
  for (let i = 0; i < SHIP_LIGHT_MAX; i++) {
    const s = SCORE[i]!;
    if (s <= 0) continue;
    const few = i < SHIP_LIGHT_WARM ? i >= GFX_FEW_LIGHTS[0] : i - SHIP_LIGHT_WARM >= GFX_FEW_LIGHTS[1]; // 段 1 から、強い順にこの数だけ
    const e = Math.min(1, (s - NEXT[i < SHIP_LIGHT_WARM ? 0 : 1]!) / (SHIP_LIGHT_EASE * s)) * (few ? gfxLevel.detail : 1);
    SCORE[i] = e; // ここから先は「選ばれた濃さ」
    for (let c = 0; c < 3; c++) LIGHT_COL[i * 4 + c] = LIGHT_COL[i * 4 + c]! * e;
  }
  LIGHT_STATE.time += realDt;
  LIGHT_STATE.version++;
}

/** 橙の光の持ち主 owner が、いま船体の絵にどれだけ当たっているか 0〜1（足りない分は LightFx の重ねる玉が出す） */
export function shipLightShare(owner: number): number {
  for (let i = 0; i < SHIP_LIGHT_WARM; i++) if (OWNER[i] === owner) return SCORE[i]! * (1 - gfxLevel.plain);
  return 0;
}

/** 世界の絵を捨てる・作り直す時: 光を全部消し、夜へ戻す */
export function shipLightsReset(): void {
  shipLightsBegin(0, 0, 1);
  shipDay.t = 0;
  LIGHT_STATE.version++;
}
