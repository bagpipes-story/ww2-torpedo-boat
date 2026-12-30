import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bleedFor, fullLandscapeWidth, gameBoxFor, landscapeSize, logicalWidthFor, renderScaleFor, screenBoxFor, shortViewPx } from '../src/core/screen';

// iPhone 15 の CSS px（横 852 × 393）と safe-area（横: 左右 59・下 21、縦: 上 59・下 34）
const LAND = { top: 0, right: 59, bottom: 21, left: 59 };
const PORT = { top: 59, right: 0, bottom: 34, left: 0 };
const W = (w: number, h: number): number => logicalWidthFor(w, h, 720, 1280, 1584, 8);

describe('画面の枠と論理幅（v0.5.1 実機 1 回目。core/screen）', () => {
  it('短く開いた画面（v0.13.13）: 上の帯の分だけ足りない時だけ足りない px・足りている・端数・キーボードほど大きい差は 0。screen は向きに依らない', () => {
    expect(shortViewPx(852, 334, 393, 852)).toBe(59);
    expect(shortViewPx(393, 793, 393, 852)).toBe(59);
    expect(shortViewPx(852, 393, 393, 852)).toBe(0);
    expect(shortViewPx(852, 390, 393, 852)).toBe(0);
    expect(shortViewPx(852, 180, 393, 852)).toBe(0);
    expect(shortViewPx(393, 852, 852, 393)).toBe(0);
  });
  it('枠: 左右と上の safe-area を引き、下（ホームバー）は引かない。iPhone 15 横で (59, 0) から 734 × 393', () => {
    expect(screenBoxFor(852, 393, LAND)).toEqual({ left: 59, top: 0, width: 734, height: 393 });
    expect(screenBoxFor(852, 393, { top: 0, right: 0, bottom: 0, left: 0 })).toEqual({ left: 0, top: 0, width: 852, height: 393 });
    expect(screenBoxFor(10, 10, { top: 20, right: 20, bottom: 0, left: 20 })).toEqual({ left: 20, top: 20, width: 1, height: 1 });
  });
  it('横持ちの大きさ: 横で起動すれば枠そのもの。縦で起動（ホーム画面は縦）しても、上の safe-area を横の左右と見なして同じ 734 × 393', () => {
    expect(landscapeSize(852, 393, LAND)).toEqual({ width: 734, height: 393 });
    expect(landscapeSize(393, 852, PORT)).toEqual({ width: 734, height: 393 });
  });
  it('論理幅: 高さ 720 のまま縦横比に合わせ 8 刻みに切り捨て（はみ出さない）。16:9 より太い画面は 1280、上限 1584', () => {
    expect(W(734, 393)).toBe(1344); // 720 × 734 / 393 = 1344.7
    expect((1344 / 720) * 393).toBeLessThanOrEqual(734); // FIT は高さで決まり、上下は切れない
    expect(W(852, 393)).toBe(1560); // safe-area の無い横長（Safari のツールバーを隠した等）
    expect(W(1024, 768)).toBe(1280); // iPad（4:3）は従来どおり 16:9 で左右に黒帯
    expect(W(1280, 720)).toBe(1280);
    expect(W(3000, 1000)).toBe(1584);
    expect(W(393, 734)).toBe(1344); // 縦の値を渡しても長辺を幅にする
  });
});

