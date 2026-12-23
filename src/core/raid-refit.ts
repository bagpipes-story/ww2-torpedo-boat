// 殴り込みの友軍艦の改装の段（v0.13.1 S2。ユーザーの要望 2026-12-17「１スロットずつ軽巡→重巡→戦艦or水上機母艦とグレードアップできるようにしてください。
// 友軍艦をストアで育てていく体験をユーザーに持たせられるようにしたいです。」）の段の番号と data/raid.json の allies.refits の形（検査 V-G1 の続き）。
// 段: 駆逐艦（今の味方の駆逐艦。値は allies の上の段）→ 軽巡 → 重巡 → 戦艦か水上機母艦（最終段はどちらか 1 つ）。
// 砲の段（軽巡・重巡・戦艦）は記録の砲で輪から撃ち、撃てる艦は艦種で広がる（ユーザーの決め U-A19「口径で広がる・戦艦は旗艦にも」）。
// 水上機母艦は撃たずに友軍の後ろに着いていき、ブラックキャットが照明弾と嫌がらせ（ユーザーの決め U-A20「照明弾と嫌がらせ」＝core/raid-blackcat）。友軍艦が尽きれば 5 インチ砲で撃ちに行く
// （v0.13.1 IP5＝core/raid-tender）。Phaser 非依存・乱数なし。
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

/** 母艦 1 隻のブラックキャットの数の上限（検査の範囲。ストアの搭載機数 Lv5 の 7 機の上。v0.13.1 IP3） */
export const RAID_BLACK_CATS_MAX = 8;
/** 母艦の先の点の数の上限（検査の範囲。v0.13.1 IP4）と、候補の輪の重なりと方向の上限（v0.13.1 IP5。1 回の選びの仕事の上限） */
export const RAID_TENDER_SAMPLES_MAX = 32;
export const RAID_TENDER_RINGS_MAX = 8;
export const RAID_TENDER_DIRS_MAX = 36;
/** 段の艦を沈める九三式の本数の上限（検査の範囲。ストアの応急修理の torpedo_hits_to_sink も。v0.13.1 IP3-3b） */
export const RAID_TORPEDO_HITS_MAX = 8;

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
  /** 魚雷の本数（v0.13.1 IP1。ユーザーの要望「重巡と軽巡は雷撃して欲しい」＝ゲームの想定。0 は撃たない。allies.torpedoes 以下＝世界の魚雷のプールに収まる） */
  readonly torpedoes: number;
  /** 魚雷を撃つ距離 m（段の輪の上から撃つ＝駆逐艦の輪まで寄らない。寄ると敵の主砲の内へ入って沈み、14 面の勝ちが S2 より下がった） */
  readonly torpedoRangeM: number;
}

