// ストアの砲の絵（v0.13.7）: 37mm M4（艇首の台座の上・馬蹄形の弾倉に弾が並ぶ）と 40mm Bofors（受け金と座席・逆ばねの筒・先の開いた消炎器・4 発の挿弾子）。
// 形は見分けの決まり（弾倉の輪・消炎器）に寄せた推定で、図面の再現ではない。箱 760 × 400・床 340。Phaser なし。
import { GEAR_FLOOR as FLOOR, INK, LAMP, MAT, TAU, box, disc, dome, lathe, line, paintLayers, plate, rgba, ring, rivets, rod, rr, spokes, type PenCtx, type PenFill } from './store-pen';

/** 銃身・ばねの斜めの溝 */
function grooves(ctx: PenCtx, x0: number, x1: number, step: number, r: number, slant: number, w: number, a: number): void {
  ctx.strokeStyle = rgba(INK, a);
  ctx.lineWidth = w;
  ctx.beginPath();
  for (let x = x0; x < x1; x += step) { ctx.moveTo(x, -r); ctx.lineTo(x + slant, r); }
  ctx.stroke();
}
/** 弾 1 発（薬きょうと弾。原点は底・+x が先） */
function shell(ctx: PenCtx, len: number, r: number): void {
  lathe(ctx, [[0, r], [len * 0.62, r]], MAT.brass);
  lathe(ctx, [[len * 0.62, r * 0.8], ...dome(len * 0.76, len, r * 0.8, 0.7, 6)], MAT.copper);
}

function gun37(ctx: PenCtx): void {
  // 台座
  plate(ctx, [[250, FLOOR], [300, 226], [372, 226], [422, FLOOR]], 0x4c5a68, { hi: 0.35 });
  box(ctx, 214, FLOOR - 14, 244, 15, 0x3b4854);
  rivets(ctx, 230, FLOOR - 6, 444, FLOOR - 6, 8, 2.4);
  disc(ctx, 336, 214, 34, 0x5d6d7c);
  disc(ctx, 336, 214, 13, 0x2d3843);
  ctx.save();
  ctx.translate(336, 172);
  ctx.rotate(-0.1);
  // 銃身と逆ばねの筒
  lathe(ctx, [[150, 13], [330, 11.5], [372, 11]], MAT.gun);
  lathe(ctx, [[366, 16], [400, 16]], MAT.dark);
  ctx.fillStyle = '#05080c';
  ctx.beginPath();
  ctx.ellipse(400, 0, 3.6, 9, 0, 0, TAU);
  ctx.fill();
  lathe(ctx, [[96, 24], [196, 22]], MAT.steel);
  grooves(ctx, 102, 194, 8, 22, 4, 2.2, 0.42);
  magazine(ctx);
  // 機関部
  box(ctx, -210, -34, 310, 66, 0x475564, { hi: 0.42, r: 6 });
  box(ctx, -196, -24, 120, 38, 0x36424e, { r: 4, hi: 0.2 });
  box(ctx, -60, -26, 130, 22, 0x5a6978, { r: 3 });
  rivets(ctx, -200, 24, 88, 24, 12, 2);
  rod(ctx, -248, -6, -210, -6, 9, MAT.dark);
  lathe(ctx, [[-262, 18], [-246, 18]], MAT.dark);
  // 握り 2 本
  rod(ctx, -160, 30, -186, 92, 7, MAT.wood);
  rod(ctx, -120, 30, -146, 92, 7, MAT.wood);
  ctx.restore();
}
/** 馬蹄形の弾倉: 太い輪の中に、先を外へ向けた弾が放射状に並ぶ */
function magazine(ctx: PenCtx): void {
  const x = -20;
  const y = -54;
  const R = 86;
  const foot = y + 46;
  const arch = (w: number, style: PenFill): void => {
    ctx.lineCap = 'butt';
    ctx.strokeStyle = style;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x - R, foot);
    ctx.arc(x, y, R, Math.PI, 0);
    ctx.lineTo(x + R, foot);
    ctx.stroke();
  };
  const g = ctx.createLinearGradient(x - R, y - R - 22, x + R, y + 38);
  g.addColorStop(0, '#a4afba');
  g.addColorStop(0.35, '#5c6a78');
  g.addColorStop(1, '#1f2933');
  arch(58, '#141b23');
  arch(53, g);
  arch(41, '#1a232c');
  for (let i = 0; i < 13; i++) {
    const a = Math.PI + (Math.PI * (i + 0.5)) / 13;
    ctx.save();
    ctx.translate(x + Math.cos(a) * (R - 19), y + Math.sin(a) * (R - 19));
    ctx.rotate(a);
    shell(ctx, 38, 6.4);
    ctx.restore();
  }
  for (const s of [-1, 1]) {
    for (const q of [10, 28]) {
      ctx.save();
      ctx.translate(x + s * (R - 19), y + q);
      ctx.scale(s, 1);
      shell(ctx, 38, 6.4);
      ctx.restore();
    }
  }
  ring(ctx, x, y, R + 27, LAMP, 2, 0.5, Math.PI * 1.1, Math.PI * 1.62);
}

