// 縦に続く帯の絵の画素（航跡の泡 3 段・大きい艦の水の道・開く波・飛沫の幕・艦首の波・鶏の尾・雷跡・霞）。列の並びは config/water-art-config の STRIP_COL。
// 画素は「α を掛け終えた色」で書く: 光の霞は α を色より小さくする＝普通の重ねのまま足し算の光になる（重ね方を切り替えずに済む＝描画の回数が増えない）。Phaser に依らない。
import { STRIP_COL, STRIP_PAD, STRIP_TEX_H, STRIP_TEX_W } from '../config/water-art-config';
import { clamp01, sstep, tap, type WaterNoise } from './water-noise';

const H = STRIP_TEX_H;

/** 泡の色: 明るさ 0 → 1 で 水の透ける青 → 月の白（真っ白にしない） */
function foam(out: Uint8Array, i: number, bright: number, a: number): void {
  const b = clamp01(bright);
  out[i] = Math.round(255 * a * (0.4 + 0.57 * b));
  out[i + 1] = Math.round(255 * a * (0.54 + 0.44 * b));
  out[i + 2] = Math.round(255 * a * (0.7 + 0.3 * b));
  out[i + 3] = Math.round(255 * a);
}

type Shade = (o: Float32Array, u: number, v: number) => void;
/** 縦に何周も回る雑音は 1 周ごとに横へずらす（u に ±v を足す）＝同じ形が並ばない。雑音の山の稜線（細くつながって枝分かれする筋） */
const ridge = (f: number): number => 1 - Math.min(1, Math.abs(f - 0.5) * 4.4);

/** 濃い泡（生まれたて）: 進む向きに引き伸ばされた太い筋と細い筋、ところどころ暗い水。縁は指のようにちぎれる */
function churn(n: WaterNoise): Shade {
  return (o, u, v) => {
    const warp = tap(n.fbm, u * 0.25 + 0.13, v * 2) - 0.5;
    const x = Math.abs(u * 2 - 1 + warp * 0.22);
    const cu = u + warp * 0.16;
    const wide = tap(n.fbm, cu * 0.62 + 0.3, v * 1);
    const thin = tap(n.fine, cu * 0.5, v * 1);
    const s = 0.5 * wide + 0.5 * thin;
    const finger = tap(n.fbm, u * 0.55 + 0.55, v * 3) - 0.5;
    const body = sstep(0.12, 0.52, 1 - x + 0.55 * finger);
    o[0] = 0.1 + 0.85 * sstep(0.32, 0.74, s) + 0.4 * thin * wide;
    o[1] = body * clamp01(0.16 + 1.15 * sstep(0.3, 0.62, s)) * sstep(1, 0.88, Math.abs(u * 2 - 1));
  };
}

/** ほどけた泡: 筋の間に黒い水の穴が空き、縁から欠けていく。塊と塊の間は細い筋だけでつながる */
function broken(n: WaterNoise): Shade {
  return (o, u, v) => {
    const warp = tap(n.fbm, u * 0.3 + 0.62, v * 2) - 0.5;
    const x = Math.abs(u * 2 - 1 + warp * 0.35);
    const cu = u + warp * 0.3;
    const lump = tap(n.fbm, cu * 0.5 + 0.1 + v, v * 3);
    const s = 0.5 * tap(n.fbm, cu * 0.9 + 0.4 - v, v * 2) + 0.5 * tap(n.fine, cu * 0.5 + 0.2, v * 1);
    const vein = ridge(tap(n.fbm, cu * 0.75 + 0.7 - v, v * 3 + 0.3));
    const mask = sstep(0.16, 0.72, 1 - x + 0.7 * (lump - 0.5));
    const solid = sstep(0.4, 0.72, 0.5 * lump + 0.55 * s);
    o[0] = 0.16 + 0.8 * solid * s + 0.25 * vein * lump;
    o[1] = mask * clamp01(solid * (0.35 + 0.7 * s) + 0.4 * vein * vein * sstep(0.2, 0.6, lump)) * sstep(1, 0.85, Math.abs(u * 2 - 1));
  };
}

