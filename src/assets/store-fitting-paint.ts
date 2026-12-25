// 殴り込みの追加装備の印のうち駆逐艦と軽巡の 6 枚（v0.13.9。ユーザーの要望 2026-12-24「…追加装備を各３つ足してそれぞれ５つの追加装備があるようにしてください」）: 水中聴音・CIC 戦闘指揮所・大型弾頭・
// 無閃光火薬・星弾・Mk 8 レーダー。装備の絵と同じ道具と灯り（store-pen。箱 760 × 400・床 340）で、札では幅 94〜118 px＝太い形だけ・見分けの所は y 260 より上（下は値の行の暗がりに入る）・x 690 まで。
// 形は見分けに寄せた推定で、図面の再現ではない。重巡と戦艦は store-fitting-paint-heavy、水上機母艦は store-fitting-paint-air。Phaser なし。
import type { RaidFittingEffect } from '../core/raid-allies';
import { torpedo } from './store-gear-torpedo';
import { TAU, box, disc, dome, dot, glow, INK, LAMP, lathe, latheV, line, MAT, plate, poly, rgba, ring, rivets, rod, type ObjectLayers, type PenCtx, type Pt } from './store-pen';

export type FittingPictures<K extends RaidFittingEffect['kind']> = Readonly<Record<K, ObjectLayers>>;

/** 電波か音の弧 n 本（中心から遠いほど薄い） */
export function waves(ctx: PenCtx, x: number, y: number, rs: readonly number[], c: number, a0: number, a1: number, w = 11): void {
  rs.forEach((r, i) => ring(ctx, x, y, r, c, w, 0.95 - (0.45 * i) / Math.max(1, rs.length - 1), a0, a1));
}

/** 水中聴音: 艦首の下の丸い覆いから 3 本の弧・その中を来る魚雷 */
const sonar: ObjectLayers = {
  body: (ctx) => {
    // 艦首（左から。喫水線は y 84・赤い船底）
    plate(ctx, [[24, 18], [330, 8], [296, 84], [24, 84]], 0x7f909f, { hi: 0.5, lo: 0.35 });
    plate(ctx, [[24, 84], [296, 84], [262, 150], [214, 176], [24, 176]], 0x8a3a30, { hi: 0.25, lo: 0.55 });
    line(ctx, [[24, 84], [300, 84]], INK, 9, 0.9, 'butt');
    line(ctx, [[60, 34], [306, 26]], LAMP, 4, 0.5);
    disc(ctx, 190, 204, 50, 0xb7c6d3, { hi: 0.7 });
    ctx.fillStyle = rgba(INK, 0.55);
    ctx.fillRect(140, 176, 100, 7);
    waves(ctx, 190, 204, [110, 188, 266], 0x9fe0ff, -0.68, 0.36, 13);
    ctx.save();
    ctx.translate(700, 104);
    ctx.rotate(Math.PI - 0.26);
    torpedo(ctx, 290, 30, { body: MAT.steel, warhead: MAT.red, whAt: 0.72, nose: 0.55 });
    ctx.restore();
  },
  back: (ctx) => glow(ctx, 400, 190, 380, 0x1f6fa8, 0.55, 190),
};

/** CIC 戦闘指揮所: 作図盤の上の緑の丸い画面（掃引と 3 つの輝点）と、海図に立つ真鍮の両脚器 */
const cic: ObjectLayers = {
  body: (ctx) => {
    plate(ctx, [[96, 238], [664, 238], [730, 330], [30, 330]], 0x5f4a34, { hi: 0.4 });
    plate(ctx, [[430, 246], [650, 246], [690, 318], [440, 318]], 0xcfc7ae, { hi: 0.2, lo: 0.35 });
    line(ctx, [[470, 306], [540, 280], [640, 262]], 0x8d2f26, 6);
    box(ctx, 96, 6, 316, 246, 0x4d5b69, { r: 34, hi: 0.45 });
    disc(ctx, 254, 128, 118, 0x26313b);
    const g = ctx.createRadialGradient(254, 128, 10, 254, 128, 104);
    g.addColorStop(0, '#2f9d5c');
    g.addColorStop(1, '#0b3a22');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(254, 128, 104, 0, TAU);
    ctx.fill();
    for (const r of [36, 70]) ring(ctx, 254, 128, r, 0x7dffb0, 4, 0.4);
    rod(ctx, 552, 24, 508, 262, 9, MAT.brass);
    rod(ctx, 560, 24, 620, 256, 9, MAT.brass);
    disc(ctx, 556, 28, 24, 0xc79a3e);
  },
  front: (ctx) => {
    // 掃引の扇（明るい辺が先）と輝点
    ctx.save();
    ctx.translate(254, 128);
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = rgba(0x8dffbd, 0.07 + 0.045 * i);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 102, -1.45 + i * 0.1, -1.35 + i * 0.1);
      ctx.closePath();
      ctx.fill();
    }
    line(ctx, [[0, 0], [102 * Math.cos(-0.55), 102 * Math.sin(-0.55)]], 0xd6ffe6, 7);
    ctx.restore();
    for (const [x, y, r] of [[212, 72, 11], [306, 152, 13], [204, 178, 9]] as const) {
      glow(ctx, x, y, r * 2.6, 0xaaffcc, 0.8);
      dot(ctx, x, y, r, 0xe6fff0);
    }
  },
};

