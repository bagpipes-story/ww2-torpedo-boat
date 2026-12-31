// 殴り込みモード（v0.10.0 S0）の味方の駆逐艦（買った味方。最大 2 隻〔v0.10.3 から 3 隻〕・操縦できず自動。data/raid.json の allies）: 全速で旗艦へ寄り、陽動と同じ側（攻める隊の反対の正横）の
// hold_range_m の輪を行き来する（旗艦が艦尾を向けて逃げる turn_away_m の外＝敵の目を引くが逃がさない）。torpedo_range_m の内で魚雷を扇で 1 回撃ち、輪の上から、探照灯を点けている・撃ったばかりの艦（gun_range_m の内）か sight_m の内の艦のうち最も近い 1 隻を砲で撃つ。
// 砲は core/gunnery の updateGuns をそのまま（味方の駆逐艦の記録の砲。探照灯は使わず、見えている艦へ撃つ）。着弾が艦の船体に当たれば艦の hull_hp から引き、0 で沈み始める。
// 敵からは大きい unit（見つける距離 × detect_factor）で、敵の砲の被害は HP（記録の hull_hp）から引く（core/raid-enemy）。乱数は seed+57（砲の散布）と seed+55（魚雷の狙いと信頼性）。
// v0.10.1 IP2（ユーザーの要望 2026-12-05「駆逐艦の魚雷発射が魚雷艇と同じく正面から発射しているため、通常の駆逐艦と同じく両舷から射出するようにしてください。」）: 魚雷は中心線の上の
//   旋回式の発射管から舷側へ撃つ（core/raid-tubes）。見越しの方位が艦首から左右どちらかの舷へ allies.tube_arc_deg の内なら針路はそのまま斉射を始め、外なら近い方の正横へ見越しを回す。
//   斉射の間は針路を保ち、発射管 2 基（allies.tube_positions）を交互に舷側の発射点から見越し ± 扇で撃つ（艇首の向きには撃たない）。
//   同じ要望の「実際に敵艦と距離詰めると主砲、副砲、敵の駆逐艦の魚雷から集中砲火浴びる」（core/raid-enemy-guns・raid-enemy-torpedoes）に合わせ、魚雷を撃ち終えたら旗艦から真っ直ぐ全速で
//   離脱し（夜の雷撃の後に煙の中へ退いた史実の型。輪の上で粘る S0 の陽動の型は集中砲火の下では毎夜沈むだけ）、縁から sea.exit_margin_m の内で海域を出る（gone。砲は離脱の間も撃つ）。
// v0.10.3 IP1（ユーザーの答え 2026-12-08「今のまま、10本を打ち切り後、主砲で応戦するようにしてください」・要望「駆逐艦は魚雷撃っても逃げずに砲撃で戦う」）: 撃ち終えても離脱せず、
//   輪の上に残って砲で戦い続ける（gone にならない。夜は艇と駆逐艦の魚雷が尽きて走る魚雷も無くなれば決着＝core/raid-world）。撃つ距離は照らされている時だけ allies.lit_torpedo_range_m
//   （補強「遠距離雷撃」が延ばす。買っていない夜は torpedo_range_m と同じ）。照らされているかは前のステップの lit（core/raid-enemy が付ける）。
// v0.10.3 IP3（ユーザーの要望 2026-12-08「味方駆逐艦は雷撃後は主砲で攻撃しますが、主砲での攻撃対象は敵駆逐艦（旗艦以外）としてください」）: 砲で撃つのは data の allies.gun_target_ids の艦
//   （護衛の駆逐艦）だけ＝旗艦は撃たない（面の設定の allyGunTargets。雷撃の前も同じ・高角砲と機銃も同じ目標。撃てる艦がいなければ撃たない）。
// v0.13.1 S2（ユーザーの要望 2026-12-17「１スロットずつ軽巡→重巡→戦艦or水上機母艦とグレードアップできるように」）: 味方の艦ごとの段（a.tier）で、輪・砲の距離・見る距離は
//   setup.allyTiers・砲と船体は a.kit（駆逐艦の段は今の値＝1 ビットも同じ夜）。魚雷を撃つのは駆逐艦の段だけ（ほかは本数 0）。撃ってよい艦は面の allyTargetMask の段のビット
//   （ユーザーの決め U-A19「口径で広がる・戦艦は旗艦にも」）で、旗艦を撃てる段は見えている旗艦を先に撃つ。旗艦への砲の被害は flagGunPerTorpedo ごとに魚雷 1 本ぶん沈む本数へ数える。
//   水上機母艦（stayBack）は撃たない（ユーザーの決め U-A20。機は core/raid-blackcat）。ブラックキャットが輪に着いた後は砲の散布が観測の写し（allySpotted）で、
//   照明弾の光の中の艦は gun_range_m の内で見える（駆逐艦の段も）。
// v0.13.1 IP1（ユーザーの S2 の実機の感想 2026-12-17）: 「重巡と軽巡は雷撃して欲しい」＝軽巡と重巡は allies.refits の torpedoes 本を駆逐艦と同じ発射管の規則で撃つ（ゲームの想定。
//   段の輪の上から段の torpedo_range_m で撃つ＝駆逐艦の輪まで寄らない。補強「駆逐艦の遠距離雷撃」は駆逐艦の段だけ）。「水上機母艦が微動だにしない」＝母艦は海の縁の内の
//   巡回点のうち旗艦から遠い点を巡る（v0.13.1 IP4 で core/raid-tender の周の上の遠巻きの動きに、IP5 で友軍の後ろに着いていく動きに替えた）。「戦艦が隅っこを船首こすりながら」＝改装した艦は縁から edge_margin_m の内で縁に沿う（core/raid-edge。v0.13.20 IP1 から駆逐艦の段も・縁の側へは回らない）。
// v0.13.1 IP4-4（ユーザーの答え 2026-12-20「推奨の方式でいいけど、開戦7秒は撃たないに変更してください。」の後の「やっぱり開戦6秒は撃たないで進めてください」＝6 秒）:
//   w.nowS が enemy.open_fire_s に達するまでは味方の艦も撃たない
//   （砲の目標 -1・魚雷の斉射を始めない。動きは今のまま。0 なら前の夜と 1 ビットも同じ。敵の艦は core/raid-enemy）。
// v0.13.1 IP5（ユーザーの要望 2026-12-21「…最終的に友軍艦が全滅したら水上機母艦自身も主砲で攻撃しにいくようにしてください。」）: 友軍艦が尽きた水上機母艦（a.tenderAttack。core/raid-tender）は
//   この段を駆逐艦と同じ輪・砲の距離・見る距離（setup.allyTiers の母艦の段＝駆逐艦の値。カーチスの 5 インチ 38 口径は駆逐艦と同じ砲）で走り、撃つ艦は面の allyTargetMask の母艦のビット
//   （駆逐艦のビットと同じ＝U-A19 の口径の段: 5 インチは護衛の駆逐艦）。魚雷は積まない（本数 0）。
// v0.13.1 IP7-2（ユーザーの要望 2026-12-22「中破と大破は速力と砲撃力に影響あっていいと思います」・範囲「殴り込みだけ」）: 中破・大破の味方の艦は走る速さと砲の時計に data の damage.allies の倍率
//   （core/raid-damage。段は絵と同じ割合）。水上機母艦は友軍に着いていく間は通らない（U-A27。砲撃に向かった後は掛かる）。斉射の間隔・縁の余白（全速の旋回半径）・雷撃の判断は今のまま。
// v0.13.9（ユーザーの要望 2026-12-24「…追加装備を各３つ足してそれぞれ５つの追加装備があるようにしてください」）: 段の追加装備（setup.allyTiers の fit＝core/raid-fittings。買っていなければ何も通らない）:
//   駆逐艦の水中聴音は縁の後・操舵の前に針路を替える（core/raid-sonar）・軽巡の星弾は敵を照らし、照らされた艦へは友軍艦がみな締まった散布で撃つ（core/raid-star-shell）・
//   重巡の排水ポンプは船体を戻す・戦艦の両用砲の別の組（core/raid-second-battery）と応急電源（傷みの倍率の表 damageSpeed・damageGunRate に込めてある）。
// Phaser 非依存・毎ステップ確保しない。
import { clampToBounds } from './boat-motion';
import { updateGuns, type ShellEvents } from './gunnery';
import { raidRefreshHull, raidSinkShip } from './raid-enemy';
import { raidDecoySide } from './raid-decoy';
import { raidInterceptDeg } from './raid-policy';
import { raidLaunchAt, raidSalvoHeading } from './raid-torpedoes';
import { raidBeamHeading, raidTubePoint, raidTubeSide } from './raid-tubes';
import { raidEdgeMargin, raidEdgeSteer, raidTurnRadius } from './raid-edge';
import { stepRaidTender } from './raid-tender';
import { raidAllyDamageLevel } from './raid-damage';
import { RAID_TIER_DD } from './raid-refit';
import { stepRaidSecondBattery } from './raid-second-battery';
import { raidSonarHeading } from './raid-sonar';
import { stepRaidStarShell } from './raid-star-shell';
import { RAID_FLAGSHIP, type RaidAlly, type RaidAllyTier, type RaidWorld } from './raid-types';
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
    raidAllyDamageShip(w, s, a.kit.gunnery.guns[gunIndex]!.damage);
  }
}

