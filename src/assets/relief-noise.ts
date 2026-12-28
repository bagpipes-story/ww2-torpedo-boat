// 艦と艇の立体の絵のむら（乱数ではなくハッシュ＝何度作っても同じ絵）: 板ごとの色むら・甲板の大きなむらの表。Phaser に依らない。

/** 整数の組 → 0〜1（乱数ではなくハッシュ＝板ごとの色むら） */
export function hash2(a: number, b: number): number {
  let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** 粗い格子のなめらかなむら（0〜1） */
export function softNoise(x: number, y: number): number {
  const [xi, yi] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [x - xi, y - yi];
  const [u, v] = [fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)];
  const a = hash2(xi, yi) + (hash2(xi + 1, yi) - hash2(xi, yi)) * u;
  const b = hash2(xi, yi + 1) + (hash2(xi + 1, yi + 1) - hash2(xi, yi + 1)) * u;
  return a + (b - a) * v;
}

/** 甲板の大きなむらの表（周期つき 64 × 64。softNoise を画素ごとに計算しない） */
const NOISE = 64;
let noiseTable: Float32Array | null = null;
export function deckNoise(x: number, y: number): number {
  if (noiseTable === null) {
    noiseTable = new Float32Array(NOISE * NOISE);
    for (let j = 0; j < NOISE; j++) for (let i = 0; i < NOISE; i++) noiseTable[j * NOISE + i] = softNoise(i * 0.36 + 3, j * 0.36 + 5);
  }
  const i = Math.floor(x);
  const j = Math.floor(y);
  const u = x - i;
  const v = y - j;
  const i0 = i & 63;
  const i1 = (i + 1) & 63;
  const j0 = (j & 63) * NOISE;
  const j1 = ((j + 1) & 63) * NOISE;
  const T = noiseTable;
  const a = T[j0 + i0]! + (T[j0 + i1]! - T[j0 + i0]!) * u;
  return a + (T[j1 + i0]! + (T[j1 + i1]! - T[j1 + i0]!) * u - a) * v;
}
