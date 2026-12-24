// ストアの「殴り込み」のタブ＝母港（v0.13.8）の置き方と語: 左に説明の列、中に魚雷艇の桟橋（隊 8 つ・3 隻ずつ＝全体が 1 つのボタン）、右に 4 つのドック（艦は同じ縮尺）、
// 下に見ている艦級の強化 2 つと主ボタン、いちばん下に今のドックの改装の道（艦級 5 つの札）。ユーザーの言葉「スロットの見た目はドック風に」「友軍艦をストアで育てていく体験」。
// 論理 px（高さ 720・幅 1280〜1584）。値は 1280 → 1560 の間を直線で伸ばし、外は端の値。上の段と主ボタンと説明の列の組みは store-stage-config。値の import は store-stage-config だけ（tests が node で読める）。
import type { RaidTierId } from '../core/raid-refit';
import { STAGE_M, stageLerp, type StageRect } from './store-stage-config';

/** 母港の幾何（桟橋・水路・扉船・渠・字の板）。x は左端・w は幅 */
export interface PortGeo {
  readonly colX: number;
  readonly colW: number;
  /** 魚雷艇の桟橋: 左端・幅・背骨の中心 */
  readonly px0: number;
  readonly ptW: number;
  readonly spineX: number;
  /** ドックの段: 左端・幅・右端・水路・扉船・渠・字の板の左端と幅 */
  readonly dx: number;
  readonly dockW: number;
  readonly x1: number;
  readonly ch: number;
  readonly cai: number;
  readonly basinX: number;
  readonly basinW: number;
  readonly textX: number;
  readonly textW: number;
  /** 艦の縮尺 px/m（どのドックも同じ） */
  readonly k: number;
  readonly y0: number;
  readonly rowH: number;
  readonly gap: number;
  readonly y1: number;
}
export const PORT_DOCKS = 4;
export const PORT_ROW_Y = 104;
export const PORT_ROW_H = 84;
export const PORT_ROW_GAP = 8;
/** 渠の長さを決める一番長い艦（戦艦 222 m）＋前後の余り */
const LONGEST_M = 222;

export function portGeo(W: number): PortGeo {
  const x1 = W - STAGE_M;
  const dockW = Math.round(stageLerp(W, 560, 690));
  const ptW = Math.round(stageLerp(W, 190, 272));
  const ch = Math.round(stageLerp(W, 16, 26));
  const k = stageLerp(W, 1.28, 1.62);
  const cai = 7;
  const dx = x1 - dockW;
  const basinX = dx + ch + cai;
  const basinW = Math.round(LONGEST_M * k + stageLerp(W, 34, 46));
  const px0 = dx - ptW;
  return {
    colX: 32, colW: Math.round(stageLerp(W, 456, 512)),
    px0, ptW, spineX: px0 + ptW / 2 - 6,
    dx, dockW, x1, ch, cai, basinX, basinW, textX: basinX + basinW, textW: x1 - basinX - basinW,
    k, y0: PORT_ROW_Y, rowH: PORT_ROW_H, gap: PORT_ROW_GAP, y1: portRowY(PORT_DOCKS - 1) + PORT_ROW_H,
  };
}
/** 段 i の上端（ドックと桟橋の 2 つの隊で同じ） */
export function portRowY(i: number): number {
  return PORT_ROW_Y + i * (PORT_ROW_H + PORT_ROW_GAP);
}
/** 字と印の大きさが替わる幅（これより狭い画面は少し小さい字・英語の短い艦級の名） */
export const PORT_WIDE_W = 1480;
export const portWide = (W: number): boolean => W >= PORT_WIDE_W;

