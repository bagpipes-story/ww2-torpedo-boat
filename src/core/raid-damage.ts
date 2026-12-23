// 殴り込みの艦の傷みの効き（v0.13.1 IP7-2。ユーザーの要望 2026-12-22「中破と大破は速力と砲撃力に影響あっていいと思います」・範囲の答え「殴り込みだけ（推奨）」＝敵の艦と味方の艦。艇と 13 任務は変えない）。
// 段は絵と同じ割合（core/ship-damage の shipDamageShare・lostShare＝沈むまでに失った割合。魚雷の本数と砲で失った船体の進んでいる方）から決める: 0＝傷みなしか小破・1＝中破・2＝大破。
// 境は data/raid.json の damage.medium_from・heavy_from（絵の境 config/ship-damage-art-config と同じ値＝Boot の検査 V-G11。世界は data を読み、絵は自分の定数を読む）。
// 段が選ぶ倍率は 2 つ（敵は damage.enemy・味方の艦は damage.allies。並びはどれも [段 0, 中破, 大破] で段 0 は 1）:
//   speed＝命じた速さに掛ける（上限ではない。巡航・之字・退避・回避・体当たり・位置へ戻る速さがみな遅くなる。旋回と加速は同じ＝1〜3 秒で行き足が落ちる）
//   gunRate＝その艦の砲の時計（core/gunnery の updateGuns の realDt＝次の 1 発までの秒だけが読む）の進み。散布・1 発の被害・弾の飛ぶ秒は同じ
// 掛ける所は core/raid-enemy と core/raid-ally（水上機母艦は友軍に着いていく間は通らない＝U-A27）。探照灯・星弾・魚雷への射撃・雷撃は本当の実秒のまま。
// v0.13.1 IP7-2b: 傷みで遅い護衛（速さの倍率 < 1）は、位置の遊びの内で「旗艦の速さ」でなく raidLaggingSpeedMps（旗艦の速さ ＋ 旗艦の針路に沿った後ろへの遅れ × station_gain_per_s）を命じられる
//   ＝倍率を掛けた後に旗艦と同じ速さになる所（遅れ = 旗艦の速さ × (1/倍率 − 1) ÷ gain。12 kt の艦隊で中破 約 31 m・大破 約 66 m、18 kt で 46・100 m）に落ち着く。大破の遅れが遊び（station_slack_m）の内に収まることは Boot の検査 V-G11 の (d)（config/raid-damage-data。v0.13.1 IP7-2d）。
//   旗艦の速さをそのまま命じると、倍率で遅れて遊びの縁を出る → 位置へ戻る速さで追い付く → 遊びの内でまた遅れる、を 2〜3 秒ごとに繰り返して速さが脈打った（見直しで判明）。
// 倍率が 8 つとも 1 なら前の夜と 1 ビットも同じ（× 1 は値を変えない）。世界に持ち物を足さない（段は毎ステップその場で計算）。Phaser 非依存・確保しない・乱数を引かない。
import type { RaidDataReader } from './raid-air-data';
import type { RaidAlly, RaidShip } from './raid-types';
import { lostShare, shipDamageShare } from './ship-damage';
import { degToRad } from './units';

/** 傷みの効きの段（倍率の並びの番号。絵の段 SHIP_DAMAGE_* とは別の数え方＝小破は 0 に入る） */
export const RAID_DAMAGE_NONE = 0;
export const RAID_DAMAGE_MEDIUM = 1;
export const RAID_DAMAGE_HEAVY = 2;

/** 片方の側（敵の艦・味方の艦）の倍率。どちらも [段 0＝1, 中破, 大破]（読み出しの時に 1 回作る） */
export interface RaidDamageSide {
  readonly speed: readonly number[];
  readonly gunRate: readonly number[];
}

export interface RaidDamageRules {
  /** 中破・大破の境（沈むまでに失った割合 0〜1。絵の境と同じ値＝V-G11） */
  readonly mediumFrom: number;
  readonly heavyFrom: number;
  readonly enemy: RaidDamageSide;
  readonly allies: RaidDamageSide;
}

type Rec = Record<string, unknown>;

