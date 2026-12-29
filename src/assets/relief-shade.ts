// 光の式の CPU の側（systems/ship-light-shader の GLSL と同じ式）: 決まった向きの月で 1 枚に焼く（ストア・編成の画面・Canvas の描画・光の描画を切った時の絵）と、
// 「平らな面で見える色」の表（config/relief-art-config）から光を掛ける前の地の色を逆算する表。Phaser に依らない。
import {
  BOUNCE_COLOR, FORM_MOON, GLOSS_GAIN, GLOSS_HUE, GLOW_COLOR, MOON_COLOR, MOON_DIR, RIM_WIDTH_UNITS, SHADOW_DEPTH, SKY_COLOR, TONE_CURVE, TONE_GAIN, WHITE_BOAT, type MatColor, type RimLook,
} from '../config/relief-art-config';
import type { ReliefAtlas } from './relief-atlas';
import { SHADOW_DIRS } from './relief-shadow';
import { drain, type Steps } from './steps';

/** 明るさ x（0〜）→ 画面の値 0〜1 */
export function toneOf(x: number): number {
  const v = Math.sqrt(1 - Math.exp(-TONE_GAIN * x));
  return v + (v * v * (3 - 2 * v) - v) * TONE_CURVE;
}
/** 画面の値 0〜1 → 地の色の平方根（表の A に入る値。掛け算は 2 乗してから） */
export function albedoOf(t: number): number {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 18; i++) {
    const q = (lo + hi) / 2;
    if (toneOf(q * q) < t) lo = q;
    else hi = q;
  }
  return (lo + hi) / 2;
}
/** 素材の色の表 → 地の色（R・G・B を並べた 0〜255）。灯りの漏れる窓なども同じ */
export function albedoTable(pal: readonly MatColor[]): Float32Array {
  const out = new Float32Array(pal.length * 3);
  for (let i = 0; i < pal.length; i++) for (let c = 0; c < 3; c++) out[i * 3 + c] = pal[i]![c]! <= 0 ? 0 : 255 * albedoOf(pal[i]![c]! / 255);
  return out;
}

const STEPS = 1024;
let toneLut: Float32Array | null = null;
function tone(x: number): number {
  if (toneLut === null) toneLut = Float32Array.from({ length: STEPS + 2 }, (_, i) => 255 * toneOf((i / STEPS) * 2));
  const q = x >= 2 ? STEPS : x <= 0 ? 0 : (x / 2) * STEPS;
  const i = q | 0;
  return toneLut[i]! + (toneLut[i + 1]! - toneLut[i]!) * (q - i);
}

