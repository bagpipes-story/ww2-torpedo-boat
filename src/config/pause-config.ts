// 一時停止の画面（v0.13.12 で作り直し。scenes/pause-scene・ui/pause-*）の置き方・色・語。論理 px（高さ 720・幅 W = 1280〜1584。どれも W の関数）。
// 止めた戦闘をそのまま真ん中に見せる（HUD は止めている間だけ隠す）: 左に任務の名・達成の条件・今の状態、右に今の位置の海図（殴り込みは敵味方の位置の図）、下に「やめる」（長押し）・音・曲・「再開」（金）。
// 殴り込みは下の段の上に全体方針の札 5 枚（編成の画面と同じ札＝ui/raid-doctrine-cards。ユーザーの決め U-A2）。画面に出すのは HUD と Briefing がもう言っている事だけ＝新しい敵の情報は出さない。
// 値の import は store-stage-config・raid-menu-config の置き方の関数だけ（tests が node で読める）。ゲームの強さの値ではない。
import { RAID_MENU_DOCTRINE, raidMenuDoctrineRect } from './raid-menu-config';
import { STAGE_M, stageLerp, type StageRect } from './store-stage-config';
import type { TitleSkin } from './title-layout-config';

// ---- 左の列 ----
export const PAUSE_X = 32;
export const pauseLeftW = (W: number): number => Math.round(stageLerp(W, 408, 456));
export const PAUSE_HEAD = { y: 50, px: 34, noteY: 91, notePx: 16, nameY: 115, namePx: 42, nameMinK: 0.54, barsW: 9, barsH: 27, barsGap: 7, barsDx: 36 } as const;
export const PAUSE_MISSION = { metaY: 170, metaPx: 17, metaMinPx: 16, metaLh: 22, tagPx: 17, tagH: 28, bareH: 10, condLabelPx: 17, condDy: 24, condPx: 20, condLh: 26, condLines: 4, goalDy: 8, goalPx: 20, gridDy: 20, gridBottom: 600 } as const;
export const PAUSE_RAID = { flagY: 170, flagPx: 20, barY: 201, barH: 10, gridY: 226, rowH: 74, docY: 384, docPx: 17, descDy: 24, descPx: [17, 16], descLhK: 1.24, descBottom: 480 } as const;
/** 今の状態の升（3 列）: 題・数・単位・帯 */
export const PAUSE_CELL = { cols: 3, labelPx: 16, numDy: 19, numPx: 32, unitPx: 17, unitDy: 13, unitGap: 6, barDy: 58, barH: 7, padR: 16, rowMax: 92 } as const;

/** 左の列の縦の置き方（日付と場所の行の数・札があるか・達成の条件と［任務］の行の数・升の段の数から） */
export function pauseMissionPlan(meta: number, tags: boolean, cond: number, goal: number, rows: number): { readonly tagY: number; readonly condLabelY: number; readonly condY: number; readonly goalY: number; readonly gridY: number; readonly rowH: number } {
  const M = PAUSE_MISSION;
  const tagY = M.metaY + meta * M.metaLh + 3;
  const condLabelY = tagY + (tags ? M.tagH : M.bareH);
  const condY = condLabelY + M.condDy;
  const goalY = condY + cond * M.condLh + M.goalDy;
  const gridY = (goal > 0 ? goalY + goal * M.condLh : goalY - M.goalDy) + M.gridDy;
  return { tagY, condLabelY, condY, goalY, gridY, rowH: Math.min(PAUSE_CELL.rowMax, (M.gridBottom - gridY) / rows) };
}

/** 止めた戦闘の見える所の真ん中（左の列と右の板の間・ビルド番号と下の段の間。ui/pause-camera が自艇をここへ寄せる） */
export function pauseGapCenter(W: number, raid: boolean): { readonly x: number; readonly y: number } {
  return { x: (PAUSE_X + pauseLeftW(W) + pausePanelRect(W, raid).x) / 2, y: (PAUSE_PANEL.y + (raid ? PAUSE_PANEL.raidBottom : PAUSE_PANEL.missionBottom)) / 2 };
}