/** 大型弾頭: 太い魚雷の頭を切り開いた所・詰まった琥珀の炸薬 */
const warhead: ObjectLayers = {
  body: (ctx) => {
    ctx.translate(0, 146);
    lathe(ctx, [[24, 100], [300, 100]], MAT.steel);
    lathe(ctx, [[300, 104], [318, 104]], MAT.gun);
    lathe(ctx, [[318, 102], [540, 102], ...dome(540, 672, 102, 0.55)], MAT.red);
    lathe(ctx, [[668, 17], [704, 13]], MAT.brass);
    for (const x of [96, 196]) line(ctx, [[x, -98], [x, 98]], INK, 6, 0.6, 'butt');
    rivets(ctx, 284, -82, 284, 82, 7, 7);
    // 切り開いた窓
    const cut = (d: number): Pt[] => [[344 + d, -74 + d], [538, -74 + d], [592 - d, -48 + d], [618 - d, 2], [592 - d, 50 - d], [538, 74 - d], [344 + d, 74 - d]];
    poly(ctx, cut(0), rgba(0x1c120c, 1), rgba(0xc9d3dc, 0.95), 8);
    const g = ctx.createLinearGradient(344, -74, 420, 80);
    g.addColorStop(0, '#fff0b8');
    g.addColorStop(0.35, '#ffb53c');
    g.addColorStop(1, '#a04c0c');
    poly(ctx, cut(13), g);
    for (const x of [420, 496]) line(ctx, [[x, -58], [x, 58]], 0x7a3a08, 6, 0.55, 'butt');
  },
  back: (ctx) => glow(ctx, 480, 150, 300, 0xff9d2e, 0.4, 190),
};

