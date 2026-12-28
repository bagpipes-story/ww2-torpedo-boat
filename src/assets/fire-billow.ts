// 炎と煙の「もくもく」の描き手（v0.13.16。Phaser に依らない）: 膨らむ玉の群れを高さの面に重ね、向きの光・溝の影・熱の色で 1 コマの画素にする。
// 玉ごとに雑音を玉の座標で貼るので、玉が動いて回ると模様も一緒に動く（コマの間で模様が泳がない）。爆発・砲口・煙・炎の組（assets/fire-blast-sim ほか）が玉の動きを書いてここを呼ぶ。
// 出す画素は「掛け済みの α」（rgb に α を掛けた値）: 炎の所は α を下げて残す＝同じ 1 枚が煙では下を隠し、炎では光として足される（assets/fire-atlas がこの形のまま GPU へ渡す）。
// 1 画素の仕事は玉の重なりの数だけ（全画面の雑音の式より 1 桁軽い）。確保は作る時だけ（BillowCanvas を使い回す）。
import { shadeBillow, twistBillow } from './fire-billow-shade';
import { NOISE_N, billowNoise } from './fire-noise';

/** 玉 1 つの数の並び（Float32Array の歩幅） */
export const PUFF_STRIDE = 10;
export const P_X = 0;
export const P_Y = 1;
export const P_Z = 2;
export const P_R = 3;
export const P_HEAT = 4;
export const P_DENS = 5;
export const P_U = 6;
export const P_V = 7;
export const P_ROT = 8;
/** 縁の削れ（0 は丸のまま・1 で消える。年を取った煙がちぎれて消える） */
export const P_ERODE = 9;

const MASK = NOISE_N - 1;

/** 1 コマの見せ方 */
export interface BillowLook {
  /** 煙の地の色（0〜255） */
  readonly smoke: readonly [number, number, number];
  /** 回り込む光と、向きの光の強さ */
  readonly ambient: number;
  readonly key: number;
  /** 雑音の凹凸（玉の縁の崩れ）・模様の細かさ（1 画素で進む雑音の升） */
  readonly bump: number;
  readonly grain: number;
  /** 濃さ（玉の重なり → 不透明の速さ） */
  readonly opacity: number;
  /** 溝の熱（＋は冷えた煙の谷に残る赤み・− は熱い玉の谷に煤の影＝火の玉がもくもくと立体に見える） */
  readonly crack: number;
  /** 模様の深さ（玉の面の凹凸。煙は浅いほど柔らかい） */
  readonly relief: number;
  /** 中の火が周りの煙を照らす強さ */
  readonly bleed: number;
  /** 炎の部分を光として足す割合（0 は下を隠す・1 は足すだけ。隠す分を残すと明るい船体の上でも白く飛ばず炎の色のまま） */
  readonly glow: number;
  /** 火の周りににじむ暖かい光（足すだけ。縁の外へ 1〜2 升。0 は無し）＝切り抜きの絵に見えない */
  readonly halo?: number;
}

/** 毎コマ替わる見せ方（年を取るほど柔らかく薄く） */
export interface BillowAge {
  /** 濃さの倍 */
  opacity: number;
  /** 影の柔らかさ（1 が普段。大きいほど起伏が浅く見える） */
  soft: number;
  /** 高さの面をならす回数（煙のしわを消す） */
  smooth: number;
  /** 絵の全体の濃さの倍（色も α も同じ割合で薄める＝海が透ける） */
  veil: number;
  /** 渦（玉の縁を巻いてちぎる。丸い玉の並びに見えない）: ずらす量 px・細かさ（1 画素で進む表の升）・模様の中心 px と広がり（絵が膨らめば渦も一緒に膨らむ）・流れる量（升） */
  swirl: number;
  fine: number;
  cx: number;
  cy: number;
  spread: number;
  flow: number;
}
export const BILLOW_FRESH: BillowAge = { opacity: 1, soft: 1, smooth: 0, veil: 1, swirl: 0, fine: 1, cx: 0, cy: 0, spread: 1, flow: 0 };
/** 1 コマずつ書き換える写し */
export const billowAge = (): BillowAge => ({ ...BILLOW_FRESH });

/** 火が消えたとみなす熱（ここから薄くなり、縁からちぎれる） */
const COLD = 0.3;
const COOL_A = 2.2;
const COOL_B = 5.5;
/**
 * 冷め方の約束（砲口と爆発で同じ）: 熱は 初め hot から 2 段の速さで落ち（c は玉ごとの速さの倍）、COLD を切ってから 0.15 秒で濃さが dens → その 1/3 に落ち、縁が削れていく。
 * out[0]＝熱・out[1]＝濃さ・out[2]＝削れ（冷えた煙が固い塊のまま残らない＝「岩」に見えない）
 */