/**
 * 味方の艦の砲弾とブラックキャットの爆弾（v0.13.1 IP2）が敵の艦 s に当たった被害 dmg。旗艦の船体は削らず、魚雷 1 本ぶんの被害ごとに沈む本数へ数える（v0.13.1 S2。
 * U-A19「旗艦への命中は残りの魚雷の本数を削る」。駆逐艦・軽巡の砲は旗艦を撃たない＝今までの夜は通らない）。ほかの艦は船体を削り、0 で沈む
 */
export function raidAllyDamageShip(w: RaidWorld, s: RaidWorld['ships'][number], dmg: number): void {
  if (s.sinking) return;
  if (s.index === RAID_FLAGSHIP) {
    s.gunTorpedoAcc += dmg / w.setup.stage.flagGunPerTorpedo;
    while (s.gunTorpedoAcc >= 1 && !s.sinking) {
      s.gunTorpedoAcc -= 1;
      s.hitsTaken++;
      w.flagGunTorpedoes++;
      if (s.hitsTaken >= s.kit.hitsToSink) raidSinkShip(w, s, false);
    }
    return;
  }
  s.hullHp -= dmg;
  if (s.hullHp <= 0) {
    raidSinkShip(w, s, false);
    raidRefreshHull(s);
  }
}

/**
 * 砲で撃つ艦: 撃つ艦（面の設定の allyGunTargets＝護衛の駆逐艦。旗艦は撃たない＝v0.10.3 IP3）のうち、探照灯を点けているか flash_hold_s の内に撃った艦（gun_range_m の内）か、
 * sight_m の内の艦の最も近い 1 隻（無ければ -1）
 */
