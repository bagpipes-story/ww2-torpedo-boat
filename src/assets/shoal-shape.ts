// 礁と浅瀬の絵の Phaser に依らない画素の式（v0.13.2。config/shoal-art-config）。底の絵（bed）と寄せ波（foam）を同じ縁の形から一度に作る（assets/shoal-art が任務の開始に 1 回だけ canvas に書く）。
// 縁の深さ e: 開いた辺（沖の側）からの距離 ＋ 外への余白 ＋ 揺れ（SHOAL_EDGE_OUT_M ＞ SHOAL_EDGE_WOBBLE_M ＝ 座礁の長方形の中と縁の上は必ず e > 0 ＝必ず描く）。
// 乱れは格子の値の補間（NoiseField。x の周期 ＝ 絵の幅＝並べても継ぎ目が無い）。乱数は絵だけの SeededRng（呼ぶ側が種を渡す）。
import {
  SHOAL_ALPHA_MAX, SHOAL_BAND_PERIOD_M, SHOAL_COLORS, SHOAL_CREST_M, SHOAL_EDGE_FADE_M, SHOAL_EDGE_OUT_M, SHOAL_EDGE_WOBBLE_M, SHOAL_GROOVE_ALPHA, SHOAL_HEADS_PER_HA,
  SHOAL_KIND_BY_LABEL, SHOAL_KIND_DEFAULT, SHOAL_PAD_M, SHOAL_REEF_LOOKS, SHOAL_RIPPLE_M, SHOAL_RUNNEL_M, SHOAL_RUNNEL_WIDTH, SHOAL_SPUR_LEN_M, SHOAL_SPUR_STEP_M, SHOAL_WARP_M, type Rgb, type ShoalKind,
} from '../config/shoal-art-config';
import { SeededRng } from '../core/rng';
import type { ShallowRect } from '../core/shallows';
import { headMap, type HeadMap } from './shoal-coral';
import { NoiseField, RowField, TAU, TILE, clamp01, clamp1, grainTile, sinTurn, smooth, wrapTile } from './shoal-noise';

/** 絵 1 枚の設計（m）: 種類・座礁の長方形の大きさ・各辺の余白（閉じた辺＝岸や海域の縁は 0 で、縁の形を付けない）・x に並べるか */
export interface ShoalPlan {
  readonly kind: ShoalKind;
  readonly w: number;
  readonly h: number;
  readonly padL: number;
  readonly padR: number;
  readonly padT: number;
  readonly padB: number;
}
export interface ShoalPixels {
  readonly w: number;
  readonly h: number;
  readonly bed: Uint8ClampedArray;
  readonly foam: Uint8ClampedArray;
}

/** 浅瀬 1 つの設計: 海域の左右の縁と岸の側の辺は閉じる（縁の形と余白を付けない）。海域の幅いっぱいなら周期の絵を並べる */
export function shoalPlanOf(r: ShallowRect, bounds: { readonly width: number; readonly height: number }, hasCoast: boolean): { plan: ShoalPlan; copies: number } {
  const band = r.x <= 0 && r.x + r.w >= bounds.width;
  const copies = band ? Math.max(1, Math.ceil(r.w / SHOAL_BAND_PERIOD_M)) : 1;
  const plan: ShoalPlan = {
    kind: SHOAL_KIND_BY_LABEL[r.label] ?? SHOAL_KIND_DEFAULT,
    w: r.w / copies,
    h: r.h,
    padL: band || r.x <= 0 ? 0 : SHOAL_PAD_M,
    padR: band || r.x + r.w >= bounds.width ? 0 : SHOAL_PAD_M,
    padT: r.y <= 0 ? 0 : SHOAL_PAD_M,
    padB: hasCoast && r.y + r.h >= bounds.height ? 0 : SHOAL_PAD_M,
  };
  return { plan, copies };
}

