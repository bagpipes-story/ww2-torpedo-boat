// 殴り込みモード（v0.10.0 S0・S0b でレーダーの見張り艦と魚雷への射撃）の敵の艦隊の 1 ステップ: 見つける（艦 × unit の「見えている」残り秒）→ 目標を 1 つ選ぶ → AI（凍結でない core/ship-ai をそのまま: 雷跡の回避・体当たり・縁の向き直し）
// → 護衛は旗艦の周りの位置へ戻る → 探照灯と砲（core/gunnery の updateIllumination・updateGuns を目標の 1 unit へ）。Phaser 非依存・毎ステップ確保しない（距離は二乗で比べる）。
// 陽動が効く仕組みは今の規則の延長の 2 つだけ（data/raid.json の enemy.targeting）: ① 艦は 1 つの目標しか照らして撃てず、今の目標が見えている間は、ほかが retarget_ratio 倍より近くなるまで替えない
// ② 目標を持つ艦がほかの unit を見つける距離は engaged_lookout_factor 倍。見つける距離は任務と同じ式（艦の base_detect_m × 艇の速力帯 × 月 × 煙幕で線が切れれば smoke_factor）で、
// 陽動の機銃の閃光は flash_reveal_m まで見える。乱数: 雷跡の見張りは seed+52・砲の散布は seed+53（1 発 2 回）・艇の被害（火災・機関）は seed+54。
// v0.10.1 IP2: 味方の駆逐艦がいる夜（w.split）は、艦の light の組（gunnery＝今の目標を照らして撃つ）の後に、砲の組（core/raid-enemy-guns。priority・main）と護衛の雷撃（core/raid-enemy-torpedoes）を進める。いない夜は今のまま（gunnery は記録の全部の砲＝s.gunParams が kit.gunnery）。
// v0.10.4 S2（ユーザーの決め U-A12）: 水上機のいる面は、照明弾の光の中の艇（core/raid-air の lit）を enemy.air.flare_reveal_m まで見つけ（煙幕の内でも）、探照灯なしで照らした扱いで撃つ（煙幕で線が切れていれば撃てない）。
// v0.10.3 IP3（ユーザーの要望 2026-12-08「味方の駆逐艦が敵の主砲1発で沈むのが理不尽なので2,3発で沈むようにしてください」）: 主砲（main の組）のほかの組の命中は、味方の駆逐艦の HP を
// 船体 × enemy.ship_fire.ally_floor_ratio より下へ削れない（下限より下なら何も引かない）＝沈めるのは主砲と魚雷。主砲 1 門で 2〜3 発（config/raid-data の V-G8）。
// v0.13.1 IP4-4（ユーザーの問い 2026-12-20「現在開戦とともに砲撃が始まりますが、敵艦隊の出現位置を上にずらすなどして調整できますか？」・答え「推奨の方式でいいけど、開戦7秒は撃たないに
//   変更してください。」の後の「やっぱり開戦6秒は撃たないで進めてください」＝6 秒）: w.nowS が enemy.open_fire_s に達するまでは艦が撃たない＝light の組は目標の無い時と同じ（探照灯・星弾・砲を止める）・砲の組と護衛の雷撃は進めない。
//   見張り・目標の選び・AI・動き・魚雷への射撃は今のまま（open_fire_s 0 なら前の夜と 1 ビットも同じ）。味方の艦は core/raid-ally。
// v0.13.1 IP7-2（ユーザーの要望 2026-12-22「中破と大破は速力と砲撃力に影響あっていいと思います」・範囲「殴り込みだけ」）: 中破・大破の艦は命じた速さと砲の時計（light・priority・main の組の
//   次の 1 発までの秒）に data の damage.enemy の倍率（core/raid-damage）。見張り・探照灯と点灯遅れ・魚雷への射撃・雷撃は本当の実秒のまま。aiState には書き戻さない（毎ステップは書き直されない値＝掛け重なる）。
import { clampToBounds, type BoatState } from './boat-motion';
import { raidEdgeCruise } from './raid-edge';
import { applyShellHit, updateGuns, updateIllumination, type ShellEvents } from './gunnery';
import { RAID_FLAGSHIP, type RaidShip, type RaidWorld } from './raid-types';
import { stepRaidShipGroups } from './raid-enemy-guns';
import { raidEnemyTorpedoAttack } from './raid-enemy-torpedoes';
import { raidCatLookoutFactor } from './raid-blackcat';
import { raidLaggingSpeedMps, raidShipDamageLevel } from './raid-damage';
import { raidShipSuppressed } from './raid-rockets';
import { raidSinkAlly, raidSinkBoat, raidSmokeBlocked, raidUnitState } from './raid-units';
import { bearingDeg, steerShip, turnRateFor, updateShipAi } from './ship-ai';
import { stepTorpedoDefenseShip } from './torpedo-defense';
import { fillHullCircles } from './torpedo-solver';
import { degToRad } from './units';
import { speedFactorForBand } from './visibility';

