// Result（任務達成・未達）の置き方・色・語（論理 px。高さ 720・幅 1280〜1584）。v0.13.6。何も import しない（tests が node で読む）。値と語は設計の既定（英語は i18n/en/result の RESULT_SCREEN_EN）。
export const RESULT_UI = {
  M: 24, X: 32, COL: 640,
  IDENT_Y: 50, IDENT_PX: 20, IDENT_MARK_PX: 16, IDENT_MARK_H: 26,
  WORD_Y: 76, WORD_PX: 100, WORD_PX_EN: 66, WORD_H: 112, WORD_H_EN: 80,
  REASON_PX: 29, REASON_MIN: 24, REASON_CUT_MIN: 22, REASON_LH: 1.24, WHEN_PX: 18, WHEN_H: 30,
  TEXT_PX: 20, TEXT_LH: 26, ICON_W: 28, GAP_MAX: 20, GAP_MIN: 4,
  TROPHY_H: 48, TROPHY_PX: 22, TROPHY_CUP: 46,
  FACT_BOTTOM: 390,
  GAUGE_Y: 402, GAUGE_DX: [0, 158, 424, 550], GAUGE_DX_EN: [0, 158, 438, 564], GAUGE_BAR: [128, 238, 96, 0],
  STRIP_Y: 484, STRIP_H: 112, TOTAL_W: 320,
  BTN_Y: 608, BTN_H: 88, BTN_W: 320, LOG_W: 320, BTN_PX: 32, LOG_BTN_PX: 28, BTN_SUB_PX: 18, BTN_SUB_DY: 6,
  REWARD_Y: 60, REWARD_H: 52, REWARD_PX: 24,
  SHEET_Y: 50, SHEET_H: 546, SHEET_PAD: 24, LOG_GAP: 40, LOG_TOP: 98, LOG_ICON_W: 32, LOG_LEAD_PX: 25,
} as const;

/** 字と形の色 */
export const RESULT_COL = {
  strong: '#e6eef7', soft: '#9fb3c8', amber: '#ffc66b', blue: '#8fc8ff', warn: '#ff8a7a', cond: '#ffc3b8', gold: '#f0cd63', kpi: '#e8d48a',
  /** 判定の語の縦のぼかし（上・中・下）と、その下の線 */
  word: { achieved: ['#fffdf2', '#ffe3a6', '#f3a53a'], unmet: ['#ffe6df', '#ff9a8b', '#c43a30'] },
  wordGlow: 'rgba(255,146,48,0.5)',
  rule: { achieved: 0xffbe6e, unmet: 0xe25c50 },
  glass: 0x071220, glassA: 0.74, sheet: 0x050c16, sheetA: 0.94, stroke: 0x8fc8ff, strokeA: 0.42,
} as const;

/** 行の頭の小さい絵（assets/result-icons が描く） */
export type IconKind = 'torpedo' | 'ship' | 'sun' | 'boat' | 'plane' | 'floatplane' | 'crew' | 'storm' | 'home' | 'gun' | 'raft' | 'barge' | 'shelter' | 'note' | 'raid' | 'clock' | 'aim' | 'flag';
/** 乗員 1 人（戦える・死傷）と、魚雷 1 本（命中・不発・外れ） */
export type FigureKind = 'man' | 'manDown' | 'dotHit' | 'dotDud' | 'dotMiss';

/** 赤で見せる境（見せ方だけ） */
export const RESULT_LOW = { hp: 0.3, crew: 0.5, fuelPct: 15 } as const;

export const RESULT_LOG_JA = '戦闘記録';
export const RESULT_LOG_SUB_JA = 'くわしい数字';
export const RESULT_LOG_CLOSE_JA = '記録を閉じる';
export const RESULT_LIST_SUB_JA = '次の任務を選ぶ';
export const RESULT_NIGHT_JA = '任務の経過';
export const RESULT_RECORD_JA = 'くわしい記録';
export const RESULT_SAFE_JA = '全員無事';
export const RESULT_TIME_JA = '時間';
/** 見出しの上の 1 行「任務 2 / 7 ・ 東京急行を迎え撃て」（Title の任務の中身と同じ数え方） */
export function resultIdentJa(no: number, total: number, title: string): string {
  return `任務 ${no} / ${total} ・ ${title}`;
}
