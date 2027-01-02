// 殴り込みの魚雷艇のロケット弾（v0.14.0。ユーザーの要望「あと一つあなたの方で考えてください」の 5 つ目の枠。5 インチの回転弾 16 発を積む Mk 50 発射機を 2 基積んだ大戦末期の PT の装備）の値の形。
// 【v0.14.0 の前半ではここまで】: 買った段の値（1 夜の斉射の数と、当たった護衛の探照灯と砲が止まる実秒）は出撃の写しの raid.json の player.rockets まで届くが、撃つ世界の規則はまだ無い＝
// 夜には何も起きない。次の段でこのファイルに撃つ規則（乱数は seed+68。買った夜だけ引く）を足す。買っていない夜の値は salvos 0・suppress_s 0（検査は config/raid-fittings-data の V-G12）。
// 形と範囲は V-G1（core/raid-data が呼ぶ。写しでも見る）。Phaser 非依存・乱数なし。
import type { RaidDataReader } from './raid-air-data';

type Rec = Record<string, unknown>;

/** raid.json の player.rockets の鍵（core/raid-data の KEYS の続き） */
const RAID_ROCKET_KEYS = ['salvos', 'suppress_s', 'source'] as const;
/** 1 夜の斉射の数の上限（艇に積む数。斉射ごとに発射機を撃ち切る） */
export const RAID_ROCKET_SALVOS_MAX = 5;

export interface RaidRocketRule {
  /** 1 夜に 1 つの隊が撃てる斉射の数（0 は積んでいない） */
  readonly salvos: number;
  /** 当たった護衛の探照灯と砲が止まる実秒 */
  readonly suppressS: number;
}

/** player.rockets を読む */
export function raidRocketRuleFromData(R: RaidDataReader, player: Rec): RaidRocketRule {
  const P = 'player.rockets';
  const r = R.block(player, 'rockets', RAID_ROCKET_KEYS, P);
  const salvos = R.num(r, 'salvos', P, 0, RAID_ROCKET_SALVOS_MAX, true);
  const suppressS = R.num(r, 'suppress_s', P, 0, 60);
  if ((salvos > 0) !== (suppressS > 0)) R.bad(`${P} の salvos と suppress_s は両方 0 か両方正`);
  return { salvos, suppressS };
}