/** 水上機母艦の段の値 */
export interface RaidTenderRule {
  readonly enemyId: string;
  readonly detectFactor: number;
  readonly torpedoHitsToSink: number;
  readonly blackCats: number;
  /** 走る速さ（記録の最大速力の倍。v0.13.1 IP1。ユーザーの要望「戦域を遠巻きに移動するように」） */
  readonly speedFactor: number;
  /**
   * v0.13.1 IP5（ユーザーの要望 2026-12-21「出来るだけ友軍の後方に位置しつつ、敵の砲撃を受けない距離感で友軍にそれとなく着いていき最終的に友軍艦が全滅したら水上機母艦自身も主砲で攻撃しにいくようにしてください。」。
   * core/raid-tender）: 友軍の錨の斜め後ろ（旗艦から錨への向きを左右へ follow_side_deg 回した向き）follow_m の点へ向かう・敵の艦の脅威の輪（砲の夜の有効射程と、雷撃の残る艦の撃つ距離）の外 threat_margin_m を安全とする・
   * 先の lookahead_s 実秒の間の samples 点で比べる・replan_s 実秒ごとに点を選び直す・候補は望む点の周りの rings 重の輪（ring_step_m おき・ring_dirs 方向）・
   * 選びを替えるのに要る差 hysteresis_m・海の角から corner_m の内の候補は角へ 1 m 寄るごとに corner_weight m の重み・点から arrive_m の内は止まり、slow_m の内は距離に比べて遅く・
   * 安全な候補が無い時に望む点からの距離に掛ける重み unsafe_follow_weight・slow_m の内で点が艦首の向きに無い時の速さの下限（全速の倍）turn_speed_factor・
   * 今いる所の周りの逃げ場の候補の輪の半径 escape_m。
   * v0.13.1 IP5b（ユーザーの決め U-A27「友軍の近くを優先」）: 望む点から leash_m より遠い候補は、leash_m の内の候補にいつも負ける（安全でも＝輪の外が角しか無い夜も角で待たない）
   */
  readonly followM: number;
  readonly followSideDeg: number;
  readonly threatMarginM: number;
  readonly lookaheadS: number;
  readonly samples: number;
  readonly replanS: number;
  readonly rings: number;
  readonly ringStepM: number;
  readonly ringDirs: number;
  readonly hysteresisM: number;
  readonly cornerM: number;
  readonly cornerWeight: number;
  readonly arriveM: number;
  readonly slowM: number;
  readonly unsafeFollowWeight: number;
  readonly turnSpeedFactor: number;
  readonly escapeM: number;
  readonly leashM: number;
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
  /** v0.13.1 IP2（ユーザーの言葉「ブラックキャットは照明弾だけでなく、爆撃するように」）: 航過ごとの爆弾の数・1 発が的の艦に当たる確率・被害・落ちる実秒 */
  readonly bombs: number;
  readonly bombHitP: number;
  readonly bombDamage: number;
  readonly bombFallS: number;
  /** v0.13.1 IP4（ユーザーの要望「水上機母艦がいなくなったら画面外にフェードアウト（基地に帰投）」）: 母艦が沈んだ機が海の縁を出てから消えるまでの m（絵はこの間に薄れる） */
  readonly rtbOutM: number;
}

export interface RaidRefitRules {
  readonly cl: RaidGunTierRule;
  readonly ca: RaidGunTierRule;
  readonly bb: RaidGunTierRule;
  readonly av: RaidTenderRule;
  readonly blackCat: RaidBlackCatRule;
  /** 旗艦への砲の被害を魚雷の本数へ数える時の倍率（旗艦の記録の hull_hp ÷ torpedo_hits_to_sink × これ＝魚雷 1 本ぶんの被害） */
  readonly flagshipGunFactor: number;
  /** 縁を避ける余白 m（v0.13.1 IP1。ユーザーの感想「戦艦が隅っこを船首こすりながら進んでいる」: 改装した艦は、縁を止める余白の内側へこの幅まで来たら外へ向かう分を捨てて縁に沿う。駆逐艦の段は避けない＝今までの夜のまま） */
  readonly edgeMarginM: number;
}

type Rec = Record<string, unknown>;

const GUN_KEYS = ['enemy_id', 'hold_range_m', 'gun_range_m', 'sight_m', 'detect_factor', 'shell_pool', 'torpedo_hits_to_sink', 'gun_target_classes', 'target_bias', 'torpedoes', 'torpedo_range_m'] as const;
const CAT_KEYS = [
  'launch_s', 'stagger_s', 'speed_mps', 'orbit_m', 'harass_gap_s', 'drop_m', 'distract_s', 'distract_lookout_factor', 'fleet_lookout_factor', 'flare_s', 'spot_dispersion_factor',
  'bombs', 'bomb_hit_p', 'bomb_damage', 'bomb_fall_s', 'rtb_out_m',
] as const;
const AV_KEYS = [
  'enemy_id', 'detect_factor', 'torpedo_hits_to_sink', 'black_cats', 'speed_factor',
  'follow_m', 'follow_side_deg', 'threat_margin_m', 'lookahead_s', 'samples', 'replan_s', 'rings', 'ring_step_m', 'ring_dirs', 'hysteresis_m', 'corner_m', 'corner_weight', 'arrive_m', 'slow_m', 'unsafe_follow_weight', 'turn_speed_factor', 'escape_m', 'leash_m',
] as const;
export const RAID_REFIT_KEYS = ['cl', 'ca', 'bb', 'av', 'black_cat', 'flagship_gun_factor', 'edge_margin_m', 'source'] as const;

