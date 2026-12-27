// 「もくもく」の描き手（assets/fire-billow）の下ごしらえ（v0.13.16。Phaser に依らない）: 継ぎ目のない雑音の 1 枚と、熱 → 炎の色の表。どちらも初めて使う時に 1 回だけ作る。
import { FIRE_RAMP } from '../config/fire-art-config';
import { SeededRng } from '../core/rng';

/** 雑音の 1 枚の一辺（2 の累乗） */
export const NOISE_N = 256;
const N = NOISE_N;
let noiseTile: Float32Array | null = null;

/** 継ぎ目のない値の雑音（一辺 N・升 cell） */
function valueNoise(rng: SeededRng, cells: number): Float32Array {
  const g = new Float32Array(cells * cells);
  for (let i = 0; i < g.length; i++) g[i] = rng.next();
  const out = new Float32Array(N * N);
  const s = cells / N;
  for (let y = 0; y < N; y++) {
    const fy = y * s;
    const y0 = Math.floor(fy);
    let ty = fy - y0;
    ty = ty * ty * (3 - 2 * ty);
    const r0 = (y0 % cells) * cells;
    const r1 = ((y0 + 1) % cells) * cells;
    for (let x = 0; x < N; x++) {
      const fx = x * s;
      const x0 = Math.floor(fx);
      let tx = fx - x0;
      tx = tx * tx * (3 - 2 * tx);
      const x1 = (x0 + 1) % cells;
      const a = g[r0 + x0]! + (g[r0 + x1]! - g[r0 + x0]!) * tx;
      const b = g[r1 + x0]! + (g[r1 + x1]! - g[r1 + x0]!) * tx;
      out[y * N + x] = a + (b - a) * ty;
    }
  }
  return out;
}

/** もくもくの雑音（0〜1。谷が細く山が丸い。一辺 256 の継ぎ目なし。1 回だけ作る） */
export function billowNoise(): Float32Array {
  if (noiseTile) return noiseTile;
  const rng = new SeededRng(90210);
  const out = new Float32Array(N * N);
  let amp = 1;
  let sum = 0;
  for (let cells = 6; cells <= 48; cells *= 2) {
    const n = valueNoise(rng, cells);
    for (let i = 0; i < out.length; i++) out[i] = out[i]! + (1 - Math.abs(n[i]! * 2 - 1) * 1.9) * amp;
    sum += amp;
    amp *= 0.5;
  }
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < out.length; i++) {
    const v = out[i]! / sum;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
    out[i] = v;
  }
  for (let i = 0; i < out.length; i++) out[i] = (out[i]! - lo) / (hi - lo);
  noiseTile = out;
  return out;
}

let curlTile: Float32Array | null = null;
/** 渦の向きの表（一辺 256 の継ぎ目なし・画素ごとに dx, dy。長さはおよそ 1）: なめらかな雑音の等高線に沿う向き＝縮みも膨らみもしない流れ。絵をこの向きへずらすと、玉の縁が巻いてちぎれる（assets/fire-billow の swirl） */
export function curlNoise(): Float32Array {
  if (curlTile) return curlTile;
  const rng = new SeededRng(4711);
  // 大きな渦に小さな渦を少し（同じ細かさの渦ばかりでは虫食いの模様に見えた）
  const a = valueNoise(rng, 7);
  const b = valueNoise(rng, 16);
  const c1 = valueNoise(rng, 37);
  for (let i = 0; i < a.length; i++) a[i] = a[i]! + 0.26 * b[i]! + 0.045 * c1[i]!;
  const out = new Float32Array(N * N * 2);
  let sum = 0;
  for (let y = 0; y < N; y++) {
    const u = ((y + N - 1) % N) * N;
    const d = ((y + 1) % N) * N;
    const c = y * N;
    for (let x = 0; x < N; x++) {
      const l = (x + N - 1) % N;
      const r = (x + 1) % N;
      const dx = a[d + x]! - a[u + x]!;
      const dy = a[c + l]! - a[c + r]!;
      out[(c + x) * 2] = dx;
      out[(c + x) * 2 + 1] = dy;
      sum += dx * dx + dy * dy;
    }
  }
  const k = 1 / Math.sqrt(sum / (N * N));
  for (let i = 0; i < out.length; i++) out[i] = out[i]! * k;
  curlTile = out;
  return out;
}

/** 熱 0〜1 → 炎の色（暗い赤 → 橙 → 琥珀 → 生成り。白にはしない）。256 段 × rgb と、煙を隠す濃さ */
let rampLut: Float32Array | null = null;
export function fireRamp(): Float32Array {
  if (rampLut) return rampLut;
  const t = new Float32Array(256 * 4);
  let k = 0;
  for (let i = 0; i < 256; i++) {
    const h = i / 255;
    while (k < FIRE_RAMP.length - 2 && h > FIRE_RAMP[k + 1]![0]) k++;
    const a = FIRE_RAMP[k]!;
    const b = FIRE_RAMP[k + 1]!;
    const u = Math.min(1, Math.max(0, (h - a[0]) / (b[0] - a[0])));
    for (let c = 0; c < 4; c++) t[i * 4 + c] = a[c + 1]! + (b[c + 1]! - a[c + 1]!) * u;
  }
  rampLut = t;
  return t;
}
