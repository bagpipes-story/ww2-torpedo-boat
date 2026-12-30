// 操作入力の共有状態。入力系（スティック・キーボード）が書き、Mission が読む。1個だけ作って Registry に置く（確保しない）。
import { clamp } from './units';

export interface InputState {
  /** 目標方位（0=北=画面上、時計回り）。NaN なら針路を保つ（スティック中立） */
  headingDeg: number;
  /** 目標速度（全速に対する比率 0〜1）。中立=0=停止、倒すほど速い */
  speed01: number;
  /** スティックに触れている間 true。キーボード入力はこの間は無視する */
  stickActive: boolean;
  /** 指を離した後も HUD が舵を命じ続けている（v0.13.20。systems/virtual-stick の持ち越し）。乗っている隊が沈んで次の隊へ移る時は、その舵を持って行かない（releaseLostSquad） */
  helmHeld: boolean;
  /** 魚雷ボタンのタップ（1 本）。Mission が消費して false に戻す */
  fireTap: boolean;
  /** 長押し→離す の一斉発射。扇の開き角（度。v0.4.8 から本数 × 固定の間隔）。NaN なら要求なし。Mission が消費して NaN に戻す */
  fireSalvoSpreadDeg: number;
  /** 一斉の本数（v0.4.8。長押しの長さで 2 → 3 → 4。0 なら残弾すべて） */
  fireSalvoCount: number;
  /** 煙幕の盤を押した（v0.13.20 から押した瞬間）。Mission が消費して false に戻す */
  smokeTap: boolean;
  /** 消火ボタンを押している間 true（火災中に extinguish_hold_s 押し続けると消火。Mission が押し続けた時間を数える。v0.3.1 で煙幕と別ボタンに） */
  extinguishHeld: boolean;
  /** 見張りボタンを押している間 true（カメラをズームアウト） */
  lookout: boolean;
  /** ピンチズームの要求（カメラの論理ズーム。NaN なら要求なし。Mission が clamp して消費し NaN に戻す） */
  zoomRequest: number;
  /** 「識別」ボタンを押した（味方機への識別信号。v0.3.3）。Mission が消費して false に戻す。味方機がいなければ何も起きない */
  identifyTap: boolean;
  /** 「射撃」ボタン（主兵装が砲の任務。v0.4.2）を押している間 true。v0.6.8 から全任務で読む（艇の機銃は魚雷の任務でも艦と機を撃てる） */
  gunHeld: boolean;
  /** ［切替］ボタンのタップ（v0.6.11 S4。jp_03 の操る隊を替える。世界の入力の消費 systems/world-evac が消費して false に戻す。S5 から右端の識別の段のボタン ui/pad-panel と Tab キー）。ほかの任務では誰も読まない */
  switchTap: boolean;
  /** 「静音」（v0.8.3。左の一時停止の右）: 入れている間はスティックいっぱいで艇の静音の上限（世界の core/control-toggles の SilentThrottle が速度の指令を縮める。InputState の speed01 は倒した量のまま）。
   * 押すたびに入り切り。一時停止（resetInput）では切れず、任務の始まり（startMissionInput）で切れる */
  silentOn: boolean;
  /** 「倍速」（v0.8.3）: 入れている間は 1 フレームに世界を 2 回進める（命中スローの間は 1 回。systems/mission-world の updateFrame）。切れ方は静音と同じ */
  fastOn: boolean;
  /** 倍速を長押しした（v0.13.18。fastOn の間だけ意味がある）: 1 フレームに世界を 3 回 */
  fastLong: boolean;
  /** 「拡大」と「全景」（v0.13.18）: カメラだけ（systems/battle-view）。同時には入らない（ボタンが片方を切る）。切れ方は静音と同じ */
  zoomOn: boolean;
  /** 拡大を長押しした（v0.13.18 IP1。zoomOn の間だけ意味がある）: 2 倍でなく 3 倍に寄る */
  zoomLong: boolean;
  panoOn: boolean;
}

