// 殴り込みモード（v0.10.0 S0・S0b で面と全体方針）の 1 夜の設定を data から組む（core/raid-types の RaidSetup）。艇・魚雷・艦の値は任務と同じ読み出し（config/game-data・
// systems/destroyer-setup・config/magazine-data）で、殴り込みだけの値は data/raid.json（config/raid-data の検査 V-G1〜V-G7 を通す）。面（1〜。6 面からは伸び）ごとに敵が替わる。
// Phaser 非依存・window を読まない（模擬と tests、後の段の世界が使う）。S0 は装備デフォルト・史実モードなし（ストアの装備と史実モードを殴り込みに通すのは後の段）。
import { getBoatDamageParams, getBoatRecord, getBoatSmokeParams, getBoatTorpedoCount, getEnemyRecord, getEnemyShipGuns, getTorpedoRecord, getVisibilityParams, type GameData } from '../config/game-data';
import { shipClassOf } from '../config/column-mission-data';
import { getAntiAircraftParams, getBoatGunParams } from '../config/loadout-data';
import { magazineRuleOf } from '../config/magazine-data';
import { getRaidAirPlane, getTorpedoDefenseParams, raidHullHp, torpedoWakeVisible, validateRaid } from '../config/raid-data';
import { FIXED_STEP_S } from '../config/step-config';
import { boatParamsFromData } from '../core/boat-motion';
import type { RaidAirSetup } from '../core/raid-air';
import { raidSortieShips } from '../core/raid-air-data';
import type { GunParams, GunneryParams } from '../core/gunnery';
import { raidDoctrineIndex, raidStageRule, type RaidRules } from '../core/raid-data';
import { raidEndlessDefenseFactor } from '../core/raid-endless';
import { RAID_SHIP_CLASS_IDS } from '../core/raid-events';
import { RAID_FLAGSHIP, type RaidForce, type RaidSetup, type RaidShipKit, type RaidStageSetup } from '../core/raid-types';
import { torpedoParamsFromData, torpedoReliabilityFromData } from '../core/torpedo';
import { torpedoDefenseEngagements } from '../core/torpedo-defense';
import { ktToMps } from '../core/units';
import { destroyerSetup } from './destroyer-setup';
import { raidAllySetups, raidAllyTargetMask, raidFlagGunPerTorpedo } from './raid-ally-setup';

/**
 * 艦 1 種の値。v0.10.1 IP2: 味方の駆逐艦がいる夜の砲の組（light＝priority_gun_ids でない砲・priority＝priority_gun_ids の砲・main＝記録の ship_guns）と、
 * 雷撃の本数 tubes と発射管の位置（艦首 0・艦尾 1 の割合 → 当たりの船体の中心から艦首へ m）
 */
export function shipKit(data: GameData, rules: RaidRules, enemyId: string, hitsOverride: number | null, tubes: number, tubePositions: readonly number[]): RaidShipKit {
  const d = destroyerSetup(data, [], enemyId, hitsOverride, data.hitRateModel.world.ship_hit_scale, false);
  const prio = rules.enemy.shipFire.priorityGunIds;
  const groupOf = (guns: GunParams[]): GunneryParams | null => (guns.length === 0 ? null : { ...d.gunnery, guns });
  const hullM = d.spec.lengthM * d.spec.hitScale;
  return {
    enemyId, ...d.spec, ai: d.shipAi, gunnery: d.gunnery, passRadius2: d.passRadius2, baseDetectM: d.baseDetectM, hullHp: raidHullHp(data, enemyId), magazine: magazineRuleOf(data, enemyId),
    classCode: Math.max(0, (RAID_SHIP_CLASS_IDS as readonly string[]).indexOf(shipClassOf(data, enemyId))),
    lightGunnery: { ...d.gunnery, guns: d.gunnery.guns.filter((g) => !prio.includes(g.id)) }, priorityGunnery: groupOf(d.gunnery.guns.filter((g) => prio.includes(g.id))), mainGunnery: groupOf(getEnemyShipGuns(data, enemyId)),
    torpedoTubes: tubes, tubeOffsetsM: tubePositions.map((f) => (0.5 - f) * hullM),
  };
}

/** 面の艦の値（護衛の雷撃は data の enemy.torpedo_attack.ship_ids の艦だけ） */
function enemyKit(data: GameData, rules: RaidRules, enemyId: string, hitsOverride: number | null): RaidShipKit {
  const ta = rules.enemy.torpedoAttack;
  return shipKit(data, rules, enemyId, hitsOverride, ta.shipIds.includes(enemyId) ? ta.torpedoes : 0, ta.tubePositions);
}

