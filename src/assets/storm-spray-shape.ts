// 暴風の小さい絵の画素（v0.13.4。Phaser に依らない）: 砕ける波頭（白波）のコマ・雨の筋のコマ・叩きつけの水しぶき 3 コマ＋海に残る泡 1 コマ・影の坂・足もとの静かな水。
import {
  STORM_CAP_FRAMES, STORM_CAP_TEX, STORM_RAIN_TEX, STORM_SLAM_STEM, STORM_SLAM_TEX, STORM_WIND_SLOPE,
} from '../config/storm-art-config';
import type { SeededRng } from '../core/rng';
import { clamp01, periodicNoise, smearWind, smooth, whitecap, type Steps } from './storm-noise';

export interface Pixels {
  readonly w: number;
  readonly h: number;
  readonly px: Uint8ClampedArray;
}
const RAIN_FRAMES = 4;
const RAIN_STREAKS = 2;
export const STORM_SLAM_FRAMES = 4;

function put(px: Uint8ClampedArray, i: number, r: number, g: number, b: number, a: number): void {
  px[i * 4] = r;
  px[i * 4 + 1] = g;
  px[i * 4 + 2] = b;
  px[i * 4 + 3] = 255 * clamp01(a);
}

/** 砕ける波頭: 風下（南）へ弓なりの白い先と、風上へほどける泡。コマを横に並べる */
export function* stormCapPixels(rng: SeededRng): Steps<Pixels> {
  const [w, h] = STORM_CAP_TEX;
  const W = 512; // 2 の累乗（尾の計算）。1 コマは 100 px おき
  const src = new Float32Array(W * h);
  const torn = yield* periodicNoise(rng, W, h, 6, 4);
  const lace = yield* periodicNoise(rng, W, h, 4, 5);
  for (let f = 0; f < STORM_CAP_FRAMES; f++) {
    const cx = f * 100 + 48;
    const a = rng.nextRange(26, 40);
    whitecap(src, W, h, cx, 37, a, 3.4 + a * 0.13, 1, rng.nextRange(-0.32, -0.2), torn, false);
    const more = 1 + Math.floor(rng.next() * 3);
    for (let k = 0; k < more; k++) {
      const o = rng.nextRange(-24, 20);
      whitecap(src, W, h, cx + o, 36 - o * 0.28 - rng.nextRange(3, 12), a * rng.nextRange(0.3, 0.55), 3.2, rng.nextRange(0.45, 0.8), rng.nextRange(-0.34, -0.2), torn, false);
    }
  }
  const tr = yield* smearWind(src, W, h, 0.94, -1, false);
  const FW = w * STORM_CAP_FRAMES;
  const px = new Uint8ClampedArray(FW * h * 4);
  for (let f = 0; f < STORM_CAP_FRAMES; f++) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * W + x + f * 100;
        const mott = 0.3 + 0.7 * smooth(0.32, 0.66, 0.5 * lace[i]! + 0.5 * torn[i]!);
        const old = (1 - Math.exp(-(tr[i]! - src[i]!) * 0.13)) * mott * 0.62;
        const a = (src[i]! + (1 - src[i]!) * old) * smooth(0, 12, y) * smooth(0, 7, x) * smooth(w - 1, w - 8, x);
        put(px, y * FW + x + f * w, 244, 249, 253, a);
      }
    }
    yield;
  }
  return { w: FW, h, px };
}

/** 雨の筋（先が明るく上へ消える。1 枚に離れた 2 本＝束に見えない）× 4 コマ */
export function stormRainPixels(rng: SeededRng): Pixels {
  const [w, h] = STORM_RAIN_TEX;
  const FW = w * RAIN_FRAMES;
  const px = new Uint8ClampedArray(FW * h * 4);
  for (let f = 0; f < RAIN_FRAMES; f++) {
    for (let k = 0; k < RAIN_STREAKS; k++) {
      const len = rng.nextRange(34, 72);
      const a = rng.nextRange(0.55, 1);
      const room = w - 7 - len * STORM_WIND_SLOPE;
      const x0 = 3 + room * ((((k + f) % 2) + rng.next()) / 2); // 左右に離す
      const y0 = ((k + rng.next()) / RAIN_STREAKS) * (h - len - 2) + 1;
      for (let s = 0; s < len; s++) {
        const t = s / len;
        const c = x0 + s * STORM_WIND_SLOPE;
        const al = a * smooth(0, 0.85, t) * smooth(1, 0.94, t);
        for (let x = Math.floor(c - 1.4); x <= c + 1.5; x++) {
          const i = (Math.floor(y0) + s) * FW + f * w + x;
          const v = al * clamp01(1.25 - Math.abs(x - c));
          if (v * 255 > px[i * 4 + 3]!) put(px, i, 232, 240, 250, v);
        }
      }
    }
  }
  return { w: FW, h, px };
}

/** 叩きつけの 3 コマ: 幕の届く px・厚み px・ちぎれ具合・船体の前へ飛ぶ量 px */
const SHEET = [
  { reach: 46, thick: 20, tear: 0.14, ahead: 6, amp: 1 },
  { reach: 78, thick: 30, tear: 0.28, ahead: 10, amp: 1 },
  { reach: 86, thick: 28, tear: 0.48, ahead: 14, amp: 0.74 },
] as const;
/** 幕の先（前の縁）が舳先から何 px 後ろか: 舳先で砕けて弓なりに後ろへ流れる（蝶の羽でなく水を切る形） */
const lead = (s: number): number => 0.18 * s + 0.0078 * s * s;