/**
 * 艦ごと・砲の組ごとの出来事（1 夜に 1 回作る。group 0＝gunnery の組・1＝priority・2＝main（v0.10.1 IP2。味方の駆逐艦がいる夜だけ））。着弾が当たれば組の今の目標へ被害
 */
export class RaidShipEvents implements ShellEvents {
  w: RaidWorld | null = null;
  constructor(
    private readonly shipIndex: number,
    private readonly group: number = 0,
  ) {}

  onFire(_gunIndex: number, x: number, y: number): void {
    const w = this.w!;
    w.ships[this.shipIndex]!.firedS = w.nowS;
    if (this.group === 0) w.fx?.onShellFire(x, y);
    else w.fx?.onGroupFire(this.shipIndex, this.group, x, y);
  }

  onImpact(gunIndex: number, x: number, y: number, hit: boolean): void {
    const w = this.w!;
    if (this.group === 0) w.fx?.onShellImpact(x, y, hit);
    else w.fx?.onGroupImpact(this.shipIndex, this.group, gunIndex, x, y, hit);
    if (!hit) return;
    const ship = w.ships[this.shipIndex]!;
    const gr = this.group === 1 ? ship.priority : this.group === 2 ? ship.main : null;
    const u = gr === null ? ship.target : gr.target;
    if (u < 0) return;
    const gun = (gr === null ? ship.gunParams : gr.params).guns[gunIndex]!;
    if (u < w.boats.length) {
      const b = w.boats[u]!;
      if (!b.afloat || b.gone) return;
      if (applyShellHit(b.damage, gun, w.setup.damage, w.rng.boatHit, w.scratch.hit).destroyed) raidSinkBoat(w, b);
    } else {
      const a = w.allies[u - w.boats.length]!;
      if (!a.afloat || a.gone) return;
      if (this.group === 2) a.hp -= gun.damage;
      else {
        // 主砲のほかの組: 船体 × ally_floor_ratio（補強の応急修理の船体なら延びた船体の割合）より下へは削れない
        const floor = a.maxHp * w.setup.rules.enemy.shipFire.allyFloorRatio; // v0.13.1 S2: 段の船体（駆逐艦は今の値）
        if (a.hp > floor) a.hp = Math.max(floor, a.hp - gun.damage);
      }
      if (a.hp <= 0) raidSinkAlly(w, a);
    }
  }
}

/** unit u を艦が見つける距離の速力の係数（艇は速力帯・味方の艦は段の detect_factor＝駆逐艦は data の allies.detect_factor） */
function unitDetectFactor(w: RaidWorld, u: number): number {
  return u < w.boats.length ? speedFactorForBand(w.boats[u]!.band, w.setup.vis.speedFactor) : w.setup.allyTiers[w.allies[u - w.boats.length]!.tier]!.detectFactor;
}

