// 殴り込みの夜の終わりの画面（v0.13.20。ui/raid-end-panel）の置き方と色。任務の結果の画面（config/result-layout-config）と一時停止の画面と同じ並び: 左上に大きい語、下に数の帯、いちばん下にボタン 3 つ（金＝次にすること）。
// 右上は空けて、終わった戦闘の主役（旗艦。全滅の夜は自分の艇）をカメラがそこへ寄せる（ui/raid-end-camera）。論理 px・高さ 720・幅 W の関数。何も import しない。
export const RAID_END_UI = {
  M: 24, X: 32,
  IDENT_Y: 50, IDENT_PX: 20,
  /** 大きい語（長い語は WORD_MAX_W に収まる大きさで描く）と、その下の線 */
  WORD_Y: 78, WORD_PX: 92, WORD_LH: 1.08, WORD_MAX_W: 740, RULE_DY: 11, RULE_W: 620,
  REASON_PX: 29, REASON_DY: 15, REASON_LH: 43, PROGRESS_PX: 20, OPENED_PX: 24, PROGRESS_LH: 46, TEXT_MAX_W: 760,
  /** 升に入らない数の表（行の頭・数の並び）: 頭と語・数・行の送り・列の間 */
  FACT_PX: 16, FACT_NUM_PX: 21, FACT_LH: 33, FACT_GAP: 26, FACT_HEAD_GAP: 20, FACT_BOTTOM: 428,
  STRIP_Y: 446, STRIP_H: 150, TOTAL_W: 260, PAD: 16, LABEL_PX: 18, NUM_PX: 40, HERO_PX: 48, OF_PX: 21, NOTE_PX: 16, NOTE_LH: 19,
  LABEL_DY: 14, NUM_BASE: 76, NOTE_DY: 87, BAR_DY: 133, BAR_H: 6,
  BTN_Y: 608, BTN_H: 88, BTN_W: 320, BTN_PX: 34,
} as const;
/** 升の右上の印の幅（旗艦・護衛・魚雷・艇。題との間つき） */
export const RAID_END_ICON_W = [72, 62, 40, 44] as const;
/** 戦闘の上の暗さ（一様・左の暗がり・下の暗がり）。右上は海と艦が見える */
export const RAID_END_DIM = { base: 0x03070e, a: 0.24, left: 0.84, leftTo: 0.74, bottom: 0.8, bottomDy: 120, top: 0.5, topH: 110 } as const;
/** 大きい語の縦のぼかし（勝ちは結果の画面の金のまま・負けは静かな赤橙）と、その下の線 */
export const RAID_END_LOSS = { word: ['#ffeee2', '#ffab8c', '#d4563b'], rule: 0xe0745a } as const;
/** 升の下の帯: 済んだ分（金）・失った分（赤）・残っている味方（青）・銃撃で爆発した分・地 */
export const RAID_END_INK = { done: 0xffd76a, lost: 0xff8a7a, own: 0x5580ab, shot: 0xb8604f, back: 0x24384d } as const;
/** 帯の 1 目盛りの一番細い幅と間（これより細くなる数は 1 本の帯に） */
export const RAID_END_TICK = { min: 5, gap: 1.6 } as const;
/** 現れ方（秒）: 幕・語・数の表・帯が下から少し上がって 1 回だけ現れる */
export const RAID_END_IN = { dim: 0.32, head: 0.08, facts: 0.18, strip: 0.24, s: 0.34, rise: 12 } as const;
/** 主役を寄せる所（幅の割合・y）・寄せる秒・寄せ始め（決着から）・艦の絵の長さの上限 px（ズームは 1 まで）・その左に止める「撃沈！」の x（幅の割合） */
export const RAID_END_CAM = { x: 0.78, y: 238, stampX: 0.4, s: 1.5, waitS: 0.35, fitPx: 412 } as const;
/** 計器が引っ込む秒（決着から） */
export const RAID_END_HUD_FADE_S = 0.45;

/** ボタン 3 つ: 左端・真ん中・右端 */
export const raidEndButtonX = (i: number, W: number): number => (i === 0 ? RAID_END_UI.M : i === 1 ? (W - RAID_END_UI.BTN_W) / 2 : W - RAID_END_UI.M - RAID_END_UI.BTN_W);