/**
 * 波の叩きつけ（艇は上向き・舳先の先 ＝ STORM_SLAM_STEM）: 舳先から左右へ割れて後ろへ流れる水の幕 3 コマ（割れた瞬間・広がりきった・ちぎれて粒に）と、海に残る泡 1 コマ。
 * 前の縁は白く硬く指のように割れ、後ろは筋になって消える。左右は別の乱れ。船体の上は薄く＝甲板が見える
 */
export function* stormSlamPixels(rng: SeededRng): Steps<Pixels> {
  const [w, h] = STORM_SLAM_TEX;
  const [sx, sy] = STORM_SLAM_STEM;
  const FW = w * STORM_SLAM_FRAMES;
  const px = new Uint8ClampedArray(FW * h * 4);
  const torn = yield* periodicNoise(rng, FW, h, 6, 5);
  const torn2 = yield* periodicNoise(rng, FW, h, 14, 13);
  const fine = yield* periodicNoise(rng, FW, h, 2.6, 2.6);
  const fing = yield* periodicNoise(rng, FW, 1, 5.5, 1);
  const fing2 = yield* periodicNoise(rng, FW, 1, 15, 1);
  const ray = yield* periodicNoise(rng, FW, 1, 3.4, 1);
  for (let f = 0; f < 3; f++) {
    const S = SHEET[f]!;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = x - sx + 0.5;
        const s = Math.abs(dx);
        const i = y * FW + x + f * w;
        const col = x + f * w;
        const u = s / (S.reach * (0.8 + 0.34 * fing2[col]!));
        if (u > 1.15) continue;
        const tooth = (S.ahead * (0.25 + 1.1 * fing[col]! * fing[col]!) + 5 * (fing2[col]! - 0.5)) * smooth(0, 0.35, u) + (S.ahead + 3) * (1 - smooth(0, 0.3, u));
        const t = y - sy - lead(s) + tooth + 3 * (torn[i]! - 0.5); // 前の縁から後ろへ何 px
        if (t < -1.5) continue;
        const thick = S.thick * (1 - 0.5 * u) * (0.7 + 0.6 * torn2[i]!) + 5;
        const r = ray[(((x - Math.sign(dx) * t * 0.5) | 0) + FW + f * w) % FW]!; // 筋は外と後ろへ流れる
        const front = smooth(-1.5, 1.2, t);
        const rim = Math.exp(-Math.max(0, t) / (4.5 + 3 * (1 - u)));
        const film = smooth(thick * 1.7, thick * 0.25, t) * (0.2 + 0.8 * smooth(0.28, 0.72, 0.65 * r + 0.35 * fine[i]!));
        const hole = smooth(S.tear - 0.16, S.tear + 0.22, 0.4 * torn[i]! + 0.35 * torn2[i]! + 0.25 * fine[i]! + 0.3 * rim);
        const hull = smooth(3, 11, s) * 0.8 + 0.2 * smooth(16, 4, t); // 甲板の上は薄く
        put(px, i, 246, 250, 254, S.amp * front * smooth(1.12, 0.72, u) * clamp01(rim + 0.88 * film) * hole * Math.max(hull, smooth(9, 0, t)));
      }
    }
    yield;
    for (let k = 0; k < [60, 130, 170][f]!; k++) {
      const side = k % 2 ? 1 : -1;
      const s = S.reach * Math.sqrt(rng.nextRange(0.03, 1.25));
      const len = rng.nextRange(0.8, 3.6);
      const al = rng.nextRange(0.4, 0.95) * [1, 1, 0.8][f]!;
      const out = Math.pow(rng.next(), 1.6) * (6 + 9 * f);
      const bx = sx + side * (s + out * 0.6);
      const by = sy + lead(s) - S.ahead * 0.8 - out * 0.8 + rng.nextRange(-1, 5);
      for (let q = 0; q < len; q += 0.7) {
        const x = Math.round(bx + side * q * 0.75);
        const y = Math.round(by - q * 0.65);
        if (x < 1 || y < 1 || x > w - 2 || y > h - 2) continue;
        const i = y * FW + x + f * w;
        if (al * 255 > px[i * 4 + 3]!) put(px, i, 246, 250, 254, al);
      }
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * FW + x + 3 * w;
      const e = 1 - Math.hypot((x - sx) / 58, (y - sy - 20) / 58);
      const n = 0.45 * torn2[i]! + 0.35 * torn[i]! + 0.2 * fine[i]!;
      put(px, i, 238, 245, 251, 0.85 * smooth(0.1, 1.05, 0.8 * e + 1.3 * (n - 0.45)) * smooth(0, 0.45, e));
    }
  }
  return { w: FW, h, px };
}

/** 縦の坂（上が濃く下で消える。4 × 128 px。白＝tint で影にも明かりにも使う） */
export function stormRampPixels(): Pixels {
  const px = new Uint8ClampedArray(4 * 128 * 4);
  for (let i = 0; i < 4 * 128; i++) {
    const t = 1 - (i >> 2) / 127;
    put(px, i, 255, 255, 255, t * t * (3 - 2 * t));
  }
  return { w: 4, h: 128, px };
}

/** 柔らかい暗い丸（64 px）: 自艇の足もとの静かな水＝白い波の中で艇が埋もれない */
export function stormLeePixels(): Pixels {
  const px = new Uint8ClampedArray(64 * 64 * 4);
  for (let i = 0; i < 64 * 64; i++) put(px, i, 6, 11, 22, 1 - smooth(0.12, 1, Math.hypot((i & 63) - 31.5, (i >> 6) - 31.5) / 32));
  return { w: 64, h: 64, px };
}