/** 見つける: 艦 s の seenLeftS を進め、見えている unit のうち最も近いものと今の目標の距離の二乗から目標を決める */
function lookAndChoose(w: RaidWorld, s: RaidShip, realDt: number): void {
  const vis = w.setup.vis;
  const en = w.setup.rules.enemy;
  const sg = w.setup.stage;
  const flashM = w.setup.rules.doctrines.decoy.flashRevealM;
  const air = w.air;
  const base = s.kit.baseDetectM * vis.moonFactor * vis.detectionMultiplier * sg.detectionMultiplier;
  const engaged = s.target >= 0;
  // v0.13.1 S2（U-A20）: ブラックキャットのいる夜だけ、艇を見つける距離に空の陽動と嫌がらせの倍率（いない夜は掛けない＝1 ビットも同じ）
  const catF = w.cats === null ? 1 : raidCatLookoutFactor(w, s.index);
  let near = -1;
  let near2 = Infinity;
  let cur2 = Infinity;
  for (let u = 0; u < w.units; u++) {
    const st = raidUnitState(w, u);
    if (st === null) {
      s.seenLeftS[u] = 0;
      continue;
    }
    const dx = st.x - s.state.x;
    const dy = st.y - s.state.y;
    const d2 = dx * dx + dy * dy;
    let range = base * unitDetectFactor(w, u) * (engaged && u !== s.target ? sg.engagedLookoutFactor : 1);
    if (catF !== 1 && u < w.boats.length) range *= catF;
    if (u < w.boats.length && w.boats[u]!.flashLeftS > 0 && range < flashM) range = flashM;
    let seen = d2 <= range * range;
    if (seen && raidSmokeBlocked(w, s.state.x, s.state.y, st.x, st.y)) {
      range *= vis.smokeFactor;
      seen = d2 <= range * range;
    }
    // レーダーの見張り艦に映っている unit は速さ・月・煙幕に依らず全艦に見える（面の radar_picket。無い面の表は 0 のまま）
    if (!seen && w.radarSeen[u] === 1) seen = true;
    // v0.10.4 S2: 水上機の照明弾の光の中の艇は flare_reveal_m まで速さ・月・煙幕に依らず見える（任務と同じ。撃つのは煙幕で線が切れていない時だけ）。水上機のいない面は w.air が null
    if (!seen && air !== null && air.lit[u] === 1 && d2 <= air.setup.flareReveal2) seen = true;
    if (seen) s.seenLeftS[u] = vis.detectHoldS;
    else if (s.seenLeftS[u]! > 0) s.seenLeftS[u]! -= realDt;
    if (s.seenLeftS[u]! > 0) {
      // v0.13.1 S2: 大きい味方の艦（軽巡から上）は目標に選ばれやすい（段の target_bias 倍の距離として比べる。駆逐艦と艇は 1＝今の比べ）
      const bias = u < w.boats.length ? 1 : w.setup.allyTiers[w.allies[u - w.boats.length]!.tier]!.targetBias;
      const t2 = bias === 1 ? d2 : d2 * bias * bias;
      if (u === s.target) cur2 = t2;
      if (t2 < near2) {
        near2 = t2;
        near = u;
      }
    }
  }
  // v0.13.1 S2（U-A20「照明弾と爆弾で敵の見張りと砲を引きつける」）: ブラックキャットの嫌がらせを受けている間は機へ撃ち、艇と味方の艦を目標にしない
  // （見た記録は残す＝嫌がらせが終われば同じ規則で目標へ戻る。照らされた味方の艦を先に撃つ主砲の組＝core/raid-enemy-guns は機を撃たないので今のまま。母艦のいない夜は通らない）
  if (w.cats !== null && s.distractUntilS > w.nowS) {
    s.target = -1;
    return;
  }
  // 今の目標が見えている間は、ほかが retarget_ratio 倍より近くなるまで替えない（見失えば最も近い見えている unit へ）
  if (cur2 === Infinity || near2 < cur2 * en.retargetRatio * en.retargetRatio) s.target = near;
}

