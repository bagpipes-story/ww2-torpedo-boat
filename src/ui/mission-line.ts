// 上中央の 2 行目（v0.4.2 で boat-hud.ts から切り出し。中身は v0.4.1 のまま、大発掃討の 4 つのモードを足した）: 夜明けまで・帰投せよ・味方機・敵機・暴風・浅瀬・射撃・大発の逃走・撃つ前の手引き・撃破と上陸・夜明けの空襲（v0.6.1）。
// §7: 表示する値のどれかが変わったときだけ文字を組んで setText する。文と表は ui/hud-lines.ts（夜明けの時計・空襲は ui/dawn-lines.ts）、どの行を出すかの優先順は ui/mission-mode.ts（v0.6.1 で切り出し）。水上機と夜明けの空襲のモード・キー・文の呼び出しは ui/mission-line-air.ts（v0.6.7）。
// v0.6.2 実機 1 回目: 左上 2 段目の時計（ui/dawn-clock）と同じ段なので、組み直したときだけ時計を左右対称に避ける幅に縮める（lineFitScale。収まれば等倍）。
// v0.6.3: 米PT の 3 つのモード（文とキーは ui/pt-lines.ts）。航過の結果は航過の通し番号が増えてから PT_RESULT_SHOW_MS の間（通し番号は撃った弾がみな落ちてから増える。ui/mission-mode の ptResultShown）。
// 実機 1 回目: T-14 の 13mm の 2 つ（射撃・撃退と撃沈。ui/pt-gun-lines）。出来事は 13mm の出来事の通し番号が増えてから PT_RESULT_SHOW_MS の間（赤い線に隠れている間は始めず、航過の結果は出来事の後に出す）。
// 実機 2 回目のレビュー R2・ux-3: 米PT の時刻の旗は ui/pt-line-clock（出来事は 1 度出たら出し直さない・同じ PT の連射の結果は出来事の行に足す）。
// v0.6.4: 味方の大発の輸送隊（jp_01）: 平常の行は ptKey と convoyKey の両方で組み直し、沈没・上陸の出来事（時計は pt-line-clock）、呼びかけの語「大発 上陸 2/3 ・ 」（ui/convoy-lines）。
// v0.6.5: 機関の不調（jp_05）の 3 つのモード（文とキーは ui/engine-lines。過熱の出来事の時計は pt-line-clock）と、赤い線・結果・接触の行の末尾の札（engineTagKey で組み直す）。
// v0.6.7: 夜の哨戒機（jp_02）の 4 つのモード（文とキーは ui/patrol-lines。lastPatrolKey）。
// v0.6.9 S0: 米PT・輸送隊・機関・水上機の 4 つのキーの組み立ては ui/mission-line-keys（純粋な関数。tests/mission-line-keys が v0.6.8 の式の写しと比べる）。
// v0.6.9 S6a: 停泊して揚陸する輸送船（jp_04）のモード 35・36・37 と決着の前の輪の中の待ち（文とキーは ui/landing-lines の landingLine・landingKey。出来事の時計は pt-line-clock）。平常・呼びかけは landingKey でも組み直す。v0.6.11 S5: jp_03 のモード 38（ui/special-line → ui/evac-lines。キーは lKey の欄）。
import Phaser from 'phaser';
import { DEPTH, GAME_WIDTH, HUD_MARGIN } from '../config/game-config';
import { HUD_CLOCK_GAP_PX, HUD_CLOCK_MAX_W_PX } from '../config/hud-text-config';
import { BARGE_EVENT_SHOW_MS } from '../config/hunt-config';
import { ESCORT_EVENT_SHOW_MS } from '../config/ui-config';
import {
  HUD_COLOR_STRONG,
  HUD_COLOR_WARN,
  HUD_DEBUG_LINE_HEIGHT,
  HUD_FONT_MISSION_PX,
  HOME_MARKER_DISTANCE_STEP_M,
  SHALLOW_WARN_STEP_M,
  STORM_AHEAD_STEP_M,
  TARGET_MARKER_DISTANCE_STEP_M,
  STORM_WARN_STEP_M,
  hudTextStyle,
} from '../config/ui-config';
import type { BoatTelemetry } from '../core/boat-motion';
import { FF_CHALLENGE } from '../core/friendly';
import { CALL_DAWN, CALL_FUEL, topCall } from '../core/mission-flow';
import { STORM_AHEAD, STORM_NEAR } from '../core/storm';
import {
  ADRIFT_LINE, DETECT_RANGE_STEP_M, ESCORT_DISTANCE_STEP_M, GUN_DISTANCE_STEP_M, WAITING_LINE, bargeEventLine, bargeRunLine, bargeSightedLine, batteryLine, escortHitLine, escortLagLine, escortLostLine, friendlyLine, friendlyResultLine, gunLine,
  gunReloadStep, normalLineJa, shallowsLine, sightedFast, stormLine,
} from './hud-lines';
import { bargeEventLineEn, bargeRunLineEn, bargeSightedLineEn, batteryLineEn, gunLineEn } from './barge-lines-en';
import { ADRIFT_LINE_EN, WAITING_LINE_EN, escortHitLineEn, escortLagLineEn, escortLostLineEn, friendlyLineEn, friendlyResultLineEn, normalLineEn, shallowsLineEn, stormLineEn } from './hud-lines-en';
import { airRaidTagJa, bargeHideTagKey, callLineText, clockKey, lineFitScale } from './dawn-lines';
import { callLineTextEn } from './dawn-lines-en';
import { isEn } from '../i18n/lang';
import { airLine, strikeKeyOf, strikeModeOf } from './mission-line-air';
import { composeLineKeys, createLineKeys } from './mission-line-keys';
import type { LineBuffer } from './line-buffer';
import { patrolKey, patrolLine, patrolModeOf } from './patrol-lines';
import { engineLine, engineTagJa } from './engine-lines';
import { convoyEventLineGb } from './gunboat-lines';
import { landingPassTailEn, landingPassTailJa, specialLine } from './special-line';
import { ptLine } from './pt-lines';
import { convoyEventLineGbEn, engineLineEn, engineTagEn, patrolLineEn, ptLineEn } from './pt-lines-en';
import { PtLineClock } from './pt-line-clock';
import {
  MISSION_ADRIFT, MISSION_BARGE_EVENT, MISSION_BARGE_RUN, MISSION_BARGE_SIGHTED, MISSION_BATTERY, MISSION_CALL, MISSION_ESCORT_HIT, MISSION_ESCORT_LAG, MISSION_ESCORT_LOST, MISSION_FRIENDLY, MISSION_FRIENDLY_RESULT, MISSION_GUN,
  MISSION_NORMAL, MISSION_PLANE_ATTACK, MISSION_SHALLOWS, MISSION_STORM, MISSION_STORM_WARN, MISSION_WAITING,
  MISSION_CONVOY_EVENT, MODE_FLAG_BARGE_EVENT, MODE_FLAG_ESCORT_HIT, bargeRunning, missionMode, stormWarning,
} from './mission-mode';

