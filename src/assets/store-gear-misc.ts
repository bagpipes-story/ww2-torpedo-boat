// ストアのほかの品の絵（v0.13.7）: SO レーダー（檣の上の白い覆いと緑の指示器）・歴戦の乗員（金の杯・鉄帽と防塵眼鏡・弾薬箱・消火器＝人は描かない）・
// 絵の無い品の木箱（種類の印を刷った箱。印は store-glyphs）。箱 760 × 400・床 340。
// 指示器の輝点は絵（ゲームの艦の位置ではない）。見分けの決まりに寄せた推定で、図面の再現ではない。Phaser なし。
import type { StoreCat } from '../config/store-gear-config';
import {
  GEAR_FLOOR as FLOOR, INK, LAMP, MAT, TAU, box, disc, dome, glow, latheV, line, paintLayers, plate, rgba, ring, rivets, rod, stencil, type PenCtx,
} from './store-pen';
import { paintStoreGlyph } from './store-glyphs';

export { STORE_GLYPH_UNITS, ensureStoreGlyphs, paintStoreGlyph, storeGlyphKey } from './store-glyphs';

const DOME_X = 222;
const SCOPE_X = 565;
const SCOPE_Y = 176;
const SCOPE_R = 88;
const ECHO = 0x6fe39a;

function radar(ctx: PenCtx): void {
  // 三脚の檣と覆い
  rod(ctx, DOME_X, FLOOR, DOME_X, 120, 11, MAT.steel);
  line(ctx, [[150, FLOOR], [214, 190]], 0x6a7985, 9);
  line(ctx, [[294, FLOOR], [230, 190]], 0x3c4853, 9);
  box(ctx, 128, FLOOR - 8, 190, 9, 0x3b4854);
  box(ctx, 176, 170, 92, 10, 0x55636f);
  line(ctx, [[222, 300], [262, 300], [262, 240]], 0x232c36, 5);
  latheV(ctx, [...dome(68, 14, 84, 0.5).reverse(), [68, 84], [114, 86], [127, 79], [136, 48]], MAT.white, DOME_X);
  ctx.fillStyle = rgba(INK, 0.35);
  ctx.fillRect(DOME_X - 84, 68, 168, 2);
  ctx.fillRect(DOME_X - 86, 112, 172, 2.4);
  rivets(ctx, DOME_X - 78, 119, DOME_X + 78, 119, 13, 1.8);
  // 指示器の箱
  plate(ctx, [[452, FLOOR], [462, 296], [668, 296], [678, FLOOR]], 0x3f4b57, { hi: 0.25 });
  box(ctx, 436, 66, 258, 236, 0x4e5c69, { r: 16, hi: 0.4 });
  for (const y of [82, 286]) rivets(ctx, 453, y, 677, y, 2, 3);
  disc(ctx, SCOPE_X, SCOPE_Y, SCOPE_R + 14, 0x232c36, { hi: 0.25 });
  scope(ctx);
  for (const x of [472, 658]) disc(ctx, x, 278, 11, 0x9aa6b2);
}
/** 緑の指示器: 距離の輪・掃引の筋と尾・輝点 3 つ */
function scope(ctx: PenCtx): void {
  const sweep = -0.9;
  ctx.save();
  ctx.translate(SCOPE_X, SCOPE_Y);
  const g = ctx.createRadialGradient(0, 0, 4, 0, 0, SCOPE_R);
  g.addColorStop(0, '#1f7548');
  g.addColorStop(0.6, '#0d402a');
  g.addColorStop(1, '#041410');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, SCOPE_R, 0, TAU);
  ctx.fill();
  ctx.save();
  ctx.clip();
  for (let i = 0; i < 26; i++) {
    ctx.fillStyle = rgba(0x7dffb0, 0.011 * (26 - i));
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, SCOPE_R, sweep - i * 0.045, sweep - (i - 1) * 0.045);
    ctx.closePath();
    ctx.fill();
  }
  for (const r of [30, 59, 87]) ring(ctx, 0, 0, r, ECHO, 1.4, 0.42);
  line(ctx, [[-SCOPE_R, 0], [SCOPE_R, 0]], ECHO, 1, 0.3);
  line(ctx, [[0, -SCOPE_R], [0, SCOPE_R]], ECHO, 1, 0.3);
  line(ctx, [[0, 0], [SCOPE_R * Math.cos(sweep), SCOPE_R * Math.sin(sweep)]], 0xc8ffdc, 2.8, 0.95);
  for (const [x, y] of [[36, -36], [52, -18], [-28, -50]] as const) {
    glow(ctx, x, y, 19, 0x9dffc4, 0.85);
    ring(ctx, x, y, 7, 0xd5ffe4, 2.6);
  }
  ctx.restore();
  ring(ctx, 0, 0, SCOPE_R + 6, LAMP, 2.5, 0.35, Math.PI * 1.02, Math.PI * 1.6);
  ctx.restore();
}
/** 覆いから左右へ広がる電波の弧と、指示器の緑の照り */
function radarFront(ctx: PenCtx): void {
  for (const [r, a] of [[122, 0.6], [154, 0.4], [188, 0.24]] as const) {
    for (const s of [0, Math.PI]) ring(ctx, DOME_X, 76, r, ECHO, 4, a, s - 0.4, s + 0.4);
  }
  glow(ctx, SCOPE_X, SCOPE_Y, 160, 0x4fe08a, 0.22);
}

