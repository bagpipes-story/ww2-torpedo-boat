// 水柱のこま送りの画素（主砲と爆弾の外れの白い柱・魚雷の命中の汚れた噴き上がり・小口径の細い飛沫）。水の塊を指のような束で噴き上げ、頂で止まり、組ごとに違う速さで落とす小さな模擬を回し、
// 塊の厚みと流れの向きを面に積む。筋は流れに沿わせ、縁は筋で裂く（真っ直ぐな縦の筋を敷いた絵は、崩れる時に髪の毛の幕に見えた）。書くのは「α を掛け終えた色」。Phaser に依らない。乱数は絵だけ。
// 形で読み分ける: 砲弾の外れ＝1 本のきれいな柱・魚雷＝横へも噴き出す、煤けて割れた噴火。
import { COLUMN_BASE_SHARE } from '../config/water-art-config';
import { SeededRng } from '../core/rng';
import { clamp01, sstep, type WaterNoise } from './water-noise';
import { develop, splat, sprayField, type PutPx, type SprayField, type SprayLook } from './water-spray-field';

/**
 * 柱の作り（長さは柱の高さを 1 とする）: life＝秒・wide＝絵の横の縮み（画面では wide 倍に広げる）・fingers＝中の束の数・lean＝束の開き 度・jets＝横へ噴く束 [数, 角 度, 角 度]・
 * per＝束 1 本の塊の数・mist＝束 1 本の細かい霧の大きい塊の数（塊の間を埋める）・skirt＝根元で跳ねる塊・spray＝飛び散る水滴の数・r＝塊の半径 [小, 大]・dirty＝煤の割合・rise＝立ち上がりの秒（63%）
 */
export interface ColumnArt {
  readonly life: number;
  readonly wide: number;
  readonly fingers: number;
  readonly lean: number;
  readonly jets: readonly [number, number, number];
  readonly per: number;
  readonly skirt: number;
  readonly spray: number;
  readonly mist: number;
  readonly r: readonly [number, number];
  readonly dirty: number;
  readonly rise: number;
}
export const COLUMN_ART: Readonly<Record<'torp' | 'column' | 'spout', ColumnArt>> = {
  torp: { life: 2.6, wide: 1.35, fingers: 9, lean: 16, jets: [6, 18, 46], per: 58, skirt: 54, spray: 84, mist: 7, r: [0.014, 0.042], dirty: 0.85, rise: 0.11 },
  column: { life: 2.7, wide: 1.15, fingers: 7, lean: 5.6, jets: [0, 0, 0], per: 56, skirt: 60, spray: 36, mist: 5, r: [0.014, 0.038], dirty: 0, rise: 0.19 },
  spout: { life: 1.05, wide: 1.1, fingers: 3, lean: 6, jets: [0, 0, 0], per: 30, skirt: 16, spray: 18, mist: 3, r: [0.022, 0.044], dirty: 0, rise: 0.1 },
};

/** 水の塊 1 つ */
interface Blob {
  readonly t0: number;
  /** 飛ぶ向き（横 sin・上 cos）と行き着く長さ */
  readonly sx: number;
  readonly sy: number;
  readonly reach: number;
  /** 根元の横のずれ */
  readonly x0: number;
  readonly r: number;
  /** 頂で止まる秒と落ちる速さの増し（組ごと） */
  readonly hang: number;
  readonly g: number;
  readonly drift: number;
  /** 煤の割合・水滴（1）か霧（2）か・塊ごとの違い 0〜1 */
  readonly soot: number;
  readonly drop: number;
  readonly q: number;
}

