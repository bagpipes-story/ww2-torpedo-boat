/** 舵輪: つまみの動く半径はスティックの 110（ui-config の STICK_RADIUS）。面・縁の輪の内と外・見つかり方の輪（いちばん外。太さ込みで 130 の内）・物の方位の印の輪（縁の輪のすぐ内＝艇首の印に隠れない） */
export const DIAL_X = 174;
export const DIAL_Y = 546;
export const DIAL_FACE_R = 105;
export const BEZEL_R = { in: 105.5, out: 123.5 } as const;
export const BEZEL_MID = 114.5;
export const DIAL_STATE_R = 127.6;
export const DIAL_TRACK_R = 90;
export const BUILD_LABEL = { x: 24, y: 706, px: 16 } as const;
/** 上の［任務］の行（海の側の寸法は config/hud-sea-config） */
export const TASK_LINE_Y = 22;
/** 右の盤: 魚雷・機銃・扇・技能の列（下から詰める）・親指の左上の数字 */
export const PAD_TORPEDO = { dx: 88, y: 560, r: 64 } as const;
export const PAD_GUN = { dx: 232, y: 589, r: 54 } as const;
export const PAD_FAN = { dx: 88, y: 662, w: 128, h: 40 } as const;
export const PAD_SKILL = { dx: 68, y0: 404, pitch: 100, r: 44 } as const;
export const PAD_CALL = { dx: 176, y: 484 } as const;
/** 押した時の光の輪（円の外へ） */
export const HALO_OUT = 13;
/** 盤の左端 x（機銃の当たりの左。全景の収め・つまむ帯の右端の元） */
export const padsLeftX = (W: number): number => W - 288;
/** 兵装の上の 1 行（ui/weapon-cue）: 親指の左上の数字の上。文の幅が帯 [W − leftDx, W − rightDx] に収まるよう、出どころの盤の中心から寄せる */
export const WEAPON_CUE = { leftDx: 620, rightDx: PAD_CALL.dx, bottom: PAD_CALL.y - 30, px: 22 } as const;
export function cueAnchorX(W: number, overTorpedo: boolean, textW: number): number {
  const lo = W - WEAPON_CUE.leftDx + textW / 2;
  const hi = W - WEAPON_CUE.rightDx - textW / 2;
  const x = W - (overTorpedo ? PAD_TORPEDO.dx : PAD_GUN.dx);
  return Math.min(hi, Math.max(lo, x));
}