/** 泡の切れ端: 離れた島が縁を溶かして漂う。進む向きに長い（横に引いた筋は髪の毛に見えた）。粒にしない＝塵に見えない */
function rags(n: WaterNoise): Shade {
  return (o, u, v) => {
    const w1 = tap(n.fbm, u * 0.3 + 0.31, v * 2 + 0.2) - 0.5;
    const w2 = tap(n.fbm, u * 0.3 + 0.81, v * 2 + 0.6) - 0.5;
    const x = Math.abs(u * 2 - 1 + w1 * 0.6);
    const cu = u + w1 * 0.4;
    const cv = v + w2 * 0.05;
    const isle = tap(n.fbm, cu * 0.8 + 0.05 + v, cv * 2);
    const s = 0.6 * tap(n.fbm, cu * 1.1 + 0.15 - v, cv * 1 + 0.4) + 0.4 * tap(n.fine, cu * 0.5 + 0.3, cv * 1);
    const vein = ridge(tap(n.fbm, cu * 0.9 + 0.2 + v, cv * 2 + 0.7));
    const core = sstep(0.4, 0.7, isle) * sstep(0.1, 0.7, 1 - x + 0.4 * (isle - 0.5));
    o[0] = 0.1 + 0.55 * s * core + 0.25 * vein * core;
    o[1] = core * clamp01(0.1 + 0.7 * sstep(0.4, 0.66, s) + 0.45 * vein * vein) * sstep(1, 0.8, Math.abs(u * 2 - 1));
  };
}

/** 斜めに開く波: 外の縁の高いやわらかな波頭と、内へ斜めに並ぶ低い波（航跡の「く」の字の腕）。u は内 → 外 */
function arm(n: WaterNoise): Shade {
  const N = 5;
  return (o, u, v) => {
    const w = tap(n.fbm, u * 0.3 + 0.2, v * 2 + 0.1) - 0.5;
    const br = tap(n.fbm, u * 0.4 + 0.6, v * 3);
    const fine = tap(n.fine, u * 0.3, v * 1);
    const ph = v * N + u * 2.2 + w * 2.2; // 波頭は後ろへ流れる斜め（はしごの段に見せない）
    const crest = (0.5 + 0.5 * Math.sin(ph * Math.PI * 2)) ** 2.2 * (0.3 + 0.9 * fine);
    const outer = Math.exp(-(((u - 0.72 - 0.2 * w) / 0.15) ** 2));
    const inner = sstep(0, 0.45, u) * sstep(0.95, 0.6, u);
    const a = clamp01(outer * (0.25 + 0.75 * sstep(0.25, 0.7, br)) * (0.55 + 0.6 * fine) + inner * crest * 0.5 * (0.2 + br)) * sstep(1, 0.92, u) * sstep(0, 0.1, u);
    o[0] = 0.2 + 0.85 * outer * br + 0.3 * fine;
    o[1] = a;
  };
}

/** 滑走する艇の飛沫の幕: 根元は薄い水の膜、外へ行くほど白い指に裂け、先は霧に溶ける。u は根元 → 外 */
function sheet(n: WaterNoise): Shade {
  return (o, u, v) => {
    const slant = v + u * 0.12; // 筋は外へ行くほど遅れる
    const finger = 0.66 * tap(n.fbm, u * 0.32 + 0.1, slant * 2) + 0.34 * tap(n.fine, u * 0.24, slant * 2);
    const reach = 0.5 + 0.95 * (tap(n.fbm, 0.37 + u * 0.05, slant * 3) - 0.42); // 指ごとに届く長さが違う
    const body = sstep(0.28 + 0.42 * u, 0.56 + 0.42 * u, finger) * sstep(reach + 0.42, reach, u);
    const veil = sstep(0.75, 0.05, u) * (0.25 + 0.5 * finger);
    const crest = Math.exp(-(((u - 0.3 - 0.2 * reach) / 0.2) ** 2)) * finger;
    o[0] = 0.3 + 0.55 * u + 0.75 * body * finger + 0.3 * crest;
    o[1] = clamp01(Math.max(body, veil * 0.8, crest * 0.95)) * sstep(0, 0.26, u + 0.3 * (finger - 0.5)) * sstep(0, 0.06, u) * sstep(1, 0.86, u); // 根元も水の筋でほつれる（航跡がまだ無い時も、まっすぐな刃に見えない）
  };
}