// ---- 右の板 ----
export const PAUSE_PANEL = { y: 54, headH: 38, headPx: 18, headPad: 14, noteH: 28, notePx: 16, missionBottom: 596, raidBottom: 484 } as const;
export function pausePanelRect(W: number, raid: boolean): StageRect {
  const w = Math.round(raid ? stageLerp(W, 430, 500) : stageLerp(W, 430, 530));
  return { x: W - STAGE_M - w, y: PAUSE_PANEL.y, w, h: (raid ? PAUSE_PANEL.raidBottom : PAUSE_PANEL.missionBottom) - PAUSE_PANEL.y };
}
/** 板の中の図（頭の行と下の一言の間） */
export function pauseChartRect(W: number, raid: boolean): StageRect {
  const p = pausePanelRect(W, raid);
  return { x: p.x + 2, y: p.y + PAUSE_PANEL.headH, w: p.w - 4, h: p.h - PAUSE_PANEL.headH - PAUSE_PANEL.noteH };
}

/** 自艇の航跡（core/track-log）: 覚える点の数・点の間・これより飛べば始め直す（別の隊長艇へ乗り換え） */
export const TRACK_POINTS = 160;
export const TRACK_STEP_M = 40;
export const TRACK_JUMP_M = 200;

// ---- 全体方針の札（殴り込みだけ。編成の画面と同じ札を少し上に） ----
export const PAUSE_DOCTRINE_Y = 497;
export const PAUSE_DOCTRINE_NOTE = { y: 590, px: 16 } as const;
export const pauseDoctrineRect = (i: number, n: number, W: number): StageRect => ({ ...raidMenuDoctrineRect(i, n, W), y: PAUSE_DOCTRINE_Y, h: RAID_MENU_DOCTRINE.h });

// ---- 下の段 ----
export const PAUSE_BOTTOM = { y: 612, h: 84, gap: 14, quitW: 300, resumeW: 330, quitPx: 27, quitSubPx: 17, togglePx: 25, toggleMax: 230, resumePx: 38 } as const;
export type PauseButtonId = 'quit' | 'sound' | 'music' | 'resume';
/** 左に「やめる」・真ん中に音と曲・右に「再開」（押し間違えないよう端と端） */
export function pauseButtonRect(id: PauseButtonId, W: number): StageRect {
  const B = PAUSE_BOTTOM;
  if (id === 'quit') return { x: STAGE_M, y: B.y, w: B.quitW, h: B.h };
  if (id === 'resume') return { x: W - STAGE_M - B.resumeW, y: B.y, w: B.resumeW, h: B.h };
  const x0 = STAGE_M + B.quitW;
  const x1 = W - STAGE_M - B.resumeW;
  const w = Math.min(B.toggleMax, (x1 - x0 - 4 * B.gap) / 2);
  const mid = (x0 + x1) / 2;
  return { x: id === 'sound' ? mid - B.gap / 2 - w : mid + B.gap / 2, y: B.y, w, h: B.h };
}

// ---- 色 ----
/** 止めた戦闘の上の暗さ（一様）と、左・上・下の暗がり（assets/pause-art） */
export const PAUSE_DIM_A = 0.3;
export const PAUSE_SKIN: TitleSkin = { fill: 0x071220, fillA: 0.82, pressFill: 0x2a4a68, pressA: 0.92, stroke: 0x8fc8ff, strokeA: 0.5, selStroke: 0xffc66b };
/** 消した音・曲（灰） */
export const PAUSE_SKIN_OFF: TitleSkin = { fill: 0x071220, fillA: 0.82, pressFill: 0x2a4a68, pressA: 0.92, stroke: 0x8fa9c2, strokeA: 0.36, selStroke: 0xffc66b, text: '#8fa3b8' };
/** 「やめる」（赤みの縁。長押しの帯は赤） */
export const PAUSE_SKIN_QUIT: TitleSkin = { fill: 0x1a0d10, fillA: 0.84, pressFill: 0x4a2024, pressA: 0.92, stroke: 0xff8a7a, strokeA: 0.55, selStroke: 0xff8a7a, text: '#ffd9d2', subText: '#d9a59c' };
/** fuel は足りている間の燃料の帯（戦闘の札の時計と同じ鋼の色。琥珀は「今する事」）・rescue は海図の生存者の群 */
export const PAUSE_COLOR = { warn: 0xff8a7a, ok: 0x7fd6a0, fuel: 0xa9c3cf, rescue: 0xffc66b, need: 0x8fc8ff, flag: 0xffd76a, barBack: 0x1b2a3a } as const;
/** 状態の升の数の色 */
export const PAUSE_TEXT = { num: '#f4f9ff', warn: '#ff9a8a' } as const;