/** ドックの段の中（字の板の左端 textX から）: 番号・艦級・状態・点 */
export const PORT_DOCK = {
  bow: 12, plateDx: 8, plateDy: 5, numberPx: 36, numberDx: [24, 27], textDx: [42, 48], textPad: 9, classPx: 23, classDy: 13, statePx: [16, 18], stateDy: 48, stateMinK: 0.95, dotR: 5, dotDy: 58, dotGap: [13, 15],
  /** 主ボタンがする事の影の濃さ: 今の艦より長い艦は下から覗く・短い艦は暗くした今の艦の上へ */
  ghostA: 0.5, ghostOverA: 0.78, dimText: 0.86, frame: 3,
} as const;
export function portDockRect(i: number, W: number): StageRect {
  const g = portGeo(W);
  return { x: g.dx, y: portRowY(i), w: g.dockW, h: g.rowH };
}
export function portDockPlate(i: number, W: number): StageRect {
  const g = portGeo(W);
  return { x: g.textX + PORT_DOCK.plateDx, y: portRowY(i) + PORT_DOCK.plateDy, w: g.textW - PORT_DOCK.plateDx - 4, h: g.rowH - 2 * PORT_DOCK.plateDy };
}

/** 魚雷艇の桟橋: 1 段に 2 つの隊（左が奇数）・隊に 3 隻・艇は艦の縮尺の 1.5 倍（読めるように） */
export const PORT_BERTHS = 8;
export const PORT_BERTH_BOATS = 3;
export const PORT_BERTH = { boatM: 24.4, boatK: 1.5, beam: 0.258, boatGap: 5, spine: 12, middleDx: 5, numberPx: 20, numberL: 12, numberR: 20, pricePx: [17, 16], priceH: 21, pricePad: 3, nextA: 0.42, nextOnA: 0.85, frame: 4 } as const;
/** 桟橋の全体（1 つのボタン） */
export function portBasinRect(W: number): StageRect {
  const g = portGeo(W);
  return { x: g.px0, y: 100, w: g.ptW, h: 368 };
}
/** 隊 s（1 から）の泊まる所の枠（下の縁は渡り板の上） */
export function portBerthRect(s: number, W: number): StageRect {
  const g = portGeo(W);
  const left = s % 2 === 1;
  const x = left ? g.px0 : g.spineX + 9;
  return { x, y: portRowY(Math.floor((s - 1) / 2)) - 1, w: left ? g.spineX - 9 - g.px0 : g.px0 + g.ptW - 8 - x, h: g.rowH + 9 };
}
/** 次の隊の値段の札: 枠の下の縁に付いた、枠と同じ幅の帯（枠はこの上に描く） */
export function portTagRect(s: number, W: number): StageRect {
  const r = portBerthRect(s, W);
  return { x: r.x, y: r.y + r.h - PORT_BERTH.priceH, w: r.w, h: PORT_BERTH.priceH };
}
/** 隊 s の b 隻目（0〜2）の艇の艇尾の x・中心の y と長さ px（艇首は外へ。左の隊は左向き） */
export function portBoatAt(s: number, b: number, W: number): { x: number; y: number; dir: -1 | 1; len: number } {
  const g = portGeo(W);
  const left = s % 2 === 1;
  const len = PORT_BERTH.boatM * g.k * PORT_BERTH.boatK;
  const dir = left ? -1 : 1;
  const x = g.spineX + dir * (PORT_BERTH.spine + (b === 1 ? PORT_BERTH.middleDx : 0));
  return { x, y: portRowY(Math.floor((s - 1) / 2)) + g.rowH / 2 + 1 + (b - 1) * (len * PORT_BERTH.beam + PORT_BERTH.boatGap), dir, len };
}

/** 強化の 2 本（主ボタンの左） */
export const PORT_BAR = {
  y: 480, h: 88, gap: 12, emblem: [78, 128], namePx: [21, 23], nameDy: 25, deltaPx: 17, deltaDy: 61, pricePx: 21, padR: 14, textGap: 12, pip: 16, pipPitch: 20, pipDy: 53, dotR: 5, lockedA: 0.4,
  /** 帯と札の段の間（568〜580）を通る青い線: 帯の上端から・太さ。選んだ帯と確かめの枠（570 まで）にも選んだ札の枠（578 から）にも触れない */
  baseDy: 92, base: 2,
} as const;
export function portBarRect(s: number, W: number): StageRect {
  const w = (W - 402) / 2;
  return { x: STAGE_M + s * (w + PORT_BAR.gap), y: PORT_BAR.y, w, h: PORT_BAR.h };
}

