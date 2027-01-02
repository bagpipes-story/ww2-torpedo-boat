// ストアの機関と器材の絵（v0.13.7）: 増設燃料タンク（木の架台の筒形の槽・赤い帯・給油の口・管と予備の缶）・高オクタンの機関（12 気筒の列・赤い覆い・銅の排気管・真鍮の燃料の管）・
// 大型煙幕発生器（黄の帯の筒・弁の輪・噴き口と白い煙）。見分けの決まりに寄せた推定（図面の再現ではない）。箱 760 × 400・床 340。Phaser なし。
import {
  GEAR_BOX_W, GEAR_FLOOR as FLOOR, INK, LAMP, MAT, TAU, box, disc, dome, lathe, latheV, line, mix, paintLayers, plate, posterRng, rgba, ring, rivets, rod, spokes, stencil, type Material, type ObjectLayers, type PenCtx,
} from './store-pen';

/** 木の架台 1 つ（y0 で受ける） */
function trestle(ctx: PenCtx, x: number, w: number, y0: number): void {
  plate(ctx, [[x - w * 0.5, FLOOR], [x - w * 0.34, y0 + 10], [x + w * 0.34, y0 + 10], [x + w * 0.5, FLOOR], [x + w * 0.32, FLOOR], [x + w * 0.2, y0 + 30], [x - w * 0.2, y0 + 30], [x - w * 0.32, FLOOR]], 0x6b4a2c, { hi: 0.35, lo: 0.7 });
  box(ctx, x - w * 0.46, y0, w * 0.92, 15, 0x80593a, { hi: 0.4, lo: 0.6, r: 2 });
}
/** 計器（白い盤と赤い針） */
function dial(ctx: PenCtx, x: number, y: number, r: number, a: number): void {
  disc(ctx, x, y, r, 0xd8dee4, { hi: 0.5 });
  ring(ctx, x, y, r, 0x1a222c, 3);
  line(ctx, [[x, y], [x + Math.cos(a) * r * 0.72, y + Math.sin(a) * r * 0.72]], 0xb02418, 2.4);
}
/** 筒の胴を締める帯 */
function band(ctx: PenCtx, x: number, w: number, r: number, y: number, m: Material): void {
  lathe(ctx, [[x, r], [x + w, r]], m, y);
}
/** 太い管（下地・色・上の照り） */
function hose(ctx: PenCtx, path: (dx: number, dy: number) => void, w: number, c: number): void {
  ctx.lineCap = 'round';
  for (const [k, col, d] of [[1, mix(c, INK, 0.75), 0], [0.7, c, 0], [0.18, mix(c, LAMP, 0.6), -w * 0.18]] as const) {
    ctx.strokeStyle = rgba(col, 1);
    ctx.lineWidth = w * k;
    ctx.beginPath();
    path(d, d);
    ctx.stroke();
  }
}

function fuelTank(ctx: PenCtx): void {
  // 後ろの予備の缶
  latheV(ctx, [[206, 45], [340, 45]], MAT.red, 640);
  for (const y of [246, 296]) latheV(ctx, [[y, 47], [y + 5, 47]], MAT.red, 640);
  ctx.beginPath();
  ctx.ellipse(640, 206, 45, 11, 0, 0, TAU);
  ctx.fillStyle = '#c0584a';
  ctx.fill();
  ctx.strokeStyle = '#3a100c';
  ctx.lineWidth = 2;
  ctx.stroke();
  disc(ctx, 624, 205, 6, 0x9aa6b2, { kx: 1.5 });
  trestle(ctx, 200, 110, 268);
  trestle(ctx, 440, 110, 268);
  const y = 184;
  const r = 92;
  lathe(ctx, [...dome(84, 46, r, 0.55).reverse(), [84, r], [556, r], ...dome(556, 594, r, 0.55)], MAT.navy, y);
  for (const x of [84, 240, 400, 556]) { // 溶接の継ぎ目
    ctx.fillStyle = rgba(INK, 0.45);
    ctx.fillRect(x - 1, y - r, 2, 2 * r);
    ctx.fillStyle = rgba(LAMP, 0.25);
    ctx.fillRect(x + 1.4, y - r, 1, r * 1.1);
  }
  for (const x of [186, 426]) {
    band(ctx, x, 24, r + 4, y, MAT.steel);
    rivets(ctx, x + 12, y - r * 0.72, x + 12, y + r * 0.6, 5, 2);
  }
  band(ctx, 288, 60, r + 0.6, y, MAT.red);
  stencil(ctx, 'GASOLINE', 505, y + 4, 21, 0xeaf2f8, 0.8);
  // 給油の口と蓋
  latheV(ctx, [[76, 17], [104, 17]], MAT.brass, 318);
  latheV(ctx, [[60, 26], [78, 26]], MAT.brass, 318);
  line(ctx, [[296, 60], [340, 60]], 0xffe9b8, 2.4, 0.9);
  hose(ctx, (dx, dy) => { ctx.moveTo(556 + dx, y - 40 + dy); ctx.bezierCurveTo(690 + dx, y - 120 + dy, 730 + dx, 150 + dy, 712 + dx, 330 + dy); }, 15, 0x3c4a58);
  disc(ctx, 560, y - 38, 13, 0xb98634);
  dial(ctx, 122, y - 8, 24, -0.8);
}

