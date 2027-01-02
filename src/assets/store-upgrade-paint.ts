// 殴り込みの艦級の強化の印（v0.13.8）: 効きの種類（effect.kind）ごとに 1 枚・26 枚（v0.13.9 の追加装備 15 枚は store-fitting-paint・-heavy・-air、v0.14.0 の魚雷艇の 5 枚は -boat。ここは前からの 6 枚と表と口）。装備の絵と同じ道具と灯り（store-pen。箱 760 × 400・床 340）。
// 遠距離雷撃＝魚雷と距離の弧／応急修理＝当て板と自在スパナ／速射＝並んだ砲弾／超重量弾＝架台の太い徹甲弾／射撃レーダー＝射撃指揮装置の上の網の空中線／搭載機数＝月の前のカタリナ飛行艇（正面）。
// 形は見分けに寄せた推定で、図面の再現ではない。
import type Phaser from 'phaser';
import { RENDER_SCALE } from '../config/game-config';
import { PORT_BAR } from '../config/store-port-config';
import type { RaidAllyEffectKind } from '../core/raid-allies';
import { storePiece, type StoreArtPiece } from './store-art-queue';
import { FITTING_PAINT } from './store-fitting-paint';
import { FITTING_PAINT_AIR } from './store-fitting-paint-air';
import { FITTING_PAINT_BOAT } from './store-fitting-paint-boat';
import { FITTING_PAINT_HEAVY } from './store-fitting-paint-heavy';
import { torpedo } from './store-gear-torpedo';
import { box, disc, dome, dot, GEAR_BOX_H, GEAR_BOX_W, GEAR_FLOOR, glow, INK, lathe, latheV, line, MAT, mat, MOON, paintLayers, plate, poly, rgba, ring, rivets, rod, rr, type ObjectLayers, type PenCtx, type Pt } from './store-pen';

/** 木の架台（x は中心・w は幅） */
function cradle(ctx: PenCtx, x: number, w: number, y0: number): void {
  const p = (dx: number, y: number): Pt => [x + w * dx, y];
  plate(ctx, [p(-0.5, GEAR_FLOOR), p(-0.34, y0 + 10), p(0.34, y0 + 10), p(0.5, GEAR_FLOOR), p(0.32, GEAR_FLOOR), p(0.2, y0 + 30), p(-0.2, y0 + 30), p(-0.32, GEAR_FLOOR)], 0x6b4a2c, { hi: 0.35, lo: 0.7 });
  box(ctx, x - w * 0.46, y0, w * 0.92, 15, 0x80593a, { hi: 0.4, r: 2 });
}

/** 遠距離雷撃: 昇っていく魚雷と、距離の弧と照準の破線 */
function torpedoRange(ctx: PenCtx): void {
  for (const r of [250, 380, 510]) ring(ctx, 150, 300, r, MOON, 5, 0.55, -0.62, -0.08);
  ctx.setLineDash([18, 12]);
  line(ctx, [[150, 300], [720, 118]], MOON, 4, 0.7);
  ctx.setLineDash([]);
  ctx.translate(60, 292);
  ctx.rotate(-0.31);
  torpedo(ctx, 520, 40, { body: MAT.steel, warhead: MAT.bronze, whAt: 0.76, nose: 0.5 });
}