/** 画面の左上からの月（絵の座標のまま＝艦首が上の時の向き）で塗った RGBA（ow × oh。船体の枠だけ）。fine は 1 画素に入る表の画素（1 辺）・look は縁の帯の見せ方 */
export function shadeRelief(A: ReliefAtlas, look: RimLook, out: Uint8ClampedArray, ow: number, oh: number, fine: number): void {
  drain(shadeReliefSteps(A, look, out, ow, oh, fine));
}
/** 同じ事を、数 ms より短い切れに分けて（大きな砲台の絵） */
export function* shadeReliefSteps(A: ReliefAtlas, { color: rim, alpha: [rimA], shade: rimShade, fill, swell, umbra = SHADOW_DEPTH }: RimLook, out: Uint8ClampedArray, ow: number, oh: number, fine: number): Steps {
  const { data, w, rw, rh, pad, d, reach } = A;
  const ll = Math.hypot(MOON_DIR[0], MOON_DIR[1], MOON_DIR[2]);
  const [lx, ly, lz] = [MOON_DIR[0] / ll, MOON_DIR[1] / ll, MOON_DIR[2] / ll];
  const hn = Math.sqrt(2 + 2 * lz);
  const [hx, hy, hz] = [lx / hn, ly / hn, (lz + 1) / hn];
  const az = ((Math.atan2(lx, -ly) / (2 * Math.PI)) * SHADOW_DIRS + SHADOW_DIRS) % SHADOW_DIRS;
  const k0 = Math.floor(az) % SHADOW_DIRS;
  const k1 = (k0 + 1) % SHADOW_DIRS;
  const kf = az - Math.floor(az);
  const at = (k: number): number => ((((k >> 2) & 1) * (rh >> 1)) * w + rw * 2 + (k >> 3) * (rw >> 1)) * 4 + (k & 3);
  const [s0, s1] = [at(k0), at(k1)];
  const step = Math.max(1, Math.ceil(fine));
  const n2 = 1 / (step * step);
  const kd = reach / 127;
  const px = fine / d; // 出す絵の 1 画素の単位
  const half = (ow * fine) / 2;
  // 小さな機（輪郭を太らせる物）は引いた画面でしか使われない＝焼いた 1 枚でも、縁の帯を太く・胴と翼を明るく（光の描画の無い端末でも夜の海の上で読める）
  const [wide, body] = swell > 0 ? [RIM_WIDTH_UNITS * (1 + swell), fill] : [RIM_WIDTH_UNITS, 0];
  const even = umbra < SHADOW_DEPTH ? WHITE_BOAT.flat : 0;
  const row = (y: number): void => {
    const ty = Math.floor(y * fine) + pad;
    for (let x = 0; x < ow; x++) {
      const tx = Math.floor(x * fine) + pad;
      let r = 0; let g = 0; let b = 0; let e = 0; let nx = 0; let ny = 0; let gl = 0; let em = 0; let li = 0; let n = 0;
      for (let j = 0; j < step; j++) {
        for (let i = 0; i < step; i++) {
          const k = ((ty + j) * w + tx + i) * 4;
          const t = data[k + 3]!;
          e += t;
          const q = k + rw * 4;
          const o = t > 127 ? 1 : 0.05;
          n += o;
          r += data[k]! * o;
          g += data[k + 1]! * o;
          b += data[k + 2]! * o;
          nx += (data[q]! - 128) * o;
          ny += (data[q + 1]! - 128) * o;
          gl += data[q + 2]! * o;
          em += data[q + 3]! * o;
          const s = (((ty + j) >> 1) * w + ((tx + i) >> 1)) * 4;
          li += (data[s0 + s]! * (1 - kf) + data[s1 + s]! * kf) * o;
        }
      }
      const dd = (e * n2 - 128) * kd;
      const cov = dd / px + 0.5;
      if (cov <= 0) continue;
      const w1 = 1 / n;
      nx *= w1 / 127;
      ny *= w1 / 127;
      const nz = Math.sqrt(Math.max(0.04, 1 - nx * nx - ny * ny));
      const lit = 1 - (1 - (li * w1) / 255) * umbra;
      const bx = Math.max(-1, Math.min(1, (x * fine - half) / half));
      const dif = Math.max(0, nx * lx + ny * ly + nz * lz) * lit * (1 + FORM_MOON * bx * lx);
      const nh = Math.max(0, nx * hx + ny * hy + nz * hz);
      const h2 = nh * nh;
      const h4 = h2 * h2;
      const h16 = h4 * h4 * h4 * h4;
      const sp = h16 * h2 * ((gl * w1) / 255) * GLOSS_GAIN * lit * (1 - 0.72 * nz);
      const sky = 0.5 + 0.5 * nz;
      const bn = Math.max(0, -(nx * lx + ny * ly));
      const glow = (em * w1) / 255;
      // 縁の帯
      const band = Math.max(0, 1 - Math.abs(dd - wide * 0.5) / wide);
      const ra = band * rimA;
      const side = rimShade + (1 - rimShade) * Math.min(1, Math.max(0, 0.5 - (nx * lx + ny * ly) * -1));
      const o = (y * ow + x) * 4;
      const al = [(r * w1) / 255, (g * w1) / 255, (b * w1) / 255];
      const top = Math.max(0.0005, Math.max(al[0]!, al[1]!, al[2]!) ** 2);
      for (let c = 0; c < 3; c++) {
        const q = al[c]! * al[c]!;
        let v = tone(q * (SKY_COLOR[c]! * sky + MOON_COLOR[c]! * dif + BOUNCE_COLOR[c]! * bn) + sp * MOON_COLOR[c]! * (1 + (q / top - 1) * GLOSS_HUE)) + glow * GLOW_COLOR[c]! * 255;
        v += Math.max(0, v * (1 - v / 255)) * even;
        v += (Math.max(v, rim[c]! * 0.94) - v) * body;
        out[o + c] = v + (rim[c]! * side - v) * ra;
      }
      out[o + 3] = cov >= 1 ? 255 : cov * 255;
    }
  };
  for (let y = 0; y < oh; y++) {
    row(y);
    if (y % 48 === 47) yield;
  }
}
