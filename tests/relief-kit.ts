// 艦と艇の立体の絵（assets/relief-*）を試験で作る口: 絵を受け取るだけの偽の場面（paintCanvas の口: textures.exists・createCanvas・get と、焼いた画素の putImageData）と、色の読み方。
import { hullTexSize } from '../src/assets/art-dims';
import { artTexDensity } from '../src/config/ship-art-config';

/** DOM を読む module（game-config・絵の口）は型検査（tsconfig.node。DOM の型なし）に入れないよう、組んだ道の動的 import で（tests/torpedo-free-kit と同じ） */
export const srcModule = async <T>(...path: string[]): Promise<T> => (await import(/* @vite-ignore */ ['..', 'src', ...path].join('/'))) as T;
/** 絵の口: 場面と、絵ごとの値（寸法の箱・鍵・色など）を受ける */
export type PaintFn = (scene: never, ...args: readonly unknown[]) => unknown;
export const { RENDER_SCALE, TEXTURE_KEYS, boatTextureKey } = await srcModule<{ RENDER_SCALE: number; TEXTURE_KEYS: Readonly<Record<string, string>>; boatTextureKey: (id: string) => string }>('config', 'game-config');

/** 作った絵 1 枚: 鍵・画素・焼いた色（RGBA。まだなら null）・描いた呼び出しの数（Canvas の線で描く絵＝機など） */
export interface MadeArt {
  readonly key: string;
  readonly w: number;
  readonly h: number;
  img: Uint8ClampedArray | null;
  calls: number;
  readonly scale: number[];
}
/** have は初めからある鍵（Boot が作る物） */
export function fakeArtScene(made: MadeArt[], have: readonly string[] = []): unknown {
  const grad = { addColorStop: () => undefined };
  const ctxOf = (rec: MadeArt): unknown => new Proxy({}, {
    get: (_t, k) => {
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => grad;
      if (k === 'createImageData') return (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) });
      if (k === 'putImageData') return (i: { data: Uint8ClampedArray }) => void (rec.img = i.data);
      if (k === 'scale') return (x: number, y: number) => void rec.scale.push(x, y);
      return () => void rec.calls++;
    },
    set: () => true,
  });
  const custom: Record<string, Record<string, unknown>> = {};
  const canvas = { refresh: () => undefined, add: () => undefined };
  return {
    game: { renderer: {} }, // WebGL の無い場面＝光の描画の表は作らない（鍵の絵だけ）
    textures: {
      exists: (key: string) => have.includes(key) || made.some((m) => m.key === key),
      createCanvas: (key: string, w: number, h: number) => { const rec: MadeArt = { key, w, h, img: null, calls: 0, scale: [] }; made.push(rec); return { ...canvas, context: ctxOf(rec) }; },
      remove: (key: string) => { const i = made.findIndex((m) => m.key === key); if (i >= 0) made.splice(i, 1); },
      get: (key: string) => { const rec = made.find((m) => m.key === key); return { ...canvas, customData: (custom[key] ??= {}), ...(rec ? { context: ctxOf(rec) } : {}) }; },
    },
  };
}
/** 鍵 key の絵のあるべき画素（論理の寸法 × 密度） */
export function texPixels(key: string, L: number, B: number): [number, number] {
  const S = artTexDensity(key);
  const t = hullTexSize(L, B, RENDER_SCALE);
  return [t.w * S, t.h * S];
}
export function hsvOf(r: number, g: number, b: number): { h: number; s: number; v: number } {
  const mx = Math.max(r, g, b); const mn = Math.min(r, g, b); const d = mx - mn;
  let h = 0;
  if (d > 0) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s: mx === 0 ? 0 : d / mx, v: mx / 255 };
}
/** 不透明な画素のうち、ok を満たす割合 */
export function shareOf(img: Uint8ClampedArray, ok: (c: { h: number; s: number; v: number }) => boolean): number {
  let n = 0;
  let k = 0;
  for (let i = 0; i < img.length; i += 4) {
    if (img[i + 3]! < 250) continue;
    n++;
    if (ok(hsvOf(img[i]!, img[i + 1]!, img[i + 2]!))) k++;
  }
  return k / n;
}
/** 敵は赤の系統（330〜20°）・味方は青の系統（190〜220°。焼いた画素は空の青い光で影が 5° まで紫へ寄る）。灰に近い画素と黒に近い画素の色相は数えない */
export const isEnemyHue = (c: { h: number; s: number; v: number }): boolean => c.s < 0.12 || c.v < 0.1 || c.h >= 330 || c.h <= 20;
export const isAllyHue = (c: { h: number; s: number; v: number }, lit = 0): boolean => c.s < 0.12 || c.v < 0.1 || (c.h >= 190 && c.h <= 220 + lit);
export const isAllyLit = (c: { h: number; s: number; v: number }): boolean => isAllyHue(c, 5);
/** 不透明な画素の色の平均 */
export function meanOf(img: Uint8ClampedArray): [number, number, number] {
  const s: [number, number, number] = [0, 0, 0];
  let n = 0;
  for (let i = 0; i < img.length; i += 4) if (img[i + 3]! >= 250) { s[0] += img[i]!; s[1] += img[i + 1]!; s[2] += img[i + 2]!; n++; }
  return [s[0] / n, s[1] / n, s[2] / n];
}
