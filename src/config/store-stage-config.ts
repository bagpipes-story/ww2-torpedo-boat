// ストアの画面（v0.13.7）の置き方・色・秒: 上の段（タブ・保存の一言・財布・戻る）と主ボタンは 2 つのタブで同じ所、「艇の装備」のタブは 桟橋の絵・説明の列・種類の帯・品の札の帯。
// 論理 px（高さ 720・幅 W = 1280〜1584）。どれも W の関数で、画面の幅で飛ばずに伸びる。殴り込みのタブの置き方は store-port-config、語は store-layout-config・store-gear-config と下の STAGE_*_JA。
// 値の import なし（title-layout-config は型だけ。tests が node で読める）。ゲームの強さの値ではない。
import type { TitleSkin } from './title-layout-config';

export interface StageRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}
export const STAGE_H = 720;
export const STAGE_M = 24;

/** 幅の 1280〜1560 の間の割合（外は端の値） */
export function stageT(W: number): number {
  return Math.max(0, Math.min(1, (W - 1280) / 280));
}
export function stageLerp(W: number, a: number, b: number): number {
  return a + (b - a) * stageT(W);
}

// ---- 上の段（2 つのタブで同じ） ----
export const STAGE_TOP_Y = 16;
export const STAGE_TOP_H = 76;
export const STAGE_TAB_PX = 24;
export const STAGE_TAB_SUB_PX = 17;
/** タブの題と 2 行目の真ん中（タブの上端から）・ボタンの中の字の左右の余白 */
export const STAGE_TAB_Y = [24, 54] as const;
export const STAGE_WORD_PAD = 9;
/** i 番目のタブ（0 艇の装備・1 殴り込み） */
export function stageTabRect(i: number, W: number): StageRect {
  const w = Math.round(stageLerp(W, 180, 200));
  return { x: STAGE_M + i * (w + Math.round(stageLerp(W, 10, 12))), y: STAGE_TOP_Y, w, h: STAGE_TOP_H };
}
export const STAGE_TITLE = { x: 30, y: 54, px: 46 } as const;
/** 財布の板・戻る・主ボタン（殴り込みのタブだけ高さが違う＝store-port-config の portActionRect） */
export function stageWalletRect(W: number): StageRect {
  return { x: W - 498, y: STAGE_TOP_Y, w: 262, h: STAGE_TOP_H };
}
export function stageBackRect(W: number): StageRect {
  return { x: W - 224, y: STAGE_TOP_Y, w: 200, h: STAGE_TOP_H };
}
export const STAGE_BACK_PX = 23;
export const STAGE_ACTION_Y = 480;
export const STAGE_ACTION_H = 88;
export function stageActionRect(W: number): StageRect {
  return { x: W - 354, y: STAGE_ACTION_Y, w: 330, h: STAGE_ACTION_H };
}
/** 財布の中: 数の右下（単位の左 7）・単位・「所持」・下の一言（右端は板の内 14） */
export const STAGE_WALLET = { padR: 14, padL: 14, numPx: 38, numY: 66, unitPx: 20, unitY: 60, unitGap: 7, tagPx: 16, tagY: 27, capPx: 16, capY: 70, afterPx: 18, afterY: 69, plateA: 0.72 } as const;
/** 保存の一言（ビルド番号の下の 2 行。中央の x と幅） */
export const STAGE_SAVE = { px: 16, y: 51, lineH: 20, minK: 0.9 } as const;
export function stageSaveBox(W: number): { cx: number; w: number } {
  const t = stageTabRect(1, W);
  const x0 = t.x + t.w;
  const x1 = stageWalletRect(W).x;
  return { cx: (x0 + x1) / 2, w: x1 - x0 - 12 };
}
/** 保存できなかった一言（右端は W − 24・主ボタンの上。次に押すと消える） */
export const STAGE_NOTICE = { y: 414, h: 56, px: 17, padX: 44, textDx: 24, textY: 431, lineH: 23, bar: 6, fill: 0x260a0a, fillA: 0.97, stroke: 0xff8a7a, text: '#ffd0c8' } as const;
/** 殴り込みのタブでは第 4 ドックの行を上から下まで覆う（番号と艦の級の字を半分だけ隠さない） */
export const STAGE_NOTICE_DOCK = { y: 379, h: 87, textY: 411 } as const;

