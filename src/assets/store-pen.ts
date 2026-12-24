// ストアの絵のペン（v0.13.7）: 装備・艇・強化の印を Canvas 2D で「灯りの下の物」に描く道具（外部の画像を使わない。CLAUDE.md §2「アート」）。
// 光は左上の暖かい作業灯・下から海の冷たい照り返し。丸い物は lathe（旋盤の形＝軸に沿った [位置, 半径]）、板は plate・box、棒は rod、丸は disc。
// 物の絵は 760 × 400 の箱・床の線 y 340 で描く（呼ぶ側が ctx.scale で大きさを替える）。仕上げの縁の光は rimLight（自分だけの透明な Canvas の上で）。
// 確保は絵を作る時だけ（1 回）。乱数は posterRng（種から）。Phaser なし。
import type { PosterGradient } from '../config/title-poster-types';
import { glow, mix, posterRng, rgba } from './poster-scene';
import type { Material, PenCanvas, PenCtx, PenFill, Pt } from './store-pen-types';

export { glow, mix, posterRng, rgba };
export type { Material, PenCtx, PenFill, Pt } from './store-pen-types';

export const TAU = Math.PI * 2;
/** 物の絵の箱（760 × 400）と床の線 */
export const [GEAR_BOX_W, GEAR_BOX_H, GEAR_FLOOR] = [760, 400, 340] as const;

/** 物に当たる灯り・海の照り返し・影 */
export const LAMP = 0xffe2b0;
export const MOON = 0x8fc8ff;
export const INK = 0x05090f;
/** 艇と桟橋に当たる作業灯（物の灯りより橙）と縁の冷たい光 */
export const WORK_LAMP = 0xffc98a;
export const COOL_RIM = 0xa9c8e6;

interface MatOpts { spec?: number; dark?: number; bounce?: number }
/** 地の色から、丸い物の上から下への色の並びを作る */
export function mat(base: number, o: MatOpts = {}): Material {
  const spec = o.spec ?? 0.55;
  const dark = o.dark ?? 0.8;
  const low = mix(base, INK, dark);
  return [
    [0, mix(base, INK, 0.45)], [0.07, mix(base, LAMP, spec * 0.55)], [0.17, mix(base, LAMP, spec)], [0.27, mix(base, LAMP, spec * 0.3)], [0.42, base],
    [0.66, mix(base, INK, dark * 0.62)], [0.86, low], [0.95, mix(low, MOON, o.bounce ?? 0.22)], [1, mix(base, INK, dark * 0.95)],
  ];
}
export const MAT = {
  steel: mat(0x6f7f90, { spec: 0.6 }), gun: mat(0x3d4855, { spec: 0.42 }), dark: mat(0x222b36, { spec: 0.3 }), navy: mat(0x566a7c, { spec: 0.42 }),
  brass: mat(0xb98634, { spec: 0.75, dark: 0.7 }), bronze: mat(0x8d6a45, { spec: 0.6 }), copper: mat(0xa8562f, { spec: 0.55 }), gold: mat(0xd9a520, { spec: 0.8, dark: 0.62 }),
  red: mat(0x9c3328, { spec: 0.42 }), olive: mat(0x5c6248, { spec: 0.4 }), yellow: mat(0xc09a2c, { spec: 0.6 }), white: mat(0xb9c4cc, { spec: 0.5, dark: 0.7 }), wood: mat(0x6b4a2c, { spec: 0.35 }),
} as const satisfies Record<string, Material>;

/** 今の拡大（1 単位が何画素か。細かく刻みすぎないため） */
export function penScale(ctx: PenCtx): number {
  const m = ctx.getTransform();
  return Math.max(0.05, Math.hypot(m.a, m.b));
}