/** 無閃光火薬: 闇に溶ける太い砲身の口の小さな赤い瞬き（破線は前の発砲炎の大きさ）と、灰色の火薬の粒を盛った 6 インチ砲の薬きょう */
const flashless: ObjectLayers = {
  body: (ctx) => {
    ctx.save();
    ctx.translate(206, 300);
    ctx.rotate(-0.44);
    lathe(ctx, [[0, 72], [130, 66], [130, 50], [318, 42], [328, 50], [366, 50]], MAT.gun);
    ctx.fillStyle = '#04070b';
    ctx.beginPath();
    ctx.ellipse(366, 0, 14, 41, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
    // 粒の山（奥の段から）と、口の開いた薬きょう
    for (const [y, n, step] of [[56, 3, 30], [76, 4, 31], [98, 5, 31], [122, 6, 29]] as const) for (let i = 0; i < n; i++) disc(ctx, 138 + (i - (n - 1) / 2) * step, y + (i % 2) * 7, 17, i % 2 === 0 ? 0x8a9298 : 0x6f787f, { hi: 0.6 });
    latheV(ctx, [[128, 86], [140, 86]], MAT.gold, 138);
    latheV(ctx, [[140, 82], [310, 86]], MAT.brass, 138);
    latheV(ctx, [[310, 96], [330, 96]], MAT.brass, 138);
  },
  front: (ctx) => {
    ctx.setLineDash([22, 16]);
    ring(ctx, 594, 118, 104, 0xffb765, 8, 0.62);
    ctx.setLineDash([]);
    glow(ctx, 566, 132, 66, 0xff3b1e, 0.95);
    poly(ctx, [[540, 146], [572, 108], [578, 124], [614, 108], [590, 134], [608, 154], [574, 150]], rgba(0xff6a3c, 1));
    dot(ctx, 570, 134, 10, 0xffe0b0);
  },
};

/** 星弾: 落下傘の下の星と光の幕・照らされて黒く浮かぶ敵艦 */
const starShell: ObjectLayers = {
  body: (ctx) => {
    ctx.fillStyle = rgba(0xdfe6ea, 1);
    ctx.beginPath();
    ctx.moveTo(292, 58);
    ctx.quadraticCurveTo(380, -38, 468, 58);
    ctx.quadraticCurveTo(424, 44, 380, 58);
    ctx.quadraticCurveTo(336, 44, 292, 58);
    ctx.closePath();
    ctx.fill();
    for (const x of [298, 350, 410, 462]) line(ctx, [[x, 56], [380, 112]], 0xb9c4cc, 4, 0.9);
    // 敵の艦（塔の高い戦艦の黒い影。前に背負い式の砲塔 2 つ・後ろに 1 つ。砲身は砲塔から出す＝浮いて見えない）
    for (const [x0, y0, x1, y1] of [[196, 206, 112, 196], [600, 206, 672, 196], [540, 182, 612, 171]] as const) line(ctx, [[x0, y0], [x1, y1]], 0x04070b, 9);
    poly(ctx, [
      [84, 220], [118, 252], [640, 252], [694, 210], [616, 220], [608, 193], [556, 190], [552, 200], [546, 169], [498, 167], [488, 196], [468, 188], [462, 150], [436, 150], [436, 186], [404, 186], [398, 128], [388, 128],
      [384, 104], [372, 104], [366, 130], [344, 134], [338, 188], [300, 190], [292, 214], [250, 220], [240, 193], [190, 196], [180, 222],
    ], '#04070b');
  },
  back: (ctx) => {
    const g = ctx.createLinearGradient(0, 118, 0, 300);
    g.addColorStop(0, rgba(0xfff3cf, 0.95));
    g.addColorStop(1, rgba(0xf0d79a, 0.16));
    poly(ctx, [[366, 116], [394, 116], [706, 292], [54, 292]], g);
    glow(ctx, 380, 262, 330, 0xffe3a6, 0.5, 60);
  },
  front: (ctx) => {
    glow(ctx, 380, 112, 104, 0xfff2d0, 1);
    dot(ctx, 380, 112, 21, 0xffffff);
    line(ctx, [[380, 60], [380, 164]], 0xffffff, 6, 0.8);
    line(ctx, [[314, 112], [446, 112]], 0xffffff, 6, 0.8);
  },
  rim: 2.4,
};

/** Mk 8 レーダー: 3 連装の砲塔の上の指揮装置に平たく長い空中線・遠くの距離の弧 2 本 */
const gunReach: ObjectLayers = {
  body: (ctx) => {
    for (const [r, a] of [[492, 0.95], [580, 0.6]] as const) ring(ctx, 150, 250, r, 0x9fe0ff, 13, a, -0.42, -0.02);
    // 砲塔と砲身 3 本
    [0, 1, 2].forEach((i) => rod(ctx, 330, 206 + i * 26, 612 - i * 12, 124 + i * 30, 13, i === 1 ? MAT.steel : MAT.gun));
    plate(ctx, [[70, 300], [84, 190], [300, 176], [366, 226], [372, 300]], 0x6c7c8b, { hi: 0.5, lo: 0.6 });
    plate(ctx, [[300, 176], [366, 226], [372, 300], [312, 300]], 0x47545f, { hi: 0.3 });
    // 指揮装置と空中線
    plate(ctx, [[150, 182], [164, 112], [246, 112], [262, 182]], 0x5b6a78, { hi: 0.4 });
    disc(ctx, 206, 146, 17, 0x9ecbf0, { hi: 0.9 });
    box(ctx, 30, 34, 356, 74, 0x8b98a5, { r: 8, hi: 0.6 });
    for (let i = 0; i < 7; i++) for (const y of [53, 89]) {
      dot(ctx, 58 + i * 50, y, 13, 0x1b2530);
      dot(ctx, 56 + i * 50, y - 2, 7, 0xe5edf3);
    }
  },
};

/** 駆逐艦と軽巡の 6 枚 */
export const FITTING_PAINT = {
  ally_sonar: sonar, ally_cic: cic, ally_warhead: warhead, ally_flashless: flashless, ally_star_shell: starShell, ally_gun_reach: gunReach,
} as const satisfies Partial<FittingPictures<RaidFittingEffect['kind']>>;