/** 応急修理: 鋲打ちの外板に当て板と自在スパナ */
function hullRepair(ctx: PenCtx): void {
  plate(ctx, [[120, 330], [150, 60], [600, 40], [650, 316]], 0x5b6a78, { hi: 0.38 });
  rivets(ctx, 172, 78, 584, 60, 13, 5);
  rivets(ctx, 146, 312, 626, 300, 14, 5);
  line(ctx, [[386, 50], [392, 322]], INK, 4, 0.6);
  rivets(ctx, 370, 64, 376, 310, 8, 5);
  rivets(ctx, 408, 64, 412, 310, 8, 5);
  ctx.save();
  ctx.translate(300, 190);
  ctx.rotate(-0.1);
  box(ctx, -118, -76, 236, 152, 0x8b98a4, { r: 6, hi: 0.55 });
  for (const s of [-1, 1]) {
    rivets(ctx, -102, s * 62, 102, s * 62, 8, 5);
    rivets(ctx, s * 104, -40, s * 104, 40, 4, 5);
  }
  ctx.restore();
  ctx.translate(520, 214);
  ctx.rotate(-0.72);
  lathe(ctx, [[-170, 15], [120, 15]], MAT.steel);
  ctx.strokeStyle = rgba(0x1a222c, 1);
  ctx.lineWidth = 3;
  ctx.fillStyle = rgba(0x8f9dab, 1);
  ctx.beginPath();
  ctx.arc(150, 0, 46, 0.5, 2 * Math.PI - 0.5);
  ctx.lineTo(150, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  dot(ctx, -186, 0, 26, 0x7b8997);
  ctx.stroke();
  dot(ctx, -186, 0, 12, 0x10161e);
}

/** 速射: 台に並んだ 5 発の砲弾（薬きょう付き） */
function shellRow(ctx: PenCtx): void {
  const tip = dome(110, 34, 27, 0.72).reverse();
  for (let i = 0; i < 5; i++) {
    const x = 156 + i * 112;
    latheV(ctx, [[34, 2], ...tip, [110, 27], [150, 28]], MAT.gun, x);
    latheV(ctx, [[150, 29], [158, 29]], MAT.copper, x);
    latheV(ctx, [[158, 30], [176, 34], [322, 38]], MAT.brass, x);
    latheV(ctx, [[322, 43], [334, 43]], MAT.brass, x);
  }
  box(ctx, 90, 332, 580, 12, 0x46535f);
}

/** 超重量弾: 架台に載った太い徹甲弾（導環 2 本と黄の帯） */
function heavyShell(ctx: PenCtx): void {
  ctx.save();
  ctx.translate(120, 296);
  ctx.rotate(-0.44);
  lathe(ctx, [[0, 58], [10, 66], [40, 66]], MAT.copper);
  lathe(ctx, [[40, 64], [62, 64]], MAT.gun);
  lathe(ctx, [[62, 68], [92, 68]], MAT.copper);
  lathe(ctx, [[92, 65], [290, 65], ...dome(290, 560, 65, 0.66)], MAT.navy);
  lathe(ctx, [[262, 65.6], [286, 65.6]], MAT.yellow);
  ctx.restore();
  cradle(ctx, 250, 130, 300);
}

/** 射撃レーダー: 射撃指揮装置（測距の窓 2 つ）の上の網の空中線と電波の弧 */
function fireRadar(ctx: PenCtx): void {
  plate(ctx, [[250, 340], [280, 236], [480, 236], [510, 340]], 0x4c5a68, { hi: 0.36 });
  box(ctx, 236, 150, 288, 92, 0x5d6c7a, { r: 12, hi: 0.42 });
  for (const x of [284, 474]) {
    disc(ctx, x, 196, 22, 0x1a222c);
    disc(ctx, x, 196, 12, MOON, { hi: 0.8 });
  }
  rivets(ctx, 250, 164, 510, 164, 12, 3);
  ctx.save();
  ctx.translate(380, 92);
  ctx.rotate(-0.05);
  box(ctx, -190, -56, 380, 104, 0x3b4854, { r: 4 });
  for (let r = 0; r < 3; r++) for (let i = 0; i < 14; i++) disc(ctx, -176 + i * 27, -40 + r * 34, 8, 0xa9b7c4);
  ctx.restore();
  rod(ctx, 380, 150, 380, 132, 12, MAT.steel);
  for (const r of [230, 280, 330]) ring(ctx, 380, 96, r, MOON, 5, 0.5, -0.3, 0.12);
}

/** 搭載機数: 月を背にしたカタリナ飛行艇の正面・落ちる爆弾 2 つと照明弾 */
function blackCat(ctx: PenCtx): void {
  const c = 0x52626f;
  const strut = 0x6a7886;
  dot(ctx, 560, 110, 74, 0xe8e3cd, 0.85);
  plate(ctx, [[20, 128], [30, 118], [340, 106], [420, 106], [730, 118], [740, 128], [420, 140], [340, 140]], c, { hi: 0.5, lo: 0.4 });
  plate(ctx, [[352, 138], [408, 138], [402, 184], [358, 184]], c);
  latheV(ctx, [...dome(200, 166, 58, 0.5).reverse(), [200, 58], [230, 52], [262, 30], [280, 4]], mat(c, { spec: 0.4 }), 380);
  rr(ctx, 350, 184, 60, 20, 6, rgba(0xa9c4dc, 1));
  ctx.fillStyle = rgba(0x26303a, 1);
  ctx.fillRect(378, 184, 4, 20);
  for (const s of [-1, 1]) {
    const x = 380 + s * 96;
    disc(ctx, x, 124, 30, 0x4b5866);
    disc(ctx, x, 124, 12, 0x9aa6b2);
    dot(ctx, x, 124, 70, 0xc8d7e6, 0.16); // 回っている推進器
    line(ctx, [[x - 58, 90], [x + 58, 158]], 0xd2dce6, 5, 0.55);
    line(ctx, [[380 + s * 26, 214], [380 + s * 190, 136]], strut, 6);
    line(ctx, [[380 + s * 330, 126], [380 + s * 336, 176]], strut, 5);
    disc(ctx, 380 + s * 336, 184, 14, 0x4b5866, { kx: 1.2 });
  }
  for (const [x, y] of [[250, 300], [330, 320]] as const) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(1.25);
    poly(ctx, [[-40, -12], [-22, -8], [-22, 8], [-40, 12]], rgba(0x3f4b3a, 1));
    lathe(ctx, [[-34, 5], [-22, 11], [16, 13], ...dome(16, 36, 13)], MAT.olive);
    ctx.restore();
  }
  disc(ctx, 566, 316, 20, 0xfff2d0);
  glow(ctx, 566, 316, 70, 0xfff2d0, 0.7);
}