export const RAID_DAMAGE_KEYS = ['medium_from', 'heavy_from', 'enemy', 'allies', 'source'] as const;
export const RAID_DAMAGE_SIDE_KEYS = ['medium_speed', 'heavy_speed', 'medium_gun_rate', 'heavy_gun_rate'] as const;

function side(R: RaidDataReader, root: Rec, key: 'enemy' | 'allies'): RaidDamageSide {
  const path = `damage.${key}`;
  const r = R.block(root, key, RAID_DAMAGE_SIDE_KEYS, path);
  // 0 は置けない（速さ 0 は艦が止まり、砲の時計 0 は二度と撃たない）。大破は中破より軽くない（0 < 大破 ≤ 中破 ≤ 1）
  const pair = (medium: string, heavy: string): number[] => {
    const m = R.num(r, medium, path, 0, 1);
    const h = R.num(r, heavy, path, 0, 1);
    if (!(h > 0 && h <= m)) R.bad(`${path} は 0 < ${heavy} ≤ ${medium} ≤ 1`);
    return [1, m, h];
  };
  return { speed: pair('medium_speed', 'heavy_speed'), gunRate: pair('medium_gun_rate', 'heavy_gun_rate') };
}

/** data/raid.json の damage（V-G1: 鍵はちょうど RAID_DAMAGE_KEYS・0 < medium_from < heavy_from < 1・倍率は 0 < 大破 ≤ 中破 ≤ 1） */
export function raidDamageFromData(R: RaidDataReader, root: Rec): RaidDamageRules {
  const d = R.block(root, 'damage', RAID_DAMAGE_KEYS, 'damage');
  const mediumFrom = R.num(d, 'medium_from', 'damage', 0, 1);
  const heavyFrom = R.num(d, 'heavy_from', 'damage', 0, 1);
  if (!(mediumFrom > 0 && mediumFrom < heavyFrom && heavyFrom < 1)) R.bad('damage は 0 < medium_from < heavy_from < 1');
  return { mediumFrom, heavyFrom, enemy: side(R, d, 'enemy'), allies: side(R, d, 'allies') };
}

/** 傷みの効きの段（RAID_DAMAGE_*）: 魚雷の命中 ÷ 沈む本数と、失った船体の割合の進んでいる方を境と比べる（絵の中破・大破と同じ割合） */
export function raidDamageLevel(d: RaidDamageRules, hitsTaken: number, hitsToSink: number, hp: number, maxHp: number): number {
  const s = shipDamageShare(hitsTaken, hitsToSink, lostShare(hp, maxHp));
  return s >= d.heavyFrom ? RAID_DAMAGE_HEAVY : s >= d.mediumFrom ? RAID_DAMAGE_MEDIUM : RAID_DAMAGE_NONE;
}

/** 敵の艦の段（旗艦は砲と爆弾の「魚雷 1 本ぶん」も hitsTaken に入っている） */
export function raidShipDamageLevel(d: RaidDamageRules, s: RaidShip): number {
  return raidDamageLevel(d, s.hitsTaken, s.kit.hitsToSink, s.hullHp, s.kit.hullHp);
}

/** 味方の艦の段（hitsToSink は段ごとの九三式で沈む本数＝setup.allyTiers の torpedoHitsToSink） */
export function raidAllyDamageLevel(d: RaidDamageRules, a: RaidAlly, hitsToSink: number): number {
  return raidDamageLevel(d, a.torpedoHitsTaken, hitsToSink, a.hp, a.maxHp);
}

/**
 * 傷みで遅い護衛が位置の遊びの内で命じられる速さ m/s（v0.13.1 IP7-2b）: 旗艦の本当の速さ ＋ 旗艦の針路に沿った後ろへの遅れ × gainPerS（0 〜 自分の最大速力）。
 * ex・ey は自分から位置への向き（位置 − 自分）。位置より前に出ていれば遅れは負＝旗艦より遅く命じて位置を待つ。倍率 1 の艦には呼ばない（core/raid-enemy の cruiseOrders）
 */
export function raidLaggingSpeedMps(flagSpeedMps: number, flagHeadingDeg: number, ex: number, ey: number, gainPerS: number, maxSpeedMps: number): number {
  const h = degToRad(flagHeadingDeg);
  return Math.max(0, Math.min(maxSpeedMps, flagSpeedMps + gainPerS * (ex * Math.sin(h) - ey * Math.cos(h))));
}
