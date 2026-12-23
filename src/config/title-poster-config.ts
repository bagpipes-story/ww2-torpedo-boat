// 任務の一枚絵の場面（v0.13.3。Title の選択画面）: 13 任務ごとの空の色・陸・艦・灯り。描き方は assets/poster-*、形は title-poster-types。値の import なし。
// 見せたい所は x 660〜1540・y 100〜470（左は任務の題と条件、下は操作の段と任務の札）。札の小さい絵は POSTER_THUMB の四角を切り出す。
// 場面は任務の中身（missions_seed の objective）に合わせた想像の絵: 月は data の moon（half の任務だけ半月）・艦はその任務に出る艦種だけ・人物は影だけ（実在の人物を描かない）。
import type { PosterPalette, PosterSpec } from './title-poster-types';

/** 札の小さい絵に切り出す四角（一枚絵の px） */
export const POSTER_THUMB = { x: 690, y: 76, w: 800, h: 496 } as const;

export const POSTER_PALETTES: Readonly<Record<string, PosterPalette>> = {
  /** 新月の夜: 青緑の低い空 */
  dark: { skyTop: 0x03060f, skyMid: 0x0a1a30, skyLow: 0x1d3f58, stars: 420, cloudLit: 0x2b4a62, cloudDark: 0x060d18, land: 0x050b13, landLit: 0x4e7d94, haze: 0x3a6a80, hazeA: 0.42, seaFar: 0x1a394e, seaMid: 0x0b1d2e, seaNear: 0x03070e, seaGlint: 0x9cc6dc, seaDark: 0x02050a, hull: 0x050a11, rim: 0x86b4c9 },
  /** 半月の夜: 銀と藍 */
  moon: { skyTop: 0x060b1a, skyMid: 0x142643, skyLow: 0x3b5878, stars: 240, cloudLit: 0x7f97b5, cloudDark: 0x0b1424, land: 0x070d18, landLit: 0x8ba6c2, haze: 0x6883a2, hazeA: 0.4, seaFar: 0x34506c, seaMid: 0x142740, seaNear: 0x050b16, seaGlint: 0xc6d8ec, seaDark: 0x040811, hull: 0x070c15, rim: 0xb9cde2 },
  /** 炎で赤く焼けた夜 */
  ember: { skyTop: 0x07060e, skyMid: 0x1c1626, skyLow: 0x5a3432, stars: 200, cloudLit: 0x7a4a3c, cloudDark: 0x0c0912, land: 0x0a080d, landLit: 0xb0684a, haze: 0x8a4a38, hazeA: 0.36, seaFar: 0x4a2c30, seaMid: 0x1c1624, seaNear: 0x07060c, seaGlint: 0xe0a888, seaDark: 0x050409, hull: 0x09070b, rim: 0xe09a70 },
  /** 夜の雨と霧: 緑がかった闇 */
  jungle: { skyTop: 0x040a0c, skyMid: 0x0c2224, skyLow: 0x27504a, stars: 150, cloudLit: 0x34584f, cloudDark: 0x060f10, land: 0x050d0c, landLit: 0x5d8f7c, haze: 0x4a7c6c, hazeA: 0.5, seaFar: 0x204842, seaMid: 0x0d2424, seaNear: 0x040a0b, seaGlint: 0xa8d4c2, seaDark: 0x030707, hull: 0x060c0c, rim: 0x90bfac },
  /** 明け方 */
  dawn: { skyTop: 0x0d1530, skyMid: 0x3a3a60, skyLow: 0xe08a5a, stars: 60, cloudLit: 0xf0a070, cloudDark: 0x2a2744, land: 0x120f1e, landLit: 0xf0a878, haze: 0xf0a878, hazeA: 0.5, seaFar: 0xa86a58, seaMid: 0x3a3452, seaNear: 0x0d0e1e, seaGlint: 0xffd0a4, seaDark: 0x0b0a16, hull: 0x0d0b15, rim: 0xffb884 },
  /** ノルマンディーの曇った朝 */
  overcast: { skyTop: 0x2c3a46, skyMid: 0x566a76, skyLow: 0xa9b4b2, stars: 0, cloudLit: 0xc6cdca, cloudDark: 0x33424c, land: 0x2b363b, landLit: 0x8b9a98, haze: 0xb9c1bd, hazeA: 0.5, seaFar: 0x74878c, seaMid: 0x3f525c, seaNear: 0x15212a, seaGlint: 0xd5e0e0, seaDark: 0x182630, hull: 0x1c272e, rim: 0xc6d0ce, day: true },
  /** 沖縄の朝の空襲 */
  day: { skyTop: 0x2a5a80, skyMid: 0x5a93ac, skyLow: 0xe3d2ab, stars: 0, cloudLit: 0xf6e6c8, cloudDark: 0x6d93a4, land: 0x20352c, landLit: 0x8fae7a, haze: 0xeadcb8, hazeA: 0.45, seaFar: 0x6fa6a4, seaMid: 0x2f6a78, seaNear: 0x0e2a38, seaGlint: 0xeaf4e4, seaDark: 0x12323e, hull: 0x16242a, rim: 0xe6dcbc, day: true },
};

