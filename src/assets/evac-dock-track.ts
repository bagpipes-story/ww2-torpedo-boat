// 引き上げ斜路の床の色（v0.13.17 IP1。jp_03。Phaser に依らない）: 両脇の歩く所・砂利の床・枕木・2 本のレール・真ん中の巻き上げの綱。陸の側（assets/evac-dock-paint）と海の中（paintDockSlip）が同じ式を使う＝継ぎ目が無い。
// 線はどこでもまっすぐ（前の絵は波の揺れで線を曲げ、蛇に見えた）。水は 色を青く・線をやわらかく するだけ。
import { EVAC_ART_SEED, FOAM_RGB, SHOAL_RGB } from '../config/evac-art-config';
import { DOCK_ART_SEA_M, DOCK_COLOR as C, DOCK_PX_PER_M, DOCK_SLIP_HALF_W_M, DOCK_SLIP_LEN_M, TRACK as K } from '../config/evac-dock-art-config';
import { EVAC_RAMP_W_M } from '../config/evac-config';
import { PIECE_SHADOW_RGB } from '../config/land-kit-config';
import { RockSheet } from './evac-rock';
import { clamp01, lerp, Noise2, smooth } from './land-noise';
import type { LandPixels } from './land-sprite';

/** 計算した色（使い回し） */
export const TRACK_RGB = new Float32Array(3);
const P = TRACK_RGB;
const mix = (c: readonly number[], q: number, l = 1): void => { if (q > 0) for (let e = 0; e < 3; e++) P[e] = lerp(P[e]!, c[e]! * l, q); };
/** step ごとの繰り返しの真ん中からの遠さ（0〜step / 2） */
const every = (y: number, step: number): number => Math.abs(((y % step) + step) % step - step / 2);

/** 斜路の 1 点（dx は真ん中から・y は岸の線から陸へ m）。s は線の縁の鋭さ（1 m あたり。小さいほどやわらかい）、f・m は細かい乱れと大きい乱れ */
export function trackAt(dx: number, y: number, s: number, f: number, m: number): void {
  const ax = Math.abs(dx), in_ = (d: number): number => clamp01(d * s + 0.5);
  const k = 0.9 + 0.16 * f - 0.14 * smooth(0.5, 0.8, m);
  for (let e = 0; e < 3; e++) P[e] = C.ramp[e]! * k;
  mix(C.joint, 0.55 * in_(0.45 - every(y, 4.5)) * smooth(K.bedHalfM + 0.6, K.bedHalfM + 1.4, ax), 0.9); // 滑り止めの段
  const wet = smooth(-3, -18, y); // 水の下は砂をかぶった明るい床に暗い枕木＝沖でも枕木が数えられる
  mix(C.bed, in_(K.bedHalfM - ax), 0.82 + 0.36 * f);
  mix(C.silt, 0.9 * wet, 0.9 + 0.2 * f);
  const t = every(y, K.tieStep), tie = in_(K.tieH / 2 - t) * in_(K.tieHalfM - ax), low = ((y % K.tieStep) + K.tieStep) % K.tieStep > K.tieStep / 2;
  mix(PIECE_SHADOW_RGB, 0.5 * in_(K.tieH / 2 + 1.3 - t) * in_(K.tieHalfM + 0.6 - ax) * (low ? 1 : 0));
  mix(C.tie, tie, (0.84 + 0.36 * f + (low ? -0.08 : 0.1)) * (1 - 0.42 * wet));
  mix(PIECE_SHADOW_RGB, 0.34 * in_(0.9 - ax) * smooth(-14, 0, y)); // 綱は水の上だけ（レールが 3 本に見えない）
  mix(C.cable, 0.5 * in_(0.3 - ax) * smooth(-14, 0, y));
  const roll = in_(1.3 - every(y + 4.5, 18)) * in_(2 - ax) * in_(ax - 0.5);
  mix(C.iron, 0.7 * roll);
  for (const x of [-K.gaugeM, K.gaugeM]) {
    const q = dx - x;
    mix(PIECE_SHADOW_RGB, 0.62 * in_(K.railW / 2 + 0.6 - Math.abs(q - 1)));
    mix(C.rail, in_(K.railW / 2 - Math.abs(q)));
    mix(C.head, 0.94 * in_(K.headW / 2 - Math.abs(q + 0.2)));
  }
  mix(C.algae, 0.55 * smooth(7, -5, y) * smooth(0.2, 0.7, m * 0.6 + f * 0.4) * (ax > K.bedHalfM ? 1 : 0.5));
}
/** 水に沈める: 深さ（波打ち際から沖へ m）ほど水の色へ。戻りは覆い */
export function sink(depthM: number, seaM: number, wave: number): number {
  const d = clamp01(depthM / seaM), q = smooth(0, 7, depthM) * lerp(0.16, 0.46, d) - 0.05 * wave;
  mix(C.deep, q);
  return lerp(1, 0.62, smooth(0.12, 1, d));
}
/** 水面の波の明るさの乱れ（線は曲げない） */
export const slipWaves = (): Noise2 => new Noise2(EVAC_ART_SEED + 41, 4096, 13, 3.4);

/** 海の中の斜路 1 枚（3 つのドックで同じ物）: 下の端が陸の側の絵の海の側の端。seaM は斜路の端（岸の線から海へ） */
export function* paintDockSlip(seaM: number): Generator<void, LandPixels> {
  const HW = DOCK_SLIP_HALF_W_M, W = EVAC_RAMP_W_M / 2, sh = new RockSheet(-HW, -DOCK_ART_SEA_M - DOCK_SLIP_LEN_M, HW * 2, DOCK_SLIP_LEN_M, DOCK_PX_PER_M, EVAC_ART_SEED + 40), rip = slipWaves();
  yield* sh.each(-HW, -seaM, HW, -DOCK_ART_SEA_M, (x, y, o) => slipPixel(sh, rip, x, y, o, seaM, W));
  return sh.out;
}
/** 海の中の斜路の 1 画素（陸の側の絵の、岸壁より沖もこれ） */
export function slipPixel(sh: RockSheet, rip: Noise2, x: number, y: number, o: number, seaM: number, W: number): void {
  const wave = 2 * rip.at(x, y) - 1, d = clamp01(-y / seaM), ax = Math.abs(x), end = smooth(-seaM, -seaM + 26, y);
  sh.over(o, SHOAL_RGB, 0.3 * smooth(DOCK_SLIP_HALF_W_M - 1, W, ax) * end * (1 - 0.6 * d));
  const s = lerp(1.9, 0.62, smooth(0, 0.8, d)), a = clamp01((W - ax) * s + 0.5);
  if (a <= 0) return;
  trackAt(x, y, s, sh.fine.at(x, y), sh.soft.at(x, y));
  if (ax > W - 2.4) mix(C.cope, 0.6);
  const cov = sink(-y - 3, seaM, wave), rail = Math.abs(ax - K.gaugeM);
  mix(C.head, 0.58 * clamp01((K.headW / 2 - rail) * s + 0.5)); // 水の中でもレールの 2 本線は残す
  sh.over(o, P as unknown as readonly [number, number, number], a * cov * end);
  sh.over(o, FOAM_RGB, 0.16 * smooth(0.45, 0.9, wave) * (1 - d));
}