/** 底の絵と寄せ波の画素（RGBA・掛けていない α）を一度に作る */
export function shoalPixels(p: ShoalPlan, k: number, seed: number): ShoalPixels {
  const job = shoalJob(p, k, seed);
  while (!job.step(1 << 20)) { /* 終わりまで */ }
  return job.pixels;
}

/** 少しずつ作る仕事: step(rows) を呼ぶたびに 支度（1 回目）→ サンゴの塊（2 回目）→ rows 行ずつ。終われば true。分け方に依らず同じ画素 */
export interface ShoalJob {
  readonly pixels: ShoalPixels;
  step(rows: number): boolean;
}

export function shoalJob(p: ShoalPlan, k: number, seed: number): ShoalJob {
  const W = Math.round((p.padL + p.w + p.padR) * k);
  const H = Math.round((p.padT + p.h + p.padB) * k);
  const pixels: ShoalPixels = { w: W, h: H, bed: new Uint8ClampedArray(W * H * 4), foam: new Uint8ClampedArray(W * H * 4) };
  let kit: { readonly bigB: NoiseField; readonly rng: SeededRng; readonly paint: (from: number, to: number, heads: HeadMap | null) => void } | null = null;
  let heads: HeadMap | null | undefined;
  let next = 0;
  return {
    pixels,
    step(rows: number): boolean {
      if (!kit) { kit = shoalKit(p, k, seed, pixels); return false; }
      if (heads === undefined) { heads = SHOAL_HEADS_PER_HA[p.kind] > 0 ? headMap(p, W, H, k, kit.rng, kit.bigB) : null; return false; }
      const to = Math.min(H, next + rows);
      kit.paint(next, to, heads);
      next = to;
      return next >= H;
    },
  };
}