/** n 面の敵（旗艦 → 護衛の順の kits・位置・速さ・見張り・レーダーの見張り艦・魚雷への射撃） */
export function raidStageSetup(data: GameData, rules: RaidRules, n: number): RaidStageSetup {
  const base = rules.stages[Math.min(n, rules.stages.length) - 1];
  if (!base) throw new Error(`殴り込みの面（${n}）は 1 以上の整数`);
  const sg = raidStageRule(rules, n, getEnemyRecord(data, base.flagship.enemyId).torpedo_hits_to_sink);
  const kits = [enemyKit(data, rules, sg.flagship.enemyId, sg.flagship.hitsToSink), ...sg.escorts.map((e) => enemyKit(data, rules, e.enemyId, null))];
  let defense = getTorpedoDefenseParams(data, sg.defenseFactor);
  const engagements = kits.map((k) => torpedoDefenseEngagements(defense, k.gunnery.guns.map((g) => ({ count: g.count, effectiveM: g.effectiveM }))));
  const H = rules.stages.length;
  if (n > H) {
    // v0.10.4 S3: 艦が増えれば口も増える＝艦隊の合計（口 × 倍率）を最後の手作りの面の endless.ships.torpedo_defense_fleet_max_ratio 倍までに抑える（口の数は倍率に依らない）
    const last = raidStageSetup(data, rules, H);
    let baseMouths = 0;
    for (const m of last.engagements) baseMouths += m;
    let mouths = 0;
    for (const m of engagements) mouths += m;
    const f = raidEndlessDefenseFactor(sg.defenseFactor, rules.stages[H - 1]!.defenseFactor, baseMouths, mouths, rules.endless.ships.defenseFleetMaxRatio);
    if (f !== sg.defenseFactor) defense = getTorpedoDefenseParams(data, f);
  }
  const ddTargets = kits.map((k, i) => i !== RAID_FLAGSHIP && rules.allies.gunTargetIds.includes(k.enemyId));
  return {
    n, durationS: sg.durationS ?? rules.sea.durationS, kits, stationBearingDeg: [0, ...sg.escorts.map((e) => e.station.bearingDeg)], stationRangeM: [0, ...sg.escorts.map((e) => e.station.rangeM)],
    fleetSpeedMps: ktToMps(sg.fleetSpeedKt), zigzagDeg: sg.zigzagDeg, zigzagS: sg.zigzagS, detectionMultiplier: sg.detectionMultiplier, engagedLookoutFactor: sg.engagedLookoutFactor,
    radarShip: sg.radarPicket ? sg.radarPicket.escort : -1, radarRangeM: sg.radarPicket ? sg.radarPicket.rangeM : 0,
    defense, engagements,
    allyGunTargets: ddTargets,
    allyTargetMask: raidAllyTargetMask(data, rules, kits, ddTargets),
    flagGunPerTorpedo: raidFlagGunPerTorpedo(data, rules, kits),
  };
}

/**
 * v0.10.4 S2（ユーザーの決め U-A12）: 面の夜の水上機（無い面は null）。機の値は任務と同じ凍結の式（seaplaneParamsFromData。航跡の閾値は殴り込みの艇の静音の上限・当たりは艇の半長・半幅）で、
 * 照明弾で見つかる距離だけ enemy.air.flare_reveal_m に替える。対空は任務の値で、機を撃てる距離だけ enemy.air.aa_range_m（v0.10.4 IP4）
 */
function raidAirSetup(data: GameData, rules: RaidRules, n: number, timeScale: number, boat: { silentMaxKt: number; halfLengthM: number; halfBeamM: number }): RaidAirSetup | null {
  const base = rules.stages[Math.min(n, rules.stages.length) - 1]!;
  const fp = raidStageRule(rules, n, getEnemyRecord(data, base.flagship.enemyId).torpedo_hits_to_sink).floatplanes;
  if (fp === null) return null;
  const a = rules.enemy.air;
  const gun = getBoatGunParams(data, rules.player.boatId);
  if (gun === null) throw new Error(`raid.json V-G9: player.boat_id ${rules.player.boatId} に gun_battery が無い（殴り込みの機銃の対空。v0.10.4 S2b）`);
  return {
    plane: { ...getRaidAirPlane(data, rules, timeScale, boat), flareRevealM: a.flareRevealM }, sortieShips: raidSortieShips(fp), airborneMax: fp.airborneMax, firstLaunchS: fp.firstLaunchS, launchGapS: fp.launchGapS,
    flareReveal2: a.flareRevealM * a.flareRevealM, dodgeChance: a.dodgeChance, dodgeReactS: a.dodgeReactS, dodgeTurnDeg: a.dodgeTurnDeg, dodgeHoldS: a.dodgeHoldS, dodgeSpeed01: a.dodgeSpeed01,
    gun, aa: { ...getAntiAircraftParams(data), rangeM: a.aaRangeM }, // 撃墜の確率と閃光は任務と同じ・撃てる距離だけ殴り込みの値（v0.10.4 IP4。U-A15）
  };
}