const WARM = 0xffa860;
const COOL = 0xbcd9f6;

export const POSTERS: Readonly<Record<string, PosterSpec>> = {
  // コレヒドール脱出: 要塞の島を背に、僚艇を連れて封鎖線の下をくぐる
  us_01: {
    palette: 'dark', seed: 101, horizon: 318, clouds: 4,
    ridges: [{ x0: -80, x1: 760, h: 150, far: 0.55, seed: 3 }, { x0: 860, x1: 1700, h: 118, far: 0.62, seed: 9 }, { x0: 560, x1: 1090, h: 98, far: 0.24, seed: 21, steep: true, trees: true }],
    lights: [{ x: 1330, c: COOL, a: 0.4, w: 40, reach: 0.5 }, { x: 742, c: WARM, a: 0.5, w: 26, reach: 0.4 }],
    ships: [{ kind: 'dd_jp', x: 1330, y: 330, len: 250, dir: -1, far: 0.22 }],
    beams: [{ x: 1268, y: 300, ang: 3.02, len: 620, half: 52, a: 0.85, amp: 0.07, period: 9 }],
    fx: [{ t: 'smoke', x: 742, y: 246, s: 62, lean: 0.5, warm: 0x8a3a1c }, { t: 'fire', x: 742, y: 252, s: 11 }, { t: 'fire', x: 846, y: 262, s: 7 }],
    boats: [{ kind: 'pt', x: 845, y: 398, len: 190, dir: 1, far: 0.1, tilt: 0.03, wake: 0.6 }, { kind: 'pt', x: 1150, y: 452, len: 410, dir: 1, tilt: 0.045, wake: 0.85 }],
  },
  // 東京急行を迎え撃て: 半月の下、命中した駆逐艦
  us_02: {
    palette: 'moon', seed: 202, horizon: 306, clouds: 6, moon: { x: 1006, y: 140, r: 25, lit: 0.5, tilt: -0.35 },
    ridges: [{ x0: 240, x1: 1000, h: 66, far: 0.7, seed: 5 }, { x0: 960, x1: 1800, h: 92, far: 0.64, seed: 14 }],
    lights: [{ x: 960, c: 0xff8a3c, a: 0.95, w: 58, reach: 0.8 }],
    ships: [{ kind: 'dd_jp', x: 985, y: 326, len: 430, dir: 1, far: 0.05 }, { kind: 'dd_jp', x: 1420, y: 314, len: 190, dir: 1, far: 0.4 }],
    beams: [{ x: 1118, y: 276, ang: 0.42, len: 420, half: 40, a: 0.6, amp: 0.09, period: 7 }],
    fx: [{ t: 'smoke', x: 930, y: 270, s: 120, lean: -0.5, warm: 0xb04a20 }, { t: 'blast', x: 930, y: 312, s: 54 }],
    boats: [{ kind: 'pt', x: 1250, y: 456, len: 430, dir: -1, tilt: 0.05, wake: 1 }],
  },
  // 大発を狩れ: ジャングルの岸沿いの大発へ曳光弾
  us_03: {
    palette: 'jungle', seed: 303, horizon: 322, clouds: 5,
    ridges: [{ x0: -100, x1: 1760, h: 176, far: 0.5, seed: 31 }, { x0: 380, x1: 1700, h: 86, far: 0.12, seed: 44, trees: true, steep: true }],
    lights: [{ x: 800, c: WARM, a: 0.85, w: 44, reach: 0.6 }],
    ships: [{ kind: 'daihatsu', x: 800, y: 338, len: 132, dir: -1, far: 0.02 }, { kind: 'daihatsu', x: 985, y: 332, len: 104, dir: -1, far: 0.14 }, { kind: 'daihatsu', x: 1120, y: 329, len: 84, dir: -1, far: 0.24 }],
    beams: [],
    fx: [{ t: 'smoke', x: 800, y: 312, s: 74, lean: 0.35, warm: 0xa84a20 }, { t: 'fire', x: 806, y: 322, s: 24 }, { t: 'tracer', x0: 1236, y0: 398, x1: 990, y1: 322, sag: 14, n: 9, c: 0xff7a4a }, { t: 'tracer', x0: 1352, y0: 400, x1: 826, y1: 320, sag: 20, n: 12, c: 0xffc070 }],
    boats: [{ kind: 'pt', x: 1290, y: 456, len: 420, dir: -1, tilt: 0.02, wake: 0.45 }],
  },
  // ブラケット海峡の夜: 円錐の島と、海峡を駆け戻る駆逐艦の列
  us_04: {
    palette: 'dark', seed: 404, horizon: 330, clouds: 3,
    ridges: [{ x0: 520, x1: 1520, h: 226, far: 0.44, seed: 52, cone: true }, { x0: -200, x1: 820, h: 70, far: 0.3, seed: 57, trees: true }, { x0: 1240, x1: 1800, h: 60, far: 0.2, seed: 61, trees: true }],
    lights: [{ x: 1010, c: COOL, a: 0.6, w: 70, reach: 0.7 }],
    ships: [{ kind: 'dd_jp', x: 1420, y: 341, len: 176, dir: -1, far: 0.3 }, { kind: 'dd_jp', x: 1190, y: 346, len: 256, dir: -1, far: 0.14 }, { kind: 'dd_jp', x: 884, y: 354, len: 356, dir: -1, far: 0.02, wake: 0.5 }],
    beams: [{ x: 790, y: 306, ang: 0.6, len: 540, half: 62, a: 0.7, amp: 0.12, period: 8 }],
    fx: [],
    boats: [{ kind: 'pt', x: 1206, y: 460, len: 384, dir: -1, tilt: 0, wake: 0.12 }],
  },
  // スリガオ海峡・最初の接触: 水平線の戦艦の檣楼
  us_05: {
    palette: 'moon', seed: 505, horizon: 330, clouds: 9, moon: { x: 806, y: 150, r: 22, lit: 0.5, tilt: 2.5 },
    ridges: [{ x0: -120, x1: 640, h: 86, far: 0.55, seed: 71 }, { x0: 1180, x1: 1800, h: 104, far: 0.6, seed: 77 }],
    lights: [{ x: 790, c: COOL, a: 0.4, w: 46, reach: 0.5 }],
    ships: [{ kind: 'ca_mogami', x: 1468, y: 340, len: 262, dir: -1, far: 0.34 }, { kind: 'bb_fuso', x: 1090, y: 348, len: 490, dir: -1, far: 0.06 }, { kind: 'dd_jp', x: 790, y: 341, len: 146, dir: -1, far: 0.16 }],
    beams: [{ x: 757, y: 322, ang: 0.34, len: 560, half: 46, a: 0.72, amp: 0.1, period: 8 }],
    fx: [{ t: 'flare', x: 972, y: 132, s: 8 }, { t: 'column', x: 1330, y: 412, h: 92 }, { t: 'column', x: 870, y: 404, h: 70 }],
    boats: [{ kind: 'pt', x: 1120, y: 458, len: 360, dir: 1, tilt: 0.05, wake: 1 }],
  },
  // オルモック湾の決着: 暗い岸を背に、止まった駆逐艦へ魚雷
  us_06: {
    palette: 'jungle', seed: 606, horizon: 316, clouds: 4,
    ridges: [{ x0: -100, x1: 1780, h: 214, far: 0.46, seed: 82 }, { x0: 60, x1: 1700, h: 72, far: 0.14, seed: 88, trees: true, steep: true }],
    lights: [{ x: 1392, c: WARM, a: 0.5, w: 30, reach: 0.4 }],
    ships: [{ kind: 'transport', x: 1390, y: 332, len: 250, dir: -1, far: 0.16 }, { kind: 'dd_jp', x: 960, y: 338, len: 356, dir: 1, far: 0.02 }],
    beams: [],
    fx: [{ t: 'torpedo', x0: 1150, y0: 470, x1: 1000, y1: 344 }, { t: 'torpedo', x0: 1130, y0: 474, x1: 900, y1: 344 }, { t: 'fire', x: 1392, y: 306, s: 5 }],
    boats: [{ kind: 'pt', x: 1300, y: 462, len: 390, dir: -1, tilt: 0, wake: 0.1 }],
  },
  // D-Day・生存者救助: 折れて沈む駆逐艦と海の生存者
  us_07: {
    palette: 'overcast', seed: 707, horizon: 306, clouds: 12,
    ridges: [{ x0: -100, x1: 1760, h: 30, far: 0.42, seed: 93 }],
    lights: [],
    ships: [{ kind: 'dd_us', x: 1440, y: 316, len: 210, dir: -1, far: 0.42 }, { kind: 'wreck', x: 900, y: 334, len: 430, dir: 1, far: 0.08 }],
    beams: [],
    fx: [{ t: 'smoke', x: 900, y: 300, s: 132, lean: 0.6 }, { t: 'fire', x: 902, y: 322, s: 15 }, { t: 'column', x: 1230, y: 346, h: 150 }, { t: 'column', x: 700, y: 330, h: 96 }, { t: 'heads', x: 900, y: 420, w: 240, n: 17, seed: 7 }],
    boats: [{ kind: 'higgins', x: 1240, y: 462, len: 400, dir: -1, tilt: 0.01, wake: 0.28 }],
  },
  // 夜の輸送護衛: 大発の列の前に出て、来る PT を撃つ
  jp_01: {
    palette: 'dark', seed: 811, horizon: 322, clouds: 5,
    ridges: [{ x0: -100, x1: 1780, h: 190, far: 0.52, seed: 112 }, { x0: 700, x1: 1760, h: 74, far: 0.16, seed: 118, trees: true, steep: true }],
    lights: [{ x: 690, c: WARM, a: 0.5, w: 30, reach: 0.4 }],
    ships: [{ kind: 'daihatsu', x: 1420, y: 336, len: 104, dir: 1, far: 0.1 }, { kind: 'daihatsu', x: 1270, y: 342, len: 124, dir: 1, far: 0.05 }, { kind: 'daihatsu', x: 1088, y: 350, len: 146, dir: 1 }, { kind: 'pt', x: 716, y: 344, len: 128, dir: 1, far: 0.18, tilt: 0.05, wake: 0.9 }],
    beams: [],
    fx: [{ t: 'tracer', x0: 760, y0: 326, x1: 1060, y1: 338, sag: 12, n: 8, c: 0xff6a4a }, { t: 'tracer', x0: 1010, y0: 396, x1: 744, y1: 330, sag: 16, n: 9, c: 0xbfe6a0 }],
    boats: [{ kind: 'jp_mtb', x: 1130, y: 460, len: 350, dir: -1, tilt: 0.05, wake: 0.9 }],
  },
  // 孤島の哨戒: 低い環礁の上に飛行艇と照明弾
  jp_02: {
    palette: 'dark', seed: 822, horizon: 336, clouds: 7,
    ridges: [{ x0: 960, x1: 1640, h: 26, far: 0.2, seed: 121, trees: true }],
    lights: [{ x: 1160, c: 0xc8f0d8, a: 0.95, w: 92, reach: 0.95 }],
    ships: [],
    beams: [],
    fx: [{ t: 'plane', x: 850, y: 176, s: 330, kind: 'boat', rot: -0.1 }, { t: 'plane', x: 1440, y: 122, s: 124, kind: 'boat', rot: -0.1 }, { t: 'flare', x: 1160, y: 222, s: 12 }, { t: 'flare', x: 1276, y: 204, s: 8 }, { t: 'column', x: 780, y: 400, h: 118 }],
    boats: [{ kind: 'jp_mtb', x: 1120, y: 458, len: 340, dir: 1, tilt: 0.045, wake: 1 }],
  },
  // 運天港・空襲下の退避: 壕の口と、艦載機
  jp_03: {
    palette: 'day', seed: 833, horizon: 330, clouds: 7,
    ridges: [{ x0: -100, x1: 900, h: 66, far: 0.5, seed: 131 }, { x0: 980, x1: 1900, h: 236, far: 0.06, seed: 137, trees: true, steep: true }],
    lights: [],
    ships: [{ kind: 'jp_mtb', x: 1170, y: 346, len: 122, dir: 1, far: 0.05, wake: 0.3 }],
    beams: [],
    fx: [{ t: 'cave', x: 1290, y: 334, w: 58, h: 44 }, { t: 'cave', x: 1390, y: 336, w: 66, h: 50 }, { t: 'cave', x: 1494, y: 335, w: 58, h: 44 }, { t: 'plane', x: 760, y: 168, s: 128, kind: 'carrier', rot: 0.28 }, { t: 'plane', x: 900, y: 116, s: 84, kind: 'carrier', rot: 0.24 }, { t: 'plane', x: 990, y: 204, s: 66, kind: 'carrier', rot: 0.3 }, { t: 'smoke', x: 1030, y: 318, s: 92, lean: 0.4 }, { t: 'column', x: 790, y: 396, h: 168 }, { t: 'column', x: 1420, y: 420, h: 110 }, { t: 'fire', x: 1030, y: 326, s: 13 }],
    boats: [{ kind: 'jp_mtb', x: 1080, y: 460, len: 350, dir: 1, tilt: 0.05, wake: 0.95 }],
  },
  // 多号作戦・オルモック湾へ: 揚陸する輸送船と、卯月の探照灯
  jp_04: {
    palette: 'jungle', seed: 844, horizon: 318, clouds: 4,
    ridges: [{ x0: -100, x1: 1780, h: 210, far: 0.48, seed: 82 }, { x0: 500, x1: 1760, h: 74, far: 0.14, seed: 146, trees: true, steep: true }],
    lights: [{ x: 1180, c: WARM, a: 0.6, w: 36, reach: 0.45 }, { x: 760, c: COOL, a: 0.4, w: 60, reach: 0.6 }],
    ships: [{ kind: 'dd_jp', x: 1450, y: 334, len: 250, dir: -1, far: 0.16 }, { kind: 'transport', x: 1120, y: 342, len: 330, dir: -1 }, { kind: 'daihatsu', x: 850, y: 336, len: 62, dir: -1, far: 0.1 }],
    beams: [{ x: 1392, y: 306, ang: 3.02, len: 800, half: 60, a: 0.7, amp: 0.08, period: 9 }],
    fx: [{ t: 'fire', x: 1176, y: 302, s: 5 }, { t: 'fire', x: 1050, y: 306, s: 4 }],
    boats: [{ kind: 'jp_mtb', x: 1040, y: 460, len: 350, dir: -1, tilt: 0.045, wake: 0.85 }],
  },
  // 鹵獲艇の哨戒: 火山の湾口で、追ってくる米PT
  jp_05: {
    palette: 'ember', seed: 855, horizon: 322, clouds: 6,
    ridges: [{ x0: 640, x1: 1310, h: 204, far: 0.42, seed: 152, cone: true }, { x0: 1120, x1: 1800, h: 150, far: 0.3, seed: 158 }, { x0: -160, x1: 860, h: 82, far: 0.4, seed: 163 }],
    lights: [{ x: 975, c: 0xff7a40, a: 0.5, w: 60, reach: 0.6 }],
    ships: [{ kind: 'pt', x: 1330, y: 352, len: 164, dir: -1, far: 0.06, tilt: 0.05, wake: 0.95 }, { kind: 'pt', x: 1470, y: 340, len: 104, dir: -1, far: 0.18, tilt: 0.05, wake: 0.9 }],
    beams: [],
    fx: [{ t: 'smoke', x: 975, y: 128, s: 80, lean: 0.8, warm: 0xa04a30 }, { t: 'tracer', x0: 1268, y0: 326, x1: 1080, y1: 396, sag: 10, n: 8, c: 0xff6a4a }, { t: 'tracer', x0: 1020, y0: 398, x1: 1300, y1: 334, sag: 16, n: 8, c: 0xbfe6a0 }],
    boats: [{ kind: 'jp_mtb', x: 950, y: 460, len: 350, dir: -1, tilt: 0.05, wake: 1 }],
  },
  // 慶良間の夜・最終出撃: 照明弾の下の米駆逐艦へ、最後の雷撃
  jp_06: {
    palette: 'ember', seed: 866, horizon: 318, clouds: 6,
    ridges: [{ x0: 560, x1: 1120, h: 112, far: 0.5, seed: 171, steep: true }, { x0: 1060, x1: 1720, h: 90, far: 0.56, seed: 177, steep: true }],
    lights: [{ x: 1000, c: 0xe8f4dc, a: 0.6, w: 80, reach: 0.7 }],
    ships: [{ kind: 'dd_us', x: 1470, y: 328, len: 200, dir: -1, far: 0.36 }, { kind: 'dd_us', x: 1090, y: 338, len: 410, dir: 1, far: 0.02 }],
    beams: [{ x: 1188, y: 290, ang: 2.62, len: 540, half: 54, a: 0.66, amp: 0.1, period: 8 }],
    fx: [{ t: 'flare', x: 1000, y: 134, s: 11 }, { t: 'flash', x: 1284, y: 298, s: 15 }, { t: 'column', x: 1360, y: 404, h: 104 }, { t: 'torpedo', x0: 1010, y0: 470, x1: 1064, y1: 346 }],
    boats: [{ kind: 'jp_mtb', x: 906, y: 462, len: 330, dir: 1, tilt: 0.045, wake: 0.9 }],
  },
};
