// 殴り込みの友軍艦の改装の段（v0.13.1 S2。ユーザーの要望「１スロットずつ軽巡→重巡→戦艦or水上機母艦とグレードアップできるように」）の 1 夜の設定を data から組む:
// 段ごとの記録の値（RaidShipKit。駆逐艦の段は今の ally と同じ物）・段の値（輪・砲の距離・見る距離・見つかる倍率・九三式で沈む本数。駆逐艦の段は allies の今の値＝1 ビットも同じ夜）・
// ブラックキャットの観測の砲（散布 × spot_dispersion_factor の写し）と、面の艦ごとの「撃ってよい段」のビット（ユーザーの決め U-A19「口径で広がる・戦艦は旗艦にも」）・
// 旗艦への砲の被害を魚雷の本数へ数える割り。Phaser 非依存・window を読まない（systems/raid-setup が呼ぶ）。
// v0.13.9: 段ごとの追加装備（fit）・応急電源を込めた傷みの倍率の表・戦艦の両用砲の別の組・星弾に照らされた艦へ撃つ砲の写し。どれも買っていなければ元の表・元の砲と同じ物（× 1 も掛けない）
//   ＝前の夜と 1 ビットも同じ。
import { getEnemyRecord, type GameData } from '../config/game-data';
import { shipClassOf } from '../config/column-mission-data';
import { raidHullHp } from '../config/raid-data';
import type { GunneryParams } from '../core/gunnery';
import type { RaidRules } from '../core/raid-data';
import { RAID_DUAL_GUN_ID, raidPowerKept, raidTierFittings } from '../core/raid-fittings';
import { RAID_TIER_AV, RAID_TIER_BB, RAID_TIER_CA, RAID_TIER_CL, RAID_TIER_DD, RAID_TIER_IDS, type RaidGunTierRule } from '../core/raid-refit';
import { RAID_FLAGSHIP, type RaidAllyTier, type RaidShipKit } from '../core/raid-types';

/** 段ごとの記録の値・段の値・観測の砲（段の番号で引く） */
export interface RaidAllySetups {
  readonly allyKits: readonly RaidShipKit[];
  readonly allyTiers: readonly RaidAllyTier[];
  readonly allySpotted: readonly GunneryParams[];
  readonly allyStarred: readonly GunneryParams[];
  readonly allyStarredSpotted: readonly GunneryParams[];
}

/** v0.13.9 の追加装備で足す欄（段の値を組んだ後に 1 回で足す） */
type Extra = Pick<RaidAllyTier, 'fit' | 'damageSpeed' | 'damageGunRate' | 'battery' | 'batteryLit'>;

function gunTier(r: RaidGunTierRule, edgeMarginM: number): Omit<RaidAllyTier, keyof Extra> {
  return {
    holdRangeM: r.holdRangeM, gunRangeM: r.gunRangeM, sightM: r.sightM, detectFactor: r.detectFactor, shellPool: r.shellPool, torpedoes: r.torpedoes, torpedoHitsToSink: r.torpedoHitsToSink, stayBack: false, blackCats: 0,
    targetBias: r.targetBias, speedFactor: 1, edgeMarginM, torpedoRangeM: r.torpedoRangeM,
  };
}

