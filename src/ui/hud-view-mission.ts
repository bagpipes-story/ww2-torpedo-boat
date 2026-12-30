// 任務のテレメトリ → 計器の値（v0.13.20。core/hud-view）。読むだけ・毎フレーム書き替えるだけ（確保しない）。隠すべき事は出さない: 敵の方位と「そば」は目で見えている艦だけ（enemySighted）。
import { CALL_FUEL } from '../core/mission-flow';
import { DAWN_AIR_ENEMY } from '../core/dawn-air';
import { ENGINE_FINAL } from '../core/engine-trouble';
import { SW_WAIT_NEUTRAL } from '../core/evac-data';
import { FF_CHALLENGE, FF_STRAFE } from '../core/friendly';
import { GUN_FIRING } from '../core/gun-battery';
import { bearingDeg } from '../core/hud-telemetry';
import { LD_DONE, LD_SUNK } from '../core/landing';
import {
  AIR_HIDDEN, AIR_HULL, AIR_NONE, AIR_RADAR, AIR_SORTIE, AIR_WAKE, CLOCK_DAWN, CLOCK_RAID, CLOCK_RESCUE, LAND_DONE, LAND_GOING, LAND_LOST, LAND_NONE, STEALTH_AIR, STEALTH_CLEAR, STEALTH_FLARE, STEALTH_LIT, STEALTH_NEAR, STEALTH_NEAR_RATIO, STEALTH_SAFE, STEALTH_SEEN, STEALTH_SMOKE, SWITCH_NONE,
  TALLY_NONE, TALLY_SHIPS, WAVE_DONE, WAVE_NEXT, WAVE_NONE, WAVE_OFF,
  type HudView,
} from '../core/hud-view';
import type { BoatTelemetry } from '../core/boat-telemetry';
import type { SpeedStep } from '../core/boat-motion';
import { SHALLOW_INSIDE, SHALLOW_NONE } from '../core/shallows';
import { STORM_INSIDE, STORM_NEAR } from '../core/storm';
import { mpsToKt } from '../core/units';
import { PLANE_ORDER_M } from '../config/hud-sea-config';
import { SHALLOW_SPEED_WARN_MARGIN_KT } from '../config/hunt-config';
import { planeApproaching } from './hud-lines';
import { landingLeftS } from './landing-lines';
import { PATROL_STATUS_DAWN, PATROL_STATUS_HIDDEN, PATROL_STATUS_HULL, PATROL_STATUS_RADAR, PATROL_STATUS_SORTIE, patrolStatusOf } from './patrol-lines';
import { gunButtonReloadN } from './pt-gun-lines';

const BAND: Readonly<Record<SpeedStep, number>> = { stop: 0, silent: 1, cruise: 2, full: 3 };

/** 作る時に 1 回決まる値 */
export interface MissionViewSetup {
  readonly durationS: number;
  readonly tubes: number;
  readonly smokeTotalS: number;
  readonly smokeCoolTotalS: number;
  readonly identifyTotalS: number;
  /** ［任務］の行が無く、艦を沈めるのが目的の任務（us_02・us_04・us_06・jp_06）: 左上の札に相手の艦影を出す */
  readonly tally: boolean;
  /** 敵艦隊がいなくなれば帰投しなくても終わる任務（us_02。data の fleet_gone_clears） */
  readonly fleetClears: boolean;
}
/** 空からの見え方の段（ui/patrol-lines の PATROL_STATUS_*）→ 札の段 */
const airOf = (st: number): number => (st === PATROL_STATUS_SORTIE || st === PATROL_STATUS_DAWN ? AIR_SORTIE : st === PATROL_STATUS_RADAR ? AIR_RADAR : st === PATROL_STATUS_HULL ? AIR_HULL : st === PATROL_STATUS_HIDDEN ? AIR_HIDDEN : AIR_WAKE);