/** 乱れの支度と、行 from〜to を塗る式 */
function shoalKit(p: ShoalPlan, k: number, seed: number, out: ShoalPixels): { bigB: NoiseField; rng: SeededRng; paint: (from: number, to: number, heads: HeadMap | null) => void } {
  const MW = p.padL + p.w + p.padR;
  const MH = p.padT + p.h + p.padB;
  const { w: W, h: H, bed, foam } = out;
  const inset = 1 / k;
  const rng = new SeededRng(seed);
  const f = (lambda: number): NoiseField => new NoiseField(rng, MW, MH, lambda);
  const g = (fn: (x: number, y: number) => number): RowField => new RowField(W, H, inset, fn);
  const wobL = f(260);
  const wobA = f(105);
  const wobB = f(32);
  const warpX = f(120);
  const warpY = f(120);
  const bigA = f(190);
  const bigB = f(70);
  const midA = f(34);
  const lenF = f(48);
  const grain = grainTile(rng, 8);
  const grain2 = grainTile(rng, 4.6);
  const blotch = grainTile(rng, 15);
  // 格子の跡が見えないよう、読む点をゆがめる（ゆがみも x の周期で続く）
  const wx = (x: number, y: number): number => x + (warpX.at(x, y) - 0.5) * SHOAL_WARP_M + (wobB.at(x, y) - 0.5) * 44;
  const wy = (x: number, y: number): number => Math.max(0, y + (warpY.at(x, y) - 0.5) * SHOAL_WARP_M + (wobA.at(x, y) - 0.5) * 60);
  const gA = g((x, y) => wobA.at(x, y));
  const gB = g((x, y) => wobB.at(x, y));
  const gWob = g((x, y) => clamp1(((wobL.at(x, y) * 0.4 + wobA.at(x, y) * 0.38 + wobB.at(x, y) * 0.22) * 2 - 1) * 1.5) * SHOAL_EDGE_WOBBLE_M);
  const gBigB = g((x, y) => bigB.at(wx(x, y), wy(x, y)));
  const gBig = g((x, y) => bigA.at(wx(x, y), wy(x, y)) * 0.55 + bigB.at(wx(x, y), wy(x, y)) * 0.45);
  const gMid = g((x, y) => midA.at(wx(x, y), wy(x, y)));
  const gLen = g((x, y) => lenF.at(x, y));
  const gLen2 = g((x, y) => lenF.at(x + MW * 0.41, y));
  const flat = p.kind === 'flat';
  const gPool = flat ? g((x, y) => smooth(0.45, 0.6, bigA.at(wx(x, y), wy(x, y))) * midA.at(wx(x, y), wy(x, y) * 1.5 + (wobB.at(x, y) - 0.5) * 60)) : null;
  const rows = [gA, gB, gWob, gBigB, gBig, gMid, gLen, gLen2, ...(gPool ? [gPool] : [])];
  const C = SHOAL_COLORS;
  const R = SHOAL_REEF_LOOKS[p.kind];
  const openL = p.padL > 0;
  const openR = p.padR > 0;
  const openT = p.padT > 0;
  const openB = p.padB > 0;
  const x1 = p.padL + p.w;
  const y1 = p.padT + p.h;
  // x に並べる絵は、砂の紋と水の筋の山の数が幅でちょうど割り切れるように（継ぎ目なし）
  const ripKx = Math.round((0.5 * MW) / SHOAL_RIPPLE_M) / MW;
  const laneKx = Math.max(1, Math.round(MW / SHOAL_RUNNEL_M)) / MW;
  const wrap = !openL && !openR;
  const topAt = (h: HeadMap, x: number, y: number): number => (y < 0 || y >= H ? 0 : wrap ? h.top[y * W + ((x + W) % W)]! : x < 0 || x >= W ? 0 : h.top[y * W + x]!);
  const reefy = p.kind === 'reef' || p.kind === 'shore';
  const shoal = p.kind === 'shoal';
  let r = 0;
  let gr = 0;
  let b = 0;
  const mix = (c: Rgb, t: number): void => {
    r += (c[0] - r) * t;
    gr += (c[1] - gr) * t;
    b += (c[2] - b) * t;
  };
  const paint = (from: number, to: number, heads: HeadMap | null): void => {
    for (let j = from; j < to; j++) {
      const y = (j + 0.5) * inset;
      for (const q of rows) q.load(j);
      const ty = (j % TILE) * TILE;
      for (let i = 0; i < W; i++) {
        const x = (i + 0.5) * inset;
        // 開いた辺からの深さ s（中は正・外は長方形への距離の負）と、縁に沿う座標 u
        const ox = x < p.padL ? p.padL - x : x > x1 ? x - x1 : 0;
        const oy = y < p.padT ? p.padT - y : y > y1 ? y - y1 : 0;
        let s: number;
        let u: number;
        if (ox > 0 || oy > 0) {
          s = -Math.sqrt(ox * ox + oy * oy);
          u = ox > oy ? y : x;
        } else {
          s = 1e6;
          u = x;
          if (openT && y - p.padT < s) s = y - p.padT;
          if (openB && y1 - y < s) s = y1 - y;
          if (openL && x - p.padL < s) { s = x - p.padL; u = y; }
          if (openR && x1 - x < s) { s = x1 - x; u = y; }
        }
        const e = s + SHOAL_EDGE_OUT_M + gWob.row[i]!;
        if (e <= 0) continue;
        const nA = gA.row[i]!;
        const nB = gB.row[i]!;
        const bB = gBigB.row[i]!;
        const big = gBig.row[i]!;
        const mB = blotch[ty + (i % TILE)]!;
        const mid = gMid.row[i]! * 0.6 + mB * 0.4;
        // 細かい粒は 2 つの細かさをゆがめて重ねる（1 つだけだと四角い升に見える）
        const f1 = grain[wrapTile(j + (nB - 0.5) * 26) * TILE + wrapTile(i + (mB - 0.5) * 22)]!;
        const fn = f1 * 0.55 + grain2[wrapTile(j + (mB - 0.5) * 17) * TILE + wrapTile(i + (f1 - 0.5) * 13)]! * 0.45;
        const head = heads ? heads.top[j * W + i]! : 0;
        const o = (j * W + i) * 4;
        let a = smooth(0, SHOAL_EDGE_FADE_M, e) * SHOAL_ALPHA_MAX;
        let fo = 0;
        if (flat) {
          // 干潟: 濡れた砂 → 岸へ乾いた砂。砂の紋（岸に平行な細い筋）と、沖へ流れる水の筋
          const shoreT = clamp01(s / p.h);
          r = C.mudWet[0]; gr = C.mudWet[1]; b = C.mudWet[2];
          if (e < 70) mix(C.water, 0.55 * (1 - smooth(0, 70, e)));
          mix(C.mudDry, clamp01(shoreT * 0.75 + (big - 0.5) * 1.1));
          const amp = 0.05 * smooth(0.4, 0.7, mid);
          const rip = amp > 0 ? sinTurn((y + (nA - 0.5) * 40 + (mid - 0.5) * 16) / SHOAL_RIPPLE_M) : 0;
          const sh = 1 + rip * amp + (fn - 0.5) * 0.1 + (mB - 0.5) * 0.14;
          r *= sh; gr *= sh; b *= sh;
          const lane = Math.abs(sinTurn((x + (bB - 0.5) * 150 + (nB - 0.5) * 30) * laneKx * 0.5));
          mix(C.runnel, 0.8 * (1 - smooth(SHOAL_RUNNEL_WIDTH * 0.35, SHOAL_RUNNEL_WIDTH * (2.4 - shoreT * 1.4), lane)) * (1 - shoreT * 0.55));
          // 潮だまり: 空を映す浅い水
          mix(C.runnel, 0.62 * smooth(0.6, 0.68, gPool!.row[i]! + (fn - 0.5) * 0.12 + (mB - 0.5) * 0.12));
          // 寄せ波は沖の縁と、その内側に薄く 2 本
          if (e < 130) {
            fo = 0.95 * smooth(1, 5, e) * (1 - smooth(8, 16 + mid * 10, e));
            const w2 = Math.abs(e - 44 - (bB - 0.5) * 34);
            const w3 = Math.abs(e - 86 - (big - 0.5) * 60);
            fo = Math.max(fo, 0.5 * (1 - smooth(1.5, 6, w2)) * smooth(0.42, 0.62, mid), 0.32 * (1 - smooth(1, 5, w3)) * smooth(0.5, 0.68, mid));
          }
        } else {
          const shoreT = p.kind === 'shore' ? clamp01(s / p.h) : 0;
          const depth = smooth(0, 46, e);
          r = C.deep[0]; gr = C.deep[1]; b = C.deep[2];
          mix(C.water, 0.35 + 0.65 * depth);
          // 砂地と礁の平らな面（乱れの濃い所が礁）
          const rock = shoal ? 0.25 * smooth(0.6, 0.75, big) : smooth(0.36 + shoreT * 0.3, 0.56 + shoreT * 0.3, big);
          const sand = (shoal ? 0.86 : 0.62 + shoreT * 0.25) * depth;
          mix(C.sandDark, sand);
          mix(C.sandLight, sand * smooth(0.42, 0.72, shoal ? big * 0.7 + mid * 0.3 : mid));
          if (R.bank > 0) mix(C.sandBank, R.bank * depth * (1 - rock) * smooth(0.52, 0.7, bB * 0.6 + nA * 0.4 + (mB - 0.5) * 0.16)); // 大きな淡い砂だまり（のっぺりした一色にしない）
          if (rock > 0) {
            mix(R.flatDark, rock * depth * 0.85);
            mix(R.flatLight, rock * depth * 0.75 * smooth(0.45, 0.7, mid));
          }
          // 砂の紋と粒
          const amp = rock < 0.9 && mid > 0.42 ? (shoal ? 0.034 : 0.03) * (1 - rock) * depth * smooth(0.42, 0.66, mid) : 0;
          const rip = amp > 0 ? sinTurn((y * 0.85 + (nB - 0.5) * 30 + (bB - 0.5) * 60) / SHOAL_RIPPLE_M + x * ripKx) : 0;
          const sh = 1 + rip * amp + (fn - 0.5) * 0.22 + (mB - 0.5) * 0.16;
          r *= sh; gr *= sh; b *= sh;
          const near = reefy && e < SHOAL_SPUR_LEN_M[1] + SHOAL_CREST_M[1];
          if (near) {
            // 縁に直角の溝: 礁の指と深い水の筋が交互。長さは不揃いで、溝は沖で広く、奥へ細る（楔形）
            const ln = gLen.row[i]!;
            const L = SHOAL_SPUR_LEN_M[0] + (SHOAL_SPUR_LEN_M[1] - SHOAL_SPUR_LEN_M[0]) * ln;
            const reach = (1 - smooth(L * 0.6, L, e)) * smooth(0.26, 0.5, gLen2.row[i]!);
            if (reach > 0) {
              const v = sinTurn((u + (nB - 0.5) * 34 + (bB - 0.5) * 70 + (mB - 0.5) * 12) / SHOAL_SPUR_STEP_M);
              const thin = clamp01(e / L);
              const groove = smooth(-0.35 + thin * 1.15, 0.25 + thin * 0.75, v) * reach;
              mix(C.deep, groove * SHOAL_GROOVE_ALPHA);
              mix(R.flatDark, (1 - smooth(-0.8, -0.1, v)) * reach * 0.5 * smooth(4, 20, e));
              a *= 1 - 0.3 * groove * (1 - smooth(10, 50, e));
            }
            // 礁の外の稜: 浅く白い帯
            const crest = 1 - smooth(0, SHOAL_CREST_M[1] / 2, Math.abs(e - SHOAL_CREST_M[0] - (ln - 0.5) * 44));
            if (crest > 0) {
              mix(C.sandLight, crest * 0.34 * smooth(0.35, 0.6, mid));
              fo = 0.42 * crest * smooth(0.56, 0.72, mid) * smooth(0.4, 0.75, fn);
            }
          }
          if (heads) {
            // 塊の周りの白い砂の輪 → サンゴの塊（北西からの光で面を分け、南東に影）
            const ha = heads.halo[j * W + i]!;
            if (ha > 0) mix(C.sandLight, ha * R.halo * depth);
            const shade = topAt(heads, i - 3, j - 3);
            if (shade > 0) mix(R.headDark, shade * 0.5 * R.head);
            if (head > 0) {
              const n = topAt(heads, i + 2, j + 2) - topAt(heads, i - 2, j - 2);
              const body = smooth(0, 0.35, head) * R.head;
              mix(R.headDark, body * 0.85);
              mix(R.headMid, body * (0.45 + fn * 0.45) * smooth(0.15, 0.6, head));
              mix(R.flatLight, body * 0.4 * smooth(0.55, 0.7, bB));
              mix(R.headLight, clamp01(n * 1.3 + 0.12) * 0.8 * body);
              a = Math.max(a, smooth(0, 0.35, head) * SHOAL_ALPHA_MAX * smooth(0, 12, e));
            }
          }
          // 寄せ波: 縁に沿う切れ切れの白と、その内側の泡の筋
          if (e < 50) {
            const line = smooth(1, 4, e) * (1 - smooth(5, 10 + mid * 16, e + (fn - 0.5) * 9));
            const veil = smooth(7, 14, e) * (1 - smooth(18, 50, e));
            const soft = shoal ? 0.72 : 1;
            fo = Math.max(fo, soft * line * (0.35 + 0.65 * smooth(0.34, 0.56, mid)), soft * 0.55 * veil * smooth(0.5, 0.66, mB * 0.45 + fn * 0.55));
          }
        }
        bed[o] = r;
        bed[o + 1] = gr;
        bed[o + 2] = b;
        bed[o + 3] = a * 255;
        if (fo > 0.01) {
          foam[o] = 226;
          foam[o + 1] = 238;
          foam[o + 2] = 244;
          foam[o + 3] = clamp01(fo * (0.78 + fn * 0.4)) * 255;
        }
      }
    }
  };
  return { bigB, rng, paint };
}
