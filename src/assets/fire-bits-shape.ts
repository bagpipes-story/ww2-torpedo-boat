// 火の小物の画素（v0.13.16。Phaser に依らない）: 丸い光・飛び散る破片・曳光弾と砲弾の光の尾・油の膜（海を照らす光と泡は水の絵＝assets/water-*）。
// 光の画素は「掛け済みの α」の形で α 0（＝足すだけ）。明るさの頂は 1 より下＝白い板にしない。
import { SeededRng } from '../core/rng';
import { billowNoise, curlNoise } from './fire-noise';

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** 半径の割合 r（0〜1）の柔らかい落ち方（中心 1・縁 0・縁の傾き 0） */
function falloff(r2: number, k: number): number {
  if (r2 >= 1) return 0;
  const e = Math.exp(-k);
  return ((Math.exp(-k * r2) - e) / (1 - e)) * (1 - r2);
}

/** 丸い光（白・足すだけ） */
export function glowPixels(d: number): Uint8ClampedArray {
  const px = new Uint8ClampedArray(d * d * 4);
  const c = (d - 1) / 2;
  for (let y = 0; y < d; y++) {
    for (let x = 0; x < d; x++) {
      const r2 = ((x - c) * (x - c) + (y - c) * (y - c)) / (c * c);
      const v = falloff(r2, 3.4) * 255;
      const o = (y * d + x) * 4;
      px[o] = px[o + 1] = px[o + 2] = v;
    }
  }
  return px;
}

/** 飛び散る破片（角ばった黒い鉄片。片側の縁が赤く焼けている） */
export function chunkPixels(d: number, seed: number): Uint8ClampedArray {
  const px = new Uint8ClampedArray(d * d * 4);
  const rng = new SeededRng(seed);
  const n = 5 + Math.floor(rng.next() * 2);
  const ang: number[] = [];
  const rad: number[] = [];
  for (let i = 0; i < n; i++) {
    ang.push(((i + rng.nextRange(-0.3, 0.3)) / n) * Math.PI * 2);
    rad.push(rng.nextRange(0.42, 0.95) * (d / 2 - 1.5));
  }
  const c = (d - 1) / 2;
  const sq = rng.nextRange(0.45, 0.8);
  for (let y = 0; y < d; y++) {
    for (let x = 0; x < d; x++) {
      const dx = x - c;
      const dy = (y - c) / sq;
      const a = (Math.atan2(dy, dx) + Math.PI * 4) % (Math.PI * 2);
      let r = 0;
      for (let i = 0; i < n; i++) {
        const a0 = ang[i]!;
        let a1 = ang[(i + 1) % n]!;
        if (a1 < a0) a1 += Math.PI * 2;
        const aa = a < a0 ? a + Math.PI * 2 : a;
        if (aa >= a0 && aa <= a1) r = rad[i]! + (rad[(i + 1) % n]! - rad[i]!) * ((aa - a0) / (a1 - a0));
      }
      const e = clamp01(r - Math.sqrt(dx * dx + dy * dy) + 0.5);
      if (e <= 0) continue;
      const lit = clamp01(0.5 - (dx * 0.4 + dy) / d);
      const hot = clamp01((dy + dx * 0.3) / (d * 0.32) - 0.3);
      const o = (y * d + x) * 4;
      px[o] = e * (34 + 40 * lit + 190 * hot);
      px[o + 1] = e * (28 + 34 * lit + 62 * hot);
      px[o + 2] = e * (26 + 32 * lit + 10 * hot);
      px[o + 3] = e * 255;
    }
  }
  return px;
}

/**
 * 飛ぶ弾の光の尾（真っ直ぐな α。先が上）: 先の headY に明るい芯、後ろへ細って色が core → tail に冷える。coreW は芯の太さ px・haloW は外の淡い光の太さ
 */
export function streakPixels(w: number, h: number, headY: number, coreW: number, haloW: number, core: readonly [number, number, number], tail: readonly [number, number, number]): Uint8ClampedArray {
  const px = new Uint8ClampedArray(w * h * 4);
  const c = (w - 1) / 2;
  for (let y = 0; y < h; y++) {
    const u = y < headY ? 0 : (y - headY) / (h - 1 - headY); // 0 先 → 1 尾の端
    const front = y < headY ? 1 - (headY - y) / Math.max(1, headY) : 1;
    const len = Math.pow(1 - u, 1.7);
    const cw = Math.max(0.5, coreW * (0.35 + 0.65 * (1 - u)) * (0.4 + 0.6 * front));
    const hw = Math.max(1, haloW * (0.4 + 0.6 * (1 - u)) * front);
    for (let x = 0; x < w; x++) {
      const d = Math.abs(x - c);
      const a1 = clamp01(cw / 2 + 0.5 - d) * (y < headY ? front : 1);
      const a2 = Math.exp((-d * d * 3) / (hw * hw)) * 0.5 * front;
      const a = clamp01(Math.max(a1, a2) * len);
      if (a <= 0.004) continue;
      const m = clamp01(u * 1.5 + (1 - a1) * 0.65);
      const o = (y * w + x) * 4;
      px[o] = core[0] + (tail[0] - core[0]) * m;
      px[o + 1] = core[1] + (tail[1] - core[1]) * m;
      px[o + 2] = core[2] + (tail[2] - core[2]) * m;
      px[o + 3] = a * 255;
    }
  }
  return px;
}