export function writeMissionView(v: HudView, t: BoatTelemetry, s: MissionViewSetup): void {
  const h = t.hud!;
  v.headingDeg = t.headingDeg;
  v.speedKt = mpsToKt(t.speedMps);
  v.silentKt = h.silentKt;
  v.cruiseKt = h.cruiseKt;
  v.maxKt = h.maxKt;
  v.band = BAND[t.targetStep];
  v.limitKt = limitOf(t, h.reef);
  const now = limitOf(t, h.reefNear);
  v.overKt = v.speedKt > now ? now : NaN;
  v.over = !Number.isNaN(v.overKt) || reefEdge(t, v);
  v.homeDeg = t.evac.enabled || t.atHome ? NaN : bearingDeg(t.homeDx, t.homeDy);
  v.enemyDeg = t.enemySighted ? bearingDeg(t.enemyDx, t.enemyDy) : NaN;
  v.planeDeg = Number.isNaN(t.planeDx) ? NaN : bearingDeg(t.planeDx, t.planeDy);
  const blip = t.radar.enabled && t.radar.contacts > 0 && !t.enemySighted ? t.radar.blips[0] : undefined;
  v.radarDeg = blip ? bearingDeg(blip.x - t.radar.boatX, blip.y - t.radar.boatY) : NaN;
  v.litDeg = h.litDeg;
  writeStealth(v, t);
  v.hold01 = h.hold01;
  v.rain = t.stormLos && !t.destroyerSunk;
  writeClock(v, t, s);
  v.hp = Math.max(0, t.hp);
  v.hpMax = t.hpMax;
  v.crew = t.crewAlive;
  v.fire = t.onFire;
  v.engine = t.engineDamaged;
  v.fuel01 = t.fuel01;
  v.fuelNeed01 = t.evac.enabled ? 0 : t.fuelNeed01;
  const ev = t.evac;
  v.waveState = !ev.enabled ? WAVE_OFF : ev.settled ? WAVE_DONE : Number.isNaN(ev.nextWaveS) ? WAVE_NONE : WAVE_NEXT;
  v.waveS = v.waveState === WAVE_NEXT ? ev.nextWaveS : NaN;
  v.hasSquadHp = ev.enabled;
  v.seat = ev.seatSeq;
  if (ev.enabled) {
    v.squadNo = ev.control;
    for (let i = 0; i < 3; i++) v.squadHp[i] = ev.hp[i]!;
  }
  // 沈める相手（HUD が前から言っている数だけ: 「撃沈 n/N」「輸送船 健在」。ハードの駆潜艇は数えない）
  v.tally = s.tally ? TALLY_SHIPS : TALLY_NONE;
  v.tallyOf = t.shipsTotal;
  v.tallySunk = t.shipsSunk;
  v.tallyTransport = !t.transportEnabled ? 0 : t.transportSunk ? 2 : 1;
  v.tallyGone = t.dawn.shipsGone;
  v.fuelWarn = (t.callFlags & CALL_FUEL) !== 0 || t.fuelEmpty;
  v.heat01 = t.engine.on ? t.engine.heat : NaN;
  v.heatStage = t.engine.stage;
  v.limpS = t.engine.limpLeftS;
  v.land = !t.landing.enabled ? LAND_NONE : t.landing.phase === LD_DONE ? LAND_DONE : t.landing.phase === LD_SUNK ? LAND_LOST : LAND_GOING;
  v.land01 = t.landing.pct;
  v.landS = landingLeftS(t.landing);
  const a = t.arms;
  v.tubes = s.tubes;
  v.aboard = a.torpedoesAboard;
  v.torpOk = a.torpedoUsable;
  v.gunOk = t.hp > 0;
  v.magLeft = h.magLeft;
  v.magMax = h.magMax;
  v.reload01 = h.reload01;
  v.reloadN = Math.max(gunButtonReloadN(t), a.reloadN);
  v.firing = a.gunFiring;
  v.smokeLeftS = t.smokeLeftS;
  v.smokeTotalS = s.smokeTotalS;
  v.smokeCoolS = t.smokeCooldownS;
  v.smokeCoolTotalS = s.smokeCoolTotalS;
  v.douse01 = h.douse01;
  v.identifyOn = t.friendlyPhase === FF_CHALLENGE || (t.friendlyPhase === FF_STRAFE && !t.friendlyPending);
  v.identifyLeftS = t.friendlyPhase === FF_CHALLENGE ? t.friendlyLeftS : 0;
  v.identifyTotalS = s.identifyTotalS;
  v.nextSquad = t.evac.enabled ? t.evac.nextSwitch : SWITCH_NONE;
  v.helmDead = t.evac.enabled && t.evac.latch === SW_WAIT_NEUTRAL;
  // 自艇が沈んだ後・燃料切れの漂流（帰れない）・敵艦隊がいなくなって終わる 2 秒の間（帰らなくてよい）は急かさない
  v.goHome = t.callFlags !== 0 && t.hp > 0 && !t.fuelEmpty && !t.atHome && !t.evac.enabled && !(s.fleetClears && fleetOut(t));
}

/** 敵の駆逐艦と輸送船がみな沈んだか去った */
const fleetOut = (t: BoatTelemetry): boolean => t.dawn.shipsGone || (t.destroyerSunk && (!t.transportEnabled || t.transportSunk));