/** 艦首でめくれる波: 船体の側の立った白い縁と、外へ崩れて流れる泡（同じ間隔の点の並びにしない）。u は船体の側 → 外 */
function curl(n: WaterNoise): Shade {
  return (o, u, v) => {
    const slant = v + u * 0.05;
    const sway = tap(n.fbm, 0.44, slant * 3) - 0.5;
    const wide = tap(n.fbm, u * 0.3 + 0.44, slant * 2);
    const thin = tap(n.fine, u * 0.3 + 0.3, slant * 1);
    const lip = Math.exp(-(((u - 0.24 - 0.3 * sway) / (0.12 + 0.12 * wide)) ** 2)) * sstep(0.12, 0.5, wide);
    const fall = sstep(0.98, 0.3, u + 0.6 * (0.5 - wide)) * sstep(0.36, 0.7, 0.55 * wide + 0.45 * thin);
    o[0] = 0.25 + 0.6 * lip * (0.5 + 0.6 * thin) + 0.5 * fall * wide;
    o[1] = clamp01(Math.max(lip * (0.45 + 0.6 * thin), fall * 0.85)) * sstep(0, 0.1, u) * sstep(1, 0.8, u);
  };
}

/** 鶏の尾: 艇尾から後ろへ噴き上がる水の羽根。芯は濃く、両側は羽根の先のように外へほどける */
function plume(n: WaterNoise): Shade {
  return (o, u, v) => {
    const warp = tap(n.fbm, u * 0.3 + 0.2, v * 3) - 0.5;
    const x = u * 2 - 1 + warp * 0.5;
    const cu = u + warp * 0.22;
    const puff = tap(n.fbm, cu * 0.42 + 0.6 + v, v * 4);
    const wisp = 0.5 * tap(n.fbm, cu * 0.8 + 0.1, v * 2) + 0.5 * tap(n.fine, cu * 0.5 + 0.4, v * 2);
    const ax = Math.abs(x);
    const body = sstep(0.1, 0.7, 1 - ax + 0.7 * (puff - 0.5));
    o[0] = 0.34 + 0.5 * puff * body + 0.4 * wisp;
    o[1] = body * clamp01(0.3 + 0.9 * sstep(0.3, 0.7, 0.5 * puff + 0.5 * wisp)) * sstep(1, 0.8, Math.abs(u * 2 - 1));
  };
}

/** 雷跡（新しい）: 芯の泡の柱と、まわりに湧く気泡のむら */
function track(n: WaterNoise): Shade {
  return (o, u, v) => {
    const wob = (tap(n.fbm, 0.37, v * 6) - 0.5) * 0.36;
    const x = Math.abs(u * 2 - 1 - wob);
    const lump = tap(n.fbm, u * 0.36 + 0.1 + v, v * 8);
    const boil = tap(n.fine, u * 0.2 + 0.4, v * 3);
    const core = Math.exp(-((x / (0.22 + 0.2 * lump)) ** 2)) * (0.62 + 0.5 * boil);
    const side = sstep(0.95, 0.2, x + 0.5 * (0.5 - lump)) * (0.18 + 0.6 * sstep(0.42, 0.72, 0.5 * lump + 0.5 * boil));
    o[0] = 0.5 + 0.55 * core;
    o[1] = clamp01(Math.max(core, side)) * sstep(1, 0.75, Math.abs(u * 2 - 1));
  };
}

