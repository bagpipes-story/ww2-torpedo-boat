// 壕の口と引き上げの斜路の絵（v0.13.17。jp_03。Phaser に依らない）: 石灰岩の岩山に掘った口・脇の岩・木立ちの 1 枚（口の中心が原点）と、岸の線から海へ続くコンクリートの斜路と枕木と 2 本のレールの 1 枚。
// 形と場所と大きさは前の絵（v0.6.11 の U10「レール（ドッグ）であることがわかるように」・U11）と同じ値（config/evac-config・evac-art-config）。陸の側の斜路とレールは口の 1 枚に入れる（口の暗がりへ消える）。
import {
  CAVE_ART_DOWN_M, CAVE_ART_HALF_W_M, CAVE_ART_UP_M, CAVE_RIM_CHUNK_M, CAVE_RIM_RX_M, CAVE_RIM_RY_M, CAVE_SIDE_ROCKS, CAVE_TREES, EVAC_ART_SEED, EVAC_CAVE_PX_PER_M, FOAM_RGB, ROCK_LIMESTONE, SHOAL_RGB,
} from '../config/evac-art-config';
import {
  EVAC_CAVE_DEPTH_M, EVAC_CAVE_MOUTH_H_M, EVAC_CAVE_MOUTH_W_M, EVAC_CAVE_RGB, EVAC_RAIL_GAUGE_M, EVAC_RAIL_RGB, EVAC_RAIL_WIDTH_M, EVAC_RAMP_RGB, EVAC_RAMP_SEA_ALPHA, EVAC_RAMP_W_M, EVAC_TIE_H_M, EVAC_TIE_RGB, EVAC_TIE_STEP_M, EVAC_TIE_W_M,
} from '../config/evac-config';
import { PIECE_SHADOW_RGB } from '../config/land-kit-config';
import { SeededRng } from '../core/rng';
import { boulder, crowns, grove, plant, shrubs } from './evac-grove';
import { limestone, RockCells, RockSheet } from './evac-rock';
import { clamp01, lerp, Noise2, smooth } from './land-noise';
import type { LandPixels } from './land-sprite';

const P = new Float32Array(3);
/**
 * 斜路の 1 点の色を P へ（dx は斜路の真ん中から m・t は岸の線から陸へ m・wet は水に沈んだ割合）。戻りは覆い 0〜1:
 * 両脇の縁石・継ぎ目のあるコンクリート・枕木・2 本のレール（頭が光り、右に影）・真ん中の巻き上げの綱
 */
function slipAt(dx: number, t: number, s: number, wet: number, f: number, m: number): number {
  const ax = Math.abs(dx), W = EVAC_RAMP_W_M / 2, a = clamp01((W - ax) * s + 0.5);
  if (a <= 0) return 0;
  const joint = Math.abs((((t + 400) % 18) + 18) % 18 - 9), algae = smooth(9, -4, t) * (1 - smooth(-30, -8, -t));
  let k = 0.9 + 0.12 * f - 0.1 * smooth(0.55, 0.8, m) - 0.16 * (1 - smooth(0.2, 0.9, 9 - joint));
  if (ax > W - 2.6) k *= dx < 0 ? 1.16 : 1.04; // 縁石
  else if (ax > W - 4.2) k *= dx < 0 ? 0.62 : 0.9;
  for (let e = 0; e < 3; e++) P[e] = EVAC_RAMP_RGB[e]! * k;
  const g = 0.5 * algae * (0.6 + 0.5 * f);
  P[0] = lerp(P[0]!, 84, g); P[1] = lerp(P[1]!, 96, g); P[2] = lerp(P[2]!, 66, g);
  const mix = (c: readonly number[], q: number, l = 1): void => { for (let e = 0; e < 3; e++) P[e] = lerp(P[e]!, c[e]! * l, q); };
  const tie = Math.abs((((t + 400 + EVAC_TIE_STEP_M / 2) % EVAC_TIE_STEP_M) + EVAC_TIE_STEP_M) % EVAC_TIE_STEP_M - EVAC_TIE_STEP_M / 2);
  if (ax < EVAC_TIE_W_M / 2 + 0.5) {
    mix(PIECE_SHADOW_RGB, 0.42 * clamp01((EVAC_TIE_H_M / 2 + 1.1 - tie) * s + 0.5)); // 枕木の影
    mix(EVAC_TIE_RGB, clamp01((EVAC_TIE_H_M / 2 - tie) * s + 0.5) * clamp01((EVAC_TIE_W_M / 2 - ax) * s + 0.5), 0.86 + 0.3 * f);
  }
  mix(PIECE_SHADOW_RGB, 0.5 * clamp01((0.45 - Math.abs(dx - 0.5)) * s + 0.4));
  for (const x of [-EVAC_RAIL_GAUGE_M, EVAC_RAIL_GAUGE_M]) {
    const q = dx - x, h = EVAC_RAIL_WIDTH_M / 2;
    mix(PIECE_SHADOW_RGB, 0.6 * clamp01((h + 1.2 - Math.abs(q - 0.9)) * s + 0.5));
    mix(EVAC_RAIL_RGB, clamp01((h - Math.abs(q)) * s + 0.5));
    mix([214, 210, 200], 0.78 * (1 - 0.5 * wet) * clamp01((0.62 - Math.abs(q + 0.35)) * s + 0.5)); // 磨かれた頭
  }
  return a;
}