function chooseGunTarget(w: RaidWorld, a: RaidAlly): number {
  const tr = w.setup.allyTiers[a.tier]!;
  const mask = w.setup.stage.allyTargetMask;
  const bit = 1 << a.tier;
  const flashS = w.setup.rules.doctrines.decoy.flashHoldS;
  const sight2 = tr.sightM * tr.sightM;
  const gun2 = tr.gunRangeM * tr.gunRangeM;
  const cats = w.cats !== null;
  let best = -1;
  let best2 = Infinity;
  for (let i = 0; i < w.ships.length; i++) {
    const s = w.ships[i]!;
    if (s.sinking || (mask[i]! & bit) === 0) continue;
    const dx = s.state.x - a.state.x;
    const dy = s.state.y - a.state.y;
    const d2 = dx * dx + dy * dy;
    const seen = d2 <= sight2 || (d2 <= gun2 && (s.gunnery.light.on || w.nowS - s.firedS <= flashS || (cats && s.flareUntilS > w.nowS) || s.starUntilS > w.nowS));
    if (!seen) continue;
    // v0.13.1 S2: 旗艦を撃てる段は見えている旗艦を先に（U-A19「戦艦は旗艦にも」。ワシントンが霧島を狙った形）
    if (i === RAID_FLAGSHIP) return i;
    if (d2 >= best2) continue;
    best = i;
    best2 = d2;
  }
  return best;
}

