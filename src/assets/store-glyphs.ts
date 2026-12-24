// ストアの種類の印 5 つ（v0.13.7）: 魚雷・砲・歯車・電波・人の線画（24 × 24）。帯のボタンと見出しと木箱が使う。
// テクスチャは白で 1 回だけ描き、色は画面で tint する。値の import は絵のペンだけ（tests が node で読める）。
import type Phaser from 'phaser';
import type { StoreCat } from '../config/store-gear-config';
import { TAU, type PenCtx } from './store-pen';

/** 種類の印（24 × 24・中心が 0）: 魚雷・砲・歯車・電波・人 */
const GLYPH: Readonly<Record<StoreCat, (ctx: PenCtx) => void>> = {
  torp: (ctx) => {
    ctx.beginPath();
    ctx.moveTo(8, -3.4);
    ctx.lineTo(-7, -3.4);
    ctx.arc(-7, 0, 3.4, Math.PI * 1.5, Math.PI / 2, true);
    ctx.lineTo(8, 3.4);
    ctx.closePath();
    ctx.fill();
    stroke(ctx, 2, 11, -5.5, 11, 5.5);
    stroke(ctx, 2, 8, 0, 11, 0);
  },
  gun: (ctx) => {
    stroke(ctx, 3, -11, -6, 3, -1);
    ctx.beginPath();
    ctx.moveTo(-1, -5);
    ctx.lineTo(9, -2);
    ctx.lineTo(7, 4);
    ctx.lineTo(-2, 1);
    ctx.closePath();
    ctx.fill();
    stroke(ctx, 2, 3, 3, -2, 10);
    stroke(ctx, 2, 3, 3, 8, 10);
  },
  eng: (ctx) => {
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, 5.4, 0, TAU);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i * TAU) / 8;
      stroke(ctx, 3, Math.cos(a) * 7.6, Math.sin(a) * 7.6, Math.cos(a) * 10.4, Math.sin(a) * 10.4);
    }
  },
  elec: (ctx) => {
    ctx.beginPath();
    ctx.arc(0, 3, 2.6, 0, TAU);
    ctx.fill();
    ctx.lineWidth = 2;
    for (const r of [6.5, 11]) {
      ctx.beginPath();
      ctx.arc(0, 3, r, -Math.PI * 0.82, -Math.PI * 0.18);
      ctx.stroke();
    }
    stroke(ctx, 2, 0, 5, -4, 11);
    stroke(ctx, 2, 0, 5, 4, 11);
  },
  crew: (ctx) => {
    ctx.beginPath();
    ctx.arc(0, -5, 4, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-8, 10);
    ctx.bezierCurveTo(-8, -1, 8, -1, 8, 10);
    ctx.closePath();
    ctx.fill();
  },
};
function stroke(ctx: PenCtx, w: number, x0: number, y0: number, x1: number, y1: number): void {
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}
/** 種類の印を中心 (0, 0) に描く */
export function paintStoreGlyph(ctx: PenCtx, cat: StoreCat, c: string): void {
  ctx.save();
  ctx.fillStyle = c;
  ctx.strokeStyle = c;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  GLYPH[cat](ctx);
  ctx.restore();
}

/** 印のテクスチャの 1 辺（画素。24 の印を 4 倍）。画面では setDisplaySize と tint で使う（白で描く） */
const GLYPH_PX = 104;
/** 印の絵が表す大きさ（1 倍の時の論理 px。24 の印の周りに 1 ずつの余白） */
export const STORE_GLYPH_UNITS = 26;
export function storeGlyphKey(cat: StoreCat): string {
  return `tex-store-glyph-${cat}`;
}
/** 種類の印 5 つを 1 回だけ作る（小さいので列に積まない） */
export function ensureStoreGlyphs(scene: Phaser.Scene): void {
  for (const cat of Object.keys(GLYPH) as StoreCat[]) {
    const key = storeGlyphKey(cat);
    if (scene.textures.exists(key)) continue;
    const tex = scene.textures.createCanvas(key, GLYPH_PX, GLYPH_PX);
    if (!tex) continue;
    tex.context.translate(GLYPH_PX / 2, GLYPH_PX / 2);
    tex.context.scale(GLYPH_PX / STORE_GLYPH_UNITS, GLYPH_PX / STORE_GLYPH_UNITS);
    paintStoreGlyph(tex.context, cat, '#ffffff');
    tex.refresh();
  }
}