/** 面の夜に飛び立つ敵の水上機の数（無い面は 0。編成の画面の「気を付ける事」。v0.13.11） */
export function raidStagePlanes(data: GameData, rules: RaidRules, n: number): number {
  const base = rules.stages[Math.min(n, rules.stages.length) - 1]!;
  const fp = raidStageRule(rules, n, getEnemyRecord(data, base.flagship.enemyId).torpedo_hits_to_sink).floatplanes;
  return fp === null ? 0 : raidSortieShips(fp).length;
}

/** data と面 → 1 夜の設定（夜ごとに変わらない。編成と seed は createRaidWorld へ）。rules を渡せば検査を繰り返さない */
export function buildRaidSetup(data: GameData, stage = 1, checked?: RaidRules): RaidSetup {
  const rules = checked ?? validateRaid(data);
  const world = data.hitRateModel.world;
  const launch = data.hitRateModel.torpedo_launch;
  const boat = getBoatRecord(data, rules.player.boatId);
  const torp = getTorpedoRecord(data, rules.player.torpedoId);
  const allyTorp = getTorpedoRecord(data, rules.allies.torpedoId);
  const enemyTorp = getTorpedoRecord(data, rules.enemy.torpedoAttack.torpedoId);
  const smoke = getBoatSmokeParams(data, rules.player.boatId);
  if (!smoke) throw new Error(`raid.json: ${rules.player.boatId} に煙幕が無い`);
  const halfL = (boat.length_m * world.hit_scale) / 2;
  const halfB = (boat.beam_m * world.hit_scale) / 2;
  const ally = shipKit(data, rules, rules.allies.enemyId, null, rules.allies.torpedoes, rules.allies.tubePositions);
  return {
    rules, bounds: { width: rules.sea.widthM, height: rules.sea.heightM }, timeScale: world.time_scale, stepS: FIXED_STEP_S,
    boat: boatParamsFromData(boat), boatHalfLengthM: halfL, boatHalfBeamM: halfB, boatMarginM: (boat.length_m * world.sprite_scale) / 2,
    damage: getBoatDamageParams(data, rules.player.boatId), smoke, torpedoCount: getBoatTorpedoCount(data, rules.player.boatId),
    torpedo: torpedoParamsFromData(torp, launch.arming_distance_m, launch.erratic_period_s), reliability: torpedoReliabilityFromData(torp), erraticBiasDeg: torp.reliability.jitter_deg,
    torpedoWakeVisible: torpedoWakeVisible(data, rules.player.torpedoId), allyTorpedoWakeVisible: torpedoWakeVisible(data, rules.allies.torpedoId),
    salvoIntervalS: launch.salvo_interval_s, salvoSpacingDeg: launch.salvo_spacing_deg, launchOffsetM: boat.beam_m / 2,
    vis: getVisibilityParams(data, rules.sea.moon, false), stage: raidStageSetup(data, rules, stage),
    ally, ...raidAllySetups(rules, ally, (id) => shipKit(data, rules, id, null, 0, rules.allies.tubePositions)), blackCat: rules.allies.refits.blackCat, allyTorpedo: torpedoParamsFromData(allyTorp, launch.arming_distance_m, launch.erratic_period_s), allyReliability: torpedoReliabilityFromData(allyTorp), allyErraticBiasDeg: allyTorp.reliability.jitter_deg,
    enemyTorpedo: torpedoParamsFromData(enemyTorp, launch.arming_distance_m, launch.erratic_period_s), enemyReliability: torpedoReliabilityFromData(enemyTorp), enemyErraticBiasDeg: enemyTorp.reliability.jitter_deg,
    air: raidAirSetup(data, rules, stage, world.time_scale, { silentMaxKt: boat.speed_bands_kt.silent_max, halfLengthM: halfL, halfBeamM: halfB }),
  };
}

/** 編成を語から作る（方針の語は data の doctrines.enabled。省けば自動）。v0.13.1 S2: tiers は艦ごとの段（core/raid-refit の RAID_TIER_*。省けばみな駆逐艦） */
export function raidForceOf(squads: number, destroyers: number, doctrine = 'auto', docks?: readonly number[], tiers?: readonly number[]): RaidForce {
  const base: RaidForce = docks === undefined ? { squads, destroyers, doctrine: raidDoctrineIndex(doctrine) } : { squads, destroyers, doctrine: raidDoctrineIndex(doctrine), docks };
  return tiers === undefined ? base : { ...base, tiers };
}
