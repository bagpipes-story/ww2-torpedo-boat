// 編成の画面の図の海に載る 2 枚（v0.13.16）: 艦の航跡（艇尾から細く湧いて開く泡と、その両側の波）と、探照灯の光の筋（灯から先へ薄れ、縁は溶ける）。戦闘の水と光の絵（assets/water-*）と同じ見え方を、縮んだ図の大きさで。
// 白い画素の α だけ（色は使う側の tint）。初めて使う時に 1 回だけ作る。乱数なし（泡のむらは格子の hash）。
import type Phaser from 'phaser';
import { paintCanvas } from './sea-art';

export const MENU_WAKE_KEY = 'tex-menu-wake';
export const MENU_BEAM_KEY = 'tex-menu-beam';
const [WAKE_W, WAKE_H] = [64, 192] as const;
const [BEAM_W, BEAM_H] = [64, 160] as const;

/** 画素ごとの α（u は −1〜1・v は 0〜1 で上から下）を 1 枚に */
function alphaMap(ctx: CanvasRenderingContext2D, w: number, h: number, at: (u: number, v: number) => number): void {
  const img = ctx.createImageData(w, h);
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i += 4) {
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = 255 * Math.min(1, Math.max(0, at(((x + 0.5) / w) * 2 - 1, (y + 0.5) / h)));
    }
  }
  ctx.putImageData(img, 0, 0);
}
/** 格子の hash をなめらかにつないだむら 0〜1 */
function patchy(x: number, y: number): number {
  const at = (i: number, j: number): number => { const h = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return h - Math.floor(h); };
  const i = Math.floor(x);
  const j = Math.floor(y);
  const fx = (x - i) * (x - i) * (3 - 2 * (x - i));
  const fy = (y - j) * (y - j) * (3 - 2 * (y - j));
  return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy;
}
const bell = (d: number, w: number): number => Math.exp(-(d * d) / (w * w));

/** 艇尾が上の端の真ん中・下へ伸びる航跡 */
function wakeAt(u: number, v: number): number {
  const wob = 0.05 * v * Math.sin(v * 21) + 0.03 * v * Math.sin(v * 47 + 1.3);
  const grain = 0.35 + 0.65 * (0.6 * patchy(u * 7 + 3, v * 17) + 0.4 * patchy(u * 15 + 9, v * 39 + 5));
  const churn = bell(u - wob, 0.13 + 0.2 * v) * Math.pow(1 - v, 1.5) * grain;
  const arm = bell(Math.abs(u) - 0.14 - 0.74 * v, 0.05 + 0.06 * v) * 0.5 * Math.pow(1 - v, 1.3) * Math.min(1, v * 7) * (0.5 + 0.7 * patchy(u * 5 + 20, v * 12 + 7));
  return Math.min(1, v * 14) * churn + arm;
}
/** 灯が下の端の真ん中・上へ開く光の筋 */
function beamAt(u: number, v: number): number {
  const d = 1 - v; // 灯からの距離
  const q = Math.abs(u) / Math.max(0.02, d);
  const side = q >= 1 ? 0 : 1 - q * q * (3 - 2 * q);
  return side * (0.8 * Math.exp(-d * 6) + 0.42) * Math.pow(1 - d, 0.7) * Math.min(1, d * 30);
}

/** 2 枚が無ければ作る（ふつうは Title の間に裏の列 assets/fx-art-queue が作ってある。起動してすぐ開いた時は編成の画面の始めに） */
export function ensureMenuSeaArt(at: { readonly textures: Phaser.Textures.TextureManager }): void {
  paintCanvas(at, MENU_WAKE_KEY, WAKE_W, WAKE_H, (ctx) => alphaMap(ctx, WAKE_W, WAKE_H, wakeAt));
  paintCanvas(at, MENU_BEAM_KEY, BEAM_W, BEAM_H, (ctx) => alphaMap(ctx, BEAM_W, BEAM_H, beamAt));
}