/** 沈んだ所の油の膜（下を隠す暗い膜）: 縁は雑音でちぎれ、縁の近くに鈍い虹の筋（彩りはごく薄く）。波を寝かせて黒く光る */
export function oilPixels(d: number, seed: number): Uint8ClampedArray {
  const px = new Uint8ClampedArray(d * d * 4);
  const noise = billowNoise();
  const rng = new SeededRng(seed);
  const u0 = rng.nextRange(0, 256);
  const v0 = rng.nextRange(0, 256);
  const at = (u: number, v: number): number => noise[(((v | 0) + 4096) & 255) * 256 + (((u | 0) + 4096) & 255)]!;
  const c = (d - 1) / 2;
  for (let y = 0; y < d; y++) {
    for (let x = 0; x < d; x++) {
      const dx = (x - c) / c;
      const dy = (y - c) / c;
      const n1 = at(u0 + x * 0.55, v0 + y * 0.55);
      const n2 = at(v0 + x * 1.7 + y * 0.6, u0 + y * 1.7);
      const e = 0.7 - Math.sqrt(dx * dx + dy * dy) + (n1 - 0.5) * 1.15 + (n2 - 0.5) * 0.3;
      if (e <= 0) continue;
      const a = clamp01(e * 2.6) * 0.5 * (0.7 + 0.5 * n2);
      const band = Math.exp(-Math.pow((e - 0.2) / 0.14, 2)); // 縁の虹（ごく淡く。はっきりした輪にすると穴に見えた）
      const h = e * 17 + n1 * 7;
      const sheen = band * 0.2 + clamp01((n2 - 0.6) * 2.4) * 0.2;
      const o = (y * d + x) * 4;
      px[o] = a * (9 + sheen * (62 + 46 * Math.sin(h)));
      px[o + 1] = a * (11 + sheen * (64 + 34 * Math.sin(h + 2.1)));
      px[o + 2] = a * (16 + sheen * (78 + 46 * Math.sin(h + 4.2)));
      px[o + 3] = a * 255;
    }
  }
  return px;
}

/** 船体の命中の焦げ（下を隠す暗い絵）: 渦でちぎれた不揃いな煤の広がりと、中の破れた穴。穴の縁の所々だけ赤く燃え残る（まん丸の穴に輪では目玉に見えた）。甲板は塗りつぶさない＝ユーザーの言葉「焦げは抑えめでいい」 */
export function sootPixels(d: number, seed: number): Uint8ClampedArray {
  const px = new Uint8ClampedArray(d * d * 4);
  const noise = billowNoise();
  const curl = curlNoise();
  const rng = new SeededRng(seed);
  const u0 = rng.nextRange(0, 256);
  const v0 = rng.nextRange(0, 256);
  const at = (t: Float32Array, u: number, v: number, n: number, k: number): number => t[((((v | 0) + 4096) & 255) * 256 + (((u | 0) + 4096) & 255)) * n + k]!;
  const c = (d - 1) / 2;
  const sq = rng.nextRange(0.7, 0.85);
  const tilt = rng.nextRange(0, Math.PI);
  for (let y = 0; y < d; y++) {
    for (let x = 0; x < d; x++) {
      let qx = x;
      let qy = y;
      for (let k = 0; k < 3; k++) {
        const ex = at(curl, u0 + qx * 2.6, v0 + qy * 2.6, 2, 0);
        const ey = at(curl, u0 + qx * 2.6, v0 + qy * 2.6, 2, 1);
        qx -= ex * d * 0.032;
        qy -= ey * d * 0.032;
      }
      const dx = (qx - c) / c;
      const dy = (qy - c) / c;
      const a1 = dx * Math.cos(tilt) + dy * Math.sin(tilt);
      const b1 = (dy * Math.cos(tilt) - dx * Math.sin(tilt)) / sq;
      const r = Math.sqrt(a1 * a1 + b1 * b1);
      const n = at(noise, u0 + x * 1.7, v0 + y * 1.7, 1, 0) * 0.6 + at(noise, v0 + x * 4.3, u0 + y * 4.3, 1, 0) * 0.4;
      const edge = Math.hypot((x - c) / c, (y - c) / c);
      const soot = Math.pow(clamp01((0.8 - r + (n - 0.5) * 0.9) * 1.5), 1.2) * 0.72;
      const h = 0.27 - r + (n - 0.5) * 0.42;
      const hole = clamp01(h * 6);
      const rim = Math.max(0, 1 - Math.abs(h) * 12) * clamp01((n - 0.5) * 5);
      const fade = clamp01((1 - edge) * 6);
      const a = Math.max(soot, hole * 0.96) * fade;
      if (a <= 0.004 && rim <= 0.004) continue;
      const o = (y * d + x) * 4;
      px[o] = a * (17 * (1 - hole) + 5) + rim * fade * 190;
      px[o + 1] = a * (14 * (1 - hole) + 3) + rim * fade * 78;
      px[o + 2] = a * (13 * (1 - hole) + 3) + rim * fade * 22;
      px[o + 3] = Math.max(a, rim * fade * 0.6) * 255;
    }
  }
  return px;
}