describe('描画スケールの上限（v0.7.0 IP3。ユーザーの決め U9「描画の解像度の上限を上げてみましょうか」。core/screen の renderScaleFor）', () => {
  const src = readFileSync('src/config/game-config.ts', 'utf8');
  const CAP = Number(/export const DPR_CAP = (\d+);/.exec(src)![1]); // game-config は DOM を読むので字で読む
  const MAXPX = Number(/export const MAX_CANVAS_PIXELS = ([0-9_]+);/.exec(src)![1]!.replace(/_/g, ''));
  const old = (fw: number, fh: number, gw: number, dpr: number): number => Math.max(1, Math.min(fw / gw, fh / 720) * Math.min(dpr || 1, 2)); // v0.6.11 の式
  it('上限は 3（名前の付いた定数・U9 の理由つき）・canvas の画素の上限は iOS の 16,777,216 px・RENDER_SCALE はこの関数から', () => {
    expect(CAP).toBe(3);
    expect(MAXPX).toBe(16777216);
    expect(src).toContain('U9');
    expect(src).toContain('return renderScaleFor(SCREEN.width, SCREEN.height, GAME_WIDTH, GAME_HEIGHT, window.devicePixelRatio || 1, DPR_CAP, MAX_CANVAS_PIXELS);');
  });
  it('dpr ≤ 2 の端末は v0.6.11 の式とビット同一（iPhone SE・iPhone 15 の dpr 2 の模擬・iPad・PC）', () => {
    for (const [fw, fh] of [[734, 393], [852, 393], [667, 375], [1560, 720], [1194, 834], [1366, 1024], [1920, 1080]] as const) {
      const gw = W(fw, fh);
      for (const dpr of [0, 1, 1.25, 1.5, 2]) expect(renderScaleFor(fw, fh, gw, 720, dpr, CAP, MAXPX), `${fw}x${fh}@${dpr}`).toBe(old(fw, fh, gw, dpr));
    }
  });
  it('iPhone 15 の横持ち（枠 734 × 393・dpr 3）は 1.09 → 1.64（canvas 2,201 × 1,179＝2.6 M px）。論理の大きさ（論理幅・高さ 720）は同じ', () => {
    const gw = W(734, 393);
    expect(gw).toBe(1344);
    const k = renderScaleFor(734, 393, gw, 720, 3, CAP, MAXPX);
    expect(k).toBeCloseTo((393 / 720) * 3, 12);
    expect(old(734, 393, gw, 3)).toBeCloseTo((393 / 720) * 2, 12);
    expect(gw * 720 * k * k).toBeLessThan(3.6e6);
    expect(renderScaleFor(852, 393, W(852, 393), 720, 3, CAP, MAXPX) * W(852, 393)).toBeLessThanOrEqual(852 * 3); // 画面の物理画素を超えない
  });
  it('dpr 3 より上は 3 で止まり、canvas の画素は 16,777,216 px を超えない（下限 1 が優先）', () => {
    expect(renderScaleFor(734, 393, 1344, 720, 4, CAP, MAXPX)).toBe(renderScaleFor(734, 393, 1344, 720, 3, CAP, MAXPX));
    const big = renderScaleFor(3000, 1500, 1440, 720, 3, CAP, MAXPX);
    expect(1440 * 720 * big * big).toBeLessThanOrEqual(MAXPX * (1 + 1e-12));
    expect(big).toBeLessThan(Math.min(3000 / 1440, 1500 / 720) * 3);
    expect(renderScaleFor(100, 50, 1280, 720, 3, CAP, 1)).toBe(1);
  });
});

describe('左右の safe-area の下まで描く（v0.13.19）', () => {
  const NONE = { top: 0, right: 0, bottom: 0, left: 0 };
  it('はみ出す幅: iPhone 15 は片側 109（canvas 1562＝幅 852 の全部）。safe-area の無い端末・刻みの残りは 0', () => {
    expect(fullLandscapeWidth(852, 393, LAND, 393, 852)).toBe(852);
    expect(bleedFor(852, 393, 1344, 720)).toBe(109);
    expect((((1344 + 2 * 109) * 393) / 720)).toBeGreaterThanOrEqual(852);
    expect(bleedFor(852, 393, 1560, 720)).toBe(0); // safe-area 0 の横長
    expect(bleedFor(667, 375, 1280, 720)).toBe(0); // SE
    expect(bleedFor(3000, 1000, 1584, 720)).toBe(200);
  });
  it('縦で起動: 起動直後にずれた innerHeight でなく画面の長辺。片側だけの切り欠きは狭い側に合わせる', () => {
    expect(fullLandscapeWidth(393, 832, PORT, 393, 852)).toBe(852);
    expect(fullLandscapeWidth(393, 852, PORT, 393, 852)).toBe(852);
    expect(fullLandscapeWidth(800, 900, NONE, 1920, 1080)).toBe(900); // PC の窓は画面の大きさを使わない
    expect(fullLandscapeWidth(852, 393, { ...LAND, right: 0 }, 393, 852)).toBe(793);
  });
  it('枠: HUD の枠は今までと同じ所・同じ倍率で、canvas だけが画面の端まで。見積もりが外れても HUD は safe-area の内', () => {
    const b = gameBoxFor(852, 393, LAND, 1344, 720, 109);
    const k = b.height / 720;
    expect(b.height).toBeCloseTo(393, 6);
    expect(b.left).toBeLessThanOrEqual(0);
    expect(b.left + b.width).toBeGreaterThanOrEqual(852);
    expect(b.left + 109 * k).toBeGreaterThanOrEqual(59);
    expect(b.left + (109 + 1344) * k).toBeLessThanOrEqual(793);
    const wide = gameBoxFor(852, 393, LAND, 1560, 720, 40); // 起動の時に safe-area が 0 と読めた
    const q = wide.height / 720;
    expect(wide.left + 40 * q).toBeGreaterThanOrEqual(59 - 1e-9);
    expect(gameBoxFor(852, 393, LAND, 1344, 720, 0)).toEqual(screenBoxFor(852, 393, LAND));
  });
});