/** x の軸の旋盤の形（pts は [x, 半径]）。1 本の色の並びを帯ごとに半径へ伸ばす */
export function lathe(ctx: PenCtx, pts: readonly Pt[], m: Material, y = 0): void {
  const g = ctx.createLinearGradient(0, -1, 0, 1);
  for (const [t, c] of m) g.addColorStop(t, rgba(c, 1));
  const k = penScale(ctx);
  const step = Math.max(1.2, 0.9 / k); // 小さい絵は粗く。半径がほとんど変わらない所も粗く（段が 0.35 画素を超えない）
  const lap = step + 0.4;
  ctx.save();
  ctx.translate(0, y);
  ctx.fillStyle = g;
  let first = true;
  for (let i = 1; i < pts.length; i++) {
    const [x0, r0] = pts[i - 1]!;
    const [x1, r1] = pts[i]!;
    const n = Math.max(1, Math.min(Math.ceil(Math.abs(x1 - x0) / step), Math.ceil((Math.abs(r1 - r0) * k) / 0.35)));
    const w = (x1 - x0) / n;
    for (let s = 0; s < n; s++) {
      const r = r0 + ((r1 - r0) * (s + 0.5)) / n;
      if (r <= 0) continue;
      const back = first ? 0 : lap;
      first = false;
      ctx.save();
      ctx.scale(1, r);
      ctx.fillRect(x0 + w * s - back, -1, w + back, 2);
      ctx.restore();
    }
  }
  ctx.restore();
}
/** 立っている旋盤の形（pts は [y, 半径]・x は軸） */
export function latheV(ctx: PenCtx, pts: readonly Pt[], m: Material, x = 0): void {
  ctx.save();
  ctx.translate(x, 0);
  ctx.transform(0, 1, 1, 0, 0, 0);
  lathe(ctx, pts, m);
  ctx.restore();
}
/** 半径 r（a）から 0（b）へ丸く閉じる並び。k が小さいほど角ばる */
export function dome(a: number, b: number, r: number, k = 0.5, n = 14): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    out.push([a + (b - a) * t, r * (1 - t ** (1 / k)) ** k]);
  }
  return out;
}