function stepAlly(w: RaidWorld, a: RaidAlly, index: number, dt: number, realDt: number): void {
  const su = w.setup;
  const al = su.rules.allies;
  const tr = su.allyTiers[a.tier]!;
  const kit = a.kit;
  if (tr.stayBack && !a.tenderAttack) {
    // 水上機母艦（U-A20）: 撃たず、友軍の後ろを敵の脅威の輪の外で着いていく（v0.13.1 IP5。core/raid-tender）。友軍艦が尽きれば次のステップから下の段で撃ちに行く
    stepRaidTender(w, a, index, tr, dt);
    return;
  }
  const dm = su.rules.damage;
  const dk = raidAllyDamageLevel(dm, a, tr.torpedoHitsToSink); // v0.13.1 IP7-2: 段は絵と同じ割合（0 は倍率 1＝今までの夜のまま）。着いていく母艦は上で戻る＝掛からない
  const gunDt = realDt * tr.damageGunRate[dk]!; // v0.13.9: 応急電源（戦艦）を込めた倍率（買っていなければ damage.allies そのもの）
  // v0.13.1 IP1: 改装した艦（軽巡・重巡）は段の輪の上から段の torpedo_range_m で撃つ（駆逐艦の段は tr が allies の値そのもの＝今までの夜のまま）
  const dd = a.tier === RAID_TIER_DD;
  const open = w.nowS >= su.rules.enemy.openFireS; // v0.13.1 IP4-4: 開戦の open_fire_s 秒は撃たない
  const hold = tr.holdRangeM;
  const f = w.ships[RAID_FLAGSHIP]!.state;
  const dx = f.x - a.state.x;
  const dy = f.y - a.state.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  const de = su.rules.doctrines.decoy;
  const toF = bearingDeg(a.state.x, a.state.y, f.x, f.y);
  // 居場所は陽動と同じ（攻める隊の反対側の正横）の hold_range_m の輪。輪の外なら旗艦へ寄り、輪の上は loiter_arc_deg の内を行き来する
  const side = wrapDeg180(raidDecoySide(w, null) - (toF + 180));
  if (a.orbitSign === 0 || Math.abs(side) > de.loiterArcDeg) a.orbitSign = side > 0 ? -1 : 1;
  let heading = d > hold + de.orbitBandM ? toF : toF + a.orbitSign * (90 - clamp((d - hold) / de.orbitBandM, -1, 1) * de.orbitCorrectDeg);
  if (a.salvoLeft > 0) {
    // 斉射の間は針路を保ち、salvo_interval_s おきに 1 本（発射管 2 基を交互に・舷側の発射点から見越し ± 扇）
    heading = a.state.headingDeg;
    a.salvoTimerS -= realDt;
    while (a.salvoLeft > 0 && a.salvoTimerS <= 0) {
      const k = a.salvoCount - a.salvoLeft;
      const pt = raidTubePoint(a.state.x, a.state.y, a.state.headingDeg, kit.tubeOffsetsM[k % kit.tubeOffsetsM.length]!, a.salvoSide, (kit.beamM * kit.hitScale) / 2, w.scratch.pt);
      if (!raidLaunchAt(w, a.unit, pt.x, pt.y, raidSalvoHeading(a.salvoHeadingDeg, k, a.salvoCount, al.torpedoSpreadDeg), d, su.allyReliability, su.allyErraticBiasDeg)) break;
      a.salvoLeft--;
      a.torpedoesLeft--;
      a.salvoTimerS += su.salvoIntervalS;
    }
  } else if (open && a.torpedoesLeft > 0 && d <= (dd && a.lit ? al.litTorpedoRangeM : tr.torpedoRangeM)) {
    // 魚雷の距離の内: 見越しの方位が発射管の射界（舷側）にあれば針路はそのまま扇で 1 回。無ければ近い方の正横へ回す
    if (Number.isNaN(a.aimErrDeg)) a.aimErrDeg = (w.rng.torpedo.next() * 2 - 1) * al.aimErrorDeg;
    const aim = raidInterceptDeg(w, a.state.x, a.state.y, su.allyTorpedo.speedMps) + a.aimErrDeg;
    const tube = raidTubeSide(a.state.headingDeg, aim, al.tubeArcDeg);
    if (tube !== 0) {
      a.salvoLeft = a.torpedoesLeft;
      a.salvoCount = a.torpedoesLeft;
      a.salvoHeadingDeg = aim;
      a.salvoSide = tube;
      a.salvoTimerS = 0;
    } else heading = raidBeamHeading(a.state.headingDeg, aim);
  }
  if (tr.edgeMarginM > 0 && a.salvoLeft === 0) {
    const margin = raidEdgeMargin(kit.boundsMarginM, tr.edgeMarginM, kit.ai.maxSpeedMps, kit.ai.turnRateDegS);
    heading = raidEdgeSteer(a.state, heading, su.bounds.width, su.bounds.height, margin, kit.boundsMarginM, raidTurnRadius(kit.ai.maxSpeedMps, kit.ai.turnRateDegS));
  }
  if (tr.fit.sonarHearM > 0 && a.salvoLeft === 0) {
    const h = raidSonarHeading(w, a, tr.fit.sonarHearM); // v0.13.9: 水中聴音（自分の斉射の間は針路を保つ）
    if (!Number.isNaN(h)) heading = h;
  }
  steerShip(a.state, heading, kit.ai.maxSpeedMps * tr.damageSpeed[dk]!, kit.ai.turnRateDegS, kit.ai.accelMps2, dt);
  clampToBounds(a.state, su.bounds, kit.boundsMarginM);
  a.target = open ? chooseGunTarget(w, a) : -1;
  const g = a.gunnery;
  // ブラックキャットが輪に着いた後は観測の写し（散布 × spot_dispersion_factor。U-A20）。いない夜は記録の砲のまま
  const spotted = w.cats !== null && w.cats.onStation > 0;
  const starred = a.target >= 0 && w.ships[a.target]!.starUntilS > w.nowS; // v0.13.9: 軽巡の星弾の光の中
  const gp = starred ? (spotted ? su.allyStarredSpotted : su.allyStarred)[a.tier]! : spotted ? su.allySpotted[a.tier]! : kit.gunnery;
  if (a.battery !== null) stepRaidSecondBattery(w, a, a.battery, open, gunDt, dt);
  if (a.target < 0) {
    g.illuminated = false;
    updateGuns(g, a.state, w.scratch.far, false, 0, 0, gp, w.rng.allyGun, gunDt, dt, a.events);
    return;
  }
  const s = w.ships[a.target]!;
  g.illuminated = true;
  updateGuns(g, a.state, s.state, true, s.kit.lengthM / 2, s.kit.beamM / 2, gp, w.rng.allyGun, gunDt, dt, a.events);
}

/** 味方の駆逐艦の 1 ステップ（隊の後・敵の艦隊の前） */
export function stepRaidAllies(w: RaidWorld, dt: number, realDt: number): void {
  for (let i = 0; i < w.allies.length; i++) {
    const a = w.allies[i]!;
    if (!a.afloat || a.gone) continue;
    const fit = w.setup.allyTiers[a.tier]!.fit;
    if (fit.pumpHullPerS > 0 && a.hp < a.maxHp) a.hp = Math.min(a.maxHp, a.hp + a.maxHp * fit.pumpHullPerS * realDt); // v0.13.9: 排水ポンプ（重巡。満ちた船体まで・受けた魚雷の本数は戻らない）
    if (fit.starFactor < 1) stepRaidStarShell(w, a, realDt); // v0.13.9: 星弾（軽巡）。撃つ前＝照らしたステップから散布が締まる
    stepAlly(w, a, i, dt, realDt);
  }
}
