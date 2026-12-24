// 殴り込みの追加装備の印のうち重巡と戦艦の 6 枚（v0.13.9）: 即応弾・排水ポンプ・VT 信管・水中防御・両用砲指揮装置・応急電源。箱・灯り・見分けの決まりは store-fitting-paint と同じ。
// 形は見分けに寄せた推定で、図面の再現ではない。Phaser なし。
import type { RaidFittingEffect } from '../core/raid-allies';
import { burst, floatplane } from './store-fitting-paint-air';
import { waves, type FittingPictures } from './store-fitting-paint';
import { box, disc, dome, dot, glow, INK, lathe, latheV, line, MAT, plate, poly, rgba, rivets, rod, rr, spokes, type ObjectLayers, type PenCtx, type Pt } from './store-pen';

/** 即応弾: 枠に立てた 5 インチ砲弾 4 発と、空へ向いた 2 連装の両用砲 */
const readyAmmo: ObjectLayers = {
  body: (ctx) => {
    rod(ctx, 500, 150, 676, 14, 15, MAT.steel);
    rod(ctx, 548, 186, 724, 50, 15, MAT.steel);
    plate(ctx, [[392, 318], [402, 146], [470, 92], [592, 108], [640, 196], [640, 318]], 0x71818f, { hi: 0.5, lo: 0.6 });
    plate(ctx, [[592, 108], [640, 196], [640, 318], [598, 318]], 0x48555f, { hi: 0.3 });
    box(ctx, 430, 168, 66, 84, 0x35414c, { r: 6, hi: 0.2 });
    rivets(ctx, 414, 296, 588, 296, 6, 6);
    for (let i = 0; i < 4; i++) {
      const x = 74 + i * 82;
      latheV(ctx, [[26, 2], ...dome(94, 26, 27, 0.72).reverse(), [94, 27], [142, 28]], MAT.steel, x);
      latheV(ctx, [[142, 30], [152, 30]], MAT.copper, x);
      latheV(ctx, [[152, 31], [318, 34]], MAT.brass, x);
    }
    box(ctx, 26, 196, 340, 18, 0x4c5966, { hi: 0.5 });
    box(ctx, 26, 306, 340, 18, 0x4c5966, { hi: 0.4 });
  },
};

/** 排水ポンプ: 赤い持ち運びのポンプと、舷の外へ水を吐くホース */
const pump: ObjectLayers = {
  body: (ctx) => {
    box(ctx, 70, 292, 300, 18, 0x46535f);
    disc(ctx, 142, 200, 78, 0x8d2f26, { hi: 0.5 });
    disc(ctx, 142, 200, 40, 0x3a4550);
    spokes(ctx, 142, 200, 58, 5, 0xc3ccd4, 9);
    box(ctx, 196, 106, 160, 176, 0xa8372b, { r: 14, hi: 0.5 });
    for (const y of [136, 162, 188]) line(ctx, [[214, y], [338, y]], INK, 8, 0.55);
    box(ctx, 222, 66, 58, 46, 0x59687a, { r: 6, hi: 0.5 });
    // ホース（太い布の管）と筒先
    const hose = (c: number, w: number, a = 1): void => {
      ctx.strokeStyle = rgba(c, a);
      ctx.lineWidth = w;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(340, 226);
      ctx.quadraticCurveTo(452, 250, 440, 140);
      ctx.quadraticCurveTo(434, 62, 508, 60);
      ctx.stroke();
    };
    hose(INK, 46, 0.9);
    hose(0xcdbf98, 36);
    hose(0xf2e6c4, 9, 0.6);
    rod(ctx, 498, 60, 560, 74, 17, MAT.brass);
  },
  front: (ctx) => {
    // 吐く水（白い芯の太い弧と飛沫）
    const jet = (c: number, w: number, a: number): void => {
      ctx.strokeStyle = rgba(c, a);
      ctx.lineWidth = w;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(566, 76);
      ctx.quadraticCurveTo(676, 102, 690, 250);
      ctx.stroke();
    };
    jet(0x4fa8e6, 46, 0.55);
    jet(0x9fd8ff, 28, 0.9);
    jet(0xf2fbff, 11, 0.95);
    for (const [x, y, r] of [[618, 150, 9], [726, 170, 9], [640, 214, 11], [736, 236, 10], [606, 232, 7]] as const) dot(ctx, x, y, r, 0xcfeeff, 0.95);
    glow(ctx, 690, 262, 84, 0xbfe6ff, 0.75, 40);
  },
};

