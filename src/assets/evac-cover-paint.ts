// 崖の陰「屋我地の陰」の絵（v0.13.17。jp_03。Phaser に依らない）: 張り出した石灰岩の崖と入り江の腕・その下の暗い海・口の外の岩・崖の上の木立ち・岸の岩の並び。
// 形と場所と大きさは前の絵（v0.6.11 IP2 の U11）と同じ値（config/evac-art-config）＝隠れられる所の見え方を変えない。描き方だけ、陸の絵と同じ光の立体に。座標は陰の点の x からの dx と、岸の線からの y（海が正）。
import {
  COVER_ARM_INNER_DX_M, COVER_ARM_M, COVER_ART_HALF_W_M, COVER_ART_LAND_M, COVER_ART_SEA_M, COVER_BOULDERS, COVER_CLIFF_HALF_W_M, COVER_CLIFF_TOP_M, COVER_LIP_M, COVER_SHADE, COVER_SHADE_RGB, COVER_TREES, EVAC_ART_PX_PER_M,
  EVAC_ART_SEED, FOAM_RGB, ROCK_LIMESTONE, SHOAL_RGB, SHORE_ROCK_MAX_M, SHORE_ROCK_MIN_M, SHORE_ROCK_STEP_M,
} from '../config/evac-art-config';
import { SeededRng } from '../core/rng';
import { boulder, crowns, grove, plant, shrubs } from './evac-grove';
import { limestone, RockCells, RockSheet } from './evac-rock';
import { Noise2, smooth } from './land-noise';
import type { LandPixels } from './land-sprite';

/** 崖の海の側の縁の深さ（岸の線から海へ m）: 真ん中は張り出し、左右は入り江の腕（先の丸い岬） */
export function lipDepth(dx: number): number {
  const ax = Math.abs(dx), A = COVER_ARM_INNER_DX_M, out = COVER_CLIFF_HALF_W_M;
  const rise = smooth(A - 46, A + 14, ax) ** 0.8, fall = Math.sqrt(Math.max(0, 1 - Math.max(0, (ax - A - 22) / (out - A - 22)) ** 1.7));
  return Math.max(6, COVER_LIP_M + (COVER_ARM_M + 3 - COVER_LIP_M) * rise) * fall;
}
/** 崖の上の縁（陸の中。y は負） */
const topOf = (dx: number): number => -(COVER_CLIFF_TOP_M * Math.min(1, (1 - Math.abs(dx) / COVER_CLIFF_HALF_W_M) * 3) + 10);
/** 段の高さ m: 縁からの遠さ t m ごとに切り立って上がる（棚は平ら） */
const LEDGES: readonly (readonly [number, number])[] = [[10, 5], [23, 6], [39, 6], [58, 6]];
function ledges(t: number): number {
  let z = 0;
  for (const [at, up] of LEDGES) z += up * smooth(at - 0.9, at + 0.9, t);
  return z;
}

