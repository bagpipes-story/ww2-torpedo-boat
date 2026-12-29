// 高さの地図（relief-field）→ 描画の側（systems/ship-light-pipeline）が読む 1 枚の表（並びと縮小の段は assets/relief-atlas。Phaser・Canvas に依らない純粋な計算）:
//   A 地の色（素材の色 × 板と塗装のむら × 環境の遮り。光を掛ける前）と、α に縁までの距離 | B 法線 x・y・つや・灯 | S 影の地図 16 方位（assets/relief-shadow）。
// 月の光はここでは当てない: ゲームの中では艦の向きに合わせて毎フレーム、ストア・編成の画面と Canvas の描画のためには assets/relief-shade が決まった向きで 1 回当てる（同じ式）。1 隻ごとに 1 回だけ。
import { GLOW_WINDOW, MOON_DIR, SLOPE_CAP } from '../config/relief-art-config';
import { RELIEF_LEVELS, buildLevels, type ReliefAtlas } from './relief-atlas';
import { fillDistanceSteps } from './relief-edge';
import { MAT, scratch, type ReliefField } from './relief-field';
import { deckNoise } from './relief-noise';
import { halfHeights, SHADOW_DIRS, writeShadow } from './relief-shadow';
import { drain, type Steps } from './steps';

/** 箱のぼかし（横 → 縦。r は画素） */
function blur(src: Float32Array, w: number, h: number, r: number, tmp: Float32Array, out: Float32Array): void {
  const n = 1 / (2 * r + 1);
  for (let y = 0; y < h; y++) {
    const o = y * w;
    let s = 0;
    for (let x = -r; x <= r; x++) s += src[o + (x < 0 ? 0 : x >= w ? w - 1 : x)]!;
    for (let x = 0; x < w; x++) {
      tmp[o + x] = s * n;
      const a = x + r + 1;
      const b = x - r;
      s += src[o + (a < w ? a : w - 1)]! - src[o + (b > 0 ? b : 0)]!;
    }
  }
  // 縦は行ごとにまとめて足し引き（列を飛び飛びに読まない＝速い）
  const sum = new Float32Array(w);
  for (let y = -r; y <= r; y++) {
    const o = (y < 0 ? 0 : y >= h ? h - 1 : y) * w;
    for (let x = 0; x < w; x++) sum[x]! += tmp[o + x]!;
  }
  for (let y = 0; y < h; y++) {
    const o = y * w;
    const a = (y + r + 1 < h ? y + r + 1 : h - 1) * w;
    const b = (y - r > 0 ? y - r : 0) * w;
    for (let x = 0; x < w; x++) {
      out[o + x] = sum[x]! * n;
      sum[x]! += tmp[a + x]! - tmp[b + x]!;
    }
  }
}

/** 1 隻の高さの地図と、縁までの距離（船体の近くだけでよい。残りは焼く時に relief-edge が埋める） */
export interface ReliefWork {
  readonly F: ReliefField;
  readonly dist: Float32Array;
  /** 部品の根元の暗がりの倍（省けば 1） */
  readonly crevice?: number;
  /** 上に載る物を置く残りの仕事（艦だけ。船体と分けて別のフレームで進められる） */
  readonly dress?: () => void | Steps;
}

/** 焼く仕事の前半: 縁までの距離と影の地図（後半は bakeSurface。1 フレームに半分ずつ進められる＝relief-queue） */
export function bakeShadows(work: ReliefWork): Uint8Array {
  return drain(bakeShadowsSteps(work));
}
/** 同じ事を、数 ms より短い切れに分けて（大きな砲台の絵。v0.13.17） */
export function* bakeShadowsSteps({ F, dist }: ReliefWork): Steps<Uint8Array> {
  yield* fillDistanceSteps(F, dist);
  const w = F.w * RELIEF_LEVELS;
  const data = new Uint8Array(w * F.h * 4);
  const sw = F.w >> 1;
  const sh = F.h >> 1;
  const hz = halfHeights(F.z, F.w, F.h, sw, sh, scratch(3, sw * sh, false));
  for (let k = 0; k < SHADOW_DIRS; k++) {
    writeShadow(k, hz, sw, sh, F.d / 2, MOON_DIR[2] / Math.hypot(MOON_DIR[0], MOON_DIR[1]), data, w, F.w * 2, Math.max(0, (F.pad >> 1) - 2));
    if (k % 2 === 1) yield;
  }
  return data;
}

/** 高さの地図から表を作る（続けて 1 回で） */
export function bakeRelief(work: ReliefWork): ReliefAtlas {
  const d = work.dress?.();
  if (d) drain(d);
  return bakeSurface(work, bakeShadows(work));
}

