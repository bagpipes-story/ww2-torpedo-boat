// HUD の計器の寸法（v0.13.20。論理 px・高さ 720）: 左の舵輪・見つかり方の窓・右の押す盤・下の知らせの窓・左上の帯。置き場の元は 1 か所＝ここ（右の盤と丸は幅 W から）。何も import しない＝tests が node で読む。
/** 舵輪: つまみの動く半径はスティックの 110（ui-config の STICK_RADIUS）。面・縁の輪の内と外 */
export const DIAL_FACE_R = 113;
export const BEZEL_R = { in: 114, out: 137 } as const;
export const BEZEL_MID = 125.5;
/** 論理の高さ（config/game-config の GAME_HEIGHT と同じ。DOM を読まないここに置く） */
export const SCREEN_H = 720;
export const DIAL_X = 174;
export const DIAL_Y = 546;
/** 見つかり方と速さの窓: 真ん中 (x, y)・大きさ・左の辺がなぞる円（舵輪の中心から窓の真ん中へのずれの逆） */
export const STEALTH_WINDOW = { x: 376, y: 612, w: 248, h: 104, r: 143, dx: 174 - 376, dy: 546 - 612 } as const;
/** 見つかった時だけ舵輪の右肩に立つ札（窓の上には置かない＝北東へ全速の時の自艇がそこに来る） */
export const STATE_TAB = { x0: 162, x1: 338, y: 376, h: 38 } as const;
/** 下の知らせの窓（任務の今する事・出来事・知らせ）: 下端・左の限り・右の余白・大きい字と小さい字 */
export const LAMP = { bottom: 690, left: 512, right: 306, h: 60, headPx: 30, restPx: 20, padX: 22 } as const;
/** 左上の帯 */
export const STRIP = { x: 20, y: 16, w: 334, h: 74 } as const;
export const BUILD_LABEL = { x: 24, y: 706, px: 16 } as const;
/** 上の［任務］の行・命中の印 */
export const TASK_LINE_Y = 22;
export const STAMP_Y = 196;
/** 右の盤: 魚雷・機銃・扇・技能の列（下から詰める）・親指の左上の数字 */
export const PAD_TORPEDO = { dx: 88, y: 560, r: 64 } as const;
export const PAD_GUN = { dx: 232, y: 589, r: 56 } as const;
export const PAD_FAN = { dx: 88, y: 662, w: 128, h: 40 } as const;
export const PAD_SKILL = { dx: 68, y0: 404, pitch: 100, r: 44 } as const;
export const PAD_CALL = { dx: 176, y: 484 } as const;
/** 長押しの輪（魚雷の円の外）と、押した時の光の輪 */
export const HOLD_RING = { r: 74, w: 7 } as const;
export const HALO_OUT = 13;
/** 史実・カスタムの小さい札（左上の帯のすぐ下） */
export const BADGE = { x: 24, y: 106, px: 17 } as const;
