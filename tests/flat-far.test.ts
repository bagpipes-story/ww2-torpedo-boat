// 段 2 の引いた画面用の縮めた絵の画素（assets/far-shape。持ち主は systems/flat-far）
import { describe, expect, it } from 'vitest';
import { FAR_MARGIN, RIM_LOOKS } from '../src/config/relief-art-config';
import { farPixels, farShare, farSize } from '../src/assets/far-shape';

/** 白い船体に黒い銃座が市松に並ぶ絵 */
function boat(w: number, h: number): Uint8ClampedArray {
  const px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4;
    const v = (Math.floor(y / 6) + Math.floor(x / 6)) % 2 === 0 ? 235 : 40;
    px[o] = px[o + 1] = px[o + 2] = v;
    px[o + 3] = 255;
  }
  return px;
}

describe('縮めた船体の絵（段 2 の引いた画面）', () => {
  it('大きさは 2 の累乗（GPU が縮んだ段を作れる）・一番大きい艦でも 1 MB 未満', () => {
    for (const [L, B] of [[30, 7.3], [48.8, 12.6], [236, 21.6], [526, 77.8], [39, 63.4]] as const) {
      const s = farSize(L, B);
      for (const n of [s.w, s.h]) expect(Math.log2(n) % 1).toBe(0);
      expect(s.iw).toBeGreaterThan(4);
      expect((s.w * s.h * 4 * 4) / 3).toBeLessThan(1 << 20);
    }
  });
  it('まわりの余白は透明（四角の縁で切れない）', () => {
    const { w, h } = farSize(48.8, 12.6);
    const px = farPixels(boat(42, 160), 42, 160, 48.8, 12.6, RIM_LOOKS.enemy);
    for (let x = 0; x < w; x++) for (const y of [0, FAR_MARGIN - 1, h - 1]) expect(px[(y * w + x) * 4 + 3]).toBe(0);
    for (let y = 0; y < h; y++) for (const x of [0, FAR_MARGIN - 1, w - 1]) expect(px[(y * w + x) * 4 + 3]).toBe(0);
  });
  it('自分の艇は白黒の縞にならず、1 つの明るい形にまとまる', () => {
    const { w, h } = farSize(48.8, 12.6);
    const px = farPixels(boat(42, 160), 42, 160, 48.8, 12.6, RIM_LOOKS.own);
    let lo = 255;
    for (let y = FAR_MARGIN; y < h - FAR_MARGIN; y++) for (let x = FAR_MARGIN; x < w - FAR_MARGIN; x++) lo = Math.min(lo, px[(y * w + x) * 4]!);
    expect(lo).toBeGreaterThan(150);
  });
  it('寄った画面では鍵の絵・見張りの画面では縮めた絵', () => {
    expect(farShare(0.8)).toBe(0);
    expect(farShare(1.91)).toBe(1);
    expect(farShare(3)).toBe(1);
  });
});

const { muteImageWhile } = (await import(/* @vite-ignore */ ['..', 'src', 'systems', 'quad-layer'].join('/'))) as { muteImageWhile: (img: unknown, on: () => boolean) => void };
describe('muteImageWhile（systems/quad-layer）', () => {
  it('段が替わればいつもの描き方へ戻る（Phaser の描き方は this を読む＝裸で呼ぶと段 2 の最初の星弾で落ちた）', () => {
    const seen: unknown[] = [];
    let lit = true;
    const img = {
      name: 'glow',
      renderWebGL(this: unknown, _r: unknown, src: unknown) {
        seen.push((this as { name: string }).name, src);
      },
    };
    muteImageWhile(img, () => lit);
    img.renderWebGL(null, img);
    expect(seen).toEqual([]);
    lit = false;
    const bare = img.renderWebGL;
    bare(null, img);
    expect(seen).toEqual(['glow', img]);
  });
});
