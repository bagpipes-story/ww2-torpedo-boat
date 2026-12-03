// 殴り込みモード（v0.10.0 S0）の味方の駆逐艦（買った味方。最大 2 隻・操縦できず自動。data/raid.json の allies）: 全速で旗艦へ寄り、陽動と同じ側（攻める隊の反対の正横）の
// hold_range_m の輪を行き来する（旗艦が艦尾を向けて逃げる turn_away_m の外＝敵の目を引くが逃がさない）。torpedo_range_m の内で魚雷を扇で 1 回撃ち、輪の上から、探照灯を点けている・撃ったばかりの艦（gun_range_m の内）か sight_m の内の艦のうち最も近い 1 隻を砲で撃つ。
// 砲は core/gunnery の updateGuns をそのまま（味方の駆逐艦の記録の砲。探照灯は使わず、見えている艦へ撃つ）。着弾が艦の船体に当たれば艦の hull_hp から引き、0 で沈み始める。
// 敵からは大きい unit（見つける距離 × detect_factor）で、敵の砲の被害は HP（記録の hull_hp）から引く（core/raid-enemy）。乱数は seed+57（砲の散布）と seed+55（魚雷の狙いと信頼性）。
// Phaser 非依存・毎ステップ確保しない。
import { clampToBounds } from './boat-motion';
import { updateGuns, type ShellEvents } from './gunnery';
import { raidRefreshHull, raidSinkShip } from './raid-enemy';
import { raidDecoySide } from './raid-decoy';
import { raidInterceptDeg } from './raid-policy';
import { raidLaunch, raidSalvoHeading } from './raid-torpedoes';
import { RAID_FLAGSHIP, type RaidAlly, type RaidWorld } from './raid-types';
import { bearingDeg, steerShip } from './ship-ai';
import { clamp, wrapDeg180 } from './units';

/** 味方の駆逐艦の砲の出来事（1 夜に 1 回作る。着弾が当たれば今の目標の艦へ被害） */
export class RaidAllyEvents implements ShellEvents {
  w: RaidWorld | null = null;
  constructor(private readonly allyIndex: number) {}

  onFire(_gunIndex: number, x: number, y: number): void {
    this.w!.fx?.onShellFire(x, y);
  }

  onImpact(gunIndex: number, x: number, y: number, hit: boolean): void {
    const w = this.w!;
    w.fx?.onShellImpact(x, y, hit);
    const a = w.allies[this.allyIndex]!;
    if (!hit || a.target < 0) return;
    const s = w.ships[a.target]!;
    if (s.sinking) return;
    a.gunHits++;
    s.hullHp -= w.setup.ally.gunnery.guns[gunIndex]!.damage;
    if (s.hullHp <= 0) {
      raidSinkShip(w, s, false);
      raidRefreshHull(s);
    }
  }
}

/** 砲で撃つ艦: 探照灯を点けているか flash_hold_s の内に撃った艦（gun_range_m の内）か、sight_m の内の艦のうち最も近い 1 隻（無ければ -1） */
function chooseGunTarget(w: RaidWorld, a: RaidAlly): number {
  const al = w.setup.rules.allies;
  const flashS = w.setup.rules.doctrines.decoy.flashHoldS;
  const sight2 = al.sightM * al.sightM;
  const gun2 = al.gunRangeM * al.gunRangeM;
  let best = -1;
  let best2 = Infinity;
  for (let i = 0; i < w.ships.length; i++) {
    const s = w.ships[i]!;
    if (s.sinking) continue;
    const dx = s.state.x - a.state.x;
    const dy = s.state.y - a.state.y;
    const d2 = dx * dx + dy * dy;
    if (d2 >= best2) continue;
    if (d2 <= sight2 || (d2 <= gun2 && (s.gunnery.light.on || w.nowS - s.firedS <= flashS))) {
      best = i;
      best2 = d2;
    }
  }
  return best;
}

function stepAlly(w: RaidWorld, a: RaidAlly, dt: number, realDt: number): void {
  const su = w.setup;
  const al = su.rules.allies;
  const kit = su.ally;
  const f = w.ships[RAID_FLAGSHIP]!.state;
  const dx = f.x - a.state.x;
  const dy = f.y - a.state.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  const de = su.rules.doctrines.decoy;
  const toF = bearingDeg(a.state.x, a.state.y, f.x, f.y);
  // 居場所は陽動と同じ（攻める隊の反対側の正横）の hold_range_m の輪。輪の外なら旗艦へ寄り、輪の上は loiter_arc_deg の内を行き来する
  const side = wrapDeg180(raidDecoySide(w, null) - (toF + 180));
  if (a.orbitSign === 0 || Math.abs(side) > de.loiterArcDeg) a.orbitSign = side > 0 ? -1 : 1;
  let heading = d > al.holdRangeM + de.orbitBandM ? toF : toF + a.orbitSign * (90 - clamp((d - al.holdRangeM) / de.orbitBandM, -1, 1) * de.orbitCorrectDeg);
  if (a.salvoLeft > 0) {
    // 斉射の間は針路を保ち、salvo_interval_s おきに 1 本
    heading = a.salvoHeadingDeg;
    a.salvoTimerS -= realDt;
    while (a.salvoLeft > 0 && a.salvoTimerS <= 0) {
      const k = a.salvoCount - a.salvoLeft;
      if (!raidLaunch(w, a.unit, a.state, raidSalvoHeading(a.salvoHeadingDeg, k, a.salvoCount, al.torpedoSpreadDeg), k, kit.beamM / 2, su.allyReliability, su.allyErraticBiasDeg)) break;
      a.salvoLeft--;
      a.torpedoesLeft--;
      a.salvoTimerS += su.salvoIntervalS;
    }
  } else if (a.torpedoesLeft > 0 && d <= al.torpedoRangeM) {
    // 魚雷の距離の内: 見越しへ艦首を合わせて扇で 1 回
    if (Number.isNaN(a.aimErrDeg)) a.aimErrDeg = (w.rng.torpedo.next() * 2 - 1) * al.aimErrorDeg;
    heading = raidInterceptDeg(w, a.state.x, a.state.y, su.allyTorpedo.speedMps) + a.aimErrDeg;
    if (Math.abs(wrapDeg180(heading - a.state.headingDeg)) <= su.rules.player.fireAlignDeg) {
      a.salvoLeft = a.torpedoesLeft;
      a.salvoCount = a.torpedoesLeft;
      a.salvoHeadingDeg = a.state.headingDeg;
      a.salvoTimerS = 0;
    }
  }
  steerShip(a.state, heading, kit.ai.maxSpeedMps, kit.ai.turnRateDegS, kit.ai.accelMps2, dt);
  clampToBounds(a.state, su.bounds, kit.boundsMarginM);
  a.target = chooseGunTarget(w, a);
  const g = a.gunnery;
  if (a.target < 0) {
    g.illuminated = false;
    updateGuns(g, a.state, w.scratch.far, false, 0, 0, kit.gunnery, w.rng.allyGun, realDt, dt, a.events);
    return;
  }
  const s = w.ships[a.target]!;
  g.illuminated = true;
  updateGuns(g, a.state, s.state, true, s.kit.lengthM / 2, s.kit.beamM / 2, kit.gunnery, w.rng.allyGun, realDt, dt, a.events);
}

/** 味方の駆逐艦の 1 ステップ（隊の後・敵の艦隊の前） */
export function stepRaidAllies(w: RaidWorld, dt: number, realDt: number): void {
  for (let i = 0; i < w.allies.length; i++) {
    const a = w.allies[i]!;
    if (a.afloat) stepAlly(w, a, dt, realDt);
  }
}