// ---- 主ボタン ----
export const STAGE_ACTION = {
  titlePx: 32, subPx: 20,
  /** 足りない時（題・あと N 点）と財布の割合の帯 */
  shortPx: 25, shortSubPx: 23, gaugeH: 8, gaugeA: 0.2,
  /** 外す・ドックへ・済んだ物・ご褒美 */
  glassPx: 30, glassSubPx: 18, donePx: 28, rewardPx: 28, rewardSubPx: 18, cupX: 12, cupPx: 40, rewardCx: 190, rewardW: 266,
  /** 1 回目の押しの帯（上端は下から 8・高さ 6）と白い枠 */
  barUp: 8, barH: 6, barPad: 2,
} as const;
/** 主ボタンの見た目（タブと同じ紺の硝子・足りない時の薄い琥珀の縁・ご褒美の金の縁・押せない物） */
export const STORE_SKIN_SHORT: TitleSkin = { fill: 0x071220, fillA: 0.8, pressFill: 0x071220, pressA: 0.8, stroke: 0xffc66b, strokeA: 0.55, selStroke: 0xffc66b, text: '#d6c3a0', subText: '#ffc66b' };
export const STORE_SKIN_USE: TitleSkin = { fill: 0x071220, fillA: 0.82, pressFill: 0x2a4a68, pressA: 0.92, stroke: 0x8fc8ff, strokeA: 0.8, selStroke: 0xffffff };
export const STORE_SKIN_DONE: TitleSkin = { fill: 0x071220, fillA: 0.72, pressFill: 0x071220, pressA: 0.72, stroke: 0x8fc8ff, strokeA: 0.42, selStroke: 0x8fc8ff, text: '#9fb3c8', subText: '#7d90a4' };
export const STORE_SKIN_REWARD: TitleSkin = { fill: 0x071220, fillA: 0.8, pressFill: 0x071220, pressA: 0.8, stroke: 0xffd76a, strokeA: 0.6, selStroke: 0xffd76a, text: '#ffd76a', subText: '#e8d49a' };
/** 開いているタブ（琥珀の太い枠と少し明るい紺） */
export const STORE_SKIN_TAB_ON: TitleSkin = { fill: 0x1c344e, fillA: 0.86, pressFill: 0x2a4a68, pressA: 0.92, stroke: 0xffc66b, strokeA: 1, selStroke: 0xffc66b };

/** 色（琥珀 = 選んだ・今交換できる／青 = 自分の物で使っている／灰 = まだ・悪くなる値／金 = 最大とご褒美／赤 = 保存の失敗だけ） */
export const STAGE_COL = {
  text: '#e6eef7', name: '#f3f7fc', soft: '#9fb3c8', dim: '#7d90a4', body: '#d3deea', note: '#8a9db1',
  amber: '#ffc66b', price: '#ffd48a', points: '#ffe3ae', blue: '#8fc8ff', gold: '#ffd76a', ink: '#1b1206',
  gain: '#ffe0a8', gainOn: '#a9d6ff', worse: '#c3cfdb', from: '#c3d3e2', to: '#ffe9c4', hintOn: '#cfe4f8',
} as const;
export const STAGE_AMBER = 0xffc66b;
export const STAGE_BLUE = 0x8fc8ff;
export const STAGE_GOLD = 0xffd76a;

/** 暗がり（1 枚の絵を伸ばす。描く大きさと、左の帯の右端・上の帯の下端・下の帯の上端） */
export const STAGE_SCRIM = { texW: 396, texH: 180, leftOut: 90, topY: 118, bottomY: 430 } as const;

// ---- 説明の列（2 つのタブで同じ組み。StoreInfo） ----
export const STAGE_INFO = {
  x: 32, metaY: 103, metaPx: 20, glyph: 22, glyphDx: 32, nextGap: 14, nextPx: 16, nextH: 23,
  nameY: 156, namePx: 45, nameMin: 26, arrowGap: 12, arrowK: 0.86,
  statY: 187, bodyY: 271, warnPx: 18, warnLh: 25, wherePx: 16, whereLh: 22, bodyGap: 4,
} as const;
/** 効きの数の並び（StoreStatRow）: 名・前の値・今の値・単位・下の帯。幅に収まらなければ間を詰め（gapMin）、値と単位が一緒に縮む（minK まで） */
export const STAGE_STAT = { gap: 34, gapMin: 26, labelPx: 16, fromPx: 25, arrowPx: 22, toPx: 40, unitPx: 19, pad: 8, unitGap: 6, minW: 96, baseDy: 62, smallUp: 5, barDy: 66, barH: 5, minK: 0.68, h: 71 } as const;
/** 本文の字の段（大きい順。入る一番大きい物） */
export const STAGE_BODY_PX: readonly number[] = [20, 19, 18, 17, 16];
export const stageBodyLh = (px: number): number => Math.round(px * 1.27);