function blobs(art: ColumnArt, rng: SeededRng): Blob[] {
  const out: Blob[] = [];
  const CLUMPS = 7;
  const hang = Array.from({ length: CLUMPS }, () => rng.nextRange(0.16, 0.36) * art.life);
  const fall = Array.from({ length: CLUMPS }, () => rng.nextRange(1.6, 4.4) / (art.life * art.life));
  const add = (deg: number, reach: number, x0: number, r: number, drop: number, soot: number, early = 1): void => {
    const a = (deg * Math.PI) / 180;
    const c = Math.floor(rng.next() * CLUMPS);
    out.push({
      t0: art.rise * 0.5 * rng.next() * early, sx: Math.sin(a), sy: Math.cos(a), reach, x0, r, hang: hang[c]! * early * rng.nextRange(0.9, 1.1), g: fall[c]! * (drop === 1 ? 1.5 : drop === 2 ? 0.6 : 1) * rng.nextRange(0.85, 1.15) / early,
      drift: rng.nextRange(-1, 1), soot, drop, q: rng.next(),
    });
  };
  for (let f = 0; f < art.fingers; f++) {
    const mid = f === 0; // 真ん中の 1 本が一番高い
    const deg = mid ? rng.nextRange(-1, 1) * art.lean * 0.25 : (f % 2 === 0 ? 1 : -1) * art.lean * rng.nextRange(0.25, 1);
    const top = mid ? 1 : rng.nextRange(0.56, 0.93);
    for (let i = 0; i < art.per; i++) {
      const s = ((i + rng.next()) / art.per) ** 0.85; // 頂の側へ少し寄せる
      add(deg + rng.nextRange(-1, 1) * art.lean * 0.28, top * (0.06 + 0.94 * s), rng.nextRange(-1, 1) * 0.03, rng.nextRange(art.r[0], art.r[1]) * (1.12 - 0.62 * s), 0, art.dirty * sstep(0.62, 0.05, s * top) * rng.nextRange(0.2, 1.1));
    }
    for (let i = 0; i < art.mist; i++) {
      const s = (i + rng.next()) / art.mist;
      add(deg + rng.nextRange(-1, 1) * art.lean * 0.4, top * (0.08 + 0.84 * s), 0, rng.nextRange(0.075, 0.12) * (1.1 - 0.5 * s) * (art.r[1] / 0.042), 2, art.dirty * sstep(0.7, 0.05, s * top) * rng.nextRange(0.4, 1));
    }
  }
  const [n, a0, a1] = art.jets;
  for (let j = 0; j < n; j++) {
    const deg = (j % 2 === 0 ? 1 : -1) * (a0 + ((a1 - a0) * (Math.floor(j / 2) + rng.next() * 0.7)) / Math.ceil(n / 2));
    const len = rng.nextRange(0.46, 0.74);
    for (let i = 0; i < 40; i++) {
      const s = (i + rng.next()) / 40;
      add(deg + rng.nextRange(-3, 3), len * (0.1 + 0.9 * s), 0, rng.nextRange(art.r[0], art.r[1]) * (1.05 - 0.6 * s), 0, art.dirty * rng.nextRange(0, 0.8) * (1 - s * 0.6), 0.55); // 横の束は先に落ちる
    }
    for (let i = 0; i < 4; i++) add(deg + rng.nextRange(-5, 5), len * (0.15 + 0.2 * i), 0, 0.07 - 0.011 * i, 2, art.dirty * 0.5, 0.6);
  }
  for (let i = 0; i < art.skirt; i++) add(rng.nextRange(-74, 74), 0.03 + 0.17 * rng.next() ** 1.6, rng.nextRange(-1, 1) * 0.05, rng.nextRange(art.r[0], art.r[1]) * 0.7, 0, art.dirty * rng.nextRange(0, 0.7), 0.8);
  for (let i = 0; i < art.spray; i++) {
    const wild = n > 0 ? 52 : art.lean * 3.4;
    add(rng.nextRange(-1, 1) * wild, rng.nextRange(0.35, 1.1) * (n > 0 ? 1 - 0.3 * rng.next() : 1), 0, art.r[0] * rng.nextRange(0.28, 0.6), 1, art.dirty * 0.3 * rng.next());
  }
  return out;
}

