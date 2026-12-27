// 海の面の 2 枚の画素（1,024 m 周期を 1,024 px に）: いつもの夜の海（ユーザーと決めた波の式そのまま＝assets/sea-shape の同じ波の組。細かいさざ波は足さない＝寄った画面で斜めの織り目に見えた）と、
// 「照らされた海」（同じ波の起伏を、月や灯りの側の斜面だけ明るく・谷は暗いまま）。灯りの絵は照らされた海を灯りの形に切って重ねる＝灯りの中だけ波が浮き上がり、いくつ重なっても灰色の霧にならない。
// 波は正弦の和で、座標のゆがみは 16 px ごとに直線＝横の走りの中では位相が一定の幅で進む（画素ごとに全部を計算しない＝起動が軽い）。Phaser に依らない。
import { SEA_TEX } from '../config/sea-art-config';
import { SEA_CREST_PX } from '../config/water-art-config';
import { seaWaveSet, smoothstep, type SeaWave } from './sea-shape';

export const SEA_RELIEF_PX = 1024;
const TAU = Math.PI * 2;
const LUT_N = 4096;
const LUT_MASK = LUT_N - 1;
const SIN = new Float32Array(LUT_N);
for (let i = 0; i < LUT_N; i++) SIN[i] = Math.sin((i / LUT_N) * TAU);
const RUN = 16;

/** 1 回の仕事の行の数（どの面も、この行ごとに yield する＝1 つ数 ms。assets/fx-art-queue の列） */
const CHUNK = 256;

/** 波の組の和を面へ（ゆがみ wx・wy は格子の点。gain を掛ける）。波 1 つごとに区切る */
function* sumWaves(ws: readonly SeaWave[], gain: number, wx: Float32Array, wy: Float32Array): Generator<void, Float32Array> {
  const S = SEA_RELIEF_PX;
  const g = S / RUN + 1;
  const out = new Float32Array(S * S);
  const K = LUT_N / TAU;
  for (const w of ws) {
    const kx = w.kx * K;
    const ky = w.ky * K;
    const amp = w.amp * gain;
    for (let y = 0; y < S; y++) {
      const j = y >> 4;
      const fy = (y & 15) / RUN;
      const r0 = j * g;
      const r1 = r0 + g;
      let k = y * S;
      for (let i = 0; i < S / RUN; i++) {
        const dx0 = wx[r0 + i]! * (1 - fy) + wx[r1 + i]! * fy;
        const dx1 = wx[r0 + i + 1]! * (1 - fy) + wx[r1 + i + 1]! * fy;
        const dy0 = wy[r0 + i]! * (1 - fy) + wy[r1 + i]! * fy;
        const dy1 = wy[r0 + i + 1]! * (1 - fy) + wy[r1 + i + 1]! * fy;
        const step = kx + (kx * (dx1 - dx0) + ky * (dy1 - dy0)) / RUN;
        let p = kx * (i * RUN + dx0) + ky * (y + dy0) + w.phase * K + LUT_N * 4096;
        for (let q = 0; q < RUN; q++, k++, p += step) out[k] = out[k]! + amp * SIN[p & LUT_MASK]!;
      }
    }
    yield;
  }
  return out;
}

function sumAt(ws: readonly SeaWave[], x: number, y: number): number {
  let s = 0;
  for (const w of ws) s += w.amp * Math.sin(w.kx * x + w.ky * y + w.phase);
  return s;
}

export interface SeaRelief {
  /** いつもの海（白と黒の α。表示の tint と α で色） */
  readonly sea: Uint8ClampedArray;
  /** 照らされた海（α を掛け終えた色） */
  readonly lit: Uint8Array;
  /** 波頭だけの足し算の光（SEA_CREST_PX 角。α は色より小さい） */
  readonly crest: Uint8Array;
}

/** 海の面を全部すぐに（試験と道具） */
export function seaReliefPixels(seed: number): SeaRelief {
  const job = seaReliefWork(seed);
  let r = job.next();
  while (!r.done) r = job.next();
  return r.value;
}

