// HUD の計器の寸法（v0.13.20。論理 px・高さ 720）: 左の舵輪・右の押す盤・知らせ。左上の艇の札は config/hud-card-config。置き場の元は 1 か所＝ここ（右の盤と丸は幅 W から）。何も import しない＝tests が node で読む。
/** 論理の高さ（config/game-config の GAME_HEIGHT と同じ。DOM を読まないここに置く） */
export const SCREEN_H = 720;
/** 舵輪: つまみの動く半径はスティックの 110（ui-config の STICK_RADIUS）。面・縁の輪の内と外・見つかり方の輪（いちばん外。太さ込みで 130 の内）・物の方位の印の輪（縁の輪のすぐ内＝艇首の印に隠れない） */
export const DIAL_X = 174;
export const DIAL_Y = 546;
export const DIAL_FACE_R = 105;
export const BEZEL_R = { in: 105.5, out: 123.5 } as const;
export const BEZEL_MID = 114.5;
export const DIAL_STATE_R = 127.6;
export const DIAL_TRACK_R = 90;
export const DIAL_OUT_R = 130;
/** 下の知らせの窓（任務の今する事・出来事・知らせ）: 下端・左の限り・右の余白・大きい字と小さい字 */
export const LAMP = { bottom: 690, left: 512, right: 306, h: 60, headPx: 30, restPx: 20, padX: 22 } as const;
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