export class MissionLine {
  private readonly missionText: Phaser.GameObjects.Text | LineBuffer;
  private lastMissionMode = -1;
  private lastCall = -1;
  private lastHomeStep = -1;
  private lastShallowState = -1;
  private lastShallowStep = -1;
  private lastFriendlyPhase = -1;
  private lastFriendlyLeft = -1;
  private lastFriendlyPasses = -1;
  private lastFriendlyOutcome = -1;
  private lastFriendlyPending = false;
  private lastStormState = -1;
  private lastStormFast = false;
  private lastStormNorth = true;
  private lastStormStep = -1;
  /** 水上機の 2 行目のキー（段階・確定・航跡・照明弾・爆弾・結果・撃沈・距離の刻みを 1 つの数に詰める） */
  private lastPlaneKey = -1;
  /** 大発掃討の 2 行目のキー（射撃の状態・速すぎ・遠い・撃破・上陸・直後の出来事・上陸までの秒・距離の刻み。v0.4.2。沿岸砲・弾倉交換の秒） */
  private lastBargeKey = -1;
  /** 撃つ前の手引きのキー（気づかれた・速い・最寄りの大発までの 50 m 刻み・見つかる距離の刻み） */
  private lastSightKey = -1;
  private lastTimeLeft = -1;
  private lastHits = -1;
  private lastShipsSunk = -1;
  private lastTransportSunk = false;
  /** 撃破・上陸の直後の表示（1 撃破 / 2 上陸）と、その終わりの時刻 ms */
  private eventKind = 0;
  private eventUntil = 0;
  private seenSunk = 0;
  private seenBeached = 0;
  /** 僚艇（v0.4.4）: 前回見た HP と被弾の表示の終わり ms、2 行目のキー（沈没・被弾・HP・遅れの刻み） */
  private seenEscortHp = -1;
  private escortHitUntil = 0;
  private lastEscortKey = -1;
  /** 夜明けの空襲の 2 行目のキー（v0.6.1。ui/dawn-lines の strikeKey）と、後ろの「大発 岸へ N 隻」のキー（v0.6.2 実機 1 回目。bargeHideTagKey） */
  private lastStrikeKey = -1;
  private lastBargeTagKey = 0;
  /** 米PT（v0.6.3）: 2 行目のキー（ui/pt-lines の ptKey）と、攻撃の結果・13mm の出来事の時刻の旗（ui/pt-line-clock） */
  private lastPtKey = -1;
  private readonly ptClock = new PtLineClock();
  /** 米PT・輸送隊・機関・水上機のキーの入れ物（v0.6.9 S0。ui/mission-line-keys。1 個だけ） */
  private readonly keys = createLineKeys();
  /** 味方の大発の輸送隊（v0.6.4）: 2 行目のキー（ui/convoy-lines の convoyKey。平常の行の浜まで・出来事） */
  private lastConvoyKey = -1;
  /** 機関の不調（v0.6.5）: 2 行目のキー（ui/engine-lines の engineKey。モード 28〜30）と、米PT の行の末尾の札のキー（engineTagKey。0 なし・1 限界・2 不調） */
  private lastEngineKey = -1;
  private lastEngineTagKey = 0;
  /** 夜の哨戒機（v0.6.7。jp_02）: 2 行目のキー（ui/patrol-lines の patrolKey。モード 31〜34） */
  private lastPatrolKey = -1;
  /** 停泊して揚陸する輸送船（v0.6.9。jp_04）: 2 行目のキー（ui/landing-lines の landingKey・landingEventKey） */
  private lastLandingKey = -1;
  private lastLandingEventKey = -1;