export function coolingInto(out: Float32Array, t: number, c: number, hot: number, dens: number, a = COOL_A, b = COOL_B): Float32Array {
  const heat = hot * Math.exp(-(a * t + b * t * t) * c);
  const L = Math.log(hot / COLD) / c;
  const t0 = (-a + Math.sqrt(a * a + 4 * b * L)) / (2 * b); // COLD を切る時
  const k = Math.min(1, Math.max(0, (t - t0) / 0.15));
  out[0] = heat;
  out[1] = dens * (1 - 0.67 * k);
  out[2] = 0.3 * k + 0.6 * Math.min(1, Math.max(0, (t - t0) / 0.9));
  return out;
}

/** コマ f の絵を描く秒（コマの始まりの表 at の、始まりと次の始まりの真ん中） */
export function frameMidS(at: readonly number[], f: number): number {
  return (at[f]! + at[f + 1]!) / 2;
}

export const NONE = -1e6;

export class BillowCanvas {
  readonly px: Uint8ClampedArray;
  h: Float32Array;
  h2: Float32Array;
  d: Float32Array;
  t: Float32Array;
  d2: Float32Array;
  t2: Float32Array;
  /** 熱の粗い絵（8 画素ごと）と、そのぼかし */
  readonly gw: number;
  private readonly gh: number;
  readonly glow: Float32Array;
  private readonly glow2: Float32Array;
  /** 玉のある所の外接の枠（ならしと色付けはこの中だけ） */
  bx0 = 0;
  bx1 = -1;
  by0 = 0;
  by1 = -1;

  constructor(readonly w: number, readonly hgt: number) {
    this.px = new Uint8ClampedArray(w * hgt * 4);
    this.h = new Float32Array(w * hgt);
    this.h2 = new Float32Array(w * hgt);
    this.d = new Float32Array(w * hgt);
    this.t = new Float32Array(w * hgt);
    this.d2 = new Float32Array(w * hgt);
    this.t2 = new Float32Array(w * hgt);
    this.gw = (w >> 3) + 2;
    this.gh = (hgt >> 3) + 2;
    this.glow = new Float32Array(this.gw * this.gh);
    this.glow2 = new Float32Array(this.gw * this.gh);
  }

  /** 玉 n 個（puffs の先頭から）を 1 コマに描く。戻りは使い回しの画素 */
  render(puffs: Float32Array, n: number, look: BillowLook, age: BillowAge = BILLOW_FRESH): Uint8ClampedArray {
    this.splat(puffs, n, look);
    return this.finish(look, age);
  }

  /** 前半: 玉を高さ・濃さ・熱の面へ重ねる（大きい絵は前半と後半を別のフレームに分ける） */
  splat(puffs: Float32Array, n: number, look: BillowLook): void {
    const { w, hgt, h: H, d: D, t: T } = this;
    H.fill(NONE);
    D.fill(0);
    T.fill(0);
    this.bx0 = w;
    this.bx1 = -1;
    this.by0 = hgt;
    this.by1 = -1;
    const noise = billowNoise();
    const bump = look.bump;
    for (let p = 0; p < n; p++) {
      const o = p * PUFF_STRIDE;
      const r = puffs[o + P_R]!;
      const dens = puffs[o + P_DENS]!;
      if (r < 0.6 || dens <= 0.003) continue;
      const cx = puffs[o + P_X]!;
      const cy = puffs[o + P_Y]!;
      const z = puffs[o + P_Z]!;
      const heat = puffs[o + P_HEAT]!;
      const ero = puffs[o + P_ERODE]!;
      const g = look.grain;
      const cos = Math.cos(puffs[o + P_ROT]!) * g;
      const sin = Math.sin(puffs[o + P_ROT]!) * g;
      const u0 = puffs[o + P_U]!;
      const v0 = puffs[o + P_V]!;
      const reach = r * (1 + bump * 0.35);
      const x0 = Math.max(0, Math.ceil(cx - reach));
      const x1 = Math.min(w - 1, Math.floor(cx + reach));
      const y0 = Math.max(0, Math.ceil(cy - reach));
      const y1 = Math.min(hgt - 1, Math.floor(cy + reach));
      const ir2 = 1 / (r * r);
      const soft = r * 0.3 + 0.5;
      const isoft = 0.5 / soft;
      if (x0 < this.bx0) this.bx0 = x0;
      if (x1 > this.bx1) this.bx1 = x1;
      if (y0 < this.by0) this.by0 = y0;
      if (y1 > this.by1) this.by1 = y1;
      const least = 0.75 * ero - 0.45 * bump; // これより外は雑音がどう出ても空（雑音を読まない）
      for (let y = y0; y <= y1; y++) {
        const dy = y - cy;
        for (let x = x0; x <= x1; x++) {
          const dx = x - cx;
          const q = 1 - (dx * dx + dy * dy) * ir2;
          if (q <= least) continue;
          const nu = u0 + dx * cos - dy * sin + 4096;
          const nw = v0 + dx * sin + dy * cos + 4096;
          const iu = nu | 0;
          const iw = nw | 0;
          const fu = nu - iu;
          const r0 = (iw & MASK) * NOISE_N;
          const r1 = ((iw + 1) & MASK) * NOISE_N;
          const c0 = iu & MASK;
          const c1 = (iu + 1) & MASK;
          const na = noise[r0 + c0]! + (noise[r0 + c1]! - noise[r0 + c0]!) * fu;
          const nb = noise[r1 + c0]! + (noise[r1 + c1]! - noise[r1 + c0]!) * fu;
          const nv = na + (nb - na) * (nw - iw);
          const s = q + (nv - 0.55) * bump - ero * (1.25 - nv * 0.5);
          if (s <= 0) continue;
          const i = y * w + x;
          const c = s > 1 ? 1 : s;
          D[i] = D[i]! + dens * c * (2 - c);
          const hh = z + r * (Math.sqrt(c) + nv * look.relief);
          const ht = heat * (0.72 + 0.4 * nv) * (0.55 + 0.45 * c);
          const dh = hh - H[i]!;
          if (dh >= soft) {
            H[i] = hh;
            T[i] = ht;
          } else if (dh > -soft) {
            const m = 0.5 + dh * isoft;
            H[i] = H[i]! + dh * m + soft * m * (1 - m) * 0.5;
            T[i] = T[i]! + (ht - T[i]!) * m;
          }
        }
      }
    }
  }

