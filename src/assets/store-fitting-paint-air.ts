// 殴り込みの追加装備の印のうち水上機母艦の 3 枚（v0.13.9）: 対水上レーダー・魚雷艇の誘導・1,000 ポンド爆弾と、機と煙の部品（VT 信管の絵も使う）。箱・灯り・見分けの決まりは store-fitting-paint と同じ。
// 形は見分けに寄せた推定で、図面の再現ではない。Phaser なし。
import type { RaidFittingEffect } from '../core/raid-allies';
import { waves, type FittingPictures } from './store-fitting-paint';
import { TAU, disc, dome, dot, glow, INK, LAMP, lathe, line, MAT, mat, plate, poly, rgba, ring, rivets, rod, type ObjectLayers, type PenCtx } from './store-pen';

/** ブラックキャット（暗い灰青。戦闘の絵と同じ色味で、縁の光で見せる） */
const CAT = 0x5d6f7e;

/** 横から見た飛行艇（艇首は +x・翼の中央が原点・全長 約 420） */
export function flyingBoat(ctx: PenCtx): void {
  // 胴（底は船の形）と尾
  plate(ctx, [[-222, 20], [-150, 18], [40, 26], [150, 30], [196, 44], [204, 62], [176, 84], [90, 96], [10, 98], [-60, 74], [-160, 46]], CAT, { hi: 0.5, lo: 0.6 });
  plate(ctx, [[-228, 24], [-240, -58], [-204, -60], [-168, 22]], CAT, { hi: 0.5 });
  plate(ctx, [[-260, -8], [-180, -8], [-172, 6], [-256, 6]], 0x7b8d9c, { hi: 0.5 });
  // 翼（横から＝厚い板）と支柱・発動機
  plate(ctx, [[-6, -12], [30, -12], [36, 30], [-12, 30]], CAT);
  plate(ctx, [[-86, -30], [70, -36], [104, -26], [96, -10], [-84, -10]], 0x7f92a1, { hi: 0.6, lo: 0.4 });
  disc(ctx, 98, -26, 24, 0x4a5763, { kx: 0.8 });
  line(ctx, [[122, -78], [122, 28]], 0xdfe8ef, 7, 0.85);
  // 窓
  disc(ctx, -44, 40, 22, 0xa9c4dc, { hi: 0.9 });
  plate(ctx, [[120, 30], [160, 32], [158, 50], [118, 48]], 0xa9c4dc, { hi: 0.7 });
}

/** 斜め上から見た水上機（下に浮きが 1 つ。k は大きさ。敵の機＝赤い丸） */
export function floatplane(ctx: PenCtx, k: number): void {
  ctx.scale(k, k);
  const c = 0x86917f;
  plate(ctx, [[-110, 52], [74, 60], [104, 46], [66, 36], [-100, 40]], 0xa0ab9c, { hi: 0.5 });
  line(ctx, [[-40, 44], [-30, 12]], 0x9aa694, 8);
  line(ctx, [[34, 40], [26, 12]], 0x9aa694, 8);
  plate(ctx, [[-118, -8], [70, -20], [108, -4], [84, 14], [-40, 18], [-116, 6]], c, { hi: 0.55 });
  plate(ctx, [[-124, -2], [-134, -44], [-108, -44], [-88, -4]], c, { hi: 0.5 });
  plate(ctx, [[-20, -40], [70, -46], [66, -30], [-18, -24]], 0xaab5a6, { hi: 0.6 });
  line(ctx, [[-2, -26], [4, 0]], 0x9aa694, 6);
  line(ctx, [[52, -30], [50, 0]], 0x9aa694, 6);
  disc(ctx, 106, -4, 15, 0x39433c);
  dot(ctx, -52, 0, 17, 0xd8402f);
}

/** 砕けた砲弾の煙（橙の芯） */
export function burst(ctx: PenCtx, x: number, y: number, r: number): void {
  for (const [dx, dy, k, c] of [[-0.62, 0.28, 0.6, 0x2a3038], [0.6, 0.3, 0.62, 0x2a3038], [0.1, 0.5, 0.66, 0x3a424c], [-0.3, -0.34, 0.6, 0x4b545f], [0.42, -0.3, 0.56, 0x4b545f]] as const) disc(ctx, x + dx * r, y + dy * r, r * k, c, { hi: 0.35, lw: 0.5 });
  glow(ctx, x, y, r * 1.15, 0xff8a2a, 1);
  for (let i = 0; i < 8; i++) {
    const a = (i * TAU) / 8 + 0.35;
    line(ctx, [[x + Math.cos(a) * r * 0.4, y + Math.sin(a) * r * 0.4], [x + Math.cos(a) * r * 1.35, y + Math.sin(a) * r * 1.35]], 0xffd08a, 6, 0.9);
  }
  dot(ctx, x, y, r * 0.3, 0xfff3d0);
}