/** 柱のこま（n 枚・枠 w × h px）を put(こま) へ書く仕事（1 こま＝2 つ。画面のコマごとに少しずつ進められる）。こまの時刻は (こま/n)^2 に比例＝始めほど細かい */
export function columnFrames(art: ColumnArt, n: number, w: number, h: number, seed: number, noise: WaterNoise, put: (f: number) => PutPx): (() => void)[] {
  const ART_SEED = seed;
  const all = blobs(art, new SeededRng(ART_SEED));
  const F = sprayField(w, h);
  const at = (f: number): number => art.life * ((f + 0.35) / n) ** 2;
  return Array.from({ length: n * 2 }, (_, i) => () => {
    const t = at(i >> 1);
    if (i % 2 === 0) pour(all, art, t, F, w, h);
    else develop(lookOf(art, t, h), F, w, h, noise, put(i >> 1));
  });
}

function lookOf(art: ColumnArt, t: number, h: number): SprayLook {
  const q = t / art.life;
  return { wide: art.wide, t, q, hot: art.dirty > 0 ? clamp01(1 - t / 0.5) : 0, thin: 1 - sstep(0.42, 1, q), rag: 0.5 + 0.6 * sstep(0.1, 0.6, q), base: h * (1 - COLUMN_BASE_SHARE) };
}

/** 時刻 t の塊を面へ積む */
function pour(all: readonly Blob[], art: ColumnArt, t: number, F: SprayField, w: number, h: number): void {
  const base = h * (1 - COLUMN_BASE_SHARE);
  const H = base * 0.93;
  const q = t / art.life;
  const clean = sstep(0.22, 0.45, q); // 崩れる頃には上の煤が洗われる
  for (const a of [F.d, F.soot, F.vx, F.vy, F.l]) a.fill(0);
  for (const b of all) {
    const a = t - b.t0;
    if (a <= 0) continue;
    const s = b.reach * (1 - Math.exp(-a / art.rise));
    const f1 = Math.max(0, a - b.hang);
    const up = s * b.sy - 0.5 * b.g * f1 * f1;
    if (up < -0.03) continue;
    const taper = 0.55 + 0.45 * Math.min(1, Math.max(0, up) / 0.3); // 根元は細い
    const side = b.x0 * taper + s * b.sx + b.drift * 0.04 * f1 + 0.02 * Math.sin(b.q * 40 + f1 * 3) * f1; // 落ちる塊はそれぞれ横へ流れる＝曲がった筋
    // 今の速さの向きに伸ばす: 昇る間は噴く筋・落ちる間は長く垂れる筋（丸い玉のまま落とすと綿の粒に見えた）
    const v = (b.reach / art.rise) * Math.exp(-a / art.rise);
    const fall = b.g * f1;
    const vx = v * b.sx + b.drift * 0.05;
    const vy = v * b.sy - fall;
    const sp = Math.hypot(vx, vy) + 1e-4;
    const f = Math.min(1.4, f1) * (1.2 / art.life);
    if (b.drop === 2) { // 細かい霧: 大きく薄く、長く残る
      const R = b.r * H * (0.5 + 0.5 * Math.min(1, a / (art.rise * 2))) * (1 + 0.9 * f);
      splat(F, w, h, w / 2 + (side * H) / art.wide, base - up * H, vx / sp, -vy / sp, R * (1.5 + Math.min(0.9, sp * 0.4)), R * 0.9, art.wide, (0.3 - 0.16 * sstep(0.3, 0.9, up)) / (1 + 1.1 * f), b.soot * (1 - clean * sstep(0.16, 0.36, up)), 0.45 + 0.3 * b.q);
      continue;
    }
    const R = Math.max(b.drop ? 1.7 : 1.9, b.r * H * (1 + (b.drop ? 0.3 : 0.7) * f) * (0.55 + 0.45 * Math.min(1, a / (art.rise * 2))));
    const high = b.drop ? 0 : sstep(0.35, 0.9, up); // 頂の近くは細く長い（玉が並んで見えない）
    const long = R * (1.35 + 1.5 * high + Math.min(b.drop ? 3 : 2.2, v * 0.8) + Math.min(b.drop ? 3 : 4.2, fall * (4 + 3 * b.q)));
    const k = b.drop ? 0.6 * clamp01(1.25 - f1 * 1.2) : (0.5 + 0.35 * b.q) / (1 + 0.9 * f);
    // 向き: 今の速さ。頂で止まりかけた塊は、噴いた向きを保ちながら下へ向き直る
    const dx = vx + b.sx * 0.35 * (1 - Math.min(1, fall * 3));
    const dy = Math.abs(vy) + b.sy * 0.35;
    const dl = Math.hypot(dx, dy) + 1e-4;
    if (k > 0.02) splat(F, w, h, w / 2 + (side * H) / art.wide, base - up * H, dx / dl, -dy / dl, long, R * (1 - 0.3 * high), art.wide, k, b.soot * (1 - clean * sstep(0.16, 0.36, up)), 0.3 + 0.7 * b.q);
  }
}

