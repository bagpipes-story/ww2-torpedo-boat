// 艦の傷みの段（v0.13.1 IP6。ユーザーの要望 2026-12-22「艦の耐久の幅が出てきたため、ダメージのグラフィック表現を現在の一種類から小破、中破、大破の3段階でダメージを表現してください」）。
// 段（shipDamageStage）は絵だけが読む。v0.13.1 IP7-2 から、殴り込みの世界が同じ割合（shipDamageShare・lostShare）を core/raid-damage を通して読む（中破・大破の艦の速さと砲の発射の速さ。
// 境は data/raid.json の damage＝絵の境と同じ値を Boot の検査 V-G11 が結ぶ）。13 任務の世界・乱数・点には使わない。Phaser 非依存・確保しない・乱数を引かない。
// 傷みの割合＝沈むまでに失った割合 0〜1。沈み方は 2 つあり（魚雷の本数・砲と爆弾で船体が尽きる）、どちらかが先に尽きれば沈むので、進んでいる方を見る:
//   敵の艦＝魚雷の命中 ÷ 沈む本数（旗艦は砲と爆弾の「魚雷 1 本ぶん」も本数に入っている）と、味方の砲とブラックキャットの爆弾で失った船体（殴り込みの護衛）
//   味方の艦＝九三式の命中 ÷ 段ごとの沈む本数と、敵の砲で失った船体（応急修理で延びた船体の割合）
//   輸送船＝魚雷のほかに 37mm・40mm の溜まり ÷ 沈む溜まり（core/transport-gunfire。半分で炎上＝中破と同じ点）
// 段: 小破 1/4・中破 1/2・大破 3/4（config/ship-damage-art-config）。魚雷は 1 本でも当たれば小破から（36 本で沈む旗艦に 1 本当てても印が残る）。

import { SHIP_DAMAGE_HEAVY_FROM, SHIP_DAMAGE_LIGHT_FROM, SHIP_DAMAGE_MEDIUM_FROM, SHIP_DAMAGE_REF_BEAM_M, SHIP_DAMAGE_SIZE_MAX, SHIP_DAMAGE_SIZE_MIN, SHIP_DAMAGE_SIZE_POW } from '../config/ship-damage-art-config';

/** 傷みの段（絵の並びの番号） */
export const SHIP_DAMAGE_NONE = 0;
export const SHIP_DAMAGE_LIGHT = 1;
export const SHIP_DAMAGE_MEDIUM = 2;
export const SHIP_DAMAGE_HEAVY = 3;

/** 傷みの割合: 魚雷の命中 ÷ 沈む本数と、砲で失った割合の大きい方（0〜1） */
export function shipDamageShare(hitsTaken: number, hitsToSink: number, gunShare: number): number {
  const t = hitsToSink > 0 ? hitsTaken / hitsToSink : 0;
  const s = t > gunShare ? t : gunShare;
  return s < 0 ? 0 : s > 1 ? 1 : s;
}

/** 傷みの段（SHIP_DAMAGE_*）。hitsTaken は魚雷の命中（1 本でも当たれば小破から）・gunShare は砲で失った割合 0〜1 */
export function shipDamageStage(hitsTaken: number, hitsToSink: number, gunShare: number): number {
  const s = shipDamageShare(hitsTaken, hitsToSink, gunShare);
  if (s >= SHIP_DAMAGE_HEAVY_FROM) return SHIP_DAMAGE_HEAVY;
  if (s >= SHIP_DAMAGE_MEDIUM_FROM) return SHIP_DAMAGE_MEDIUM;
  return hitsTaken > 0 || s >= SHIP_DAMAGE_LIGHT_FROM ? SHIP_DAMAGE_LIGHT : SHIP_DAMAGE_NONE;
}

/** 失った割合（残り hp・満ちた値 max。max が 0 なら 0） */
export function lostShare(hp: number, max: number): number {
  if (!(max > 0)) return 0;
  const s = 1 - hp / max;
  return s < 0 ? 0 : s > 1 ? 1 : s;
}

/** 炎・煙・照り返しの大きさの倍（絵の船幅 m から。駆逐艦が 1・大和型で約 2.5） */
export function shipDamageSize(beamM: number): number {
  const k = Math.pow(Math.max(0, beamM) / SHIP_DAMAGE_REF_BEAM_M, SHIP_DAMAGE_SIZE_POW);
  return k < SHIP_DAMAGE_SIZE_MIN ? SHIP_DAMAGE_SIZE_MIN : k > SHIP_DAMAGE_SIZE_MAX ? SHIP_DAMAGE_SIZE_MAX : k;
}
