// 殴り込みの友軍艦の追加装備（v0.13.9。ユーザーの要望 2026-12-24「また、駆逐艦、軽巡、重巡、戦艦、水上母艦の追加装備を各３つ足してそれぞれ５つの追加装備があるようにしてください」）の
// data の形と段への写し: data/raid.json の allies.fittings（置いてあるのは「買っていない値」＝0 か 1。どの夜も前と 1 ビットも同じ＝V-G12〔config/raid-fittings-data〕）。
// 装備を買うと config/raid-class-upgrades が出撃の写しのこの block を替える。どの艦級に効くかは鍵で決まる（下の raidTierFittings）。15 品のうち、今ある値を替えるだけの品
// （CIC・Mk 8 レーダー・即応弾・水中防御・対水上レーダー・1,000 ポンド爆弾）はここに無い（記録の砲・allies.refits を替える）。Phaser 非依存・乱数なし。
import type { RaidDataReader } from './raid-air-data';
import type { RaidTierId } from './raid-refit';

/** 軽巡の星弾（core/raid-star-shell）: 照らされた艦へ撃つ友軍艦の砲の散布の倍率・届く距離 m・軽巡 1 隻が次を撃つまでの実秒・光っている実秒 */
export interface RaidStarShellRule {
  readonly dispersionFactor: number;
  readonly rangeM: number;
  readonly gapS: number;
  readonly durationS: number;
}
export interface RaidFittings {
  /** 駆逐艦 水中聴音（core/raid-sonar）: 九三式を聞きつける距離 m（0 は聞こえない）・この距離の内を通る魚雷だけをかわす m・かわす針路を保つ実秒 */
  readonly sonarHearM: number;
  readonly sonarPassM: number;
  readonly sonarHoldS: number;
  /** 駆逐艦 大型弾頭（core/raid-torpedoes）: 命中 1 本を何本ぶんに数えるか（1 はそのまま・0.25 の倍数） */
  readonly warheadFactor: number;
  /**
   * 軽巡 無閃光火薬: 受ける敵弾の割合（1 はそのまま）と、その割合にするのに当たりの長さを何倍ぶん縮めるか（下の raidTierFittings の shellLength。くじは引かない＝艦首と艦尾の近くの弾が
   * 外れになる。core/raid-enemy・raid-enemy-guns）。弾は船体の中ほどに寄って落ちるので、長さを割合のまま掛けただけでは「約 70 %」が 80 % にしかならなかった（v0.13.9 に測って直した）
   */
  readonly flashlessHitLength: number;
  readonly flashlessLengthGain: number;
  /** 軽巡 星弾 */
  readonly star: RaidStarShellRule;
  /** 重巡 排水ポンプ（満ちた船体の割合/実秒。魚雷の本数は戻らない。core/raid-ally） */
  readonly pumpHullPerS: number;
  /** 重巡 VT 信管（core/raid-ship-aa）: 敵の水上機を撃てる距離 m（0 は撃たない）・その内の 1 機を 1 隻が落とす実秒あたりの割合 */
  readonly aaRangeM: number;
  readonly aaRatePerS: number;
  /** 戦艦 両用砲指揮装置（core/raid-second-battery）: 別の的を撃つ 5 インチ連装の数（0 は組を作らない）・届く距離 m・弾の数 */
  readonly batteryMounts: number;
  readonly batteryRangeM: number;
  readonly batteryPool: number;
  /** 戦艦 応急電源: 中破・大破で失う速力と砲の発射の速さを取り戻す割合（下の raidPowerKept） */
  readonly powerKeep: number;
  /** 水上機母艦 魚雷艇の誘導（core/raid-blackcat）: 艇の求めで旗艦を照らす間の実秒（0 は無し。艦隊で 1 つの時計） */
  readonly flagCallS: number;
}

type Rec = Record<string, unknown>;
/** 米の 5 インチ 38 口径の両用砲の砲の id（enemies.json の改装の段の記録。VT 信管の射程の上限・両用砲指揮装置の組が読む） */
export const RAID_DUAL_GUN_ID = 'sec_127mm';
/** allies.fittings の鍵（V-G1: ちょうどこの並びの鍵だけ） */
export const RAID_FITTING_KEYS = [
  'sonar_hear_m', 'sonar_pass_m', 'sonar_hold_s', 'warhead_factor', 'flashless_hit_length', 'flashless_length_gain', 'star_shell', 'pump_hull_per_min', 'aa_range_m', 'aa_rate_per_s', 'second_battery', 'power_keep', 'flag_call_s', 'source',
] as const;