/**
 * 巡航の艦の針路と速さ（回避・体当たりは AI のまま）: 旗艦は哨戒の針路の左右へ zigzag_deg の之字運動（縁の向き直しの間は振らない）で、近い目標からは艦尾を向けて全速で離れる。
 * 護衛は旗艦の哨戒の針路から測った自分の位置へ戻る（ずれ × station_gain_per_s を速さに足す。位置の内なら旗艦と同じ針路と速さ）。sf は傷みの速さの倍率（1＝今までのまま）
 */
function cruiseOrders(w: RaidWorld, s: RaidShip, sf: number): void {
  if (s.aiState.mode !== 'cruise') return;
  const en = w.setup.rules.enemy;
  const b = w.setup.bounds;
  if (s.index === RAID_FLAGSHIP) {
    const m = s.ai.edgeTurnMarginM;
    if (!(s.state.x >= m && s.state.y >= m && s.state.x <= b.width - m && s.state.y <= b.height - m)) return;
    // 見つけた目標が turn_away_m の内なら艦尾を向けて全速で離れる（遅い魚雷を振り切る）。ほかは哨戒の針路の左右へ之字運動
    const t = s.target >= 0 ? raidUnitState(w, s.target) : null;
    if (t !== null) {
      const dx = s.state.x - t.x;
      const dy = s.state.y - t.y;
      if (dx * dx + dy * dy <= en.turnAwayM * en.turnAwayM) {
        s.aiState.desiredHeadingDeg = bearingDeg(t.x, t.y, s.state.x, s.state.y);
        s.aiState.desiredSpeedMps = s.ai.maxSpeedMps;
        return;
      }
    }
    s.aiState.desiredHeadingDeg = s.aiState.patrolHeadingDeg + w.zigSign * w.setup.stage.zigzagDeg;
    s.aiState.desiredSpeedMps = s.ai.cruiseSpeedMps;
    return;
  }
  const flag = w.ships[RAID_FLAGSHIP]!;
  if (flag.sinking) return;
  const a = degToRad(flag.aiState.patrolHeadingDeg + s.stationBearingDeg);
  const sx = flag.state.x + Math.sin(a) * s.stationRangeM;
  const sy = flag.state.y - Math.cos(a) * s.stationRangeM;
  const ex = sx - s.state.x;
  const ey = sy - s.state.y;
  const d2 = ex * ex + ey * ey;
  if (d2 <= en.stationSlackM * en.stationSlackM) {
    s.aiState.desiredHeadingDeg = flag.state.headingDeg;
    // v0.13.1 IP7-2b: 傷みで遅い護衛（sf < 1）は旗艦の速さ ＋ 後ろへの遅れの分を命じる＝位置の少し後ろに落ち着く（旗艦の速さのままでは遊びの縁で速さが脈打った）
    s.aiState.desiredSpeedMps = sf < 1 ? raidLaggingSpeedMps(flag.state.speedMps, flag.state.headingDeg, ex, ey, en.stationGainPerS, s.ai.maxSpeedMps) : flag.state.speedMps;
    return;
  }
  s.aiState.desiredHeadingDeg = bearingDeg(s.state.x, s.state.y, sx, sy);
  s.aiState.desiredSpeedMps = Math.min(s.ai.maxSpeedMps, w.setup.stage.fleetSpeedMps + en.stationGainPerS * Math.sqrt(d2));
}

export function raidRefreshHull(s: RaidShip): void {
  fillHullCircles(s.circles, s.state.x, s.state.y, s.state.headingDeg, s.kit.lengthM * s.kit.hitScale, s.kit.beamM * s.kit.hitScale);
}

/** 艦が沈み始める（旗艦なら勝ち＝core/raid-world が読む）。magazine は弾薬庫の誘爆 */
export function raidSinkShip(w: RaidWorld, s: RaidShip, magazine: boolean): void {
  if (s.sinking) return;
  s.sinking = true;
  s.sinkStartS = w.nowS;
  s.state.speedMps = 0;
  s.target = -1;
  if (s.index !== RAID_FLAGSHIP) w.escortsSunk++;
  if (magazine) w.magazineBoom = true;
  w.fx?.onShipSinking(s.index, magazine);
}