/** 海の中の斜路 1 枚: 左上は (−斜路の幅の半分 − 6, 海の側の端)、下の端が岸の線。深いほど水の色に沈む */
export function* paintSlip(seaM: number): Generator<void, LandPixels> {
  const W = EVAC_RAMP_W_M / 2 + 6, sh = new RockSheet(-W, -seaM, W * 2, seaM, EVAC_CAVE_PX_PER_M, EVAC_ART_SEED + 40);
  const rip = new Noise2(EVAC_ART_SEED + 41, 4096, 9, 3.2);
  yield* sh.each(-W, -seaM, W, 0, (x, y, o) => {
    const deep = clamp01(-y / seaM), wave = 2 * rip.at(x, y) - 1, side = smooth(W, W - 6, Math.abs(x));
    sh.over(o, SHOAL_RGB, 0.34 * side * smooth(-seaM, -seaM + 14, y) * (1 - 0.6 * deep));
    const a = slipAt(x + 0.9 * wave, y, sh.s, 1, sh.fine.at(x, y), sh.soft.at(x, y)) * smooth(-seaM - 1, -seaM + 3, y);
    if (a <= 0) return;
    const k = 0.24 + 0.2 * deep; // 水の色へ
    P[0] = lerp(P[0]!, 58, k); P[1] = lerp(P[1]!, 92, k); P[2] = lerp(P[2]!, 118, k);
    sh.over(o, P as unknown as readonly [number, number, number], a * lerp(1, EVAC_RAMP_SEA_ALPHA + 0.3, smooth(0, 0.9, deep)));
    sh.over(o, FOAM_RGB, 0.5 * smooth(0.3, 0.7, wave) * smooth(-9, -2, y));
  });
  return sh.out;
}

