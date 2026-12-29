// 陸の部品と目印の小さな絵（v0.13.17。Phaser にも canvas にも依らない＝どの端末でも同じ画素・Node の試験で確かめられる）: 色と覆いの 1 枚と、月と反対の右下へ落ちる影 2 通り（短い＝樹冠どうし・長い＝開けた地面）。
// blit が切れの画素へ重ねる: 影 → 絵。水（濃さが 1 に満たない所）には影をほとんど落とさない＝北の岸の木の影が海に黒い縁を作らない。
import { PIECE_SHADOW_ALPHA, PIECE_SHADOW_RGB } from '../config/land-kit-config';
import { MOON_DIR } from '../config/relief-art-config';

export interface LandSprite {
  readonly w: number;
  readonly h: number;
  /** 置く点（絵の中の px） */
  readonly ox: number;
  readonly oy: number;
  /** 色と覆い（掛け合わせる前） */
  readonly px: Uint8ClampedArray;
  readonly px32: Uint32Array;
  /** 影の濃さ [短い, 長い] */
  readonly shade: readonly [Uint8Array, Uint8Array];
  /** 中身のある範囲（影 2 通りごとに、行ごとの始めと終わり） */
  readonly span: readonly [Int16Array, Int16Array];
}
/** 焼く先の 1 枚 */
export interface LandPixels { readonly w: number; readonly h: number; readonly px: Uint8ClampedArray; readonly px32: Uint32Array }
export function landPixels(w: number, h: number): LandPixels {
  const px = new Uint8ClampedArray(w * h * 4);
  return { w, h, px, px32: new Uint32Array(px.buffer) };
}
/** 水の上に落ちる影の割合 */
const WATER_SHADE = 0.12;

/** 覆い cov（0〜1）と色から: 影を作り、空の行と列を飛ばす印を付ける。reach は影の長さ px [短い, 長い] */
export function* spriteOf(w: number, h: number, px: Uint8ClampedArray, cov: Float32Array, reach: readonly [number, number]): Generator<void, LandSprite> {
  const each = Math.max(8, Math.floor(40000 / w));
  const tmp = new Float32Array(w * h), blur = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (x === 0 && y % each === each - 1) yield;
    let s = 0;
    for (let a = -2; a <= 2; a++) if (x + a >= 0 && x + a < w) s += cov[y * w + x + a]!;
    tmp[y * w + x] = s;
  }
  yield;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (x === 0 && y % each === each - 1) yield;
    let s = 0;
    for (let b = -2; b <= 2; b++) if (y + b >= 0 && y + b < h) s += tmp[(y + b) * w + x]!;
    blur[y * w + x] = s / 25;
  }
  const shade = [new Uint8Array(w * h), new Uint8Array(w * h)] as const;
  for (let k = 0; k < 2; k++) {
    const q = reach[k]!, out = shade[k]!;
    const dx = Math.round((-MOON_DIR[0] / MOON_DIR[2]) * q), dy = Math.round((-MOON_DIR[1] / MOON_DIR[2]) * q);
    for (let y = Math.max(0, dy); y < h; y++) {
      for (let x = Math.max(0, dx); x < w; x++) out[y * w + x] = 255 * PIECE_SHADOW_ALPHA * blur[(y - dy) * w + x - dx]!;
      if (y % each === each - 1) yield;
    }
    yield;
  }
  return pack(w, h, px, shade);
}

/** 行ごとの中身の範囲を求めて 1 枚に */
function pack(w: number, h: number, px: Uint8ClampedArray, shade: readonly [Uint8Array, Uint8Array]): LandSprite {
  const span = shade.map((sh) => {
    const out = new Int16Array(h * 2);
    for (let y = 0; y < h; y++) {
      let a = w, b = 0;
      for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3]! > 0 || sh[y * w + x]! > 2) { if (x < a) a = x; b = x + 1; }
      out[y * 2] = a; out[y * 2 + 1] = b;
    }
    return out;
  }) as [Int16Array, Int16Array];
  return { w, h, ox: w / 2, oy: h / 2, px, px32: new Uint32Array(px.buffer), shade, span };
}