/** 段ごとの値（ally は今の味方の駆逐艦の記録の値＝補強の応急修理の船体を含む写し。kitOf は記録の id から魚雷なしの値を作る） */
export function raidAllySetups(rules: RaidRules, ally: RaidShipKit, kitOf: (enemyId: string) => RaidShipKit): RaidAllySetups {
  const al = rules.allies;
  const rf = al.refits;
  const allyKits: RaidShipKit[] = [];
  allyKits[RAID_TIER_DD] = ally;
  allyKits[RAID_TIER_CL] = kitOf(rf.cl.enemyId);
  allyKits[RAID_TIER_CA] = kitOf(rf.ca.enemyId);
  allyKits[RAID_TIER_BB] = kitOf(rf.bb.enemyId);
  allyKits[RAID_TIER_AV] = kitOf(rf.av.enemyId);
  const allyTiers: Omit<RaidAllyTier, keyof Extra>[] = [];
  allyTiers[RAID_TIER_DD] = {
    holdRangeM: al.holdRangeM, gunRangeM: al.gunRangeM, sightM: al.sightM, detectFactor: al.detectFactor, shellPool: al.shellPool, torpedoes: al.torpedoes,
    torpedoHitsToSink: rules.enemy.torpedoAttack.hitsToSinkAlly, stayBack: false, blackCats: 0, targetBias: 1, speedFactor: 1, edgeMarginM: rf.edgeMarginM, torpedoRangeM: al.torpedoRangeM,
  };
  allyTiers[RAID_TIER_CL] = gunTier(rf.cl, rf.edgeMarginM);
  allyTiers[RAID_TIER_CA] = gunTier(rf.ca, rf.edgeMarginM);
  allyTiers[RAID_TIER_BB] = gunTier(rf.bb, rf.edgeMarginM);
  // v0.13.1 IP5: 母艦は友軍艦が尽きると 5 インチ 38 口径（駆逐艦と同じ砲）で撃ちに行く＝輪・砲の距離・見る距離・弾のプールは駆逐艦の段の値（core/raid-ally。魚雷は 0）
  allyTiers[RAID_TIER_AV] = {
    holdRangeM: al.holdRangeM, gunRangeM: al.gunRangeM, sightM: al.sightM, detectFactor: rf.av.detectFactor, shellPool: al.shellPool, torpedoes: 0, torpedoHitsToSink: rf.av.torpedoHitsToSink, stayBack: true, blackCats: rf.av.blackCats,
    targetBias: 1, speedFactor: rf.av.speedFactor, edgeMarginM: rf.edgeMarginM, torpedoRangeM: 0,
  };
  const spot = rf.blackCat.spotDispersionFactor;
  const scaled = (p: GunneryParams, k: number): GunneryParams => ({ ...p, guns: p.guns.map((g) => ({ ...g, dispersionM: g.dispersionM * k })) });
  const allySpotted = allyKits.map((k) => scaled(k.gunnery, spot));
  // v0.13.9: 追加装備。買っていなければ倍率の表は damage.allies そのもの・星弾の写しは元と同じ物
  const fx = al.fittings;
  const dm = rules.damage.allies;
  const star = fx.star.dispersionFactor;
  const tiers = allyTiers.map((t, i): RaidAllyTier => {
    const fit = raidTierFittings(fx, RAID_TIER_IDS[i]!);
    const keep = (v: readonly number[]): readonly number[] => (fit.powerKeep > 0 ? v.map((x) => raidPowerKept(x, fit.powerKeep)) : v);
    // 別の組の砲は記録の両用砲の写し（数と届く距離だけ替え、散布は延びた距離の比で広げる＝同じ距離の当たりやすさは記録のまま）
    const sec = fit.batteryMounts > 0 ? allyKits[i]!.gunnery.guns.find((g) => g.id === RAID_DUAL_GUN_ID) : undefined;
    const battery = sec ? { ...allyKits[i]!.gunnery, guns: [{ ...sec, count: fit.batteryMounts, effectiveM: fx.batteryRangeM, dispersionM: (sec.dispersionM * fx.batteryRangeM) / sec.effectiveM }] } : null;
    // 別の組も友軍艦の砲＝ブラックキャットの観測と星弾の光で主砲と同じだけ締まる（番号は core/raid-second-battery の raidBatteryLit）
    const batteryLit = battery ? [battery, scaled(battery, spot), scaled(battery, star), scaled(battery, spot * star)] : [];
    return { ...t, fit, damageSpeed: keep(dm.speed), damageGunRate: keep(dm.gunRate), battery, batteryLit };
  });
  const allyStarred = star < 1 ? allyKits.map((k) => scaled(k.gunnery, star)) : allyKits.map((k) => k.gunnery);
  const allyStarredSpotted = star < 1 ? allySpotted.map((p) => scaled(p, star)) : allySpotted;
  return { allyKits, allyTiers: tiers, allySpotted, allyStarred, allyStarredSpotted };
}

/**
 * 面の艦ごとに撃ってよい味方の段のビット（1 << 段）: 駆逐艦の段は今の allyGunTargets（allies.gun_target_ids の艦・旗艦は撃たない）・軽巡から上は記録の艦種が
 * allies.refits の gun_target_classes にある艦（旗艦も艦種で決まる＝重巡の旗艦は重巡から・戦艦の旗艦は戦艦から。U-A19）・水上機母艦は駆逐艦の段と同じ（友軍艦が尽きた後だけ撃つ。v0.13.1 IP5）
 */
export function raidAllyTargetMask(data: GameData, rules: RaidRules, kits: readonly RaidShipKit[], ddTargets: readonly boolean[]): number[] {
  const rf = rules.allies.refits;
  return kits.map((k, i) => {
    const cls = shipClassOf(data, k.enemyId);
    // v0.13.1 IP5: 母艦の 5 インチ砲（駆逐艦と同じ口径＝U-A19）は駆逐艦の段と同じ艦を撃つ
    let m = ddTargets[i] ? (1 << RAID_TIER_DD) | (1 << RAID_TIER_AV) : 0;
    if (rf.cl.gunTargetClasses.includes(cls)) m |= 1 << RAID_TIER_CL;
    if (rf.ca.gunTargetClasses.includes(cls)) m |= 1 << RAID_TIER_CA;
    if (rf.bb.gunTargetClasses.includes(cls)) m |= 1 << RAID_TIER_BB;
    return m;
  });
}

/** 旗艦への砲の被害のうち魚雷 1 本ぶん（旗艦の記録の hull_hp ÷ torpedo_hits_to_sink × flagship_gun_factor。面で沈む本数が増えても 1 本の重さは記録のまま） */
export function raidFlagGunPerTorpedo(data: GameData, rules: RaidRules, kits: readonly RaidShipKit[]): number {
  const id = kits[RAID_FLAGSHIP]!.enemyId;
  return (raidHullHp(data, id) / getEnemyRecord(data, id).torpedo_hits_to_sink) * rules.allies.refits.flagshipGunFactor;
}