/** レーダーの見張り艦（面の radar_picket）に映っている unit の表を作る。見張り艦が沈めば何も映らない */
function scanRadar(w: RaidWorld): void {
  const sg = w.setup.stage;
  if (sg.radarShip < 0) return;
  const p = w.ships[sg.radarShip]!;
  const r2 = sg.radarRangeM * sg.radarRangeM;
  for (let u = 0; u < w.units; u++) {
    const st = p.sinking ? null : raidUnitState(w, u);
    if (st === null) {
      w.radarSeen[u] = 0;
      continue;
    }
    const dx = st.x - p.state.x;
    const dy = st.y - p.state.y;
    w.radarSeen[u] = dx * dx + dy * dy <= r2 ? 1 : 0;
  }
}

/** 走っている魚雷があるか（魚雷への射撃の走査を飛ばす） */
function anyTorpedoRunning(w: RaidWorld): boolean {
  for (let i = 0; i < w.torpedoes.length; i++) if (w.torpedoes[i]!.active) return true;
  return false;
}

/** 敵の艦隊の 1 ステップ（dt は game の秒・realDt は実秒）。隊と味方の駆逐艦が動いた後・魚雷の前に呼ぶ */
export function stepRaidEnemy(w: RaidWorld, dt: number, realDt: number): void {
  const su = w.setup;
  const boats = w.boats;
  for (let i = 0; i < boats.length; i++) boats[i]!.lit = false;
  for (let i = 0; i < w.squads.length; i++) {
    w.squads[i]!.detected = false;
    w.squads[i]!.lit = false;
  }
  const far = w.scratch.far;
  w.zigLeftS -= realDt;
  if (w.zigLeftS <= 0) {
    w.zigLeftS += su.stage.zigzagS;
    w.zigSign = -w.zigSign;
  }
  scanRadar(w);
  const anyTorpedo = anyTorpedoRunning(w);
  const open = w.nowS >= su.rules.enemy.openFireS; // v0.13.1 IP4-4: 開戦の open_fire_s 秒は撃たない
  const dm = su.rules.damage;
  for (let i = 0; i < w.ships.length; i++) {
    const s = w.ships[i]!;
    if (s.sinking) continue;
    lookAndChoose(w, s, realDt);
    for (let u = 0; u < boats.length; u++) if (s.seenLeftS[u]! > 0) w.squads[boats[u]!.squad]!.detected = true;
    const tgt: BoatState | null = s.target >= 0 ? raidUnitState(w, s.target) : null;
    // AI: 見つけたかは上の表が決める（updateShipAi の距離の判定は ∞ か 0 を渡して合わせる）
    if (tgt === null) s.aiState.playerDetected = false;
    updateShipAi(s.aiState, s.state, tgt ?? far, tgt ? Infinity : 0, su.vis.detectHoldS, w.torpedoes, s.ai, su.bounds, realDt, w.rng.lookout);
    const dk = raidShipDamageLevel(dm, s); // v0.13.1 IP7-2: 段は絵と同じ割合（0＝傷みなしか小破は倍率 1＝今までの夜のまま）
    cruiseOrders(w, s, dm.enemy.speed[dk]!);
    const gunDt = realDt * dm.enemy.gunRate[dk]!;
    const hushed = raidShipSuppressed(w, i); // v0.14.0: 魚雷艇のロケット弾が当たった艦は、目標の無い時と同じ（探照灯・星弾・砲・魚雷への射撃を止める。見張りと動きは普段どおり）
    const to = s.aiState.mode === 'cruise' ? raidEdgeCruise(s.state, s.aiState.desiredHeadingDeg, su.bounds, s.kit.boundsMarginM, s.ai.turnRateDegS) : s.aiState.desiredHeadingDeg; // v0.13.20 IP1: 巡航の間は縁に沿う（位置が海の外に出る護衛と、縁へ逃げる旗艦が壁を押し続けた）
    steerShip(s.state, to, s.aiState.desiredSpeedMps * dm.enemy.speed[dk]!, turnRateFor(s.aiState.mode, s.ai), s.ai.accelMps2, dt);
    clampToBounds(s.state, su.bounds, s.kit.boundsMarginM);
    raidRefreshHull(s);
    // 魚雷への射撃（ユーザーの決め U-T1。殴り込みは常に）: 艇を見つけているか雷跡に気づいている艦が、近づく雷跡の見える魚雷を軽い砲で撃つ
    if (anyTorpedo) w.torpedoesShotDown += stepTorpedoDefenseShip(w.defense, su.stage.defense, i, su.stage.engagements[i]!, s.state.x, s.state.y, !hushed && (s.target >= 0 || s.aiState.wakeSpotted), w.torpedoes, realDt, w.rng.defense, w.fx);
    // 探照灯と砲（目標の 1 unit へ。煙幕で線が切れていれば照らせず撃てない）
    const g = s.gunnery, gp = s.gunParams;
    if (tgt === null || !open || hushed) {
      // v0.13.1 IP4-4b: 撃たない間も目標を見つけていれば探照灯の点灯遅れは数える（開戦の秒に灯して撃つ＝敵の砲も open_fire_s から。
      // 数えないと open_fire_s ＋ 点灯遅れ 2.5 秒＝8.5 秒まで敵の砲だけが黙った。見直しで判明）。目標が無ければ今までどおり遅れを戻す
      const delayLeftS = g.light.onDelayLeftS;
      updateIllumination(g, s.state, far, false, gp, realDt);
      if (tgt !== null) g.light.onDelayLeftS = Math.max(delayLeftS - realDt, 0);
      updateGuns(g, s.state, far, false, 0, 0, gp, w.rng.enemyGun, gunDt, dt, s.events);
    } else {
      const isBoat = s.target < boats.length;
      // v0.10.4 S2: 照明弾の光の中の艇は探照灯なしで照らした扱い（星弾も撃たない。任務の externalLit と同じ）。水上機のいない面は false＝今のまま
      const flareLit = isBoat && w.air !== null && w.air.lit[s.target] === 1;
      updateIllumination(g, s.state, tgt, true, gp, realDt, raidSmokeBlocked(w, s.state.x, s.state.y, tgt.x, tgt.y), flareLit);
      if (g.illuminated && isBoat) {
        const b = boats[s.target]!;
        b.lit = true;
        w.squads[b.squad]!.lit = true;
      }
      const al = isBoat ? null : w.allies[s.target - boats.length]!;
      const halfL = al === null ? su.boatHalfLengthM : (al.kit.lengthM / 2) * su.allyTiers[al.tier]!.fit.shellLength; // v0.13.9: 軽巡の無閃光火薬＝敵弾の当たりを見る半長（買っていなければ × 1）
      const halfB = al === null ? su.boatHalfBeamM : al.kit.beamM / 2;
      updateGuns(g, s.state, tgt, true, halfL, halfB, gp, w.rng.enemyGun, gunDt, dt, s.events);
    }
  }
  // v0.10.1 IP2: 味方の駆逐艦がいる夜だけ、照らされた味方の駆逐艦の印を付けてから、砲の組（主砲・副砲が照らされた味方の駆逐艦を先に）と護衛の雷撃
  if (!w.split) return;
  for (let i = 0; i < w.allies.length; i++) w.allies[i]!.lit = false;
  for (let i = 0; i < w.ships.length; i++) {
    const s = w.ships[i]!;
    if (!s.sinking && s.target >= boats.length && s.gunnery.illuminated) w.allies[s.target - boats.length]!.lit = true;
  }
  if (!open) return; // v0.13.1 IP4-4: 開戦の open_fire_s 秒は砲の組も雷撃もしない
  for (let i = 0; i < w.ships.length; i++) {
    const s = w.ships[i]!;
    if (s.sinking) continue;
    stepRaidShipGroups(w, s, dt, realDt * dm.enemy.gunRate[raidShipDamageLevel(dm, s)]!); // 砲の組も同じ段の砲の時計
    raidEnemyTorpedoAttack(w, s, realDt);
  }
}
