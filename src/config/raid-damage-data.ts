// 殴り込みの艦の傷みの効き（v0.13.1 IP7-2。data/raid.json の damage。形は core/raid-damage）の Boot の検査 V-G11。config/raid-data の validateRaid が呼ぶ。
// V-G11: (a) 中破・大破の境は絵の境（config/ship-damage-art-config）と同じ値（炎が上がった艦＝遅くなり砲の間が空く艦。世界は data を読み、絵は自分の定数を読む＝ここで結ぶ）
// (b) 大破の敵の護衛は艦隊に付いて行ける: 1 面から艦の変化の終わり（10 + endless.steps の数）までのどの面でも、護衛の最大速力 × damage.enemy.heavy_speed ≥ 面の艦隊の速さ
//     （11 面からは尾で速くなった後の上限 endless.fleet_speed_max_kt）。旗艦は見ない（旗艦が遅くなれば艦隊ごと遅くなる）
// (c) 大破の味方の艦（駆逐艦・軽巡・重巡・戦艦）は一番速い手作りの面の艦隊に付いて行ける: 最大速力 × damage.allies.heavy_speed ≥ その速さ。水上機母艦は見ない
//     （着いていく間は遅くしない＝U-A27・記録の最大速力がもともと艦隊より遅い面がある）
// Phaser 非依存・window を読まない・起動時に 1 回。
import type { RaidRules } from '../core/raid-data';
import { raidStageRule } from '../core/raid-data';
import { getEnemyRecord, type GameData } from './game-data';
import { SHIP_DAMAGE_HEAVY_FROM, SHIP_DAMAGE_MEDIUM_FROM } from './ship-damage-art-config';

function bad(msg: string): never {
  throw new Error(`raid.json V-G11: ${msg}（CLAUDE.md §2「殴り込みモード」）`);
}

/** V-G11（validateRaid の最後＝V-G10 の後。11 面からの面は V-G10 が組めると確かめた後に読む＝壊れた steps は V-G10 の文で止まる） */
export function checkRaidDamage(data: GameData, r: RaidRules): void {
  const d = r.damage;
  // (a)
  if (d.mediumFrom !== SHIP_DAMAGE_MEDIUM_FROM) bad(`damage.medium_from（${d.mediumFrom}）は絵の中破の境（${SHIP_DAMAGE_MEDIUM_FROM}）と同じ値`);
  if (d.heavyFrom !== SHIP_DAMAGE_HEAVY_FROM) bad(`damage.heavy_from（${d.heavyFrom}）は絵の大破の境（${SHIP_DAMAGE_HEAVY_FROM}）と同じ値`);
  // (b)
  const H = r.stages.length;
  const last = r.stages[H - 1]!;
  const recordHits = getEnemyRecord(data, last.flagship.enemyId).torpedo_hits_to_sink;
  const heavyEnemy = d.enemy.speed[d.enemy.speed.length - 1]!;
  for (let n = 1; n <= H + r.endless.ships.steps.length; n++) {
    const sg = raidStageRule(r, n, recordHits);
    const fleetKt = n <= H ? sg.fleetSpeedKt : r.endless.fleetSpeedMaxKt;
    for (const e of sg.escorts) {
      const kt = getEnemyRecord(data, e.enemyId).speed_max_kt;
      if (!(kt * heavyEnemy >= fleetKt)) bad(`${n} 面の護衛 ${e.enemyId}（最大 ${kt} kt）は大破（× damage.enemy.heavy_speed ${heavyEnemy}）で艦隊の ${fleetKt} kt に付いて行けない`);
    }
  }
  // (c)
  const heavyAlly = d.allies.speed[d.allies.speed.length - 1]!;
  let fastestKt = 0;
  for (const sg of r.stages) if (sg.fleetSpeedKt > fastestKt) fastestKt = sg.fleetSpeedKt;
  const rf = r.allies.refits;
  for (const id of [r.allies.enemyId, rf.cl.enemyId, rf.ca.enemyId, rf.bb.enemyId]) {
    const kt = getEnemyRecord(data, id).speed_max_kt;
    if (!(kt * heavyAlly >= fastestKt)) bad(`味方の艦 ${id}（最大 ${kt} kt）は大破（× damage.allies.heavy_speed ${heavyAlly}）で手作りの面の一番速い艦隊の ${fastestKt} kt に付いて行けない`);
  }
}