function gun40(ctx: PenCtx): void {
  // 旋回の輪と台・架
  lathe(ctx, [[196, 17], [484, 17]], MAT.gun, FLOOR - 16);
  box(ctx, 176, FLOOR - 6, 328, 8, 0x36424e);
  rivets(ctx, 206, FLOOR - 16, 474, FLOOR - 16, 13, 2.2);
  plate(ctx, [[262, 324], [286, 196], [330, 176], [392, 196], [424, 324]], 0x4f5e6c, { hi: 0.42 });
  plate(ctx, [[296, 316], [308, 222], [370, 222], [386, 316]], 0x2f3a45, { hi: 0.1 });
  // 座席と手回し
  rod(ctx, 186, 266, 262, 300, 6, MAT.steel);
  box(ctx, 146, 250, 56, 13, 0x6b4a2c, { r: 5 });
  rod(ctx, 140, 206, 152, 252, 5, MAT.steel);
  box(ctx, 126, 176, 18, 40, 0x6b4a2c, { r: 6 });
  spokes(ctx, 232, 236, 27, 5, 0x9fb0be, 5, 0.3);
  spokes(ctx, 440, 262, 23, 5, 0x9fb0be, 5, 0.6);
  // 俯仰の歯の弧
  ring(ctx, 338, 176, 82, 0x7d8d9b, 13, 1, Math.PI * 0.16, Math.PI * 0.6);
  ctx.strokeStyle = rgba(INK, 0.55);
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = Math.PI * (0.17 + 0.026 * i);
    ctx.moveTo(338 + Math.cos(a) * 77, 176 + Math.sin(a) * 77);
    ctx.lineTo(338 + Math.cos(a) * 88, 176 + Math.sin(a) * 88);
  }
  ctx.stroke();
  ctx.save();
  ctx.translate(338, 176);
  ctx.rotate(-0.36);
  gun40Tube(ctx);
  ctx.restore();
  // 照準の輪
  for (const r of [6, 13, 20]) ring(ctx, 236, 150, r, 0xb6c4d0, 2.6);
  line(ctx, [[236, 130], [236, 176], [276, 206]], 0x9fb0be, 3);
  line(ctx, [[216, 150], [256, 150]], 0xb6c4d0, 1.6);
}
/** 40mm の動く所（砲身・機関部・挿弾子） */
function gun40Tube(ctx: PenCtx): void {
  lathe(ctx, [[84, 22], [150, 20], [156, 16], [300, 13], [330, 12]], MAT.gun);
  grooves(ctx, 92, 150, 8.5, 21, 5, 3, 0.5);
  lathe(ctx, [[328, 12], [334, 14], [380, 27], [385, 27]], MAT.dark);
  ctx.fillStyle = '#04070b';
  ctx.beginPath();
  ctx.ellipse(385, 0, 6.5, 25, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = rgba(LAMP, 0.7);
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(385, 0, 6.5, 25, 0, Math.PI * 0.9, Math.PI * 1.7);
  ctx.stroke();
  box(ctx, -118, -40, 210, 78, 0x4c5b69, { r: 8, hi: 0.45 });
  box(ctx, -104, -26, 88, 48, 0x34404b, { r: 5, hi: 0.16 });
  rivets(ctx, -108, 30, 82, 30, 9, 2.2);
  disc(ctx, 30, 2, 25, 0x66768a);
  disc(ctx, 30, 2, 9, 0x2a343f);
  // 装填の口と 4 発の挿弾子 2 つ
  box(ctx, -84, -86, 74, 50, 0x3e4b58, { r: 4 });
  for (let k = 0; k < 2; k++) {
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.translate(-98, -93 - k * 41 - i * 9.6);
      shell(ctx, 78, 4.7);
      ctx.restore();
    }
    rr(ctx, -92, -127 - k * 41, 5, 39, 1, '#aeb9c4', rgba(INK, 0.7), 1);
  }
  rod(ctx, -152, 6, -116, -10, 6, MAT.steel);
}

export function paintGun37(ctx: PenCtx): void {
  paintLayers(ctx, { body: gun37 });
}
export function paintGun40(ctx: PenCtx): void {
  paintLayers(ctx, { body: gun40 });
}