  /** 後半: ならし・内の火の明かり・色付け */
  finish(look: BillowLook, age: BillowAge): Uint8ClampedArray {
    if (age.swirl > 0) twistBillow(this, age);
    for (let k = 0; k < age.smooth; k++) this.soften();
    if (look.bleed > 0) this.spread();
    shadeBillow(this, look, age);
    return this.px;
  }

  /** 高さの面を 3×3 でならす（絵の外は自分の高さ − 5 とみなす＝縁は丸く落ちる） */
  private soften(): void {
    const { w, hgt, h: H, d: D, h2: B } = this;
    const ya = Math.max(1, this.by0);
    const yb = Math.min(hgt - 2, this.by1);
    const xa = Math.max(1, this.bx0);
    const xb = Math.min(w - 2, this.bx1);
    for (let y = ya; y <= yb; y++) {
      for (let x = xa; x <= xb; x++) {
        const i = y * w + x;
        if (D[i]! <= 0) continue;
        const h = H[i]!;
        const low = h - 5;
        B[i] = h * 0.25 + (Math.max(low, H[i - 1]!) + Math.max(low, H[i + 1]!) + Math.max(low, H[i - w]!) + Math.max(low, H[i + w]!)) * 0.125
          + (Math.max(low, H[i - w - 1]!) + Math.max(low, H[i - w + 1]!) + Math.max(low, H[i + w - 1]!) + Math.max(low, H[i + w + 1]!)) * 0.0625;
      }
    }
    for (let y = ya; y <= yb; y++) for (let i = y * w + xa; i <= y * w + xb; i++) if (D[i]! > 0) H[i] = B[i]!;
  }

  /** 熱を粗い升に集めて 2 回ぼかす（中の火が煙を内から照らす） */
  private spread(): void {
    const { w, hgt, t: T, d: D, gw, gh } = this;
    let a = this.glow;
    let b = this.glow2;
    a.fill(0);
    for (let y = 0; y < hgt; y += 2) for (let x = 0; x < w; x += 2) if (D[y * w + x]! > 0.05) {
      const g = ((y >> 3) + 1) * gw + (x >> 3) + 1;
      a[g] = a[g]! + Math.max(0, T[y * w + x]! - 0.12) / 16;
    }
    for (let k = 0; k < 2; k++) {
      b.fill(0);
      for (let y = 1; y < gh - 1; y++) {
        for (let x = 1; x < gw - 1; x++) {
          const i = y * gw + x;
          b[i] = a[i]! * 0.28 + (a[i - 1]! + a[i + 1]! + a[i - gw]! + a[i + gw]!) * 0.12 + (a[i - gw - 1]! + a[i - gw + 1]! + a[i + gw - 1]! + a[i + gw + 1]!) * 0.06;
        }
      }
      const c = a;
      a = b;
      b = c;
    }
    if (a !== this.glow) this.glow.set(a);
  }
}