/** 同じ形のまま k 倍（＜1）に縮めた絵（粗い段の切れ用。手前の段との境で木が入れ替わらない） */
export function shrinkSprite(s: LandSprite, k: number): LandSprite {
  const w = Math.ceil(s.w * k) + 1, h = Math.ceil(s.h * k) + 1, inv = 1 / k;
  const px = new Uint8ClampedArray(w * h * 4), shade: [Uint8Array, Uint8Array] = [new Uint8Array(w * h), new Uint8Array(w * h)];
  const x0 = s.ox - (w / 2) * inv, y0 = s.oy - (h / 2) * inv; // 置く点を真ん中に
  const N = 3;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, a = 0, p = 0, q = 0;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const u = Math.floor(x0 + (x + (i + 0.5) / N) * inv), v = Math.floor(y0 + (y + (j + 0.5) / N) * inv);
        if (u < 0 || v < 0 || u >= s.w || v >= s.h) continue;
        const o = v * s.w + u, c = s.px[o * 4 + 3]!;
        r += s.px[o * 4]! * c; g += s.px[o * 4 + 1]! * c; b += s.px[o * 4 + 2]! * c; a += c;
        p += s.shade[0][o]!; q += s.shade[1][o]!;
      }
      const o = y * w + x, n = N * N;
      if (a > 0) { px[o * 4] = r / a; px[o * 4 + 1] = g / a; px[o * 4 + 2] = b / a; px[o * 4 + 3] = a / n; }
      shade[0][o] = p / n; shade[1][o] = q / n;
    }
  }
  return pack(w, h, px, shade);
}

/** 切れの画素 (cx, cy) を中心に重ねる（long＝開けた地面に落ちる長い影） */
export function blit(d: LandPixels, s: LandSprite, cx: number, cy: number, long: boolean): void {
  const x0 = Math.round(cx - s.ox), y0 = Math.round(cy - s.oy);
  if (x0 >= d.w || y0 >= d.h || x0 + s.w <= 0 || y0 + s.h <= 0) return;
  const D = d.px, S = s.px, D4 = d.px32, S4 = s.px32, k = long ? 1 : 0, H = s.shade[k], span = s.span[k];
  const [kr, kg, kb] = PIECE_SHADOW_RGB;
  for (let y = Math.max(0, -y0), y1 = Math.min(s.h, d.h - y0); y < y1; y++) {
    const a0 = Math.max(span[y * 2]!, -x0), a1 = Math.min(span[y * 2 + 1]!, d.w - x0);
    let i = y * s.w + a0, o = ((y0 + y) * d.w + x0 + a0) * 4;
    for (let x = a0; x < a1; x++, i++, o += 4) {
      const c = S[i * 4 + 3]!;
      if (c === 255) { D4[o >> 2] = S4[i]!; continue; }
      let da = D[o + 3]!;
      const sh = H[i]!;
      if (sh > 0) {
        const t = da === 255 ? sh / 255 : (sh / 255) * (da / 255) * WATER_SHADE;
        D[o] = D[o]! + (kr - D[o]!) * t; D[o + 1] = D[o + 1]! + (kg - D[o + 1]!) * t; D[o + 2] = D[o + 2]! + (kb - D[o + 2]!) * t;
      }
      if (c === 0) continue;
      if (da === 255) {
        const t = c / 255;
        D[o] = D[o]! + (S[i * 4]! - D[o]!) * t; D[o + 1] = D[o + 1]! + (S[i * 4 + 1]! - D[o + 1]!) * t; D[o + 2] = D[o + 2]! + (S[i * 4 + 2]! - D[o + 2]!) * t;
      } else { // 水の上へ張り出す枝: 濃さも重ねる
        const ca = c / 255, under = (da / 255) * (1 - ca), all = ca + under;
        for (let q = 0; q < 3; q++) D[o + q] = (S[i * 4 + q]! * ca + D[o + q]! * under) / all;
        da = all * 255;
        D[o + 3] = da;
      }
    }
  }
}
