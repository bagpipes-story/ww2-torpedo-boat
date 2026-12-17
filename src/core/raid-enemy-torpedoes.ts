// 殴り込みモード（v0.10.1 IP2。ユーザーの要望 2026-12-05「…主砲、副砲、敵の駆逐艦の魚雷から集中砲火浴びると思うんだよね」）の護衛の雷撃（core/raid-world の split の夜だけ）:
// data の enemy.torpedo_attack.ship_ids の艦（護衛の駆逐艦）は、見ていて fire_range_m の内の最も近い味方の駆逐艦の見越しの方位が発射管の射界（core/raid-tubes。艦首から左右どちらかの舷へ
// tube_arc_deg）に入れば、salvo 本を spread_deg おきの扇で 1 度に撃つ（狙いのずれ ± aim_error_deg は斉射ごとに 1 回）。斉射の間は salvo_gap_s・本数は torpedoes（次発装填なし）。
// 発射点は発射管の位置（kit.tubeOffsetsM を斉射ごとに交互）の舷側。九三式（航跡がほぼ見えない＝味方の駆逐艦は避けない）は艇の下を抜け、敵の艦にも当てない＝浮いている味方の駆逐艦の
// 当たりの船体（長さ・幅 × ship_hit_scale。艦の魚雷の当たりと同じ見たとおりの大きさ）だけに当たり、hits_to_sink_ally 本で沈める。
// 乱数は seed+61（斉射ごとに狙いのずれ 1 回 → 1 本ごとに不発・蛇行・偏りの 3 回）。Phaser 非依存・確保しない（プールは作る時の固定長）。
import { raidNearestSeenAlly } from './raid-enemy-guns';
import { raidSalvoHeading } from './raid-torpedoes';
import { raidTubePoint, raidTubeSide } from './raid-tubes';
import type { RaidShip, RaidWorld } from './raid-types';
import { raidSinkAlly } from './raid-units';
import { bearingDeg } from './ship-ai';
import { pointNearBoat } from './shells';
import { isArmed, launchTorpedo, stepTorpedo } from './torpedo';
import { interceptHeadingDeg, velocityFromHeading } from './torpedo-solver';

/** 護衛の雷撃の判断と発射（艦 s の 1 ステップ。艦の砲の後。realDt は実秒） */
export function raidEnemyTorpedoAttack(w: RaidWorld, s: RaidShip, realDt: number): void {
  if (s.torpedoesLeft <= 0) return;
  if (s.torpedoGapS > 0) {
    s.torpedoGapS -= realDt;
    if (s.torpedoGapS > 0) return;
  }
  const ta = w.setup.rules.enemy.torpedoAttack;
  const u = raidNearestSeenAlly(w, s, ta.fireRangeM);
  if (u < 0) return;
  const a = w.allies[u - w.boats.length]!;
  const v = w.scratch.vel;
  velocityFromHeading(a.state.headingDeg, a.state.speedMps, v);
  const tp = w.setup.enemyTorpedo;
  const aim0 = interceptHeadingDeg(s.state.x, s.state.y, tp.speedMps, a.state.x, a.state.y, v.x, v.y) ?? bearingDeg(s.state.x, s.state.y, a.state.x, a.state.y);
  const side = raidTubeSide(s.state.headingDeg, aim0, ta.tubeArcDeg);
  if (side === 0) return;
  const rng = w.rng.enemyTorpedo;
  const aim = aim0 + (rng.next() * 2 - 1) * ta.aimErrorDeg;
  const kit = s.kit;
  const pt = raidTubePoint(s.state.x, s.state.y, s.state.headingDeg, kit.tubeOffsetsM[s.salvosFired % kit.tubeOffsetsM.length]!, side, (kit.beamM * kit.hitScale) / 2, w.scratch.pt);
  const rel = w.setup.enemyReliability;
  const dx = a.state.x - s.state.x;
  const dy = a.state.y - s.state.y;
  const range = Math.sqrt(dx * dx + dy * dy);
  const pool = w.enemyTorpedoes;
  let slot = 0;
  for (let k = 0; k < ta.salvo; k++) {
    while (slot < pool.length && pool[slot]!.active) slot++;
    if (slot >= pool.length) break; // プールは護衛の本数の和＝起きない
    const dud = rng.next() < rel.dud;
    const erratic = rng.next() < rel.erratic;
    const bias = (rng.next() * 2 - 1) * w.setup.enemyErraticBiasDeg;
    launchTorpedo(pool[slot]!, pt.x, pt.y, raidSalvoHeading(aim, k, ta.salvo, ta.spreadDeg), dud, erratic, bias, range, 0);
    w.enemyTorpedoOwner[slot] = s.index;
    w.enemyTorpedoesFired++;
  }
  s.torpedoesLeft -= ta.salvo;
  s.salvosFired++;
  s.torpedoGapS = ta.salvoGapS;
  w.fx?.onEnemyTorpedoLaunch(s.index);
}

/** 護衛の魚雷の 1 ステップ（艇と味方の駆逐艦の魚雷の後）。海域の外へ出た魚雷は消す */
export function stepRaidEnemyTorpedoes(w: RaidWorld, dt: number, realDt: number): void {
  const su = w.setup;
  const tp = su.enemyTorpedo;
  const pool = w.enemyTorpedoes;
  for (let i = 0; i < pool.length; i++) {
    const t = pool[i]!;
    if (!t.active) continue;
    if (stepTorpedo(t, tp, dt, realDt)) continue;
    if (t.x < 0 || t.y < 0 || t.x > su.bounds.width || t.y > su.bounds.height) {
      t.active = false;
      continue;
    }
    if (!isArmed(t, tp)) continue;
    for (let j = 0; j < w.allies.length; j++) {
      const a = w.allies[j]!;
      // v0.13.1 S2: 段の船体の大きさと九三式で沈む本数（駆逐艦は今の値＝ally・hits_to_sink_ally）
      const k = a.kit;
      if (!a.afloat || a.gone || !pointNearBoat(t.x, t.y, a.state, (k.lengthM * k.hitScale) / 2, (k.beamM * k.hitScale) / 2)) continue;
      t.active = false;
      w.fx?.onAllyTorpedoed(j, t.x, t.y, t.dud);
      if (t.dud) break;
      a.torpedoHitsTaken++;
      w.allyTorpedoHits++;
      if (a.torpedoHitsTaken >= su.allyTiers[a.tier]!.torpedoHitsToSink) raidSinkAlly(w, a);
      break;
    }
  }
}