/** 気筒の間（6 つの列） */
const CYL = 71;
function engine(ctx: PenCtx): void {
  // 木の台
  for (const x of [190, 540]) plate(ctx, [[x - 40, FLOOR], [x - 18, 262], [x + 18, 262], [x + 40, FLOOR], [x + 24, FLOOR], [x + 8, 286], [x - 8, 286], [x - 24, FLOOR]], 0x6b4a2c, { hi: 0.3 });
  box(ctx, 120, FLOOR - 8, 500, 9, 0x54402a);
  // 奥の気筒の列（V 型の向こう側。赤い覆いだけ見える）
  lathe(ctx, [[176, 12], [182, 16], [606, 16], [612, 12]], MAT.red, 74);
  // 下の箱
  plate(ctx, [[132, 206], [600, 206], [612, 236], [584, 282], [150, 282], [122, 236]], 0x5c6a78, { hi: 0.4 });
  rivets(ctx, 150, 216, 586, 216, 17, 2.4);
  for (let i = 0; i < 6; i++) box(ctx, 158 + i * CYL, 232, 52, 32, 0x46535f, { r: 6, hi: 0.2 });
  // 手前の気筒の列（冷えひれ）
  plate(ctx, [[152, 116], [584, 116], [594, 206], [142, 206]], 0x7c8a97, { hi: 0.5, lo: 0.55 });
  for (let i = 0; i < 6; i++) {
    const x = 160 + i * CYL;
    box(ctx, x, 128, 60, 74, 0x6b7985, { r: 5, hi: 0.4 });
    for (let k = 0; k < 4; k++) {
      ctx.fillStyle = rgba(INK, 0.32);
      ctx.fillRect(x + 6, 142 + k * 14, 48, 3);
      ctx.fillStyle = rgba(LAMP, 0.2);
      ctx.fillRect(x + 6, 145 + k * 14, 48, 1.3);
    }
  }
  // 赤い覆い
  lathe(ctx, [[138, 18], [145, 23], [591, 23], [598, 18]], MAT.red, 106);
  for (let i = 0; i < 7; i++) lathe(ctx, [[150 + i * CYL, 24.4], [157 + i * CYL, 24.4]], MAT.steel, 106);
  exhausts(ctx);
  blower(ctx);
  // 減速の歯車箱と軸
  lathe(ctx, [[598, 54], [636, 46], [646, 31], [676, 31]], MAT.steel, 218);
  lathe(ctx, [[676, 46], [692, 46]], MAT.dark, 218);
  rivets(ctx, 684, 184, 684, 252, 5, 2.4);
  // 真鍮の燃料の管（気筒ごとに枝）
  for (let i = 0; i < 6; i++) line(ctx, [[190 + i * CYL, 48 + Math.abs(i - 2.2) * 2], [190 + i * CYL, 86]], 0xc58a38, 3.6);
  hose(ctx, (dx, dy) => { ctx.moveTo(126 + dx, 58 + dy); ctx.bezierCurveTo(200 + dx, 36 + dy, 420 + dx, 40 + dy, 580 + dx, 62 + dy); }, 7, 0xd79a42);
}
/** 斜め下へ向く銅の排気管 6 本（口の縁が熱で光る） */
function exhausts(ctx: PenCtx): void {
  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.translate(190 + i * CYL, 174);
    ctx.rotate(0.62);
    lathe(ctx, [[0, 14], [48, 13]], MAT.copper);
    ctx.beginPath();
    ctx.ellipse(48, 0, 5.4, 13, 0, 0, TAU);
    ctx.fillStyle = '#2a0f06';
    ctx.fill();
    ctx.strokeStyle = rgba(0xffb070, 0.95);
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.restore();
  }
}
/** 過給機の丸い箱と吸い込みの箱 */
function blower(ctx: PenCtx): void {
  disc(ctx, 98, 190, 64, 0x77858f, { hi: 0.55 });
  disc(ctx, 98, 190, 40, 0x55636f);
  disc(ctx, 98, 190, 15, 0x9aa6b2);
  for (let i = 0; i < 10; i++) {
    const a = (i * TAU) / 10;
    rivets(ctx, 98 + Math.cos(a) * 52, 190 + Math.sin(a) * 52, 0, 0, 1, 2.6);
  }
  rod(ctx, 92, 130, 92, 78, 22, MAT.steel);
  box(ctx, 58, 46, 68, 36, 0x55636f, { r: 6 });
  rod(ctx, 126, 66, 170, 78, 11, MAT.navy);
}