/** allies.fittings を読む（V-G1 の形と範囲。買った段の値もこの範囲の内＝config/raid-fittings-store-data の V-S8 はもっと狭い） */
export function raidFittingsFromData(R: RaidDataReader, allies: Rec): RaidFittings {
  const P = 'allies.fittings';
  const f = R.block(allies, 'fittings', RAID_FITTING_KEYS, P);
  const s = R.block(f, 'star_shell', ['dispersion_factor', 'range_m', 'gap_s', 'duration_s'], `${P}.star_shell`);
  const b = R.block(f, 'second_battery', ['mounts', 'range_m', 'shell_pool'], `${P}.second_battery`);
  const star = {
    dispersionFactor: R.num(s, 'dispersion_factor', `${P}.star_shell`, 0.3, 1), rangeM: R.pos(s, 'range_m', `${P}.star_shell`), gapS: R.pos(s, 'gap_s', `${P}.star_shell`), durationS: R.pos(s, 'duration_s', `${P}.star_shell`),
  };
  if (!(star.durationS <= star.gapS)) R.bad(`${P}.star_shell.duration_s は gap_s 以下（1 隻が 2 つ同時に照らさない）`);
  const flashlessHitLength = R.num(f, 'flashless_hit_length', P, 0.3, 1);
  const flashlessLengthGain = R.num(f, 'flashless_length_gain', P, 1, 2);
  if (!(1 - (1 - flashlessHitLength) * flashlessLengthGain > 0)) R.bad(`${P} は 1 − (1 − flashless_hit_length) × flashless_length_gain が 0 より大きい（当たりの長さが無くならない）`);
  return {
    sonarHearM: R.num(f, 'sonar_hear_m', P, 0, 5000), sonarPassM: R.num(f, 'sonar_pass_m', P, 0, 1000), sonarHoldS: R.num(f, 'sonar_hold_s', P, 0, 20),
    warheadFactor: R.num(f, 'warhead_factor', P, 1, 4), flashlessHitLength, flashlessLengthGain, star,
    pumpHullPerS: R.num(f, 'pump_hull_per_min', P, 0, 100) / 6000,
    aaRangeM: R.num(f, 'aa_range_m', P, 0, 10000), aaRatePerS: R.num(f, 'aa_rate_per_s', P, 0, 1),
    batteryMounts: R.num(b, 'mounts', `${P}.second_battery`, 0, 10, true), batteryRangeM: R.pos(b, 'range_m', `${P}.second_battery`), batteryPool: R.num(b, 'shell_pool', `${P}.second_battery`, 1, 64, true),
    powerKeep: R.num(f, 'power_keep', P, 0, 1), flagCallS: R.num(f, 'flag_call_s', P, 0, 600),
  };
}

/** 段ごとの装備の値（その段の艦級の品でなければ「買っていない値」＝規則の側は艦級を見ずに読める） */
export interface RaidTierFittings {
  readonly sonarHearM: number;
  readonly warheadFactor: number;
  /** 無閃光火薬: 受ける敵弾の割合（砲口の閃光の絵が読む）と、敵弾の当たりを見る船体の半長の倍率（世界が読む） */
  readonly hitLength: number;
  readonly shellLength: number;
  readonly starFactor: number;
  readonly pumpHullPerS: number;
  readonly aaRangeM: number;
  readonly batteryMounts: number;
  readonly powerKeep: number;
}
export function raidTierFittings(f: RaidFittings, t: RaidTierId): RaidTierFittings {
  return {
    sonarHearM: t === 'dd' ? f.sonarHearM : 0, warheadFactor: t === 'dd' ? f.warheadFactor : 1, hitLength: t === 'cl' ? f.flashlessHitLength : 1, shellLength: t === 'cl' ? 1 - (1 - f.flashlessHitLength) * f.flashlessLengthGain : 1, starFactor: t === 'cl' ? f.star.dispersionFactor : 1,
    pumpHullPerS: t === 'ca' ? f.pumpHullPerS : 0, aaRangeM: t === 'ca' ? f.aaRangeM : 0, batteryMounts: t === 'bb' ? f.batteryMounts : 0, powerKeep: t === 'bb' ? f.powerKeep : 0,
  };
}

/** 応急電源（戦艦）: 傷みの倍率 x（中破・大破の速力や砲の発射の速さ）が失った分のうち keep を取り戻した倍率。keep 1 未満なら傷みは必ず残る（ユーザーの決め U-A28） */
export function raidPowerKept(x: number, keep: number): number {
  return x + (1 - x) * keep;
}