/** 焼く仕事の後半: 地の色・法線・遮りと、縮小の段 */
export function bakeSurface(work: ReliefWork, data: Uint8Array): ReliefAtlas {
  return drain(bakeSurfaceSteps(work, data));
}
export function* bakeSurfaceSteps({ F, dist, crevice = 1 }: ReliefWork, data: Uint8Array): Steps<ReliefAtlas> {
  const { w: rw, h: rh, d, z, m, c: col, alb } = F;
  const sw = rw >> 1;
  const sh = rh >> 1;
  const w = rw * RELIEF_LEVELS;
  const hn = sw * sh;
  const hz = scratch(3, hn, false); // 前半で作った半分の細かさの高さ
  const tmp = scratch(4, hn, false);
  const b1 = scratch(5, hn, false);
  const b2 = scratch(6, hn, false);
  const grime = new Float32Array(sw);
  // 遮りの元（半分の細かさ）を 1 行ぶん縦に混ぜた物。横も 3:1 で混ぜて読む＝斜面に 2 画素おきの網目を出さない
  const r1 = new Float32Array(sw);
  const r2 = new Float32Array(sw);
  blur(hz, sw, sh, Math.max(1, Math.round(d * 0.55)), tmp, b1);
  blur(hz, sw, sh, Math.max(2, Math.round(d * 2)), tmp, b2);
  yield;
  const g8 = d / 8;
  const cap2 = SLOPE_CAP * SLOPE_CAP;
  const inv = 1 / d;
  const reach = Math.min(8, (F.pad / d) * 0.8);
  const ke = 127 / reach;
  const edge = 1.6 * inv; // 船体のすぐ外（画素の補間が読む分）まで縁の色を置く
  const row = (j: number): void => {
    const jh = (j >> 1) * sw;
    const jn = Math.min(sh - 1, Math.max(0, (j >> 1) + ((j & 1) * 2 - 1))) * sw;
    for (let i = 0; i < sw; i++) {
      r1[i] = b1[jh + i]! * 0.75 + b1[jn + i]! * 0.25;
      r2[i] = b2[jh + i]! * 0.75 + b2[jn + i]! * 0.25;
    }
    // 塗装のむら（鋼の面。広いむらと、前後へ流れる汚れの筋。2 画素に 1 つで足りる）
    if ((j & 1) === 0) for (let i = 0; i < sw; i++) grime[i] = 0.9 + 0.14 * deckNoise(i * inv, j * inv * 0.16) + 0.08 * deckNoise(i * inv * 3.8 + 7, j * inv * 0.3);
    for (let i = 0; i < rw; i++) {
      const k = j * rw + i;
      const e = dist[k]!;
      const a = (j * w + i) * 4;
      const b = a + rw * 4;
      const t = 128 + e * ke;
      data[a + 3] = t < 0 ? 0 : t > 255 ? 255 : t;
      data[b] = data[b + 1] = 128;
      const mt = m[k]!;
      if (mt === 0) {
        if (e > -edge) {
          data[a] = alb[MAT.boot * 3]!;
          data[a + 1] = alb[MAT.boot * 3 + 1]!;
          data[a + 2] = alb[MAT.boot * 3 + 2]!;
        }
        continue;
      }
      const zk = z[k]!;
      // 斜めの縁の段々が光の粒にならないよう、傾きは 3 × 3 で（Sobel）。船体は余白の内にあるので隣は必ずある
      const nw = z[k - rw - 1]!;
      const ne = z[k - rw + 1]!;
      const so = z[k + rw - 1]!;
      const se = z[k + rw + 1]!;
      let gx = (ne - nw + se - so + 2 * (z[k + 1]! - z[k - 1]!)) * g8;
      let gy = (so - nw + se - ne + 2 * (z[k + rw]! - z[k - rw]!)) * g8;
      const g2 = gx * gx + gy * gy;
      let l = 1 / Math.sqrt(1 + g2);
      if (g2 > cap2) {
        const f = SLOPE_CAP / Math.sqrt(g2);
        gx *= f;
        gy *= f;
        l = 1 / Math.sqrt(1 + cap2);
      }
      // 遮り: 近く（部品の根元）と広く（塔の谷間）の 2 つ。高い所の縁は少し明るい
      const p = i >> 1; // 船体は余白の内にあるので隣は必ずある
      const n = p + (i & 1) * 2 - 1;
      const a1 = (r1[p]! * 0.75 + r1[n]! * 0.25 - zk) * 0.24;
      const a2 = (r2[p]! * 0.75 + r2[n]! * 0.25 - zk) * 0.05;
      let ao = 1 - (a1 > 0 ? a1 * crevice : a1 * 0.3) - (a2 > 0 ? a2 * crevice : a2 * 0.24);
      ao = ao < 0.24 ? 0.24 : ao > 1.16 ? 1.16 : ao;
      let q = ao;
      if (mt >= MAT.hull && mt !== MAT.canvas) q *= grime[i >> 1]!;
      const c = k * 4;
      const e0 = col[c]! * q;
      const e1 = col[c + 1]! * q;
      const e2 = col[c + 2]! * q;
      data[a] = e0 > 255 ? 255 : e0;
      data[a + 1] = e1 > 255 ? 255 : e1;
      data[a + 2] = e2 > 255 ? 255 : e2;
      data[b] = 128 - gx * l * 127;
      data[b + 1] = 128 - gy * l * 127;
      data[b + 2] = col[c + 3]! * 255;
      if (mt === MAT.window) data[b + 3] = GLOW_WINDOW * 255;
    }
  };
  for (let j = 0; j < rh; j++) {
    row(j);
    if (j % 40 === 39) yield;
  }
  const A: ReliefAtlas = { data, w, h: rh, rw, rh, pad: F.pad, d, reach };
  buildLevels(A);
  return A;
}
