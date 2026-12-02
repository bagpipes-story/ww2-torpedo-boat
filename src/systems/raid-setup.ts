// 殴り込みモード（v0.10.0 S0）の 1 夜の設定を data から組む（core/raid-types の RaidSetup）。艇・魚雷・艦の値は任務と同じ読み出し（config/game-data・systems/destroyer-setup・
// config/magazine-data）で、殴り込みだけの値は data/raid.json（config/raid-data の検査 V-G1〜V-G6 を通す）。Phaser 非依存・window を読まない（模擬と tests、後の段の世界が使う）。
// S0 は装備デフォルト・史実モードなし（ストアの装備と史実モードを殴り込みに通すのは後の段）。
import { getBoatDamageParams, getBoatRecord, getBoatSmokeParams, getBoatTorpedoCount, getTorpedoRecord, getVisibilityParams, type GameData } from '../config/game-data';
import { magazineRuleOf } from '../config/magazine-data';
import { raidHullHp, validateRaid } from '../config/raid-data';
import { FIXED_STEP_S } from '../config/step-config';
import { boatParamsFromData } from '../core/boat-motion';
import { RAID_POLICY_AUTO, raidPolicyIndex, type RaidRules } from '../core/raid-data';
import type { RaidForce, RaidSetup, RaidShipKit } from '../core/raid-types';
import { torpedoParamsFromData, torpedoReliabilityFromData } from '../core/torpedo';
import { ktToMps } from '../core/units';
import { destroyerSetup } from './destroyer-setup';

function shipKit(data: GameData, enemyId: string, hitsOverride: number | null): RaidShipKit {
  const d = destroyerSetup(data, [], enemyId, hitsOverride, data.hitRateModel.world.ship_hit_scale, false);
  return { enemyId, ...d.spec, ai: d.shipAi, gunnery: d.gunnery, passRadius2: d.passRadius2, baseDetectM: d.baseDetectM, hullHp: raidHullHp(data, enemyId), magazine: magazineRuleOf(data, enemyId) };
}

/** data → 1 夜の設定（夜ごとに変わらない。編成と seed は createRaidWorld へ） */
export function buildRaidSetup(data: GameData): RaidSetup {
  const rules = validateRaid(data);
  const world = data.hitRateModel.world;
  const launch = data.hitRateModel.torpedo_launch;
  const boat = getBoatRecord(data, rules.player.boatId);
  const torp = getTorpedoRecord(data, rules.player.torpedoId);
  const allyTorp = getTorpedoRecord(data, rules.allies.torpedoId);
  const smoke = getBoatSmokeParams(data, rules.player.boatId);
  if (!smoke) throw new Error(`raid.json: ${rules.player.boatId} に煙幕が無い`);
  return {
    rules, bounds: { width: rules.sea.widthM, height: rules.sea.heightM }, timeScale: world.time_scale, stepS: FIXED_STEP_S,
    boat: boatParamsFromData(boat), boatHalfLengthM: (boat.length_m * world.hit_scale) / 2, boatHalfBeamM: (boat.beam_m * world.hit_scale) / 2, boatMarginM: (boat.length_m * world.sprite_scale) / 2,
    damage: getBoatDamageParams(data, rules.player.boatId), smoke, torpedoCount: getBoatTorpedoCount(data, rules.player.boatId),
    torpedo: torpedoParamsFromData(torp, launch.arming_distance_m, launch.erratic_period_s), reliability: torpedoReliabilityFromData(torp), erraticBiasDeg: torp.reliability.jitter_deg,
    salvoIntervalS: launch.salvo_interval_s, salvoSpacingDeg: launch.salvo_spacing_deg, launchOffsetM: boat.beam_m / 2,
    vis: getVisibilityParams(data, rules.sea.moon, false), fleetSpeedMps: ktToMps(rules.enemy.fleetSpeedKt),
    flagship: shipKit(data, rules.enemy.flagship.enemyId, rules.enemy.flagship.hitsToSink), escorts: rules.enemy.escorts.map((e) => shipKit(data, e.enemyId, null)),
    ally: shipKit(data, rules.allies.enemyId, null), allyTorpedo: torpedoParamsFromData(allyTorp, launch.arming_distance_m, launch.erratic_period_s), allyReliability: torpedoReliabilityFromData(allyTorp), allyErraticBiasDeg: allyTorp.reliability.jitter_deg,
  };
}

/** 編成を語から作る（方針は隊の数だけ。足りなければ最後の語を繰り返す・無ければ自動） */
export function raidForceOf(rules: RaidRules, squads: number, destroyers: number, policies: readonly string[] = []): RaidForce {
  const out: number[] = [];
  for (let i = 0; i < squads; i++) out.push(policies.length === 0 ? RAID_POLICY_AUTO : raidPolicyIndex(rules, policies[Math.min(i, policies.length - 1)]!));
  return { squads, destroyers, policies: out };
}