/** 閉じた多角形（色を渡せば塗り・縁も） */
export function poly(ctx: PenCtx, pts: readonly Pt[], fill?: PenFill, stroke?: string, lw = 1): void {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i]!;
    if (i > 0) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  }
  ctx.closePath();
  paintPath(ctx, fill, stroke, lw);
}
/** 角の丸い四角（色を渡せば塗り・縁も） */
export function rr(ctx: PenCtx, x: number, y: number, w: number, h: number, r: number, fill?: PenFill, stroke?: string, lw = 1): void {
  const q = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + q, y);
  ctx.arcTo(x + w, y, x + w, y + h, q);
  ctx.arcTo(x + w, y + h, x, y + h, q);
  ctx.arcTo(x, y + h, x, y, q);
  ctx.arcTo(x, y, x + w, y, q);
  ctx.closePath();
  paintPath(ctx, fill, stroke, lw);
}
function paintPath(ctx: PenCtx, fill: PenFill | undefined, stroke: string | undefined, lw: number): void {
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

interface PlateOpts { hi?: number; lo?: number; skew?: number; edge?: number; lw?: number }
/** 平らな板（上が明るい） */
export function plate(ctx: PenCtx, p: readonly Pt[], base: number, o: PlateOpts = {}): void {
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const [, y] of p) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const hi = o.hi ?? 0.3;
  const g = ctx.createLinearGradient(0, y0, o.skew ?? 0, y1);
  g.addColorStop(0, rgba(mix(base, LAMP, hi), 1));
  g.addColorStop(0.18, rgba(mix(base, LAMP, hi * 0.35), 1));
  g.addColorStop(1, rgba(mix(base, INK, o.lo ?? 0.62), 1));
  poly(ctx, p, g, rgba(mix(base, INK, 0.8), o.edge ?? 0.9), o.lw ?? 1.2);
}
interface BoxOpts extends PlateOpts { r?: number; top?: number }
/** 箱の面（左上が明るい・上の縁に灯り） */
export function box(ctx: PenCtx, x: number, y: number, w: number, h: number, base: number, o: BoxOpts = {}): void {
  const r = o.r ?? 3;
  const hi = o.hi ?? 0.3;
  const g = ctx.createLinearGradient(x, y, x + (o.skew ?? w * 0.2), y + h);
  g.addColorStop(0, rgba(mix(base, LAMP, hi), 1));
  g.addColorStop(0.25, rgba(mix(base, LAMP, hi * 0.25), 1));
  g.addColorStop(1, rgba(mix(base, INK, o.lo ?? 0.62), 1));
  rr(ctx, x, y, w, h, r, g, rgba(mix(base, INK, 0.82), 0.95), o.lw ?? 1.2);
  ctx.fillStyle = rgba(LAMP, o.top ?? 0.35);
  ctx.fillRect(x + r, y + 1, w - 2 * r, 1.3);
}
/** 折れ線（色は数） */
export function line(ctx: PenCtx, pts: readonly Pt[], c: number, w: number, a = 1, cap: 'round' | 'butt' = 'round'): void {
  ctx.strokeStyle = rgba(c, a);
  ctx.lineWidth = w;
  ctx.lineCap = cap;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i]!;
    if (i > 0) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  }
  ctx.stroke();
}
/** 2 点の間の丸い棒 */
export function rod(ctx: PenCtx, x0: number, y0: number, x1: number, y1: number, r: number, m: Material): void {
  ctx.save();
  ctx.translate(x0, y0);
  ctx.rotate(Math.atan2(y1 - y0, x1 - x0));
  lathe(ctx, [[0, r], [Math.hypot(x1 - x0, y1 - y0), r]], m);
  ctx.restore();
}
interface DiscOpts { hi?: number; kx?: number; lw?: number }
/** 丸いふくらみ（左上に照り） */
export function disc(ctx: PenCtx, x: number, y: number, r: number, base: number, o: DiscOpts = {}): void {
  const low = mix(base, INK, 0.7);
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.42, r * 0.08, x, y, r);
  g.addColorStop(0, rgba(mix(base, LAMP, o.hi ?? 0.6), 1));
  g.addColorStop(0.4, rgba(base, 1));
  g.addColorStop(0.9, rgba(low, 1));
  g.addColorStop(1, rgba(mix(low, MOON, 0.25), 1));
  ctx.beginPath();
  ctx.ellipse(x, y, r * (o.kx ?? 1), r, 0, 0, TAU);
  paintPath(ctx, g, rgba(INK, 0.7), o.lw ?? 1);
}
/** 塗った丸・輪 */
export function dot(ctx: PenCtx, x: number, y: number, r: number, c: number, a = 1): void {
  ctx.fillStyle = rgba(c, a);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}