  /** into を渡せば字を描かずにそこへ書く（v0.13.20。下の知らせの窓が置き直して描く） */
  constructor(scene: Phaser.Scene, into?: LineBuffer) {
    this.missionText = into ?? scene.add
      .text(GAME_WIDTH / 2, HUD_MARGIN + HUD_DEBUG_LINE_HEIGHT, '', hudTextStyle(HUD_FONT_MISSION_PX, HUD_COLOR_STRONG))
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hud);
  }

  /** いま出している行のモード（ui/mission-mode） */
  get mode(): number {
    return this.lastMissionMode;
  }

  /** 毎フレーム。nowMs は scene.time.now（撃破・上陸の直後の表示の時間） */
  refresh(t: BoatTelemetry, nowMs: number): void {
    if (t.bargesSunk > this.seenSunk || t.bargesBeached > this.seenBeached) {
      this.eventKind = t.bargesSunk > this.seenSunk ? 1 : 2;
      this.eventUntil = nowMs + BARGE_EVENT_SHOW_MS;
      this.seenSunk = t.bargesSunk;
      this.seenBeached = t.bargesBeached;
    }
    const event = nowMs < this.eventUntil ? this.eventKind : 0;
    // 僚艇の被弾（v0.4.4）: HP が減ったら ESCORT_EVENT_SHOW_MS の間「被弾！」（沈んだら「沈没」の行が勝つ）
    if (t.escortEnabled) {
      if (this.seenEscortHp >= 0 && t.escortHp < this.seenEscortHp) this.escortHitUntil = nowMs + ESCORT_EVENT_SHOW_MS;
      this.seenEscortHp = t.escortHp;
    }
    const escortHit = t.escortEnabled && !t.escortSunk && nowMs < this.escortHitUntil;
    // 時計のキー（夜明け前は残り秒の切り上げ、夜明けの後は負の数で夜明け後の秒。v0.6.1）。v0.6.2 実機 2 回目から 2 行目に時計の文字は出さない（左上の時計と重なる）が、
    // キーに入っていない値（見えている敵・大発の手引きなど）を毎秒拾い直すために、見直しの合図としては残す（同じ文字なら setText は描き直さない）
    const timeLeft = clockKey(t);
    const call = topCall(t.callFlags);
    const stormWarn = stormWarning(t);
    const bargeRun = bargeRunning(t);
    // 米PT: 赤い線 > 13mm の出来事 > 攻撃の結果（上の行に隠れている間は始めない）と、攻撃の後に弾が飛んでいる間の赤い線の行の保ち（ui/pt-line-clock）
    const flags = (event !== 0 ? MODE_FLAG_BARGE_EVENT : 0) | (escortHit ? MODE_FLAG_ESCORT_HIT : 0) | this.ptClock.flags(t, nowMs, this.lastMissionMode);
    const mode = missionMode(t, call, flags);
    this.ptClock.shown(mode, nowMs);
    // 米PT・輸送隊・機関・水上機のキー（ui/mission-line-keys。v0.6.9 S0 で切り出し。shown の後・同じ式と順）
    const { ptMode, pKey, cKey, engineMode, eKey, eTag, planeMode, planeKey, lKey, leKey } = composeLineKeys(this.keys, t, mode, flags, this.lastPtKey, this.ptClock.merge, this.ptClock.convoyEvent, this.ptClock.landingEv, this.ptClock.strait);
    // 暴風の距離の刻み: 近いときは 50 m、予報は 100 m（それ以外は 0）
    const stormStep = t.stormState === STORM_NEAR ? Math.ceil(t.stormGapM / STORM_WARN_STEP_M) : t.stormState === STORM_AHEAD ? Math.ceil(t.stormGapM / STORM_AHEAD_STEP_M) : 0;
    const shallowStep = Math.ceil(t.shallowAheadM / SHALLOW_WARN_STEP_M);
    // 大発掃討のキー（v0.4.2）: 射撃の状態・速すぎ・遠い・撃破・上陸・直後の出来事・上陸までの秒（31 まで）・距離の刻み（127 まで）・沿岸砲・弾倉交換の残り秒（bit 27〜29。v0.6.8 実機 1 回目）。
    // 距離は切り上げ（表示が実際より近くならない。「遠い」も表示の値で決める＝gunLine と同じ）
    const distStep = Math.min(127, Math.ceil(t.gunTargetM / GUN_DISTANCE_STEP_M));
    const escapeS = bargeRun ? Math.min(31, Math.ceil(t.bargeEscapeS)) : 0;
    const bargeKey = t.gunMission
      ? t.gunStatus | (t.gunFast ? 8 : 0) | (distStep * GUN_DISTANCE_STEP_M > t.gunEffectiveM ? 16 : 0) | (t.bargesSunk << 5) | (t.bargesBeached << 8) | (event << 11) | (escapeS << 13) | (distStep << 18) | (t.batteryInArc ? 1 << 25 : 0) | (t.batteryAlerted ? 1 << 26 : 0) | (gunReloadStep(t) << 27)
      : 0;
    // 撃つ前の手引き: 最寄りの浮いている大発まで 50 m 刻みの切り上げ（「300 m で撃て」の 300 m は 300 m 以内。画面外の矢印も大発の任務は切り上げ。平方根はこのモードの間だけフレームに 1 回）
    const sightStep = mode === MISSION_BARGE_SIGHTED ? Math.ceil(Math.sqrt(t.enemyDx * t.enemyDx + t.enemyDy * t.enemyDy) / TARGET_MARKER_DISTANCE_STEP_M) : 0;
    // 手引きのキー: 気づかれた・速い（減速の合図）・距離の刻み・見つかる距離の刻み（速いときの文に出る）
    const sightKey = mode === MISSION_BARGE_SIGHTED ? 1 | (t.playerDetected ? 2 : 0) | (sightedFast(t) ? 4 : 0) | (sightStep << 3) | (Math.round(t.detectRangeM / DETECT_RANGE_STEP_M) << 9) : 0;
    // 僚艇のキー（v0.4.4）: 沈没・被弾・HP（整数）・遅れの刻み（遅れの行のときだけ）
    const lagStep = mode === MISSION_ESCORT_LAG ? Math.ceil(t.escortDistM / ESCORT_DISTANCE_STEP_M) : 0;
    const escortKey = t.escortEnabled ? 1 | (t.escortSunk ? 2 : 0) | (escortHit ? 4 : 0) | (Math.ceil(t.escortHp) << 3) | (lagStep << 11) : 0;
    // 識別の残り秒は 5,4,3,2,1（0 は出さない）
    const ffLeft = t.friendlyPhase === FF_CHALLENGE ? Math.max(1, Math.ceil(t.friendlyLeftS)) : 0;
    // 距離は輪の縁まで（目盛り・呼びかけ・Result と同じ基準）。切り上げなので輪の外では 0 にならない
    const homeStep = Math.ceil(t.homeEdgeM / HOME_MARKER_DISTANCE_STEP_M);
    const strikeMode = strikeModeOf(mode); // 夜明けの空襲の 2 つ（20・21）
    const sKey = strikeKeyOf(t, strikeMode);
    const patrolMode = patrolModeOf(mode); // 夜の哨戒機の 4 つ（31〜34。v0.6.7）
    const paKey = patrolMode ? patrolKey(t, mode) : 0;
    // 夜明けに岸へ逃げる大発（v0.6.2 実機 1 回目）: 上陸の直後の表示（event 2）の間は「上陸 N 隻」
    const landedShow = event === 2;
    const tagKey = strikeMode ? bargeHideTagKey(t.dawn, landedShow) : 0;
    if (
      mode !== this.lastMissionMode ||
      call !== this.lastCall ||
      timeLeft !== this.lastTimeLeft ||
      t.hits !== this.lastHits ||
      t.shipsSunk !== this.lastShipsSunk ||
      t.transportSunk !== this.lastTransportSunk ||
      (mode === MISSION_CALL && homeStep !== this.lastHomeStep) ||
      ((mode === MISSION_SHALLOWS || mode === MISSION_FRIENDLY) && (t.shallowState !== this.lastShallowState || shallowStep !== this.lastShallowStep)) ||
      (mode === MISSION_FRIENDLY &&
        (t.friendlyPhase !== this.lastFriendlyPhase || ffLeft !== this.lastFriendlyLeft || t.friendlyPasses !== this.lastFriendlyPasses || t.friendlyPending !== this.lastFriendlyPending)) ||
      (mode === MISSION_FRIENDLY_RESULT && (t.friendlyOutcome !== this.lastFriendlyOutcome || t.friendlyPasses !== this.lastFriendlyPasses)) ||
      (planeMode && planeKey !== this.lastPlaneKey) ||
      bargeKey !== this.lastBargeKey ||
      sightKey !== this.lastSightKey ||
      escortKey !== this.lastEscortKey ||
      sKey !== this.lastStrikeKey ||
      tagKey !== this.lastBargeTagKey ||
      pKey !== this.lastPtKey ||
      cKey !== this.lastConvoyKey ||
      eKey !== this.lastEngineKey ||
      eTag !== this.lastEngineTagKey ||
      paKey !== this.lastPatrolKey ||
      lKey !== this.lastLandingKey ||
      leKey !== this.lastLandingEventKey ||
      ((mode === MISSION_ESCORT_LOST || mode === MISSION_ESCORT_LAG) && (homeStep !== this.lastHomeStep || t.shallowState !== this.lastShallowState || shallowStep !== this.lastShallowStep || t.stormFast !== this.lastStormFast || t.stormState !== this.lastStormState)) ||
      ((mode === MISSION_GUN || mode === MISSION_BARGE_RUN || mode === MISSION_BARGE_SIGHTED || mode === MISSION_BATTERY) && (t.shallowState !== this.lastShallowState || shallowStep !== this.lastShallowStep)) ||
      (mode === MISSION_PLANE_ATTACK && (t.shallowState !== this.lastShallowState || shallowStep !== this.lastShallowStep || t.stormFast !== this.lastStormFast || t.stormState !== this.lastStormState)) ||
      // 暴風のキー: 警告・情報・味方機の行は fast も文に効く。平常の予報は state・向き・距離だけ（fast は文に出ないので見ない）
      ((mode === MISSION_STORM_WARN || mode === MISSION_STORM || mode === MISSION_FRIENDLY) && t.stormFast !== this.lastStormFast) ||
      ((mode === MISSION_STORM_WARN || mode === MISSION_STORM || mode === MISSION_NORMAL || mode === MISSION_FRIENDLY) &&
        (t.stormState !== this.lastStormState || t.stormNorth !== this.lastStormNorth || stormStep !== this.lastStormStep))
    ) {
      this.lastMissionMode = mode;
      this.lastCall = call;
      this.lastTimeLeft = timeLeft;
      this.lastHits = t.hits;
      this.lastShipsSunk = t.shipsSunk;
      this.lastTransportSunk = t.transportSunk;
      this.lastHomeStep = homeStep;
      this.lastShallowState = t.shallowState;
      this.lastShallowStep = shallowStep;
      this.lastFriendlyPhase = t.friendlyPhase;
      this.lastFriendlyLeft = ffLeft;
      this.lastFriendlyPasses = t.friendlyPasses;
      this.lastFriendlyOutcome = t.friendlyOutcome;
      this.lastFriendlyPending = t.friendlyPending;
      this.lastStormState = t.stormState;
      this.lastStormFast = t.stormFast;
      this.lastStormNorth = t.stormNorth;
      this.lastStormStep = stormStep;
      this.lastPlaneKey = planeKey;
      this.lastBargeKey = bargeKey;
      this.lastSightKey = sightKey;
      this.lastEscortKey = escortKey;
      this.lastStrikeKey = sKey;
      this.lastBargeTagKey = tagKey;
      this.lastPtKey = pKey;
      this.lastConvoyKey = cKey;
      this.lastEngineKey = eKey;
      this.lastEngineTagKey = eTag;
      this.lastPatrolKey = paKey;
      this.lastLandingKey = lKey;
      this.lastLandingEventKey = leKey;
      // 夜の哨戒機（v0.6.7）か、揚陸の出来事・輸送船への脅威・射線・輪の中の待ち（v0.6.9。ui/landing-lines の landingLine。揚陸の無い任務とほかのモードは null）。モードは重ならない
      const special = patrolMode ? (isEn() ? patrolLineEn(t, mode) : patrolLine(t, mode)) : specialLine(t, mode, this.ptClock); // v0.6.11 S5: 空襲下の退避（jp_03）のモード 38 も（ui/special-line）
      if (special) {
        this.missionText.setText(special.text).setColor(special.color);
      } else if (mode === MISSION_CONVOY_EVENT) {
        const l = isEn() ? convoyEventLineGbEn(t, this.ptClock.convoyEvent) : convoyEventLineGb(t, this.ptClock.convoyEvent); // 大発の沈没・上陸と、隼艇の沈没・決着の末尾「隼艇は浜に残る」（v0.6.6。隼艇のいない任務は convoyEventLine と同じ）
        this.missionText.setText(l.text).setColor(l.color);
      } else if (engineMode) {
        const l = isEn() ? engineLineEn(t, mode, eKey) : engineLine(t, mode, eKey);
        this.missionText.setText(l.text).setColor(l.color);
      } else if (ptMode) {
        const l = isEn() ? ptLineEn(t, mode, pKey) : ptLine(t, mode, pKey);
        const tail = isEn() ? landingPassTailEn(t, mode) : landingPassTailJa(t, mode); // 赤い線の間に輸送船を狙う PT（v0.6.9 S8 のレビュー game-1。揚陸の無い任務は ''）
        this.missionText.setText((eTag === 0 ? l.text : l.text + (isEn() ? engineTagEn(eTag) : engineTagJa(eTag))) + tail).setColor(tail === '' ? l.color : HUD_COLOR_WARN);
      } else if (strikeMode || planeMode) {
        const l = airLine(t, strikeMode, shallowStep, stormWarn, escortHit, landedShow); // 空襲（僚艇の HP と被弾は行の中）か水上機の行（ui/mission-line-air）
        this.missionText.setText(l.text).setColor(l.color);
      } else if (mode === MISSION_ESCORT_LOST || mode === MISSION_ESCORT_HIT || mode === MISSION_ESCORT_LAG) {
        const l = mode === MISSION_ESCORT_LOST ? (isEn() ? escortLostLineEn(homeStep) : escortLostLine(homeStep)) : mode === MISSION_ESCORT_HIT ? (isEn() ? escortHitLineEn(t) : escortHitLine(t)) : isEn() ? escortLagLineEn(t, lagStep, shallowStep, stormWarn) : escortLagLine(t, lagStep, shallowStep, stormWarn);
        this.missionText.setText(l.text).setColor(l.color);
      } else if (mode === MISSION_GUN || mode === MISSION_BARGE_RUN || mode === MISSION_BARGE_EVENT || mode === MISSION_BARGE_SIGHTED || mode === MISSION_BATTERY) {
        const l = isEn()
          ? mode === MISSION_GUN
            ? gunLineEn(t, distStep, escapeS, shallowStep)
            : mode === MISSION_BARGE_RUN
              ? bargeRunLineEn(t, escapeS, shallowStep)
              : mode === MISSION_BARGE_SIGHTED
                ? bargeSightedLineEn(t, sightStep * TARGET_MARKER_DISTANCE_STEP_M, shallowStep)
                : mode === MISSION_BATTERY
                  ? batteryLineEn(t, shallowStep)
                  : bargeEventLineEn(t, event)
          : mode === MISSION_GUN
            ? gunLine(t, distStep, escapeS, shallowStep)
            : mode === MISSION_BARGE_RUN
              ? bargeRunLine(t, escapeS, shallowStep)
              : mode === MISSION_BARGE_SIGHTED
                ? bargeSightedLine(t, sightStep * TARGET_MARKER_DISTANCE_STEP_M, shallowStep)
                : mode === MISSION_BATTERY
                  ? batteryLine(t, shallowStep)
                  : bargeEventLine(t, event);
        this.missionText.setText(l.text).setColor(l.color);
      } else if (mode === MISSION_FRIENDLY) {
        const l = isEn() ? friendlyLineEn(t, ffLeft, shallowStep, stormWarn) : friendlyLine(t, ffLeft, shallowStep, stormWarn);
        this.missionText.setText(l.text).setColor(l.color);
      } else if (mode === MISSION_FRIENDLY_RESULT) {
        const l = isEn() ? friendlyResultLineEn(t) : friendlyResultLine(t);
        this.missionText.setText(l.text).setColor(l.color);
      } else if (mode === MISSION_STORM_WARN || mode === MISSION_STORM || mode === MISSION_SHALLOWS || mode === MISSION_WAITING || mode === MISSION_ADRIFT) {
        // 暴風（縁までの距離か中。速すぎれば警告色）・浅瀬（接近・中・座礁。どれでもなければ書き換えない）・魚雷の決着待ち・燃料切れ（文は ui/hud-lines）
        const l = isEn()
          ? mode === MISSION_SHALLOWS ? shallowsLineEn(t, shallowStep) : mode === MISSION_WAITING ? WAITING_LINE_EN : mode === MISSION_ADRIFT ? ADRIFT_LINE_EN : stormLineEn(t, mode === MISSION_STORM_WARN, stormStep * STORM_WARN_STEP_M)
          : mode === MISSION_SHALLOWS ? shallowsLine(t, shallowStep) : mode === MISSION_WAITING ? WAITING_LINE : mode === MISSION_ADRIFT ? ADRIFT_LINE : stormLine(t, mode === MISSION_STORM_WARN, stormStep * STORM_WARN_STEP_M);
        if (l) this.missionText.setText(l.text).setColor(l.color);
      } else if (mode === MISSION_CALL) {
        const warn = (call & (CALL_FUEL | CALL_DAWN)) !== 0;
        // 輸送隊の任務（v0.6.4）の決着は「大発 上陸 2/3 ・ 帰投せよ」（燃料・夜明けの理由が上ならその頭。core/mission-flow の topCall は 1 ビットだけ）、決着の前の夜明け近しは「大発の上陸を待て」（ui/dawn-lines）
        this.missionText.setText(isEn() ? callLineTextEn(t, call, homeStep) : callLineText(t, call, homeStep)).setColor(warn ? HUD_COLOR_WARN : HUD_COLOR_STRONG);
      } else {
        // 平常: 帯が近づいていれば予報を付ける。大発の任務は、見えている大発が無く残りがあれば狩り場と来る方角（「大発は南の岸沿いを東から」）。
        // 駆逐艦が 2 隻以上（ハード。v0.4.5）なら「撃沈 N/M」を足す。文は ui/hud-lines の normalLineJa（v0.11.0 S3a で移した）と英語の ui/hud-lines-en の normalLineEn
        const forecastM = stormStep * STORM_AHEAD_STEP_M;
        this.missionText.setText(isEn() ? normalLineEn(t, forecastM) : normalLineJa(t, forecastM, airRaidTagJa(t))).setColor(HUD_COLOR_STRONG);
      }
      // 左上の時計を避ける（Text.width は等倍の幅）
      const k = lineFitScale(this.missionText.width, GAME_WIDTH, HUD_MARGIN + HUD_CLOCK_MAX_W_PX + HUD_CLOCK_GAP_PX);
      if (k !== this.missionText.scaleX) this.missionText.setScale(k);
    }
  }

  destroy(): void {
    this.missionText.destroy();
  }
}