/** VT 信管: 電波を出す砲弾の頭と、すぐそばで砕けた煙に傾く水上機 */
const shipAa: ObjectLayers = {
  body: (ctx) => {
    ctx.save();
    ctx.translate(36, 300);
    ctx.rotate(-0.62);
    lathe(ctx, [[0, 60], [22, 66], [46, 66]], MAT.copper);
    lathe(ctx, [[46, 63], [150, 63], ...dome(150, 246, 63, 0.86).slice(0, 10)], MAT.steel);
    lathe(ctx, [[214, 38], [256, 25], [292, 8]], MAT.gold);
    ctx.restore();
    waves(ctx, 272, 132, [48, 88, 128], 0xffd76a, -1.3, 0.05, 13);
    ctx.save();
    ctx.translate(574, 100);
    ctx.rotate(-0.2);
    floatplane(ctx, 1.12);
    ctx.restore();
  },
  back: (ctx) => glow(ctx, 566, 90, 190, 0x6fa8d8, 0.5, 120),
  front: (ctx) => burst(ctx, 508, 232, 50),
};

/** 水中防御: 海の中の船体の断面・舷の内に 4 枚の縦の壁・一番外で止まる爆発・明るい中は無事 */
const torpedoHits: ObjectLayers = {
  body: (ctx) => {
    const hull: Pt[] = [[158, 34], [652, 34], [652, 206], [630, 244], [584, 266], [226, 266], [180, 244], [158, 206]];
    poly(ctx, hull, rgba(0x10212f, 1));
    ctx.save();
    ctx.beginPath();
    hull.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.clip();
    // 左右の 4 つの室（外から 破れた室・海水・油・空き）と、中の明るい 2 層
    const room = (x: number, w: number, c: number): void => {
      ctx.fillStyle = rgba(c, 1);
      ctx.fillRect(x, 30, w, 240);
    };
    ([0x5a2410, 0x1f659a, 0x4a3d24, 0x17293a] as const).forEach((c, i) => {
      room(166 + i * 38, 38, c);
      room(606 - i * 38, 38, i === 0 ? 0x17293a : c);
    });
    const g = ctx.createLinearGradient(0, 30, 0, 260);
    g.addColorStop(0, '#ffe4a6');
    g.addColorStop(1, '#9a6a26');
    ctx.fillStyle = g;
    ctx.fillRect(322, 30, 166, 240);
    line(ctx, [[322, 128], [488, 128]], 0x5c4520, 11, 1, 'butt');
    line(ctx, [[322, 232], [488, 232]], 0x5c4520, 11, 1, 'butt');
    for (let i = 1; i <= 4; i++) for (const x of [166 + i * 38 + 4, 644 - i * 38 - 4]) line(ctx, [[x, 26], [x, 270]], i === 4 ? 0xeef4f8 : 0xa9bac8, i === 4 ? 15 : 9, 1, 'butt');
    ctx.restore();
    poly(ctx, hull, undefined, rgba(0xa9bccb, 1), 15);
    box(ctx, 300, 4, 210, 28, 0x71818f, { r: 6, hi: 0.5 });
  },
  back: (ctx) => {
    // 海（喫水線から下）
    for (const [y, h, c, a] of [[86, 190, 0x2f86c2, 0.75], [83, 8, 0xbfe4ff, 0.95]] as const) {
      const g = ctx.createLinearGradient(14, 0, 746, 0);
      for (const [t, k] of [[0, 0], [0.16, 1], [0.84, 1], [1, 0]] as const) g.addColorStop(t, rgba(c, a * k));
      ctx.fillStyle = g;
      ctx.fillRect(14, y, 732, h);
    }
  },
  front: (ctx) => {
    glow(ctx, 146, 176, 140, 0xff7a1e, 1);
    star(ctx, 144, 174, 100, 40, 9, 0xffa52e);
    star(ctx, 144, 174, 60, 26, 9, 0xfff0c0);
  },
};
/** 尖った爆発の形 */
function star(ctx: PenCtx, x: number, y: number, r0: number, r1: number, n: number, c: number): void {
  const p: Pt[] = [];
  for (let i = 0; i < 2 * n; i++) {
    const r = i % 2 === 0 ? r0 * (0.8 + 0.2 * Math.cos(i * 2.1)) : r1;
    const a = (i * Math.PI) / n - 0.3;
    p.push([x + r * Math.cos(a), y + r * Math.sin(a)]);
  }
  poly(ctx, p, rgba(c, 1));
}