/** 対水上レーダー: 飛行艇の艇首と翼の下の八木空中線・海を掃く緑の扇と輝点 */
const catRadar: ObjectLayers = {
  body: (ctx) => {
    plate(ctx, [[20, 22], [330, 10], [372, 26], [352, 48], [20, 66]], 0x7f92a1, { hi: 0.6 });
    plate(ctx, [[110, 60], [160, 58], [168, 116], [102, 116]], CAT);
    plate(ctx, [[20, 112], [230, 104], [330, 118], [384, 150], [392, 186], [356, 222], [250, 250], [20, 262]], CAT, { hi: 0.5, lo: 0.6 });
    plate(ctx, [[196, 108], [288, 112], [284, 146], [190, 146]], 0xa9c4dc, { hi: 0.8, lo: 0.3 });
    line(ctx, [[238, 108], [238, 146]], CAT, 8);
    disc(ctx, 350, 164, 27, 0xb8d2e8, { hi: 0.9 });
    line(ctx, [[20, 204], [330, 216]], INK, 6, 0.5);
    // 八木空中線（軸 1 本と短い棒 4 本）
    rod(ctx, 268, 78, 440, 78, 8, MAT.steel);
    line(ctx, [[286, 50], [286, 78]], 0xaeb9c4, 9);
    [0, 1, 2, 3].forEach((i) => line(ctx, [[318 + i * 38, 78 - (34 - i * 5)], [318 + i * 38, 78 + (34 - i * 5)]], 0xf2f7fa, 9));
  },
  back: (ctx) => {
    ctx.save();
    ctx.translate(430, 100);
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = rgba(0x3fe08a, 0.1 + i * 0.06);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 276, -0.24 + i * 0.12, -0.12 + i * 0.12);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  },
  front: (ctx) => {
    for (const r of [120, 196, 268]) ring(ctx, 430, 100, r, 0x9dffc4, 7, 0.75, -0.24, 0.72);
    for (const [x, y] of [[606, 108], [592, 200]] as const) {
      glow(ctx, x, y, 34, 0xc6ffdc, 0.9);
      dot(ctx, x, y, 13, 0xf0fff6);
    }
  },
};

/** 魚雷艇の誘導: 上の飛行艇と下の魚雷艇を結ぶ無線の弧・間に吊られた照明の星 */
const catCall: ObjectLayers = {
  body: (ctx) => {
    ctx.save();
    ctx.translate(238, 80);
    ctx.scale(0.86, 0.86);
    flyingBoat(ctx);
    ctx.restore();
    // 魚雷艇（横から・右へ走る）
    plate(ctx, [[346, 206], [706, 184], [676, 232], [626, 262], [360, 262]], 0x8fc0e8, { hi: 0.4, lo: 0.6 });
    plate(ctx, [[476, 200], [492, 160], [566, 158], [590, 194]], 0xa9d0ef, { hi: 0.5 });
    ctx.fillStyle = rgba(0x1a2632, 1);
    ctx.fillRect(506, 170, 62, 13);
    line(ctx, [[504, 158], [498, 108]], 0xcfe0ee, 8);
    line(ctx, [[366, 202], [472, 190]], 0x5d6d7c, 19); // 魚雷
    for (const [x, y, a] of [[238, 156, 0.1], [498, 104, Math.PI + 0.1]] as const) waves(ctx, x, y, [60, 108], 0xffd76a, a, a + 1, 13);
  },
  back: (ctx) => {
    poly(ctx, [[356, 262], [352, 240], [214, 262], [196, 276], [640, 276], [690, 262]], rgba(0xdcefff, 0.8)); // 白い航跡
    glow(ctx, 470, 270, 280, 0x3f86bf, 0.6, 36);
  },
  front: (ctx) => {
    glow(ctx, 636, 78, 74, 0xfff2d0, 1);
    dot(ctx, 636, 78, 17, 0xffffff);
    line(ctx, [[636, 24], [636, 132]], 0xffffff, 6, 0.8);
    line(ctx, [[580, 78], [692, 78]], 0xffffff, 6, 0.8);
  },
};

/** 1,000 ポンド爆弾: 翼の下の架台に吊られた太い爆弾 */
const catBomb: ObjectLayers = {
  body: (ctx) => {
    plate(ctx, [[20, 12], [640, 4], [706, 26], [650, 50], [20, 62]], 0x7f92a1, { hi: 0.6, lo: 0.4 });
    rivets(ctx, 60, 50, 620, 40, 9, 5);
    plate(ctx, [[250, 54], [470, 50], [450, 84], [270, 84]], 0x4a5763, { hi: 0.5 });
    for (const x of [292, 428]) rod(ctx, x, 78, x, 112, 9, MAT.steel);
    ctx.save();
    ctx.translate(64, 184);
    // 尾の箱びれ
    plate(ctx, [[0, -78], [104, -56], [104, 56], [0, 78]], 0x5a6247, { hi: 0.5 });
    plate(ctx, [[0, -78], [34, -72], [34, 72], [0, 78]], 0x3d4431, { hi: 0.4 });
    line(ctx, [[0, 0], [112, 0]], INK, 8, 0.6);
    const olive = mat(0x6f7a4c, { spec: 0.5 });
    lathe(ctx, [[92, 20], [170, 66], [214, 80], [430, 80], ...dome(430, 560, 80, 0.56)], olive);
    for (const x of [232, 470]) lathe(ctx, [[x, 81], [x + 22, 81]], MAT.yellow);
    lathe(ctx, [[556, 18], [592, 12]], MAT.brass);
    line(ctx, [[222, -52], [440, -52]], LAMP, 7, 0.45);
    ctx.restore();
  },
};

/** 水上機母艦の 3 枚 */
export const FITTING_PAINT_AIR = {
  ally_cat_radar: catRadar, ally_cat_call: catCall, ally_cat_bomb: catBomb,
} as const satisfies Partial<FittingPictures<RaidFittingEffect['kind']>>;