/** 壕の口 1 枚（原点は口の中心） */
export function* paintCave(): Generator<void, LandPixels> {
  const rng = new SeededRng(EVAC_ART_SEED + 1), HW = CAVE_ART_HALF_W_M;
  const sh = new RockSheet(-HW, -CAVE_ART_UP_M, HW * 2, CAVE_ART_UP_M + CAVE_ART_DOWN_M, EVAC_CAVE_PX_PER_M, EVAC_ART_SEED + 20);
  const wob = new Noise2(EVAC_ART_SEED + 21, 4096, 17), big = new RockCells(EVAC_ART_SEED + 22, CAVE_RIM_CHUNK_M, 1.3), small = new RockCells(EVAC_ART_SEED + 23, 6.4), chip = new RockCells(EVAC_ART_SEED + 24, 4.6);
  const [ox, oy] = [CAVE_RIM_RX_M + CAVE_RIM_CHUNK_M, CAVE_RIM_RY_M + CAVE_RIM_CHUNK_M * 0.94], cy = EVAC_CAVE_MOUTH_H_M / 4;
  const [mx, my] = [EVAC_CAVE_MOUTH_W_M / 2, EVAC_CAVE_MOUTH_H_M / 2], cut = EVAC_RAMP_W_M / 2 + 1.5, shore = -EVAC_CAVE_DEPTH_M;
  /** 口からの遠さ（1 が縁）と斜路の切り通しの中か */
  const mouth = (x: number, y: number): number => Math.hypot(x / mx, (y - cy) / my);
  for (const [dx, dy, r] of CAVE_SIDE_ROCKS) yield* boulder(sh, chip, rng, dx, dy, r);
  yield* sh.each(-ox - 4, -oy - 4, ox + 4, oy + 4, (x, y, o) => {
    const w = 11 * (wob.at(x, y) - 0.5) + 3 * (sh.fine.at(x, y) - 0.5), R = Math.hypot(x / ox, y / oy), e = (1 - R) * 58 + w;
    const q = mouth(x, y), inside = (q - 1) * mx; // 口の縁から外へ m
    if (e < -1 || inside < -0.6 || (y < cy && Math.abs(x) < cut)) return;
    const a = big.at(x + w, y), id = a.id, gap = a.gap, b = small.at(x, y), f = sh.fine.at(x, y), slab = sh.soft.at(x + 500, y), deep = smooth(0.35, 0.65, sh.soft.at(x, y + 900));
    const t = e + 5 * (id - 0.5) + 9 * (slab - 0.5); // 外から口の縁へ切り立った段で高くなる
    const z = 3 + 5 * smooth(4, 6, t) + 6 * smooth(13, 15, t) + 4 * smooth(22, 24, t) + 1.8 * (id - 0.5) + 1.5 * (b.id - 0.5) - (0.5 + 2.6 * deep) * (1 - smooth(0.1, 1.3, gap)) - 0.8 * (1 - deep) * (1 - smooth(0, 0.7, b.gap)) + 1.6 * (f - 0.5);
    limestone(sh, x, y, 0.4 * id + 0.25 * b.id + 0.35 * f, Math.min(1, 0.3 + e / 14), ROCK_LIMESTONE, P);
    const lip = 1 - 0.45 * (1 - smooth(0, 3.5, inside)); // 掘った縁は少し暗い
    sh.put(o, Math.max(1.4, z), Math.min(1, Math.max(0, Math.min(e, inside + 0.5) * sh.s + 0.5)), P[0]! * lip, P[1]! * lip, P[2]! * lip);
  });
  yield* sh.light();
  const far = yield* sh.distance(20);
  yield* sh.under(-HW, -CAVE_ART_UP_M, HW, CAVE_ART_DOWN_M, (x, y, o) => {
    const d = far(x, y), sea = smooth(shore + 1, shore - 4, y);
    if (d < 20) {
      sh.over(o, SHOAL_RGB, 0.4 * sea * (1 - smooth(1, 12, d)));
      sh.over(o, PIECE_SHADOW_RGB, 0.55 * sh.shadow(o, 0.4) * (1 - 0.6 * sea));
      const w = sh.fine.at(x * 0.5, y * 0.8);
      sh.over(o, FOAM_RGB, 0.6 * sea * smooth(0.3, 1.2, d) * (1 - smooth(1.5 + 2 * w, 3 + 3 * w, d)) * smooth(0.35, 0.6, w));
    }
    // 斜路（岸の線から口の中へ）と、口の暗がり
    const q = mouth(x, y), dark = q < 1 ? smooth(1.0, 0.9, q) : 0;
    if (y >= shore && y < cy + my && Math.abs(x) < cut + 1) {
      const a = slipAt(x, y - shore, sh.s, 0, sh.fine.at(x, y), sh.soft.at(x, y));
      const wall = 1 - 0.5 * sh.shadow(o, 0.2) * smooth(shore, shore + 10, y);
      for (let e = 0; e < 3; e++) P[e] = P[e]! * wall;
      if (y < cy) sh.over(o, P as unknown as readonly [number, number, number], a);
    }
    if (dark > 0) sh.over(o, EVAC_CAVE_RGB, dark * lerp(1, 0.55, smooth(-0.1, -0.86, (y - cy) / my) * smooth(1, 0.8, Math.abs(x) / cut)));
  });
  // 岩山の外の縁の低い木
  const bush = yield* shrubs(sh, rng);
  for (let i = 0; i < 110; i++) {
    const a = rng.nextRange(0, 6.283), q = rng.nextRange(0.84, 1.08), x = Math.cos(a) * ox * q, y = Math.sin(a) * oy * q, k = Math.floor(rng.next() * 8);
    if (y > shore + 14 && Math.abs(x) > cut + 6 && mouth(x, y) > 1.3 && sh.soft.at(x + 500, y) > 0.42) plant(sh, bush[k]!, x, y);
  }
  yield;
  const kit = yield* crowns(sh, rng);
  for (const [dx, dy, r] of CAVE_TREES.slice().sort((a, b) => b[1] - a[1])) yield* grove(sh, rng, kit, dx, dy, r);
  return sh.out;
}