/** 海の面を作る仕事の列（1 回の next が数 ms） */
export function* seaReliefWork(seed: number): Generator<void, SeaRelief> {
  const S = SEA_RELIEF_PX;
  const t = SEA_TEX;
  const set = seaWaveSet(seed);
  const g = S / RUN + 1;
  const wx = new Float32Array(g * g);
  const wy = new Float32Array(g * g);
  for (let j = 0; j < g; j++) {
    for (let i = 0; i < g; i++) {
      wx[j * g + i] = t.warpM * sumAt(set.warpX, i * RUN, j * RUN);
      wy[j * g + i] = t.warpM * sumAt(set.warpY, i * RUN, j * RUN);
    }
  }
  const sw = yield* sumWaves(set.swell, t.swellGain, wx, wy);
  const ch = yield* sumWaves(set.chop, t.chopGain, wx, wy);
  const rp = yield* sumWaves(set.ripple, 1, wx, wy);
  const height = new Float32Array(S * S);
  const sea = new Uint8ClampedArray(S * S * 4);
  const foamAt = new Float32Array(S * S);
  for (let k = 0; k < S * S; k++) {
    if (k % (S * CHUNK) === 0) yield;
    const s = Math.max(-1, Math.min(1, sw[k]!));
    const c = Math.max(-1, Math.min(1, ch[k]!));
    const r = rp[k]! * 0.45; // さざ波（10〜20 m）は弱める: 1 px/m になって、寄った画面で波頭に斜めの織り目を刻んでいた（0.5 px/m の前の絵ではほとんど溶けていた）
    const u = (s + 1) / 2;
    const crest = 2 * u * (1 - t.crestBend + t.crestBend * u) - 1;
    const lift = 1 - t.chopOnSwell + t.chopOnSwell * (s > 0 ? s : 0);
    const v = t.mix[0] * crest + t.mix[1] * c * lift + t.mix[2] * r;
    const top = v > 0 ? (v > 1 ? 1 : v) : 0;
    const foam = smoothstep(t.foam[0], t.foam[1], 0.55 * s + 0.45 * c + 0.15 * r);
    foamAt[k] = foam;
    height[k] = v;
    const L = t.base + t.band * (0.5 + 0.5 * s) + t.light * top + t.foamAlpha * foam;
    const a = Math.min(1, L + (s < 0 ? -s * t.dark : 0));
    const q = k * 4;
    sea[q] = sea[q + 1] = sea[q + 2] = 255 * (a > 0 ? Math.min(1, L / a) : 1);
    sea[q + 3] = 255 * a;
  }
  const crest = new Float32Array(S * S);
  const lit = yield* litPixels(height, foamAt, sw, crest);
  return { sea, lit, crest: crestPixels(crest) };
}

/** 照らされた海: 左上の斜面と波頭が白く、下地は青緑の水の色、谷は暗いまま（α が小さい） */
function* litPixels(h: Float32Array, foam: Float32Array, swell: Float32Array, crest: Float32Array): Generator<void, Uint8Array> {
  const S = SEA_RELIEF_PX;
  const M = S - 1;
  const out = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) {
    if (y % (CHUNK / 2) === 0) yield;
    const up = ((y - 4) & M) * S;
    const dn = ((y + 4) & M) * S;
    for (let x = 0; x < S; x++) {
      const k = y * S + x;
      const slope = h[dn + ((x + 2) & M)]! - h[up + ((x - 2) & M)]!; // 上（北）を向いた斜面ほど大きい
      const face = Math.max(0, slope * 1.35 + 0.03);
      const top = Math.max(0, h[k]! - 0.12);
      const back = smoothstep(-0.55, 0.45, swell[k]!); // うねりの背だけがきらめき、谷は静か（一面の縞にしない）
      const lit = (0.95 * face * (0.3 + top * 1.7) + 0.55 * top * top) * (0.22 + 0.9 * back) + 0.34 * foam[k]!;
      const w = 0.92 * (1 - Math.exp(-1.25 * lit)); // 頂の白を詰める（引いた画面で 1 点だけ光る粒に見えない）
      crest[k] = 1 - Math.exp(-1.4 * (0.72 * face * (0.5 + top * 1.5) + 0.7 * top * top + 0.3 * foam[k]! + 0.26 * Math.max(0, h[k]! + 0.3) ** 1.5)); // 火の光は低い所から来る＝波の背も淡く光る（頂の筋だけだと引っかき傷に見える）
      const body = 0.22 + 0.28 * Math.max(0, h[k]! + 0.35); // 水の色（青緑）の α
      const q = k * 4;
      const a = w + body * (1 - w);
      const b = body * (1 - w);
      out[q] = Math.min(255, 252 * w + 42 * b);
      out[q + 1] = Math.min(255, 252 * w + 84 * b);
      out[q + 2] = Math.min(255, 250 * w + 116 * b);
      out[q + 3] = 255 * a;
    }
  }
  return out;
}

/** 波頭だけの面: 2 × 2 px の平均を、色より小さい α で（普通の重ねのまま足し算の光になる） */
function crestPixels(c: Float32Array): Uint8Array {
  const S = SEA_RELIEF_PX;
  const N = SEA_CREST_PX;
  const m = S / N;
  const out = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const k = y * m * S + x * m;
      const w = Math.max(0, (c[k]! + c[k + 1]! + c[k + S]! + c[k + S + 1]!) / 4 - 0.05);
      const q = (y * N + x) * 4;
      out[q] = out[q + 1] = out[q + 2] = Math.min(255, 268 * w);
      out[q + 3] = 40 * w;
    }
  }
  return out;
}