/** 機の「減速」を大きく言う時（舵輪の輪と ui/mission-desk の板が同じ物を読む）: 機が近くて、どの艦にも見つかっていない間だけ。遠い機や、艦に見つかっている間（逃げる方が先）は、上の 1 行の琥珀だけ */
export const planeOrders = (t: BoatTelemetry): boolean => t.planeDistM <= PLANE_ORDER_M && !(t.playerDetected || t.illuminated || t.starLit);
/** 今守る速さの上限（近い・中の物だけ。いちばん低い物。reef は警告の消えた浅瀬も数えるか: 舵輪の琥珀の輪は抜けるか離れるまで〔core/reef-watch〕、「超えている」は艇首の先にまだある間だけ） */
function limitOf(t: BoatTelemetry, reef: boolean): number {
  let k = Infinity;
  if (t.stormState === STORM_NEAR || t.stormState === STORM_INSIDE) k = Math.min(k, t.stormSafeKt);
  if (t.shallowState !== SHALLOW_NONE || reef) k = Math.min(k, t.shallowSafeKt);
  if (planeApproaching(t) && t.planeWake && planeOrders(t)) k = Math.min(k, t.planeWakeKt);
  if (t.gunMission && t.gunStatus === GUN_FIRING && t.gunFast) k = Math.min(k, t.gunSteadyKt); // 速すぎて当たらない
  if (t.engine.on && t.engine.stage === ENGINE_FINAL && t.hud) k = Math.min(k, t.hud.cruiseKt);
  return k === Infinity ? NaN : k;
}
/** 浅瀬の中だけは、上限の 1 kt 手前から超えたと同じに出す（超えた瞬間に座礁する＝超えてからでは遅い） */
const reefEdge = (t: BoatTelemetry, v: HudView): boolean => t.shallowState === SHALLOW_INSIDE && Math.round(v.speedKt) >= t.shallowSafeKt - SHALLOW_SPEED_WARN_MARGIN_KT;

/** 見つかり方の段。見つかっている間は、煙で線が切れても「見つかった」のまま（敵は 8 秒覚えている・弾もまだ落ちてくる）＝煙は印（smoked）だけ。灰の「煙幕の中」は見つかっていない時だけ。殴り込みと同じ順 */
function writeStealth(v: HudView, t: BoatTelemetry): void {
  v.detectM = t.detectRangeM;
  v.smoked = t.hiddenBySmoke;
  const pst = patrolStatusOf(t.patrol, t.targetStep, t.dawn.reached && t.dawn.strikeEnabled);
  v.air = pst >= 0 ? airOf(pst) : AIR_NONE;
  if (t.evac.enabled) {
    v.stealth = STEALTH_CLEAR;
    v.detectM = 0;
  } else if (pst >= 0) {
    // 夜の哨戒機（jp_02）: 空からの見え方。航跡が見える速さ＝そば・止まっていれば見えない
    const p = t.patrol;
    const wake = t.targetStep === 'cruise' || t.targetStep === 'full';
    v.detectM = wake ? p.wakeDetectM : t.targetStep === 'silent' ? p.nearM : 0;
    v.stealth = p.seen || p.threat !== 0 || (t.dawn.reached && t.dawn.strikeEnabled) ? STEALTH_AIR : wake ? STEALTH_NEAR : STEALTH_SAFE;
  } else if (t.destroyerSunk || t.dawn.shipsGone) {
    v.stealth = STEALTH_CLEAR;
    v.detectM = 0;
  } else if (t.illuminated && !t.hiddenBySmoke) v.stealth = t.starLit ? STEALTH_FLARE : STEALTH_LIT;
  else if (t.starLit) v.stealth = STEALTH_FLARE;
  else if (t.playerDetected) v.stealth = STEALTH_SEEN;
  else if (t.hiddenBySmoke) v.stealth = STEALTH_SMOKE;
  else if (t.enemySighted && t.enemyDx * t.enemyDx + t.enemyDy * t.enemyDy < (t.detectRangeM * STEALTH_NEAR_RATIO) ** 2) v.stealth = STEALTH_NEAR;
  else v.stealth = STEALTH_SAFE;
}

function writeClock(v: HudView, t: BoatTelemetry, s: MissionViewSetup): void {
  v.clockKind = t.rescue ? CLOCK_RESCUE : t.dawn.dayStart ? CLOCK_RAID : CLOCK_DAWN;
  v.clockPast = t.dawn.reached;
  v.clockS = t.dawn.reached ? Math.floor(t.dawn.daylightS) : Math.max(0, Math.ceil(t.timeLeftS));
  v.clock01 = t.dawn.reached ? 1 : 1 - Math.max(0, Math.min(1, t.timeLeftS / s.durationS));
  v.clockHot = t.dawn.reached && t.dawn.air === DAWN_AIR_ENEMY && t.dawn.strikeEnabled;
}