export function createInputState(): InputState {
  return { headingDeg: NaN, speed01: 0, stickActive: false, helmHeld: false, fireTap: false, fireSalvoSpreadDeg: NaN, fireSalvoCount: 0, smokeTap: false, extinguishHeld: false, lookout: false, zoomRequest: NaN, identifyTap: false, gunHeld: false, switchTap: false, silentOn: false, fastOn: false, fastLong: false, zoomOn: false, zoomLong: false, panoOn: false };
}

/** 押しかけの操作を戻す（一時停止・再開。v0.5.1）。静音・倍速（v0.8.3）・拡大・全景（v0.13.18）は切り替えなので残す */
export function resetInput(s: InputState): void {
  s.headingDeg = NaN;
  s.speed01 = 0;
  s.stickActive = false;
  s.helmHeld = false;
  s.fireTap = false;
  s.fireSalvoSpreadDeg = NaN;
  s.fireSalvoCount = 0;
  s.smokeTap = false;
  s.extinguishHeld = false;
  s.lookout = false;
  s.zoomRequest = NaN;
  s.identifyTap = false;
  s.gunHeld = false;
  s.switchTap = false;
}

/** 乗っている隊が沈んだか［切替］で次の隊へ移る時・方針へ返す時（殴り込み）: 前の隊に命じていた物を持って行かない＝次の隊は方針のまま走る。舵輪に指が乗っていれば、その指が次の隊も操る（機銃も続ける） */
export function releaseLostSquad(s: InputState): void {
  releaseHeldHelm(s);
  if (!s.stickActive) s.gunHeld = false;
}

/** 指の乗っていない舵（HUD の持ち越し）だけを中立に戻す。指が乗っていれば何もしない */
export function releaseHeldHelm(s: InputState): void {
  if (!s.helmHeld) return;
  s.helmHeld = false;
  s.stickActive = false;
  s.headingDeg = NaN;
  s.speed01 = 0;
}

/** 任務の始まり（Mission の create。v0.8.3）: 入力を戻し、一時停止のまわりの切り替えも全部切る（どの出撃も切れた状態で始まる） */
export function startMissionInput(s: InputState): void {
  resetInput(s);
  s.silentOn = false;
  s.fastOn = false;
  s.fastLong = false;
  s.zoomOn = false;
  s.zoomLong = false;
  s.panoOn = false;
}

/** 発射要求を捨てる（駆逐艦がすべて沈み始めたか退いた後・帰投地点の輪の中・終わり際の窓の間。v0.6.2 実機 1 回目で systems/world-input から移した） */
export function discardFireInput(input: InputState): void {
  input.fireTap = false;
  input.fireSalvoSpreadDeg = NaN;
  input.fireSalvoCount = 0;
}

/**
 * スティックの指位置（原点からの差 dx, dy。画面座標で y は下向き）を目標方位と速度に写す。
 * 倒した量（半径で正規化、デッドゾーン適用）が speed01、方向が headingDeg（画面上=0、時計回り）。デッドゾーン内は NaN（針路を保つ）。
 * 戻り値は out に書く（確保しない）。
 */
export function stickToCommand(dx: number, dy: number, radius: number, deadZone: number, out: { speed01: number; headingDeg: number }): void {
  const len = Math.hypot(dx, dy);
  const mag = applyDeadZone(Math.min(len, radius) / radius, deadZone);
  out.speed01 = mag;
  out.headingDeg = mag > 0 ? ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360 : NaN;
}

/**
 * デッドゾーンを適用し、境界で連続になるよう再スケールする。
 * |v| <= dz → 0、|v| = 1 → ±1。
 */
export function applyDeadZone(v: number, dz: number): number {
  const a = Math.abs(v);
  if (a <= dz) return 0;
  const scaled = clamp((a - dz) / (1 - dz), 0, 1);
  return v < 0 ? -scaled : scaled;
}
