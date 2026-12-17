// 殴り込みの友軍艦の改装の段（v0.13.1 S2。ユーザーの要望 2026-12-17「１スロットずつ軽巡→重巡→戦艦or水上機母艦とグレードアップできるようにしてください。
// 友軍艦をストアで育てていく体験をユーザーに持たせられるようにしたいです。」）の段の番号と data/raid.json の allies.refits の形（検査 V-G1 の続き）。
// 段: 駆逐艦（今の味方の駆逐艦。値は allies の上の段）→ 軽巡 → 重巡 → 戦艦か水上機母艦（最終段はどちらか 1 つ）。
// 砲の段（軽巡・重巡・戦艦）は記録の砲で輪から撃ち、撃てる艦は艦種で広がる（ユーザーの決め U-A19「口径で広がる・戦艦は旗艦にも」）。
// 水上機母艦は出発点に残り、ブラックキャットが照明弾と嫌がらせ（ユーザーの決め U-A20「照明弾と嫌がらせ」＝core/raid-blackcat）。Phaser 非依存・乱数なし。
import type { RaidDataReader } from './raid-air-data';

/** 段の番号（世界の RaidAlly.tier・出撃の RaidForce.tiers）。0 は今の味方の駆逐艦（1 ビットも同じ夜） */
export const RAID_TIER_DD = 0;
export const RAID_TIER_CL = 1;
export const RAID_TIER_CA = 2;
export const RAID_TIER_BB = 3;
export const RAID_TIER_AV = 4;
/** 段の id（data/store.json の改装の品の tier・raid.json の allies.refits の鍵。並びが段の番号） */
export const RAID_TIER_IDS = ['dd', 'cl', 'ca', 'bb', 'av'] as const;
export type RaidTierId = (typeof RAID_TIER_IDS)[number];
/** 改装で替わる段（駆逐艦は配備そのもの） */
export const RAID_REFIT_TIERS: readonly RaidTierId[] = ['cl', 'ca', 'bb', 'av'];
/** 最終段（どちらか 1 つ。替えられない） */
export const RAID_FINAL_TIERS: readonly RaidTierId[] = ['bb', 'av'];
/** 改装の前の段（cl は駆逐艦の後・ca は cl の後・bb と av はどちらも ca の後） */
export const RAID_TIER_BEFORE: Readonly<Record<Exclude<RaidTierId, 'dd'>, RaidTierId>> = { cl: 'dd', ca: 'cl', bb: 'ca', av: 'ca' };

/** 艦種（記録の ship_class）の列。砲の段の gun_target_classes が使ってよい値 */
export const RAID_TARGET_CLASSES = ['destroyer', 'light_cruiser', 'seaplane_tender', 'heavy_cruiser', 'battleship'] as const;

/** 砲の段（軽巡・重巡・戦艦）の値 */
export interface RaidGunTierRule {
  readonly enemyId: string;
  readonly holdRangeM: number;
  readonly gunRangeM: number;
  readonly sightM: number;
  readonly detectFactor: number;
  readonly shellPool: number;
  readonly torpedoHitsToSink: number;
  readonly gunTargetClasses: readonly string[];
  /** 敵が目標を選ぶ時にこの艦を何倍の距離として比べるか（1 未満は砲火を引きつける） */
  readonly targetBias: number;
}

/** 水上機母艦の段の値 */
export interface RaidTenderRule {
  readonly enemyId: string;
  readonly detectFactor: number;
  readonly torpedoHitsToSink: number;
  readonly blackCats: number;
}

/** ブラックキャット（U-A20）の値。秒は実秒・速さは世界の m/s（× time_scale は世界の dt） */
export interface RaidBlackCatRule {
  readonly launchS: number;
  readonly staggerS: number;
  readonly speedMps: number;
  readonly orbitM: number;
  readonly harassGapS: number;
  readonly dropM: number;
  readonly distractS: number;
  readonly distractLookoutFactor: number;
  readonly fleetLookoutFactor: number;
  readonly flareS: number;
  readonly spotDispersionFactor: number;
}

export interface RaidRefitRules {
  readonly cl: RaidGunTierRule;
  readonly ca: RaidGunTierRule;
  readonly bb: RaidGunTierRule;
  readonly av: RaidTenderRule;
  readonly blackCat: RaidBlackCatRule;
  /** 旗艦への砲の被害を魚雷の本数へ数える時の倍率（旗艦の記録の hull_hp ÷ torpedo_hits_to_sink × これ＝魚雷 1 本ぶんの被害） */
  readonly flagshipGunFactor: number;
}

type Rec = Record<string, unknown>;