/** 陰の絵 1 枚。sy は陰の点の、岸の線から海へ m */
export function* paintCover(sy: number): Generator<void, LandPixels> {
  const rng = new SeededRng(EVAC_ART_SEED), HW = COVER_ART_HALF_W_M, CW = COVER_CLIFF_HALF_W_M;
  const sh = new RockSheet(-HW, -COVER_ART_LAND_M, HW * 2, COVER_ART_LAND_M + sy + COVER_ART_SEA_M, EVAC_ART_PX_PER_M, EVAC_ART_SEED);
  const jag = new Noise2(EVAC_ART_SEED + 5, 4096, 21), jag2 = new Noise2(EVAC_ART_SEED + 6, 4096, 7), web = new Noise2(EVAC_ART_SEED + 7, 4096, 5);
  const big = new RockCells(EVAC_ART_SEED + 8, 17, 1.5), small = new RockCells(EVAC_ART_SEED + 9, 7.5), chip = new RockCells(EVAC_ART_SEED + 10, 5);
  const c = new Float32Array(3);
  yield;
  // 崖: 縁から奥へ切り立った段で上がる。縦の割れ目と、棚の上の崩れた岩
  yield* sh.each(-CW, -COVER_CLIFF_TOP_M - 24, CW, COVER_ARM_M + 12, (x, y, o) => {
    const jx = jag.at(x, y) - 0.5, wob = 10 * jx + 6 * (jag2.at(x, y) - 0.5);
    const e = Math.min(lipDepth(x) + wob - y, (CW - Math.abs(x)) * 0.8 + wob), u = y - topOf(x) + 1.6 * wob;
    if (e < -1 || u < -1) return;
    const a = big.at(x + 1.4 * wob, y), id = a.id, gap = a.gap, b = small.at(x + wob, y), f = sh.fine.at(x, y), slab = sh.soft.at(x + 700, y);
    const t = e + 5 * (id - 0.5) + 17 * (slab - 0.5), deep = smooth(0.35, 0.65, sh.soft.at(x, y + 900));
    const z = 5 + ledges(t) + 1.8 * (id - 0.5) + 1.5 * (b.id - 0.5) - (0.5 + 2.6 * deep) * (1 - smooth(0.1, 1.3, gap)) - 0.8 * (1 - deep) * (1 - smooth(0, 0.7, b.gap)) + 1.6 * (f - 0.5);
    limestone(sh, x, y, 0.4 * id + 0.25 * b.id + 0.35 * f, Math.min(1, e / 9), ROCK_LIMESTONE, c);
    sh.put(o, Math.max(2, z), Math.min(1, Math.max(0, e * sh.s + 0.5)) * smooth(-1, 5, u), c[0]!, c[1]!, c[2]!);
  });
  // 岸の岩の並び（崖の外の左右へ小さく）→ 口の外の岩
  for (const side of [-1, 1]) {
    for (let ax = CW - 10; ax < HW - SHORE_ROCK_MAX_M; ax += SHORE_ROCK_STEP_M * rng.nextRange(0.7, 1.2)) {
      const r = SHORE_ROCK_MAX_M + ((SHORE_ROCK_MIN_M - SHORE_ROCK_MAX_M) * (ax - CW)) / (HW - CW);
      yield* boulder(sh, chip, rng, side * ax, rng.nextRange(-r * 0.6, r * 0.5), r * rng.nextRange(0.75, 1.1));
    }
  }
  for (const [dx, dy, r] of COVER_BOULDERS) yield* boulder(sh, chip, rng, dx, sy + dy, r, r > 12 ? 0.9 : 0);
  yield* sh.light();
  // 海: 陰（真ん中ほど暗い）・張り出しの下のうろ・落ちる影・浅い水と泡（入り江の中は静か）
  const far = yield* sh.distance(40);
  const sea2 = COVER_SHADE[0]!, deep = COVER_ARM_M + 88; // 岩のまわりの帯と、その沖の陰だけを塗る
  const paint = (x: number, y: number, o: number): void => {
    const d = far(x, y), sea = smooth(-5, 1, y);
    let k = 0;
    if ((x / sea2[0]) ** 2 + (y / sea2[1]) ** 2 < 1.07) for (const [a, q, al] of COVER_SHADE) k = 1 - (1 - k) * (1 - al * smooth(1.03, 0.93, Math.sqrt((x / a) ** 2 + (y / q) ** 2)));
    if (d < 40) {
      const bay = smooth(COVER_ARM_INNER_DX_M + 14, COVER_ARM_INNER_DX_M - 30, Math.abs(x)) * smooth(COVER_ARM_M + 30, COVER_ARM_M - 10, y);
      const w = web.at(x, y * 1.6);
      sh.over(o, SHOAL_RGB, sea * 0.3 * (1 - smooth(1, 13, d)) * (1 - 0.75 * bay));
      if (y > -4) k = 1 - (1 - k) * (1 - 0.62 * bay * (1 - smooth(4, 34, d)));
      sh.over(o, COVER_SHADE_RGB, y > -8 ? k : 0);
      sh.over(o, COVER_SHADE_RGB, 0.55 * sh.shadow(o, 0) * smooth(40, 30, d));
      const v = sh.soft.at(x * 1.3 + 90, y * 1.3), lap = smooth(0.2, 1, d) * (1 - smooth(0.8 + 3.6 * v * w, 1.8 + 6 * v * w, d)) * smooth(0.34, 0.62, 0.55 * w + 0.45 * v); // 切れ切れの寄せ波
      sh.over(o, FOAM_RGB, sea * lap * (0.7 - 0.4 * bay));
    } else if (y > -8) sh.over(o, COVER_SHADE_RGB, k);
  };
  yield* sh.under(-HW, -COVER_CLIFF_TOP_M - 40, HW, deep, paint);
  yield* sh.under(-sea2[0] * 1.04, deep, sea2[0] * 1.04, sea2[1] * 1.04, paint);
  // 棚の上の低い木: 奥ほど茂り、縁の岩は見せる
  const bush = yield* shrubs(sh, rng);
  for (let i = 0; i < 1500; i++) {
    const x = rng.nextRange(-CW, CW), y = topOf(x) - 4 + (rng.next() ** 1.5) * (lipDepth(x) - topOf(x)), e = Math.min(lipDepth(x) - y, (CW - Math.abs(x)) * 0.8);
    const k = rng.next(), q = Math.floor(rng.next() * 8);
    if (e > 13 && k < smooth(0.36, 0.68, sh.soft.at(x + 700, y) + 0.0075 * (e - 46)) * (y < topOf(x) + 26 ? 1.4 : 0.8)) plant(sh, bush[q]!, x, y);
    if (i % 60 === 59) yield;
  }
  const kit = yield* crowns(sh, rng);
  for (const [dx, dy, r] of COVER_TREES.slice().sort((a, b) => a[1] - b[1]).reverse()) yield* grove(sh, rng, kit, dx, -dy, r);
  return sh.out;
}
