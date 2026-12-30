// 任務のテレメトリ → 計器の値（v0.13.20。core/hud-view）。読むだけ・毎フレーム書き替えるだけ（確保しない）。隠すべき事は出さない: 敵の方位と「そば」は目で見えている艦だけ（enemySighted）。
import { AS_T_FALLING, AS_T_RUN } from '../core/air-strike';
import { CALL_FUEL } from '../core/mission-flow';
import { DAWN_AIR_ENEMY } from '../core/dawn-air';
import { ENGINE_FINAL } from '../core/engine-trouble';
import { FF_CHALLENGE, FF_STRAFE } from '../core/friendly';
import { bearingDeg } from '../core/hud-telemetry';
import {
  CLOCK_DAWN, CLOCK_RAID, CLOCK_RESCUE, STEALTH_AIR, STEALTH_CLEAR, STEALTH_FLARE, STEALTH_LIT, STEALTH_NEAR, STEALTH_NEAR_RATIO, STEALTH_SAFE, STEALTH_SEEN, STEALTH_SMOKE, SWITCH_NONE,
  TURN_ANY, TURN_LEFT, TURN_NONE, TURN_RIGHT, TURN_TO, type HudView,
} from '../core/hud-view';
import type { BoatTelemetry } from '../core/boat-telemetry';
import type { SpeedStep } from '../core/boat-motion';
import { SHALLOW_NONE } from '../core/shallows';
import { STORM_INSIDE, STORM_NEAR } from '../core/storm';
import { mpsToKt } from '../core/units';
import { planeApproaching } from './hud-lines';
import { LAMP_ORDER } from './lamp-level';
import { turnDegOf, wantsOpposite, wantsTurn } from './line-split';
import { patrolStatusOf } from './patrol-lines';
import { gunButtonReloadN } from './pt-gun-lines';

const BAND: Readonly<Record<SpeedStep, number>> = { stop: 0, silent: 1, cruise: 2, full: 3 };

/** 作る時に 1 回決まる値 */
export interface MissionViewSetup {
  readonly durationS: number;
  readonly tubes: number;
  readonly smokeTotalS: number;
  readonly smokeCoolTotalS: number;
  readonly identifyTotalS: number;
}

export function writeMissionView(v: HudView, t: BoatTelemetry, s: MissionViewSetup): void {
  const h = t.hud!;
  v.headingDeg = t.headingDeg;
  v.speedKt = mpsToKt(t.speedMps);
  v.stopKt = h.stopKt;
  v.silentKt = h.silentKt;
  v.cruiseKt = h.cruiseKt;
  v.maxKt = h.maxKt;
  v.band = BAND[t.targetStep];
  v.limitKt = limitOf(t);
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
  v.fuelNeed01 = t.fuelNeed01;
  v.fuelWarn = (t.callFlags & CALL_FUEL) !== 0 || t.fuelEmpty;
  v.heat01 = t.engine.on ? t.engine.heat : NaN;
  v.heatStage = t.engine.stage;
  const a = t.arms;
  v.tubes = s.tubes;
  v.aboard = a.torpedoesAboard;
  v.torpOk = a.torpedoUsable;
  v.running = h.running;
  v.runLeftS = h.runLeftS;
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
  v.goHome = t.callFlags !== 0 && !t.atHome && !t.evac.enabled;
  v.homeM = t.homeEdgeM;
}

/** 今守る速さの上限（近い・中の物だけ。いちばん低い物） */
function limitOf(t: BoatTelemetry): number {
  let k = Infinity;
  if (t.stormState === STORM_NEAR || t.stormState === STORM_INSIDE) k = Math.min(k, t.stormSafeKt);
  if (t.shallowState !== SHALLOW_NONE) k = Math.min(k, t.shallowSafeKt);
  if (planeApproaching(t) && t.planeWake) k = Math.min(k, t.planeWakeKt);
  if (t.engine.on && t.engine.stage === ENGINE_FINAL && t.hud) k = Math.min(k, t.hud.cruiseKt);
  return k === Infinity ? NaN : k;
}

function writeStealth(v: HudView, t: BoatTelemetry): void {
  v.detectM = t.detectRangeM;
  const pst = patrolStatusOf(t.patrol, t.targetStep, t.dawn.reached && t.dawn.strikeEnabled);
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
  else if (t.hiddenBySmoke) v.stealth = STEALTH_SMOKE;
  else if (t.playerDetected) v.stealth = STEALTH_SEEN;
  else if (t.enemySighted && t.enemyDx * t.enemyDx + t.enemyDy * t.enemyDy < (t.detectRangeM * STEALTH_NEAR_RATIO) ** 2) v.stealth = STEALTH_NEAR;
  else v.stealth = STEALTH_SAFE;
}

function writeClock(v: HudView, t: BoatTelemetry, s: MissionViewSetup): void {
  v.clockKind = t.dawn.dayStart ? CLOCK_RAID : t.rescue ? CLOCK_RESCUE : CLOCK_DAWN;
  v.clockPast = t.dawn.reached;
  v.clockS = t.dawn.reached ? Math.floor(t.dawn.daylightS) : Math.max(0, Math.ceil(t.timeLeftS));
  v.clock01 = t.dawn.reached ? 1 : 1 - Math.max(0, Math.min(1, t.timeLeftS / s.durationS));
  v.clockHot = t.dawn.reached && t.dawn.air === DAWN_AIR_ENEMY && t.dawn.strikeEnabled;
}

/** 曲がれの合図: 知らせの窓の「今する事」の文（ui/lamp）から。落下中・進路の間は、旋回中なら逆へ */
export function writeTurn(v: HudView, t: BoatTelemetry | null, text: string, kind: number, rudder: number): void {
  v.turn = TURN_NONE;
  if (kind !== LAMP_ORDER || !wantsTurn(text)) return;
  const deg = turnDegOf(text);
  if (!Number.isNaN(deg)) {
    v.turn = TURN_TO;
    v.turnDeg = deg;
    return;
  }
  const falling = t === null || t.dawn.threat === AS_T_FALLING || t.dawn.threat === AS_T_RUN || t.planeBombAir || t.patrol.threat === AS_T_FALLING || t.evac.enabled || /投下|進路|Bomb/.test(text);
  if (!falling) return;
  v.turn = Math.abs(rudder) > 0.12 && (wantsOpposite(text) || /投下|Bomb/.test(text)) ? (rudder > 0 ? TURN_LEFT : TURN_RIGHT) : TURN_ANY;
}