const SMOKE_Y = 206;
function smokeBody(ctx: PenCtx, word: boolean): void {
  const y = SMOKE_Y;
  const r = 82;
  trestle(ctx, 120, 90, 276);
  trestle(ctx, 262, 90, 276);
  lathe(ctx, [...dome(74, 38, r, 0.5).reverse(), [74, r], [306, r], ...dome(306, 338, r, 0.5)], MAT.olive, y);
  for (const x of [98, 188, 280]) band(ctx, x, 14, r + 3.5, y, MAT.steel);
  band(ctx, 124, 26, r + 0.6, y, MAT.yellow);
  if (word) stencil(ctx, 'SMOKE', 237, y + 6, 26, 0xf1f5f8, 0.82);
  // 弁と噴き口
  rod(ctx, 330, y - 24, 392, y - 40, 16, MAT.brass);
  rod(ctx, 388, y - 39, 428, y - 49, 23, MAT.gun);
  rod(ctx, 354, y - 30, 346, y - 86, 6, MAT.steel);
  spokes(ctx, 345, y - 94, 28, 5, 0xc4442f, 6);
  dial(ctx, 72, y - 34, 20, -2.4);
}
/** 煙の玉 1 つ（左上が明るい） */
function puff(ctx: PenCtx, x: number, y: number, r: number, a: number, c: number): void {
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.38, r * 0.05, x, y, r);
  g.addColorStop(0, rgba(mix(c, LAMP, 0.35), a));
  g.addColorStop(0.5, rgba(mix(c, 0x4a5c70, 0.42), a * 0.8));
  g.addColorStop(1, rgba(0x2a3a4c, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}
/** 噴き口から右へ広がる煙（箱の外へは出ない）。物の下へ重ねるので手前の玉から順に描く */
const PLUME: readonly (readonly [x: number, y: number, r: number, a: number])[] = (() => {
  const rnd = posterRng(41);
  const out: (readonly [number, number, number, number])[] = [];
  for (let i = 0; i < 64; i++) {
    const t = i / 64;
    const x = 424 + 268 * t ** 0.9 + (rnd() - 0.5) * 34;
    const r = 17 + 68 * t * (0.55 + rnd() * 0.6);
    const y = Math.max(r * 0.98, 158 - 62 * t + (rnd() - 0.5) * 168 * t);
    out.push([Math.min(x, GEAR_BOX_W - r), y, r, 0.42 * (1 - 0.35 * t)]);
  }
  return out.reverse();
})();
function smokeBack(ctx: PenCtx): void {
  for (const [x, y, r, a] of PLUME) puff(ctx, x, y, r, a, 0xdfe8f0);
}
function smokeFront(ctx: PenCtx): void {
  const rnd = posterRng(43);
  for (let i = 0; i < 16; i++) puff(ctx, 434 + i * 7 + rnd() * 10, 154 - i * 2.4 + (rnd() - 0.5) * 20, 12 + i * 2.3, 0.5, 0xf2f6fa);
}

export function paintFuelTank(ctx: PenCtx): void {
  paintLayers(ctx, { body: fuelTank });
}
/** 機関と煙幕の層（殴り込みの強化の印も同じ絵＝assets/store-fitting-paint-boat。v0.14.0） */
export const ENGINE_LAYERS: ObjectLayers = { body: engine };
export const SMOKE_LAYERS: ObjectLayers = { body: (c) => smokeBody(c, true), back: smokeBack, front: smokeFront };
export function paintEngine(ctx: PenCtx): void {
  paintLayers(ctx, ENGINE_LAYERS);
}
export function paintSmoke(ctx: PenCtx): void {
  paintLayers(ctx, SMOKE_LAYERS);
}
/** 艇の上の絵（艇尾へ噴くように左右を返して置く＝字を描かない） */
export function paintSmokeFitted(ctx: PenCtx): void {
  paintLayers(ctx, { body: (c) => smokeBody(c, false), back: smokeBack, front: smokeFront });
}