function gunTier(R: RaidDataReader, root: Rec, key: 'cl' | 'ca' | 'bb', maxTorpedoes: number): RaidGunTierRule {
  const path = `allies.refits.${key}`;
  const r = R.block(root, key, GUN_KEYS, path);
  const cls = r['gun_target_classes'];
  if (!(Array.isArray(cls) && cls.length > 0 && cls.every((c) => (RAID_TARGET_CLASSES as readonly unknown[]).includes(c)) && new Set(cls).size === cls.length)) {
    R.bad(`${path}.gun_target_classes は ${RAID_TARGET_CLASSES.join('・')} の重ならない 1 つ以上`);
  }
  // v0.13.1 IP1: 魚雷を積む段は輪の上から届く（撃つ距離 ＞ 輪の半径）
  if (Number(r['torpedoes']) > 0 && !(Number(r['torpedo_range_m']) > Number(r['hold_range_m']))) R.bad(`${path}.torpedo_range_m は hold_range_m より大きい（輪の上から撃つ）`);
  return {
    enemyId: R.str(r, 'enemy_id', path), holdRangeM: R.pos(r, 'hold_range_m', path), gunRangeM: R.pos(r, 'gun_range_m', path), sightM: R.pos(r, 'sight_m', path),
    detectFactor: R.pos(r, 'detect_factor', path), shellPool: R.num(r, 'shell_pool', path, 1, 256, true), torpedoHitsToSink: R.num(r, 'torpedo_hits_to_sink', path, 1, RAID_TORPEDO_HITS_MAX, true),
    gunTargetClasses: cls as string[], targetBias: R.num(r, 'target_bias', path, 0.1, 1), torpedoes: R.num(r, 'torpedoes', path, 0, maxTorpedoes, true),
    torpedoRangeM: R.pos(r, 'torpedo_range_m', path),
  };
}

