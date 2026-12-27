// 艦の傷みの 3 段階の絵の、Phaser に依らない画素の式（v0.13.1 IP6。assets/ship-damage-art が初めて使う時に 1 回 ImageData に書く。tests/ship-damage が確かめる）。
// 焼け跡（段ごとに 1 枚。艦首が上・横は船幅・縦は船体の長さ）: 甲板の煤の塊（値ノイズで縁を崩す）・破れた穴と赤く燃え残る縁・大破は甲板全体の煤と燃え残りの粒。
//   船体の輪郭の内だけ（どの艦の平面形よりも細い 1 つの覆い shipBurnMask＝海にはみ出さない）。
// 煙の玉（白い地。色は表示側の tint）: 値ノイズでむらのある丸い塊（同じ絵を回して使っても繰り返しに見えない）。照り返し: 中心から外へ滑らかに 0。
// 乱れは決まった hash（core/damage-smoke の smokeHash01）の値ノイズ＝乱数なし。
import { SHIP_BURN_EMBER_RGB, SHIP_BURN_HOLE_RGB, SHIP_BURN_PLANS, SHIP_BURN_SOOT_RGB, type ShipBurnPlan } from '../config/ship-damage-art-config';
import { smokeHash01 } from '../core/damage-smoke';

function smooth(e0: number, e1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/** 値ノイズ（整数の格子の決まった値を滑らかにつなぐ。0〜1） */
export function valueNoise(x: number, y: number, salt: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smooth(0, 1, x - ix);
  const fy = smooth(0, 1, y - iy);
  const at = (a: number, b: number): number => smokeHash01(Math.imul(a + 4096, 73856093) ^ Math.imul(b + 4096, 19349663) ^ Math.imul(salt + 1, 83492791));
  const top = at(ix, iy) * (1 - fx) + at(ix + 1, iy) * fx;
  const low = at(ix, iy + 1) * (1 - fx) + at(ix + 1, iy + 1) * fx;
  return top * (1 - fy) + low * fy;
}

/** 3 つの細かさを重ねた値ノイズ（0〜1） */
export function roughNoise(x: number, y: number, salt: number): number {
  return (valueNoise(x, y, salt) * 4 + valueNoise(x * 2.1, y * 2.1, salt + 7) * 2 + valueNoise(x * 4.3, y * 4.3, salt + 13)) / 7;
}

/** 焼け跡の覆い（0〜1）: v は艦首 0・艦尾 1、u は中心線 0・舷側 ±0.5（船幅の割合）。艦首と艦尾へ細る（16 の艦形のどれの甲板の縁よりも内＝tests/ship-damage が確かめる） */
export function shipBurnMask(u: number, v: number): number {
  if (v <= 0 || v >= 1) return 0;
  const bow = Math.min(1, Math.pow(v / 0.36, 0.85));
  const stern = Math.min(1, 0.2 + 0.8 * Math.pow((1 - v) / 0.32, 0.75));
  const half = 0.43 * Math.min(bow, stern);
  return (1 - smooth(half - 0.07, half, Math.abs(u))) * smooth(0, 0.05, v) * smooth(0, 0.04, 1 - v);
}

/** ノイズで崩した距離の振れの上限（塊 ±0.425・穴 ±0.45）。これより遠い塊と穴は値に出ない＝ノイズを計算しない（1 枚を作る時間の大半がノイズ） */
const SOOT_REACH = 1.05 + 0.425;
const HOLE_REACH = 1.14 + 0.45;

/** 焼け跡の 1 点（out[0..3]＝r・g・b・α 0〜1）。ratio は船体の長さ ÷ 船幅（縦の 1 を船幅の数に直す） */
export function shipBurnAt(plan: ShipBurnPlan, u: number, v: number, ratio: number, out: Float32Array): Float32Array {
  const mask = shipBurnMask(u, v);
  if (mask <= 0) return out.fill(0);
  const x = u * 7;
  const y = v * ratio * 7;
  let n = -1; // 塊と縁の揺れ（要る点だけ 1 回）
  let soot = plan.wash > 0 ? plan.wash * (0.55 + 0.9 * roughNoise(x * 0.6, y * 0.6, 21)) * smooth(0.02, 0.16, v) * smooth(0.01, 0.1, 1 - v) : 0;
  for (const [bv, bu, r, a] of plan.soot) {
    const d = Math.hypot(u - bu, (v - bv) * ratio * 0.72) / r;
    if (d > SOOT_REACH) continue;
    if (n < 0) n = roughNoise(x, y, 3);
    soot = Math.max(soot, a * (1 - smooth(0.32, 1.05, d + (n - 0.5) * 0.85)));
  }
  let hole = 0;
  let rim = 0;
  for (const [hv, hu, r] of plan.holes) {
    const d0 = Math.hypot(u - hu, (v - hv) * ratio * 0.8) / r;
    if (d0 > HOLE_REACH) continue;
    const d = d0 + (roughNoise(x * 1.7, y * 1.7, 41) - 0.5) * 0.9;
    hole = Math.max(hole, 1 - smooth(0.72, 0.9, d));
    rim = Math.max(rim, smooth(0.66, 0.86, d) * (1 - smooth(0.94, 1.14, d)) * smooth(0.36, 0.62, valueNoise(x * 0.9 + 5, y * 0.9 + 5, 67))); // 縁は所々だけ燃え残る（途切れない輪に見せない）
  }
  const speck = plan.embers > 0 && soot > 0.55 ? smooth(1 - 0.24 * plan.embers, 1 - 0.1 * plan.embers, valueNoise(x * 3.1, y * 3.1, 57)) : 0;
  const lit = rim > 0 ? rim * (0.45 + 0.75 * (n < 0 ? roughNoise(x, y, 3) : n)) : 0;
  const ember = Math.min(1, lit + speck * 0.75);
  for (let c = 0; c < 3; c++) {
    const base = SHIP_BURN_SOOT_RGB[c]! + (SHIP_BURN_HOLE_RGB[c]! - SHIP_BURN_SOOT_RGB[c]!) * hole;
    out[c] = base + (SHIP_BURN_EMBER_RGB[c]! - base) * ember;
  }
  out[3] = Math.max(soot, hole, ember) * mask;
  return out;
}

/** 焼け跡の画素（w × h の枠を段の数だけ縦に並べる） */
export function shipBurnPixels(w: number, h: number): Uint8ClampedArray {
  const px = new Uint8ClampedArray(w * h * SHIP_BURN_PLANS.length * 4);
  shipBurnRows(px, w, h, 0, h * SHIP_BURN_PLANS.length);
  return px;
}

/** 焼け跡の画素の from〜to 行（全部の枠を通した行の番号）だけを px へ＝起動の後の絵の列が少しずつ作る */
export function shipBurnRows(px: Uint8ClampedArray, w: number, h: number, from: number, to: number): void {
  const at = new Float32Array(4);
  const ratio = h / w;
  for (let row = from; row < to; row++) {
    const plan = SHIP_BURN_PLANS[Math.floor(row / h)]!;
    let i = row * w * 4;
    for (let x = 0; x < w; x++, i += 4) {
      shipBurnAt(plan, (x + 0.5) / w - 0.5, ((row % h) + 0.5) / h, ratio, at);
      px[i] = at[0]!;
      px[i + 1] = at[1]!;
      px[i + 2] = at[2]!;
      px[i + 3] = at[3]! * 255;
    }
  }
}

/** 煙の玉の画素（白。α だけ） */
export function shipSmokePixels(s: number): Uint8ClampedArray {
  const px = new Uint8ClampedArray(s * s * 4);
  let i = 0;
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++, i += 4) {
      const u = ((x + 0.5) / s) * 2 - 1;
      const v = ((y + 0.5) / s) * 2 - 1;
      const rho = Math.hypot(u, v);
      const n = roughNoise(u * 3.2 + 9, v * 3.2 + 9, 71);
      const body = 1 - smooth(0.28, 0.96, rho + (n - 0.5) * 0.62);
      px[i] = 255;
      px[i + 1] = 255;
      px[i + 2] = 255;
      px[i + 3] = 255 * body * (0.58 + 0.5 * roughNoise(u * 4.6 + 3, v * 4.6 + 3, 83)) * (1 - smooth(0.86, 1, rho));
    }
  }
  return px;
}

/** 照り返しの画素（白。中心から外へ滑らかに 0） */
export function shipGlowPixels(s: number): Uint8ClampedArray {
  const px = new Uint8ClampedArray(s * s * 4);
  let i = 0;
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++, i += 4) {
      const rho = Math.hypot(((x + 0.5) / s) * 2 - 1, ((y + 0.5) / s) * 2 - 1);
      const f = Math.max(0, 1 - rho);
      px[i] = 255;
      px[i + 1] = 255;
      px[i + 2] = 255;
      px[i + 3] = 255 * f * f * (3 - 2 * f);
    }
  }
  return px;
}