// ---- 艇の装備のタブ ----
/** 札・種類の帯・効く任務の置き方 */
export const GEAR_CARD = { y: 580, h: 124, floorDy: 74, namePx: 18, nameDy: 92, nameDx: 9, stripDy: 94, stripH: 30, frame: 2, frameOn: 4 } as const;
export const GEAR_CAP = { w: 40, hitW: 64, hitH: 140, chevronDy: 50, countDy: 96, countPx: 17 } as const;
export const GEAR_LINE = { x: 74, y: 710, h: 3 } as const;
export const GEAR_RAIL = { y: 480, h: 88, gap: 8, labelPx: 20, labelY: 511, countPx: 18, countY: 541, dotR: 6, dotDx: 16, under: 5 } as const;
/** no は左上の番号（任務の選択画面と同じ。字と濃い板） */
export const GEAR_WORKS = { y: 271, h: 44, gap: 5, maxW: 78, noPx: 18, noW: 21, noH: 22, labelPx: 16, labelGap: 14, offA: 0.18 } as const;
export const GEAR_FITS = { y: 323, h: 26, gap: 8, px: 16, padOn: 38, padOff: 20 } as const;
export const GEAR_BODY = { y: 361, bottom: 470 } as const;
export const GEAR_CAPTION = { px: 16, y: 434, lineH: 21 } as const;
/** 装着中の品の台の上の札「✓ 装着中」 */
export const GEAR_FITTED = { px: 17, h: 28, padL: 34, padR: 12, up: 16, checkDx: 18 } as const;
/** 左右に払って品を替える所（絵の上）と、払ったとみなす px */
export const GEAR_SWIPE = { y0: 100, y1: 470, min: 70 } as const;

export interface GearGeo {
  /** 説明の列の幅・絵の左端 */
  readonly colW: number;
  readonly heroX: number;
  /** 艇の艇尾の喫水線・長さ・倍率（艇の単位 800） */
  readonly boatX: number;
  readonly boatY: number;
  readonly boatL: number;
  readonly boatK: number;
  /** クレーンの梁・灯りの x と y */
  readonly beamX: number;
  readonly beamY: number;
  readonly beamH: number;
  readonly lamps: readonly number[];
  readonly lampY: number;
  /** 吊る品の絵の幅（760 : 400 の箱）と、床の一番低い y・左右の限り */
  readonly bigW: number;
  readonly floorMax: number;
  readonly hangX0: number;
  readonly hangX1: number;
}
/** 艇の長さの単位（painter と付く所の座標） */
export const GEAR_BOAT_UNITS = 800;
export function gearGeo(W: number): GearGeo {
  const colW = Math.round(Math.min(650, 562 + 0.31 * (W - 1280)));
  const heroX = STAGE_INFO.x + colW + 30;
  const boatL = W - heroX - 58;
  return {
    colW, heroX,
    boatX: heroX + 4, boatY: 418, boatL, boatK: boatL / GEAR_BOAT_UNITS,
    beamX: heroX - 6, beamY: 98, beamH: 24, lamps: [0.15, 0.49, 0.83].map((u) => heroX + u * (W - heroX)), lampY: 145,
    bigW: Math.min(356, 316 + 0.15 * (W - 1280)), floorMax: 288, hangX0: heroX + 6, hangX1: W - 74,
  };
}
/** k 番目の種類のボタン（5 つ。右端は主ボタンの左 12） */
export function gearRailRect(k: number, W: number, n = 5): StageRect {
  const w = (W - 366 - STAGE_M - (n - 1) * GEAR_RAIL.gap) / n;
  return { x: STAGE_M + k * (w + GEAR_RAIL.gap), y: GEAR_RAIL.y, w, h: GEAR_RAIL.h };
}
/** 種類のボタンの中（広い時は印が大きい）: 印の中心 dx・字の左端 dx・印の倍率 */
export function gearRailInner(w: number): { icon: number; text: number; k: number } {
  return w > 180 ? { icon: 34, text: 62, k: 1.6 } : { icon: 24, text: 46, k: 1.35 };
}
/** 効く任務の絵 1 枚の幅（n 枚・名の幅 labelW を除いた残り） */
export function gearWorksW(colW: number, labelW: number, n: number): number {
  return Math.min(GEAR_WORKS.maxW, Math.floor((colW - labelW - (n - 1) * GEAR_WORKS.gap) / n));
}

/** 動きの ms */
export const STAGE_MS = {
  sway: 3400, lamp: 4100, trolley: 5000, slide: 280, blink: 350, drop: 420, carry: 320, burst: 350, flash: 450, countSteps: 12, countStep: 50, fadeIn: 200, thumbIn: 120,
} as const;
/** 選んだ品の絵・動く物の名（画面の比べの道具が除く） */
export const STORE_ART_NAME = 'store-art';
/** registry の鍵: 艇の装備の交換の直後（{ id, price }。保存できた時だけ置き、作り直した画面が 1 回読んで消す） */
export const STORE_GEAR_FX_KEY = 'store-gear-fx';

// ---- 語（英語は i18n/en/store-stage） ----
export const STAGE_OWNED_TAG_JA = '所持';
export const STAGE_UNIT_JA = '点';
export const STAGE_EARN_JA = '任務と殴り込みで貯まる';
export const STAGE_EARN_CLOSED_JA = '任務の得点が貯まる';
/** タブの 2 行目: 今の点で交換できる数・持っている数・隊と艦の数 */
export const stageBuyCountJa = (n: number): string => `交換できる ${n}`;
export const stageGearOwnedJa = (n: number, total: number): string => `持っている ${n}/${total}`;
export const stageFleetJa = (squads: number, ships: number): string => `${squads} 隊 ・ ${ships} 隻`;