/** data/raid.json の allies.refits（V-G1: 鍵はちょうど RAID_REFIT_KEYS。段が上がるほど撃てる艦種が広がる＝前の段の艦種を含む） */
export function raidRefitsFromData(R: RaidDataReader, allies: Rec): RaidRefitRules {
  const root = R.block(allies, 'refits', RAID_REFIT_KEYS, 'allies.refits');
  // 魚雷のプールは駆逐艦の本数 × 隻数（core/raid-world）＝改装した艦の本数はその内
  const maxT = R.num(allies, 'torpedoes', 'allies', 1, 32, true);
  const cl = gunTier(R, root, 'cl', maxT);
  const ca = gunTier(R, root, 'ca', maxT);
  const bb = gunTier(R, root, 'bb', maxT);
  const widen = (lo: RaidGunTierRule, hi: RaidGunTierRule, at: string): void => {
    if (!lo.gunTargetClasses.every((c) => hi.gunTargetClasses.includes(c))) R.bad(`allies.refits.${at}.gun_target_classes は前の段の艦種を含む（口径で広がる＝U-A19）`);
  };
  widen(cl, ca, 'ca');
  widen(ca, bb, 'bb');
  const AV = 'allies.refits.av';
  const avr = R.block(root, 'av', AV_KEYS, AV);
  const av: RaidTenderRule = {
    enemyId: R.str(avr, 'enemy_id', AV), detectFactor: R.pos(avr, 'detect_factor', AV),
    torpedoHitsToSink: R.num(avr, 'torpedo_hits_to_sink', AV, 1, RAID_TORPEDO_HITS_MAX, true), blackCats: R.num(avr, 'black_cats', AV, 1, RAID_BLACK_CATS_MAX, true),
    speedFactor: R.num(avr, 'speed_factor', AV, 0.1, 1),
    followM: R.num(avr, 'follow_m', AV, 0, 10000), followSideDeg: R.num(avr, 'follow_side_deg', AV, 0, 90), threatMarginM: R.num(avr, 'threat_margin_m', AV, 0, 5000),
    lookaheadS: R.num(avr, 'lookahead_s', AV, 1, 600), samples: R.num(avr, 'samples', AV, 1, RAID_TENDER_SAMPLES_MAX, true), replanS: R.num(avr, 'replan_s', AV, 0.05, 30),
    rings: R.num(avr, 'rings', AV, 0, RAID_TENDER_RINGS_MAX, true), ringStepM: R.num(avr, 'ring_step_m', AV, 50, 5000), ringDirs: R.num(avr, 'ring_dirs', AV, 4, RAID_TENDER_DIRS_MAX, true),
    hysteresisM: R.num(avr, 'hysteresis_m', AV, 0, 5000), cornerM: R.num(avr, 'corner_m', AV, 0, 6000), cornerWeight: R.num(avr, 'corner_weight', AV, 0, 10),
    arriveM: R.pos(avr, 'arrive_m', AV), slowM: R.pos(avr, 'slow_m', AV), unsafeFollowWeight: R.num(avr, 'unsafe_follow_weight', AV, 0, 1),
    turnSpeedFactor: R.num(avr, 'turn_speed_factor', AV, 0.05, 1), escapeM: R.num(avr, 'escape_m', AV, 100, 10000),
    leashM: R.num(avr, 'leash_m', AV, 100, 10000),
  };
  // v0.13.1 IP5: 止まる距離は遅くし始める距離より内（止まる手前で遅くなる）
  if (!(av.arriveM < av.slowM)) R.bad(`${AV}.arrive_m は slow_m より小さい`);
  const c = R.block(root, 'black_cat', CAT_KEYS, 'allies.refits.black_cat');
  const P = 'allies.refits.black_cat';
  const factor = (k: string): number => R.num(c, k, P, 0.05, 1);
  const blackCat: RaidBlackCatRule = {
    launchS: R.num(c, 'launch_s', P, 0), staggerS: R.num(c, 'stagger_s', P, 0), speedMps: R.pos(c, 'speed_mps', P), orbitM: R.pos(c, 'orbit_m', P), harassGapS: R.pos(c, 'harass_gap_s', P),
    dropM: R.pos(c, 'drop_m', P), distractS: R.pos(c, 'distract_s', P), distractLookoutFactor: factor('distract_lookout_factor'), fleetLookoutFactor: factor('fleet_lookout_factor'),
    flareS: R.pos(c, 'flare_s', P), spotDispersionFactor: factor('spot_dispersion_factor'),
    bombs: R.num(c, 'bombs', P, 1, 4, true), bombHitP: R.num(c, 'bomb_hit_p', P, 0, 1), bombDamage: R.pos(c, 'bomb_damage', P), bombFallS: R.pos(c, 'bomb_fall_s', P),
    rtbOutM: R.num(c, 'rtb_out_m', P, 100, 10000),
  };
  return { cl, ca, bb, av, blackCat, flagshipGunFactor: R.pos(root, 'flagship_gun_factor', 'allies.refits'), edgeMarginM: R.num(root, 'edge_margin_m', 'allies.refits', 0, 3000) };
}

/** 段の艦の魚雷の本数（駆逐艦は allies.torpedoes・軽巡・重巡・戦艦は allies.refits・水上機母艦は 0。v0.13.1 IP1 のストアの説明） */
export function raidTierTorpedoes(allies: { readonly torpedoes: number; readonly refits: RaidRefitRules }, ship: RaidTierId): number {
  return ship === 'dd' ? allies.torpedoes : ship === 'av' ? 0 : allies.refits[ship].torpedoes;
}

/** 段の id → 番号（知らない値は -1） */
export function raidTierIndex(id: string): number {
  return (RAID_TIER_IDS as readonly string[]).indexOf(id);
}