function crew(ctx: PenCtx): void {
  cup(ctx);
  ammoBox(ctx);
  helmet(ctx, 566, 250);
  extinguisher(ctx);
}
/** 金の杯（後ろの中央） */
function cup(ctx: PenCtx): void {
  ctx.save();
  ctx.translate(382, 34);
  const g = ctx.createLinearGradient(0, 0, 0, 90);
  g.addColorStop(0, '#ffe59a');
  g.addColorStop(1, '#6b4a12');
  ctx.lineWidth = 12;
  ctx.strokeStyle = g;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(s * 70, 14);
    ctx.bezierCurveTo(s * 134, 8, s * 122, 82, s * 54, 78);
    ctx.stroke();
  }
  latheV(ctx, [[0, 78], [7, 78], [10, 74], [50, 66], [84, 46], [104, 19], [118, 12], [166, 12], [174, 27], [186, 46]], MAT.gold);
  star(ctx, 0, 42, 19, rgba(0x8a5f10, 0.9));
  star(ctx, -1.2, 40.6, 17, rgba(0xfff0c0, 0.92));
  box(ctx, -62, 186, 124, 30, 0x3a2a18, { r: 3 });
  box(ctx, -78, 214, 156, 92, 0x2c2014, { r: 3 });
  ctx.restore();
}
function star(ctx: PenCtx, x: number, y: number, r: number, c: string): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const q = i % 2 ? r * 0.42 : r;
    ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  ctx.closePath();
  ctx.fillStyle = c;
  ctx.fill();
}
/** 弾薬箱と、口から垂れる弾の帯 */
function ammoBox(ctx: PenCtx): void {
  box(ctx, 78, 238, 214, 102, 0x59614a, { r: 6, hi: 0.4 });
  box(ctx, 70, 224, 230, 22, 0x666f55, { r: 4, hi: 0.4 });
  rivets(ctx, 92, 326, 278, 326, 7, 2.4);
  stencil(ctx, 'CAL .50', 184, 292, 25, 0xf0e6b8, 0.7);
  for (let i = 0; i < 13; i++) {
    const x = 112 + i * 14.5;
    const y = 212 - Math.sin((i / 12) * Math.PI) * 28 + (i > 9 ? (i - 9) * 20 : 0);
    latheV(ctx, [[y - 46, 1.8], [y - 31, 4.3], [y - 24, 4.8]], MAT.copper, x);
    latheV(ctx, [[y - 24, 5.6], [y + 20, 6.4]], MAT.brass, x);
    ctx.fillStyle = rgba(0x1b232c, 0.95);
    ctx.fillRect(x - 7, y - 8, 14, 8);
  }
}
/** 鉄帽と防塵眼鏡 */
function helmet(ctx: PenCtx, x: number, y: number): void {
  ctx.beginPath();
  ctx.moveTo(x - 100, y + 44);
  ctx.bezierCurveTo(x - 104, y - 60, x - 56, y - 98, x, y - 98);
  ctx.bezierCurveTo(x + 58, y - 98, x + 102, y - 56, x + 98, y + 42);
  ctx.bezierCurveTo(x + 40, y + 66, x - 44, y + 66, x - 100, y + 44);
  ctx.closePath();
  const g = ctx.createRadialGradient(x - 40, y - 62, 8, x, y - 10, 128);
  g.addColorStop(0, '#dcd6b0');
  g.addColorStop(0.28, '#808866');
  g.addColorStop(0.75, '#363d2c');
  g.addColorStop(1, '#141a12');
  ctx.fillStyle = g;
  ctx.fill();
  const sag = (y0: number, y1: number, half: number, c: string, w: number): void => {
    ctx.lineCap = 'round';
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x - half, y + y0);
    ctx.bezierCurveTo(x - 50, y + y1, x + 50, y + y1, x + half, y + y0);
    ctx.stroke();
  };
  sag(46, 76, 112, '#444b36', 12);
  sag(41.5, 71, 111, rgba(LAMP, 0.4), 3);
  sag(8, 34, 101, '#1a1712', 14);
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.translate(x + s * 35, y + 15);
    ctx.scale(1, 0.82);
    disc(ctx, 0, 0, 33, 0x2a231a);
    const q = ctx.createLinearGradient(-20, -20, 18, 22);
    q.addColorStop(0, '#ffe6b0');
    q.addColorStop(0.4, '#b5803a');
    q.addColorStop(1, '#2a1a0c');
    ctx.fillStyle = q;
    ctx.beginPath();
    ctx.arc(0, 0, 24.5, 0, TAU);
    ctx.fill();
    line(ctx, [[-13, -10], [-2, -17]], 0xffffff, 3.4, 0.85);
    ctx.restore();
  }
  box(ctx, x - 96, 312, 200, 28, 0x6b4a2c, { r: 3 });
}
/** 消火器（赤い筒と管） */
function extinguisher(ctx: PenCtx): void {
  latheV(ctx, [...dome(196, 172, 25, 0.5).reverse(), [196, 25], [340, 25]], MAT.red, 706);
  latheV(ctx, [[232, 25.6], [262, 25.6]], MAT.white, 706);
  latheV(ctx, [[158, 7], [174, 9]], MAT.brass, 706);
  rod(ctx, 700, 160, 734, 152, 5, MAT.dark);
  ctx.strokeStyle = '#12181f';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(698, 164);
  ctx.bezierCurveTo(664, 190, 672, 250, 676, 286);
  ctx.stroke();
}