/** 上から見た艦（艦首は右の x1・艦尾は丸い） */
function plan(ctx: PenCtx, x0: number, x1: number, y: number, b: number, fill: string, stroke: string, lw: number): void {
  const L = x1 - x0;
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.quadraticCurveTo(x0 + L * 0.8, y - b * 0.92, x0 + L * 0.56, y - b);
  ctx.lineTo(x0 + L * 0.3, y - b);
  ctx.quadraticCurveTo(x0, y - b * 0.86, x0, y);
  ctx.quadraticCurveTo(x0, y + b * 0.86, x0 + L * 0.3, y + b);
  ctx.lineTo(x0 + L * 0.56, y + b);
  ctx.quadraticCurveTo(x0 + L * 0.8, y + b * 0.92, x1, y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lw;
  ctx.stroke();
}
const FOE = [rgba(0x7d2b23, 1), rgba(0xff9a84, 1)] as const;
/** 両用砲指揮装置: 上から見た戦艦・主砲は大きい艦へ太い 1 本、両用砲は別の小さい艦へ細い 3 本 */
const secondBattery: ObjectLayers = {
  body: (ctx) => {
    plan(ctx, 26, 474, 134, 68, rgba(0x86b6de, 1), rgba(0x1b2c3b, 1), 7);
    plan(ctx, 104, 398, 134, 38, rgba(0x5f8cb2, 1), rgba(0x2c4a63, 1), 4);
    for (const [x, d] of [[112, -1], [308, 1], [370, 1]] as const) {
      for (const s of [-10, 0, 10]) line(ctx, [[x, 134 + s], [x + d * 54, 134 + s]], 0x1a2632, 6);
      disc(ctx, x, 134, 25, 0xaecbe2);
    }
    box(ctx, 184, 110, 80, 48, 0xcfe1ef, { r: 8, hi: 0.4 });
    for (const x of [172, 222, 272]) for (const y of [84, 184]) disc(ctx, x, y, 14, 0xe4eef6);
    plan(ctx, 496, 730, 48, 30, ...FOE, 8);
    plan(ctx, 566, 716, 232, 20, ...FOE, 7);
  },
  front: (ctx) => {
    ctx.setLineDash([44, 18]);
    line(ctx, [[424, 112], [560, 56]], 0xffc66b, 19, 1, 'butt');
    ctx.setLineDash([26, 12]);
    [172, 222, 272].forEach((x, i) => line(ctx, [[x + 14, 196 - i * 3], [592 + i * 22, 244 - i * 11]], 0xfff0c0, 6.5, 1, 'butt'));
    ctx.setLineDash([]);
    glow(ctx, 566, 52, 50, 0xffb03c, 0.95);
    dot(ctx, 566, 52, 11, 0xfff0d0);
    glow(ctx, 616, 232, 40, 0xffe0a0, 0.95);
  },
};

/** 応急電源: 小さなディーゼル発電機・太い電線・電気の印の付いた砲塔の配電箱 */
const power: ObjectLayers = {
  body: (ctx) => {
    box(ctx, 30, 292, 370, 20, 0x3d4954);
    box(ctx, 44, 120, 206, 172, 0x5f7a52, { r: 10, hi: 0.45 });
    for (let i = 0; i < 4; i++) box(ctx, 56 + i * 48, 78, 36, 48, 0x8b98a4, { r: 6, hi: 0.55 });
    rod(ctx, 72, 76, 72, 20, 12, MAT.gun);
    line(ctx, [[62, 160], [232, 160]], INK, 7, 0.5);
    lathe(ctx, [[250, 84], [364, 84]], MAT.steel, 206);
    for (const x of [278, 306, 334]) line(ctx, [[x, 126], [x, 286]], INK, 8, 0.6, 'butt');
    disc(ctx, 366, 206, 30, 0x2d3843, { kx: 0.5 });
    // 電線
    const wire = (c: number, w: number): void => {
      ctx.strokeStyle = rgba(c, 1);
      ctx.lineWidth = w;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(376, 206);
      ctx.quadraticCurveTo(470, 316, 500, 190);
      ctx.quadraticCurveTo(512, 150, 548, 156);
      ctx.stroke();
    };
    wire(INK, 26);
    wire(0xc7762c, 17);
    box(ctx, 540, 34, 152, 216, 0x59687a, { r: 12, hi: 0.5 });
    rr(ctx, 560, 54, 112, 176, 8, rgba(0x18222c, 1));
  },
  front: (ctx) => {
    glow(ctx, 616, 140, 130, 0xffcf4a, 0.75);
    poly(ctx, [[640, 58], [580, 152], [614, 152], [592, 226], [656, 124], [620, 124]], rgba(0xffe27a, 1), rgba(0xfff8dc, 1), 4);
    dot(ctx, 90, 146, 9, 0x8dffa8);
  },
};

/** 重巡と戦艦の 6 枚 */
export const FITTING_PAINT_HEAVY = {
  ally_ready_ammo: readyAmmo, ally_pump: pump, ally_ship_aa: shipAa, ally_torpedo_hits: torpedoHits, ally_second_battery: secondBattery, ally_power: power,
} as const satisfies Partial<FittingPictures<RaidFittingEffect['kind']>>;