/** 根元の波（魚雷の命中）の秒と、絵の横の縮み（絵は横長の楕円。画面では船体に沿って伸ばす） */
export const SURGE_LIFE_S = 1.35;

/** 根元の波のこま: 命中の所から水面を這って広がる、低く厚い白い水の輪（上から見た絵。前の縁が一番厚く、広がり切ると裂けて消える）。時刻は (こま/n)^1.5 に比例 */
export function surgeFrames(n: number, w: number, h: number, seed: number, noise: WaterNoise, put: (f: number) => PutPx): (() => void)[] {
  const ART_SEED = seed;
  const rng = new SeededRng(ART_SEED);
  const F = sprayField(w, h);
  const N = 420;
  const R = h / 2 - 12;
  const ring = Array.from({ length: N }, (_, i) => ({ a: ((i + rng.next()) / N) * Math.PI * 2 * 7, far: 1 - 0.55 * rng.next() ** 1.7, r: rng.nextRange(0.035, 0.1), late: rng.nextRange(0, 0.08), l: rng.nextRange(0.35, 1) }));
  const wide = h / w; // 横に長い楕円を、縦横同じ数の点で
  return Array.from({ length: n }, (_, f) => () => {
    const t = SURGE_LIFE_S * ((f + 0.4) / n) ** 1.5;
    const q = t / SURGE_LIFE_S;
    for (const a of [F.d, F.soot, F.vx, F.vy, F.l]) a.fill(0);
    for (const b of ring) {
      const u = 1 - Math.exp(-Math.max(0, t - b.late) / 0.2);
      if (u <= 0) continue;
      const c = Math.cos(b.a);
      const s = Math.sin(b.a);
      const lobe = 0.5 + 0.5 * Math.sin(b.a * 3 + 1) * Math.cos(b.a * 2.3) + 0.25 * Math.sin(b.a * 9.1); // 向きごとに厚い所と薄い所
      const d = b.far * u * (0.94 + 0.14 * lobe);
      const r = R * b.r * (0.8 + 0.9 * q);
      splat(F, w, h, w / 2 + (c * d * R) / wide, h / 2 + s * d * R - 5 * Math.sin(Math.PI * Math.min(1, u)), c, s, r * (1.3 + 1.3 * (1 - q)), r, wide, 0.5 * (0.35 + 0.75 * lobe) * b.far * (1 - 0.5 * q), 0.25 * (1 - q) * b.l, b.l);
    }
    develop({ wide: 1, t, q, hot: clamp01(1 - t / 0.35) * 0.5, thin: 1 - sstep(0.45, 1, q), rag: 0.85 + 0.35 * q, base: 0 }, F, w, h, noise, put(f));
  });
}