/** 種類の印を刷った木箱（自分の絵の無い品。新しい品はここから始まる） */
function crate(ctx: PenCtx, cat: StoreCat): void {
  const x = 190;
  const y = 88;
  const w = 380;
  const h = 252;
  plate(ctx, [[x, y], [x + 46, y - 44], [x + w + 46, y - 44], [x + w, y]], 0x8a6238, { hi: 0.5, lo: 0.3 });
  plate(ctx, [[x + w, y], [x + w + 46, y - 44], [x + w + 46, y + h - 44], [x + w, y + h]], 0x4a3018, { hi: 0.1, lo: 0.6 });
  for (let i = 0; i < 5; i++) box(ctx, x, y + i * 50.4, w, 50, i % 2 ? 0x74502c : 0x7d5832, { r: 1, hi: 0.28, lo: 0.45 });
  for (const q of [x, x + w - 44]) {
    box(ctx, q, y, 44, h, 0x86602f, { r: 1, hi: 0.4, lo: 0.5 });
    rivets(ctx, q + 22, y + 16, q + 22, y + h - 16, 5, 3);
  }
  for (const q of [y + 26, y + h - 40]) { // 鉄の帯
    box(ctx, x - 3, q, w + 6, 13, 0x4a5561, { r: 1, hi: 0.45, lo: 0.4 });
    plate(ctx, [[x + w + 3, q], [x + w + 47, q - 44], [x + w + 47, q - 31], [x + w + 3, q + 13]], 0x2c343d, { hi: 0.2 });
  }
  // 印: 白い刷り（下に焦げ茶の影）
  for (const [d, c, a] of [[3, 0x241709, 1], [0, 0xdccda6, 1]] as const) {
    ctx.save();
    ctx.translate(x + w / 2 + d, y + h / 2 + d);
    ctx.scale(7, 7);
    paintStoreGlyph(ctx, cat, rgba(c, a));
    ctx.restore();
  }
}

export function paintRadar(ctx: PenCtx): void {
  paintLayers(ctx, { body: radar, front: radarFront });
}
export function paintCrew(ctx: PenCtx): void {
  paintLayers(ctx, { body: crew, back: (c) => glow(c, 380, 170, 200, 0xe0a83a, 0.5, 168) });
}
export function paintCrate(ctx: PenCtx, cat: StoreCat): void {
  paintLayers(ctx, { body: (c) => crate(c, cat) });
}