export function ring(ctx: PenCtx, x: number, y: number, r: number, c: number, w: number, a = 1, a0 = 0, a1 = TAU): void {
  ctx.strokeStyle = rgba(c, a);
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.arc(x, y, r, a0, a1);
  ctx.stroke();
}
/** 2 点の間に n 個の鋲 */
export function rivets(ctx: PenCtx, x0: number, y0: number, x1: number, y1: number, n: number, r = 1.5): void {
  for (let i = 0; i < n; i++) {
    const t = n > 1 ? i / (n - 1) : 0;
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t;
    dot(ctx, x + 0.5, y + 0.7, r, INK, 0.6);
    dot(ctx, x - 0.2, y - 0.3, r * 0.6, LAMP, 0.42);
  }
}
/** 手回しの輪 */
export function spokes(ctx: PenCtx, x: number, y: number, r: number, n: number, c = 0x9aa6b2, w = 3, a0 = 0): void {
  ring(ctx, x, y, r, INK, w + 2, 0.8);
  for (let i = 0; i < n; i++) {
    const a = a0 + (i * TAU) / n;
    line(ctx, [[x, y], [x + r * Math.cos(a), y + r * Math.sin(a)]], mix(c, INK, 0.35), w * 0.8);
  }
  ring(ctx, x, y, r, c, w);
  ring(ctx, x, y, r + w * 0.15, LAMP, w * 0.4, 0.6, Math.PI * 1.05, Math.PI * 1.7);
  disc(ctx, x, y, r * 0.2, c);
}
/** 刷り込みの字（物に付いた英字の印だけ＝画面の文ではない） */
export function stencil(ctx: PenCtx, s: string, x: number, y: number, px: number, c: number, a = 0.8): void {
  ctx.font = `bold ${px}px Menlo, Consolas, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = rgba(c, a);
  ctx.fillText(s, x, y);
}
/** 上の作業灯に照らされた平らな面の色（艇・桟橋・軌道） */
export function flatG(ctx: PenCtx, y0: number, y1: number, c: number): PosterGradient {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, rgba(mix(c, WORK_LAMP, 0.3), 1));
  g.addColorStop(0.35, rgba(c, 1));
  g.addColorStop(1, rgba(mix(c, 0x000000, 0.55), 1));
  return g;
}

let scratch: PenCanvas | null = null;
/** 縁の光を作る下書きの Canvas（使い回し。DOM の無い試験では null） */
function scratchOf(w: number, h: number): PenCtx | null {
  scratch ??= (globalThis as unknown as { document?: { createElement(tag: 'canvas'): PenCanvas } }).document?.createElement('canvas') ?? null;
  if (!scratch) return null;
  if (scratch.width < w) scratch.width = w;
  if (scratch.height < h) scratch.height = h;
  return scratch.getContext('2d');
}
/** 下書きの Canvas を手放す（ストアを出る時） */
export function dropPenScratch(): void {
  if (scratch) scratch.width = scratch.height = 0;
  scratch = null;
}
/**
 * 絵の縁のうち (dx, dy) を向く側に光を足す（ctx の Canvas は物だけの透明な層であること。dx・dy は画素）。
 * 形 − 形を (−dx, −dy) へずらした物 ＝ 縁。色を付けて足し算で重ねる。
 */
export function rimLight(ctx: PenCtx, dx: number, dy: number, c: number, a: number): void {
  const cv = ctx.canvas;
  const w = cv.width;
  const h = cv.height;
  const q = scratchOf(w, h);
  if (!q) return;
  q.setTransform(1, 0, 0, 1, 0, 0);
  q.globalCompositeOperation = 'source-over';
  q.clearRect(0, 0, w, h);
  q.drawImage(cv, 0, 0);
  q.globalCompositeOperation = 'destination-out';
  q.drawImage(cv, -dx, -dy);
  q.globalCompositeOperation = 'source-in';
  q.fillStyle = rgba(c, a);
  q.fillRect(0, 0, w, h);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(q.canvas, 0, 0, w, h, 0, 0, w, h);
  ctx.restore();
}

/** 物の絵の 3 つの層: 物・後ろの光や煙（下へ）・前の光（上へ） */
export interface ObjectLayers {
  body: (ctx: PenCtx) => void;
  back?: (ctx: PenCtx) => void;
  front?: (ctx: PenCtx) => void;
  /** 縁の光の太さ（箱の単位） */
  rim?: number;
}
/** 物を描いて仕上げる（物 → 縁の光 2 つ〔暖かい灯り・冷たい月〕→ 後ろの層を下へ → 前の層）。back は手前から奥の順に描く（下へ重なる） */
export function paintLayers(ctx: PenCtx, o: ObjectLayers): void {
  ctx.save();
  o.body(ctx);
  ctx.restore();
  const e = Math.max(0.8, (o.rim ?? 1.7) * penScale(ctx));
  rimLight(ctx, -e, -e, LAMP, 0.34);
  rimLight(ctx, e * 1.3, -e * 0.5, MOON, 0.55);
  ctx.save();
  ctx.globalCompositeOperation = 'destination-over';
  o.back?.(ctx);
  ctx.restore();
  o.front?.(ctx);
}
