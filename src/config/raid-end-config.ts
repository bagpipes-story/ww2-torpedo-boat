// 殴り込みの夜の終わりの画面（v0.13.20。ui/raid-end-panel）の置き方と色。任務の結果の画面（config/result-layout-config）と同じ並び: 左上に大きい語、下に数の帯、いちばん下にボタン 3 つ（金＝次にすること）。
// 後ろは終わった戦闘のまま（一様な暗さと、左と下の暗がり）。論理 px・高さ 720・幅 W の関数。何も import しない。
export const RAID_END_UI = {
  M: 24, X: 32,
  IDENT_Y: 50, IDENT_PX: 20,
  WORD_Y: 80, WORD_PX: 96, WORD_MAX_W: 800, RULE_DY: 14,
  REASON_PX: 30, REASON_DY: 24, PROGRESS_PX: 20, PROGRESS_DY: 66, FACT_DY: 104, FACT_PX: 18, FACT_LH: 28, FACT_MAX_W: 860,
  STRIP_Y: 460, STRIP_H: 138, TOTAL_W: 300, PAD: 18, LABEL_PX: 18, NUM_PX: 40, OF_PX: 22, NOTE_PX: 16, NOTE_LH: 19, BAR_H: 6,
  BTN_Y: 608, BTN_H: 88, BTN_W: 320, BTN_PX: 34,
} as const;
/** 戦闘の上の暗さ（一様・左と下の暗がり） */
export const RAID_END_DIM = { base: 0x03070e, a: 0.42, left: 0.72, bottom: 0.7 } as const;
/** 現れ方（秒）: 幕・語・帯・ボタン */
export const RAID_END_IN = { dim: 0.25, word: 0.12, strip: 0.3, step: 0.07, s: 0.24 } as const;

/** 数の升 4 つの幅（右端のストアの升を除く） */
export const raidEndCellW = (W: number): number => (W - 2 * RAID_END_UI.M - RAID_END_UI.TOTAL_W) / 4;
/** ボタン 3 つ: 左端・真ん中・右端 */
export const raidEndButtonX = (i: number, W: number): number => (i === 0 ? RAID_END_UI.M : i === 1 ? (W - RAID_END_UI.BTN_W) / 2 : W - RAID_END_UI.M - RAID_END_UI.BTN_W);