/** 改装の道の札（艦級 5 つ。間に矢印・水上機母艦の前は「か」） */
export const PORT_PATH = {
  y: 580, h: 124, namePx: 20, nameDx: 10, nameDy: 18, levelPx: 16, levelDx: 9, shipDy: 61, stripDy: 94, stripH: 30, stripPx: 18, orPx: [16, 18], arrow: [8, 11], notchW: 18, notchH: 8, dotR: 5, shipPad: 24, shipSpanM: 226.5, laterA: 0.5, nextA: 0.88,
} as const;
export function portPathGap(W: number): number {
  return portWide(W) ? 34 : 24;
}
export function portPathRect(k: number, W: number): StageRect {
  const gap = portPathGap(W);
  const w = (W - 2 * STAGE_M - 4 * gap) / 5;
  return { x: STAGE_M + k * (w + gap), y: PORT_PATH.y, w, h: PORT_PATH.h };
}
/** 札の中の艦の縮尺 px/m（一番長い戦艦が札に収まる） */
export function portPathShipK(W: number): number {
  return (portPathRect(0, W).w - PORT_PATH.shipPad) / PORT_PATH.shipSpanM;
}

/** 説明の列: 本文の下端・点が貯まる所の 2 行・強化の段の升 */
export const PORT_INFO = { bodyBottom: 426, hintPx: 16, hintY: 433, hintLh: 20, statPx: [36, 40] } as const;
export const PORT_LADDER = { y: 271, h: 44, gap: 6, maxW: 120, lvPx: 16, valuePx: 18, lvDy: 12, valueDy: 31, bodyGap: 12 } as const;
/** 段の升 j（n 個）の枠 */
export function portLadderRect(j: number, n: number, colW: number): StageRect {
  const w = Math.min(PORT_LADDER.maxW, (colW - (n - 1) * PORT_LADDER.gap) / n);
  return { x: 32 + j * (w + PORT_LADDER.gap), y: PORT_LADDER.y, w, h: PORT_LADDER.h };
}

/** 主砲の口径（インチ。data の主砲 main_127mm・152・203・406 と同じ＝tests/store-raid-info が結ぶ）。どの艦も出す＝改装と入れ替えで失う砲を隠さない */
export const PORT_GUN_INCH: Readonly<Record<RaidTierId, number>> = { dd: 5, cl: 6, ca: 8, bb: 16, av: 5 };

// ---- 語（英語は i18n/en/store-stage の PORT_EN） ----
/** 効きの数の名と単位 */
export type PortStatKey = 'hull' | 'hullUp' | 'guns' | 'torpedoes' | 'cats' | 'squads' | 'boats';
export const PORT_STAT_JA: Readonly<Record<PortStatKey, readonly [label: string, unit: string]>> = {
  hull: ['船体', ''],
  /** 応急修理の段が入っている */
  hullUp: ['船体（強化込み）', ''],
  guns: ['主砲', 'インチ'],
  torpedoes: ['魚雷', '本'],
  /** ブラックキャット（名は働きの文にある） */
  cats: ['搭載機', '機'],
  squads: ['隊', ''],
  boats: ['魚雷艇', '隻'],
};
export const portSquadMetaJa = (n: number, total: number): string => `魚雷艇の隊 ・ 持っている ${n}/${total}`;
/** 改装で船体の数が下がる時のわけ（強化は艦級ごと） */
export const portRepairNoteJa = (to: string, lv: number, from: string, was: number): string => `応急修理は艦級ごと: ${to} Lv${lv}・${from} Lv${was}`;
/** 改装の道の札の帯 */
export const PORT_IN_SERVICE_JA = '出撃する艦';
export const PORT_SWAP_JA = '無料で替える';
export const PORT_NOT_CHOSEN_JA = '選ばなかった';
export const PORT_OR_JA = 'か';
/** まだ届いていない艦級のうち、今のドックの次の札（右上） */
export const PORT_NEXT_REFIT_JA = '次の改装';
/** 重巡のドックで 2 つの最終段を選ぶ時の注意 */
export const PORT_FORK_JA = '最終段はどちらか 1 つ・替えられない';