const PAINT: Readonly<Record<RaidAllyEffectKind, ObjectLayers>> = {
  ally_torpedo_range: { body: torpedoRange },
  ally_hull_factor: { body: hullRepair },
  ally_gun_rate: { body: shellRow },
  ally_gun_damage: { body: heavyShell },
  ally_gun_dispersion: { body: fireRadar },
  ally_black_cats: { body: blackCat },
  ...FITTING_PAINT, ...FITTING_PAINT_HEAVY, ...FITTING_PAINT_AIR, ...FITTING_PAINT_BOAT,
};
/** 印 1 枚を描く（760 × 400 の箱。ctx は自分だけの透明な Canvas） */
export function paintUpgrade(ctx: PenCtx, kind: RaidAllyEffectKind): void {
  paintLayers(ctx, PAINT[kind]);
}

/** 印の幅（論理 px＝一番広い札の幅〔config/store-port-config の emblemW〕。狭い画面と段の多い札はこれを縮めて使う） */
export const UPGRADE_ART_W: number = PORT_BAR.emblemW[1];
/** 強化の印（tex-store-up-<種類>。箱の幅 UPGRADE_ART_W） */
export function ensureUpgrade(scene: Phaser.Scene, kind: RaidAllyEffectKind): StoreArtPiece {
  const u = UPGRADE_ART_W / GEAR_BOX_W;
  return storePiece(scene, `up-${kind}`, UPGRADE_ART_W, GEAR_BOX_H * u, Math.max(1, RENDER_SCALE), (ctx) => [() => {
    ctx.scale(u, u);
    paintUpgrade(ctx, kind);
  }]);
}