/** 大きい艦の後ろの乱れた水の道: 平たく続く帯に、進む向きに 3 倍ほど長い泡のむらと細かい泡。両側の縁がわずかに明るい（真ん中はスクリューの流れで撫でられて暗い）。塊の陰影は付けない＝綿雲に見えない */
function ribbon(n: WaterNoise): Shade {
  return (o, u, v) => {
    const warp = tap(n.fbm, u * 0.24 + 0.2, v * 2) - 0.5;
    const x = Math.abs(u * 2 - 1 + warp * 0.34);
    const cu = u + warp * 0.2;
    const cell = tap(n.fbm, cu * 0.8 + 0.4, v * 3 + 0.12 * u);
    const fine = tap(n.fine, cu * 0.5 + 0.1, v * 2);
    const wide = tap(n.fbm, cu * 0.4 + 0.15, v * 1);
    const s = sstep(0.36, 0.72, 0.52 * cell + 0.48 * fine);
    const edge = Math.exp(-(((x - 0.62) / 0.2) ** 2));
    const body = sstep(1.02, 0.36, x + 0.5 * (0.5 - cell));
    const out = Math.abs(u * 2 - 1);
    const torn = sstep(0.98, 0.58, out + 0.55 * (0.5 - 0.55 * cell - 0.45 * fine)); // 縁は泡のむらでちぎれる（まっすぐな切り口にしない）
    o[0] = 0.2 + 0.5 * s + 0.2 * edge * wide;
    o[1] = body * torn * clamp01(0.14 + 0.62 * s + 0.26 * edge * (0.3 + wide)) * sstep(1, 0.84, out);
  };
}

/** 帯の絵の画素（STRIP_TEX_W × STRIP_TEX_H px・α を掛け終えた色）を px へ書く仕事の列（1 列＝2 つ。1 つ数 ms） */
export function waterStripJobs(n: WaterNoise, px: Uint8Array): (() => void)[] {
  const o = new Float32Array(2);
  const paint = (col: readonly [number, number], f: Shade): (() => void)[] => [0, 1].map((half) => () => {
    for (let x = half * (col[1] >> 1); x < (half ? col[1] : col[1] >> 1); x++) {
      const u = clamp01((x + 0.5 - STRIP_PAD) / (col[1] - 2 * STRIP_PAD)); // 使う側が読む幅の両端で 0 と 1＝縁の薄れが四角の縁で切れない
      for (let y = 0; y < H; y++) {
        f(o, u, (y + 0.5) / H);
        foam(px, (y * STRIP_TEX_W + col[0] + x) * 4, o[0]!, clamp01(o[1]!));
      }
    }
  });
  const plain = (): void => {
    const [hx, hw] = STRIP_COL.haze;
    const [fx, fw] = STRIP_COL.flat;
    for (let y = 0; y < H; y++) {
      const v = (y + 0.5) / H;
      for (let x = 0; x < hw; x++) {
        const h = 0.5 + 0.34 * tap(n.fbm, ((x + 0.5) / hw) * 0.22, v) + 0.16 * tap(n.fbm, ((x + 0.5) / hw) * 0.3 + 0.5, v * 2);
        const i = (y * STRIP_TEX_W + hx + x) * 4;
        const c = Math.round(255 * clamp01(h));
        px[i] = px[i + 1] = px[i + 2] = c;
        px[i + 3] = Math.round(c * 0.28); // 色より小さい α ＝ 少しだけ下を隠す足し算の光（重なっても白く飛ばない）
      }
      for (let x = 0; x < fw; x++) px.fill(255, (y * STRIP_TEX_W + fx + x) * 4, (y * STRIP_TEX_W + fx + x) * 4 + 4);
    }
  };
  const C = STRIP_COL;
  const all: readonly (readonly [readonly [number, number], Shade])[] = [
    [C.churn, churn(n)], [C.broken, broken(n)], [C.rags, rags(n)], [C.arm, arm(n)], [C.sheet, sheet(n)], [C.curl, curl(n)], [C.plume, plume(n)], [C.track, track(n)], [C.ribbon, ribbon(n)],
  ];
  return [...all.flatMap(([col, f]) => paint(col, f)), plain];
}