const GUN_KEYS = ['enemy_id', 'hold_range_m', 'gun_range_m', 'sight_m', 'detect_factor', 'shell_pool', 'torpedo_hits_to_sink', 'gun_target_classes', 'target_bias'] as const;
const CAT_KEYS = [
  'launch_s', 'stagger_s', 'speed_mps', 'orbit_m', 'harass_gap_s', 'drop_m', 'distract_s', 'distract_lookout_factor', 'fleet_lookout_factor', 'flare_s', 'spot_dispersion_factor',
] as const;
export const RAID_REFIT_KEYS = ['cl', 'ca', 'bb', 'av', 'black_cat', 'flagship_gun_factor', 'source'] as const;

function gunTier(R: RaidDataReader, root: Rec, key: 'cl' | 'ca' | 'bb'): RaidGunTierRule {
  const path = `allies.refits.${key}`;
  const r = R.block(root, key, GUN_KEYS, path);
  const cls = r['gun_target_classes'];
  if (!(Array.isArray(cls) && cls.length > 0 && cls.every((c) => (RAID_TARGET_CLASSES as readonly unknown[]).includes(c)) && new Set(cls).size === cls.length)) {
    R.bad(`${path}.gun_target_classes は ${RAID_TARGET_CLASSES.join('・')} の重ならない 1 つ以上`);
  }
  return {
    enemyId: R.str(r, 'enemy_id', path), holdRangeM: R.pos(r, 'hold_range_m', path), gunRangeM: R.pos(r, 'gun_range_m', path), sightM: R.pos(r, 'sight_m', path),
    detectFactor: R.pos(r, 'detect_factor', path), shellPool: R.num(r, 'shell_pool', path, 1, 256, true), torpedoHitsToSink: R.num(r, 'torpedo_hits_to_sink', path, 1, 8, true),
    gunTargetClasses: cls as string[], targetBias: R.num(r, 'target_bias', path, 0.1, 1),
  };
}

/** data/raid.json の allies.refits（V-G1: 鍵はちょうど RAID_REFIT_KEYS。段が上がるほど撃てる艦種が広がる＝前の段の艦種を含む） */
export function raidRefitsFromData(R: RaidDataReader, allies: Rec): RaidRefitRules {
  const root = R.block(allies, 'refits', RAID_REFIT_KEYS, 'allies.refits');
  const cl = gunTier(R, root, 'cl');
  const ca = gunTier(R, root, 'ca');
  const bb = gunTier(R, root, 'bb');
  const widen = (lo: RaidGunTierRule, hi: RaidGunTierRule, at: string): void => {
    if (!lo.gunTargetClasses.every((c) => hi.gunTargetClasses.includes(c))) R.bad(`allies.refits.${at}.gun_target_classes は前の段の艦種を含む（口径で広がる＝U-A19）`);
  };
  widen(cl, ca, 'ca');
  widen(ca, bb, 'bb');
  const avr = R.block(root, 'av', ['enemy_id', 'detect_factor', 'torpedo_hits_to_sink', 'black_cats'], 'allies.refits.av');
  const av: RaidTenderRule = {
    enemyId: R.str(avr, 'enemy_id', 'allies.refits.av'), detectFactor: R.pos(avr, 'detect_factor', 'allies.refits.av'),
    torpedoHitsToSink: R.num(avr, 'torpedo_hits_to_sink', 'allies.refits.av', 1, 8, true), blackCats: R.num(avr, 'black_cats', 'allies.refits.av', 1, 4, true),
  };
  const c = R.block(root, 'black_cat', CAT_KEYS, 'allies.refits.black_cat');
  const P = 'allies.refits.black_cat';
  const factor = (k: string): number => R.num(c, k, P, 0.05, 1);
  const blackCat: RaidBlackCatRule = {
    launchS: R.num(c, 'launch_s', P, 0), staggerS: R.num(c, 'stagger_s', P, 0), speedMps: R.pos(c, 'speed_mps', P), orbitM: R.pos(c, 'orbit_m', P), harassGapS: R.pos(c, 'harass_gap_s', P),
    dropM: R.pos(c, 'drop_m', P), distractS: R.pos(c, 'distract_s', P), distractLookoutFactor: factor('distract_lookout_factor'), fleetLookoutFactor: factor('fleet_lookout_factor'),
    flareS: R.pos(c, 'flare_s', P), spotDispersionFactor: factor('spot_dispersion_factor'),
  };
  return { cl, ca, bb, av, blackCat, flagshipGunFactor: R.pos(root, 'flagship_gun_factor', 'allies.refits') };
}

/** 段の id → 番号（知らない値は -1） */
export function raidTierIndex(id: string): number {
  return (RAID_TIER_IDS as readonly string[]).indexOf(id);
}
