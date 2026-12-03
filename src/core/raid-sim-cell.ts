// 殴り込みモード（v0.10.0 S0）の模擬の集計: 夜の記録（core/raid-sim の RaidTrial）の並びから表の 1 行（RaidCell）を作る。攻める隊（陽動の輪を回らなかった隊）と陽動の隊を分けて数える。
// Phaser 非依存（scripts/raid-sim.ts・systems/raid-calibration・tests が使う）。
import { RAID_DOCTRINE_DECOY_STEALTH } from './raid-data';
import type { RaidTrial } from './raid-sim';
import { RAID_END_DAWN, RAID_END_SPENT, RAID_END_WIPED } from './raid-types';

export interface RaidCell {
  readonly n: number;
  readonly winPct: number;
  readonly dawnPct: number;
  readonly spentPct: number;
  readonly wipedPct: number;
  /** 弾薬庫の誘爆で勝った夜 % */
  readonly magazinePct: number;
  /** 旗艦への命中（1 夜の平均と 10・50・90 パーセンタイル） */
  readonly flagHitsMean: number;
  readonly flagHitsP10: number;
  readonly flagHitsMed: number;
  readonly flagHitsP90: number;
  readonly firedMean: number;
  /** 撃った魚雷の命中 %（艦のどれかに当たった・不発を除く） */
  readonly hitPct: number;
  /** 沈んだ艇 %（出撃した艇のうち）・沈んだ味方の駆逐艦（1 夜の平均）・沈めた護衛（1 夜の平均） */
  readonly boatsSunkPct: number;
  readonly alliesSunkMean: number;
  readonly escortsSunkMean: number;
  readonly endMedS: number;
  /** 魚雷への射撃で壊された本数（1 夜の平均）と、壊された ÷（壊された ＋ 命中）%・自動が方針を替えた夜 % */
  readonly shotDownMean: number;
  readonly shotDownPct: number;
  readonly autoSwitchedPct: number;
  /** 攻める隊（陽動の輪を回らなかった隊）: 1 隊あたりの撃った本数・命中・沈んだ隻数、撃つ前に見つかっていた %（撃った隊のうち）、撃ち始めの距離の中央 m */
  readonly atkSquads: number;
  readonly atkFiredMean: number;
  readonly atkHitsMean: number;
  readonly atkSunkMean: number;
  readonly atkDetectedPct: number;
  readonly atkRangeMedM: number;
  /** 陽動の輪を回った隊: 1 隊あたりの沈んだ隻数と命中（強襲に変わった後） */
  readonly decoySquads: number;
  readonly decoySunkMean: number;
  readonly decoyHitsMean: number;
}

function quantile(sorted: readonly number[], q: number): number {
  if (sorted.length === 0) return NaN;
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]!;
}

export function raidCellOf(ts: readonly RaidTrial[]): RaidCell {
  const n = ts.length;
  const pct = (k: number, of: number = n): number => (of > 0 ? (100 * k) / of : NaN);
  const mean = (k: number, of: number = n): number => (of > 0 ? k / of : NaN);
  let shot = 0, switched = 0, win = 0, dawn = 0, spent = 0, wiped = 0, mag = 0, fired = 0, hits = 0, flag = 0, boats = 0, sunk = 0, allies = 0, escorts = 0;
  let atk = 0, atkFired = 0, atkHits = 0, atkSunk = 0, atkShot = 0, atkDet = 0, dec = 0, decSunk = 0, decHits = 0;
  const flagHits: number[] = [];
  const ends: number[] = [];
  const ranges: number[] = [];
  for (const t of ts) {
    if (t.win) win++;
    else if (t.end === RAID_END_DAWN) dawn++;
    else if (t.end === RAID_END_SPENT) spent++;
    else if (t.end === RAID_END_WIPED) wiped++;
    if (t.win && t.magazine) mag++;
    shot += t.shotDown;
    if (t.autoPick !== RAID_DOCTRINE_DECOY_STEALTH) switched++;
    fired += t.fired;
    hits += t.hits;
    flag += t.flagshipHits;
    boats += t.boats;
    sunk += t.boatsSunk;
    allies += t.alliesSunk;
    escorts += t.escortsSunk;
    flagHits.push(t.flagshipHits);
    ends.push(t.endS);
    for (const s of t.squads) {
      if (s.decoyed) {
        dec++;
        decSunk += s.sunk;
        decHits += s.hits;
        continue;
      }
      atk++;
      atkFired += s.fired;
      atkHits += s.hits;
      atkSunk += s.sunk;
      if (s.fired > 0) {
        atkShot++;
        if (s.detectedBeforeFire) atkDet++;
        ranges.push(s.firstFireRangeM);
      }
    }
  }
  flagHits.sort((a, b) => a - b);
  ends.sort((a, b) => a - b);
  ranges.sort((a, b) => a - b);
  return {
    n, winPct: pct(win), dawnPct: pct(dawn), spentPct: pct(spent), wipedPct: pct(wiped), magazinePct: pct(mag),
    flagHitsMean: mean(flag), flagHitsP10: quantile(flagHits, 0.1), flagHitsMed: quantile(flagHits, 0.5), flagHitsP90: quantile(flagHits, 0.9),
    firedMean: mean(fired), hitPct: pct(hits, fired), boatsSunkPct: pct(sunk, boats), alliesSunkMean: mean(allies), escortsSunkMean: mean(escorts), endMedS: quantile(ends, 0.5), shotDownMean: mean(shot), shotDownPct: pct(shot, shot + hits), autoSwitchedPct: pct(switched),
    atkSquads: atk, atkFiredMean: mean(atkFired, atk), atkHitsMean: mean(atkHits, atk), atkSunkMean: mean(atkSunk, atk), atkDetectedPct: pct(atkDet, atkShot), atkRangeMedM: quantile(ranges, 0.5),
    decoySquads: dec, decoySunkMean: mean(decSunk, dec), decoyHitsMean: mean(decHits, dec),
  };
}
