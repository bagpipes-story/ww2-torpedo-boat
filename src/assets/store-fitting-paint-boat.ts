// 殴り込みの魚雷艇の補強の印 5 枚（v0.14.0）: 機関の整備・大型煙幕・Mk 13 魚雷は任務の装備と同じ絵（store-gear-machines・store-gear-torpedo。品は別＝同じ物を殴り込みで新しく買う）、
// 船体の補強（操舵室に留めた鋼の板）とロケット弾（8 連装の発射機と飛び出す 1 発）は新しい絵。箱・灯り・見分けの決まりは store-fitting-paint と同じ。形は見分けに寄せた推定で、図面の再現ではない。Phaser なし。
import type { RaidBoatEffectKind } from '../core/raid-boat-effects';
import { ENGINE_LAYERS, SMOKE_LAYERS } from './store-gear-machines';
import { MK13_LAYERS } from './store-gear-torpedo';
import { box, disc, dome, dot, GEAR_FLOOR, glow, INK, lathe, line, MAT, plate, poly, rgba, ring, rivets, rod, type ObjectLayers, type PenCtx, type Pt } from './store-pen';

/** ボルトで留めた鋼の板 1 枚（左上の角と大きさ） */
function steelPlate(ctx: PenCtx, x: number, y: number, w: number, h: number): void {
  const cut = 18;
  const p: Pt[] = [[x + cut, y], [x + w - cut, y], [x + w, y + cut], [x + w, y + h - cut], [x + w - cut, y + h], [x + cut, y + h], [x, y + h - cut], [x, y + cut]];
  poly(ctx, p.map(([a, b]) => [a + 7, b + 9] as const), rgba(INK, 0.5)); // 板の影（厚み）
  plate(ctx, p, 0x8b98a4, { hi: 0.55, lw: 2 });
  for (const dy of [20, h - 20]) rivets(ctx, x + 24, y + dy, x + w - 24, y + dy, Math.max(2, Math.round(w / 62)), 6);
}

/** 船体の補強: 木の船体と操舵室に鋼の板を 3 枚。板が止めた弾の跡が 2 つ */
const hull: ObjectLayers = {
  body: (ctx) => {
    // 操舵室
    plate(ctx, [[250, 190], [286, 66], [560, 66], [586, 190]], 0x53626f, { hi: 0.42 });
    box(ctx, 272, 50, 306, 20, 0x66757f, { r: 5, hi: 0.5 });
    for (const x of [312, 396, 480]) plate(ctx, [[x, 130], [x + 8, 88], [x + 62, 88], [x + 66, 130]], 0x16202a, { hi: 0.2 });
    // 木の船体（張った板の継ぎ目）
    plate(ctx, [[40, 196], [724, 186], [690, 320], [124, GEAR_FLOOR]], 0x4a5a52, { hi: 0.36, lo: 0.72 });
    for (let i = 1; i < 5; i++) line(ctx, [[46 + i * 18, 198 + i * 27], [716 - i * 7, 188 + i * 26]], INK, 2.4, 0.45);
    line(ctx, [[36, 194], [728, 184]], 0xa9b7c4, 7, 0.85);
    steelPlate(ctx, 176, 210, 190, 104);
    steelPlate(ctx, 388, 206, 212, 104);
    steelPlate(ctx, 300, 138, 232, 50);
    for (const [x, y] of [[258, 268], [520, 244]] as const) {
      disc(ctx, x, y, 17, 0x59656f, { hi: 0.2 });
      dot(ctx, x + 2, y + 2, 10, 0x1a222b);
      ring(ctx, x, y, 19, 0xd6e0e8, 2.4, 0.7, -2.4, 0.2);
    }
  },
  front: (ctx) => {
    for (const [x, y] of [[258, 268], [520, 244]] as const) glow(ctx, x, y, 46, 0xffb765, 0.35);
  },
};

/** ロケット弾 1 発（軸は右向き・頭が右。長さ 210・太さ 26） */
function rocket(ctx: PenCtx, r: number): void {
  lathe(ctx, [[0, r * 0.7], [10, r], [132, r]], MAT.olive);
  lathe(ctx, [[132, r * 1.04], [142, r * 1.04]], MAT.yellow);
  lathe(ctx, [[142, r], [162, r], ...dome(162, 214, r, 0.66)], MAT.steel);
}

/** ロケット弾: 4 本 × 2 段の発射機を斜め上へ向け、上の段から 1 発が火を引いて出る */
const rockets: ObjectLayers = {
  body: (ctx) => {
    box(ctx, 196, 318, 250, 22, 0x46535f, { r: 4, hi: 0.4 });
    plate(ctx, [[262, 320], [292, 226], [356, 226], [384, 320]], 0x55636f, { hi: 0.42 });
    ctx.save();
    ctx.translate(150, 296);
    ctx.rotate(-0.44);
    for (let row = 1; row >= 0; row--) {
      for (let i = 0; i < 4; i++) {
        const y = -18 - row * 58 - i * 11;
        const x = i * 16 + row * 22;
        lathe(ctx, [[x, 23], [x + 306, 23]], i === 0 ? MAT.steel : MAT.gun, y);
        disc(ctx, x + 306, y, 22, 0x0d141b, { kx: 0.36, hi: 0.25 });
      }
    }
    box(ctx, 62, -132, 22, 142, 0x7a8894, { r: 3, hi: 0.5 });
    box(ctx, 226, -132, 22, 142, 0x7a8894, { r: 3, hi: 0.5 });
    ctx.restore();
    ctx.save();
    ctx.translate(520, 96);
    ctx.rotate(-0.44);
    rocket(ctx, 20);
    ctx.restore();
    rod(ctx, 318, 232, 330, 196, 12, MAT.steel);
  },
  back: (ctx) => {
    for (const [x, y, r, a] of [[448, 128, 46, 0.5], [410, 148, 58, 0.34], [360, 176, 66, 0.2]] as const) dot(ctx, x, y, r, 0xb9c6d2, a);
  },
  front: (ctx) => {
    line(ctx, [[516, 99], [438, 134]], 0xffb04a, 20, 0.9);
    line(ctx, [[516, 99], [468, 121]], 0xfff3d2, 10, 0.95);
    glow(ctx, 496, 108, 96, 0xffb765, 0.75);
  },
};

export const FITTING_PAINT_BOAT: Readonly<Record<RaidBoatEffectKind, ObjectLayers>> = {
  pt_engine: ENGINE_LAYERS, pt_smoke: SMOKE_LAYERS, pt_torpedo: MK13_LAYERS, pt_hull: hull, pt_rocket: rockets,
};