// ---- 語（題・再開・やめるは config/menu-config の PAUSE_*_JA と config/raid-hud-config の RAID_PAUSE_*_JA のまま） ----
/** 状態の升の題の鍵 */
export type PauseWord =
  | 'rescue' | 'rescueAfter' | 'raid' | 'raidAfter' | 'dawn' | 'dawnAfter' | 'hp' | 'leaderHp' | 'crew' | 'fuel' | 'torpedoes' | 'hits' | 'kills' | 'fire' | 'engine' | 'escorts' | 'boats' | 'squadTorpedoes' | 'allies';
export const PAUSE_CELL_JA: Readonly<Record<PauseWord, string>> = {
  rescue: '救助の時間', rescueAfter: '救助の時間の後', raid: '空襲が去るまで', raidAfter: '空襲の後', dawn: '夜明けまで', dawnAfter: '夜明けの後',
  hp: '艇 HP', leaderHp: '隊長艇 HP', crew: '乗員', fuel: '燃料', torpedoes: '魚雷', hits: '命中', kills: '撃破', fire: '火災', engine: '機関損傷',
  escorts: '敵の護衛', boats: '魚雷艇', squadTorpedoes: '残りの魚雷', allies: '友軍艦',
};
export const PAUSE_UNIT_JA: Readonly<Record<'torpedo' | 'ship', string>> = { torpedo: '本', ship: '隻' };
/** 難易度・史実モード・装備の札（1 行に並べる） */
export const PAUSE_TAG_JA: Readonly<Record<'hard' | 'hist' | 'custom', string>> = { hard: 'ハード', hist: '史実モード', custom: '装備カスタム' };
/** 旗艦の行（left は撃沈までの魚雷の本数。0 は沈めた後） */
export const PAUSE_FLAG_JA = (name: string, left: number): string => (left > 0 ? `旗艦 ${name} ・ あと ${left} 本` : `旗艦 ${name} ・ 撃沈`);
/** 札の下の一言（替えた時に効く隊） */
export const PAUSE_DOCTRINE_NOTE_JA = '全体方針を替えると、まだ寄り始めていない隊から替わる';
export const PAUSE_DOCTRINE_JA = (name: string): string => `全体方針: ${name}`;
/** 海図と戦況図の語（m は桁区切りの付いた数） */
export interface PauseChartWords {
  readonly head: string;
  readonly own: string;
  readonly homeIn: string;
  readonly track: string;
  readonly home: (m: string) => string;
  readonly detect: (m: string) => string;
}
export const PAUSE_CHART_JA: PauseChartWords = {
  head: '今の位置', own: '自艇', homeIn: '帰投地点の輪の中', home: (m: string): string => `帰投地点まで ${m} m`,
  /** 見つかる距離の輪の一言（HUD の 3 行目と同じ数） */
  detect: (m: string): string => `赤い輪: 敵に見つかる距離 ${m} m ・ 点線: 航跡`,
  track: '点線: ここまでの航跡',
};
export interface PauseMapWords {
  readonly head: string;
  readonly note: string;
  readonly flag: (m: string) => string;
}
export const PAUSE_MAP_JA: PauseMapWords = { head: '今の戦況', flag: (m: string): string => `旗艦まで ${m} m`, note: '赤 敵 ・ 青 味方 ・ 琥珀 乗っている隊' };
