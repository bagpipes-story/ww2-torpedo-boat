// 土の堤・草の土手・土をかぶせた屋根を、高さの式から 1 画素ずつ置く（高さの地図 relief-field へ）: 円い部品を並べると饅頭の列に見えるので、地面だけは式とむらで作る。Phaser に依らない・乱数なし。
import type { ReliefField } from './relief-field';
import { softNoise } from './relief-noise';
import type { Steps } from './steps';

/** 点 (x, y)（中心から）の [高さ, 素材, 明るさ] を o に書く口。高さ 0 以下は何も置かない */
export type HeapFn = (x: number, y: number, o: Float32Array) => void;

/** 中心 (cx, cy)・半径 r の内に式 f の盛り土を置く（今ある物より高い所だけ）。十数行ごとに yield */
export function* placeHeap(F: ReliefField, cx: number, cy: number, r: number, f: HeapFn): Steps {
  const o = new Float32Array(3);
  const [i0, i1] = [Math.max(0, Math.floor(F.px(cx - r))), Math.min(F.w, Math.ceil(F.px(cx + r)))];
  const [j0, j1] = [Math.max(0, Math.floor(F.px(cy - r))), Math.min(F.h, Math.ceil(F.px(cy + r)))];
  for (let j = j0; j < j1; j++) {
    const y = (j + 0.5 - F.pad) / F.d - cy;
    for (let i = i0; i < i1; i++) {
      const x = (i + 0.5 - F.pad) / F.d - cx;
      o[0] = 0;
      f(x, y, o);
      const k = j * F.w + i;
      if (o[0]! <= 0.05 || o[0]! <= F.z[k]!) continue;
      F.set(k, o[0]!, o[1]!, o[2]!);
    }
    if ((j - j0) % 20 === 19) yield;
  }
}

/** 土のでこぼこ（0〜1）: 大きなうねり・中・土くれ */
export function clods(x: number, y: number, seed: number): number {
  return softNoise(x * 0.16 + seed, y * 0.16 + 7) * 0.5 + softNoise(x * 0.5 + 19, y * 0.5 + seed) * 0.3 + softNoise(x * 1.25 + seed, y * 1.25 + 3) * 0.2;
}
/** 0〜1 のなめらかな段 */
export function ramp(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
