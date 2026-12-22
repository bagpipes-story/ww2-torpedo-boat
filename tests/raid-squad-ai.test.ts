// 殴り込みモード（v0.10.3 IP2）の味方の隊の動きの直し。実機のユーザーの感想（2026-12-08）「味方の艇の動きが固まりすぎる時が散見されるのと、行動が遅くて魚雷撃たずに夜明けになることが
// ありました。もう少し賢く作戦行動できないでしょうか？」: 同じ側で待つ隊は筋に分かれる（core/raid-station の raidLaneDeg）・筋へ向かう途中も近づけば離れる・奇襲の波は多くても 2 つ・
// 波状攻撃の間は隊が多いほど短い・夜明けに間に合わなくなる待っている隊は突撃する（core/raid-deadline）・突撃は出来事の行で 1 回知らせる。
import { describe, expect, it } from 'vitest';
import { RAID_DOCTRINE_DECOY_STEALTH, RAID_ROLE_ASSAULT, RAID_ROLE_DECOY, RAID_ROLE_FLANK, RAID_ROLE_STEALTH } from '../src/core/raid-data';
import { stepRaidDeadline, raidDawnLate } from '../src/core/raid-deadline';
import { raidWavesIntervalS } from '../src/core/raid-doctrine';
import { RAID_EV_DAWN_RUSH } from '../src/core/raid-events';
import { raidStealthWaveSize } from '../src/core/raid-policy';
import { raidLaneDeg } from '../src/core/raid-station';
import { RAID_FLAGSHIP, RAID_PH_APPROACH, RAID_PH_ATTACK, RAID_PH_ORBIT, RAID_PH_RUN_IN, type RaidSquad, type RaidWorld } from '../src/core/raid-types';
import { bearingDeg } from '../src/core/ship-ai';
import { degToRad, radToDeg, wrapDeg180, wrapDeg360 } from '../src/core/units';
import { raidSquadActive } from '../src/core/raid-units';
import { raidEventJa } from '../src/ui/raid-lines';
import { RAID_SETUP, raidRun, raidSetup, raidWorld } from './raid-kit';

const st = RAID_SETUP.rules.doctrines.stealth;
const fk = RAID_SETUP.rules.doctrines.flank;
const dl = RAID_SETUP.rules.doctrines.deadline;

/** 隊（3 隻とも）を旗艦から見た方位 brg・距離 d の所へ置く */
function placeSquad(w: RaidWorld, sq: RaidSquad, brg: number, d: number): void {
  const f = w.ships[RAID_FLAGSHIP]!.state;
  const a = degToRad(brg);
  for (const b of sq.boats) {
    b.state.x = f.x + Math.sin(a) * d;
    b.state.y = f.y - Math.cos(a) * d;
  }
}

/** 側面の役で、旗艦の右舷の正横（哨戒の針路 + 90°）に割り振られた待つ隊にする */
function flankOnStarboard(w: RaidWorld, sq: RaidSquad): number {
  const beam = wrapDeg360(w.ships[RAID_FLAGSHIP]!.aiState.patrolHeadingDeg + 90);
  sq.role = RAID_ROLE_FLANK;
  sq.phase = RAID_PH_APPROACH;
  sq.flankSign = 1;
  sq.sideDeg = beam;
  sq.released = false;
  return beam;
}

describe('筋（core/raid-station の raidLaneDeg）', () => {
  it('同じ側で待つ 3 隊は、今の方位の順に側の点を中心として lane_spacing_m おきに分かれる（1 隊なら 0）', () => {
    const w = raidWorld(3, 0, 'envelop', 1);
    const sp = radToDeg(st.laneSpacingM / fk.standoffM);
    const beam = flankOnStarboard(w, w.squads[0]!);
    flankOnStarboard(w, w.squads[1]!);
    flankOnStarboard(w, w.squads[2]!);
    // 方位の順: 第 3 隊（正横 − 20°）・第 1 隊（正横）・第 2 隊（正横 + 15°）
    placeSquad(w, w.squads[0]!, beam, 4000);
    placeSquad(w, w.squads[1]!, beam + 15, 4000);
    placeSquad(w, w.squads[2]!, beam - 20, 4000);
    expect(raidLaneDeg(w, w.squads[2]!, beam, fk.standoffM)).toBeCloseTo(-sp, 9);
    expect(raidLaneDeg(w, w.squads[0]!, beam, fk.standoffM)).toBeCloseTo(0, 9);
    expect(raidLaneDeg(w, w.squads[1]!, beam, fk.standoffM)).toBeCloseTo(sp, 9);
    expect(w.squads[1]!.laneDeg).toBeCloseTo(sp, 9);
    // 合図の出た隊は最後の筋のまま数える（残りの隊の筋は詰め直さない＝待つ隊の点が動かない）
    w.squads[1]!.released = true;
    placeSquad(w, w.squads[1]!, beam - 40, 2000);
    expect(raidLaneDeg(w, w.squads[0]!, beam, fk.standoffM)).toBeCloseTo(0, 9);
    expect(raidLaneDeg(w, w.squads[2]!, beam, fk.standoffM)).toBeCloseTo(-sp, 9);
    // 反対の側の隊は数えない（2 隊なら ±間の半分）・筋の無い寄った隊（強襲）も数えない
    w.squads[2]!.sideDeg = wrapDeg360(beam + 180);
    expect(raidLaneDeg(w, w.squads[0]!, beam, fk.standoffM)).toBeCloseTo(-sp / 2, 9);
    w.squads[1]!.role = RAID_ROLE_ASSAULT;
    expect(raidLaneDeg(w, w.squads[0]!, beam, fk.standoffM)).toBe(0);
    // 間 400 m は円の上で隊の 3 隻の縦の列（列の間 70 m × 2）より広い
    expect(st.laneSpacingM).toBeGreaterThan(2 * w.setup.rules.player.columnGapM * 2);
  });

  it('8 隊の包囲連携と陽動＋奇襲（1 面・seed 1〜4）: 待つ隊の隊長艇どうしが 150 m の内に入らない（v0.10.3 は同じ点に重なった）', () => {
    for (const doctrine of ['envelop', 'decoy_stealth']) {
      for (const seed of [1, 2, 3, 4]) {
        const w = raidWorld(8, 3, doctrine, seed);
        let close = 0;
        raidRun(w, 150, () => {
          for (let i = 0; i < w.squads.length; i++) {
            const a = w.squads[i]!;
            if (a.leader < 0 || a.phase !== RAID_PH_APPROACH || a.role === RAID_ROLE_ASSAULT) continue;
            const la = a.boats[a.leader]!.state;
            for (let j = i + 1; j < w.squads.length; j++) {
              const b = w.squads[j]!;
              if (b.leader < 0 || b.phase !== RAID_PH_APPROACH || b.role === RAID_ROLE_ASSAULT) continue;
              const lb = b.boats[b.leader]!.state;
              if (Math.hypot(la.x - lb.x, la.y - lb.y) < 150) close++;
            }
          }
        });
        expect(close, `${doctrine} seed ${seed}`).toBe(0);
      }
    }
  }, 120_000);

  it('着いて待つ隊（4 隊の包囲連携・seed 1〜4）: 同じ側の隣どうしは方位で筋の間の半分以上・距離で lane_spacing_m の 7 割以上離れる（夜の間の標本で）', () => {
    const sp = radToDeg(st.laneSpacingM / fk.standoffM);
    let samples = 0;
    let minD = Infinity;
    let minDeg = Infinity;
    for (const seed of [1, 2, 3, 4]) {
      const w = raidWorld(4, 2, 'envelop', seed);
      raidRun(w, 150, () => {
        const f = w.ships[RAID_FLAGSHIP]!.state;
        for (let i = 0; i < w.squads.length; i++) {
          const a = w.squads[i]!;
          if (a.leader < 0 || !a.ready || a.phase !== RAID_PH_APPROACH || a.released) continue;
          for (let j = i + 1; j < w.squads.length; j++) {
            const b = w.squads[j]!;
            if (b.leader < 0 || !b.ready || b.phase !== RAID_PH_APPROACH || b.released || a.flankSign !== b.flankSign) continue;
            const la = a.boats[a.leader]!.state;
            const lb = b.boats[b.leader]!.state;
            samples++;
            minD = Math.min(minD, Math.hypot(la.x - lb.x, la.y - lb.y));
            minDeg = Math.min(minDeg, Math.abs(wrapDeg180(bearingDeg(f.x, f.y, la.x, la.y) - bearingDeg(f.x, f.y, lb.x, lb.y))));
          }
        }
      });
    }
    expect(samples).toBeGreaterThan(100);
    expect(minD).toBeGreaterThan(0.7 * st.laneSpacingM);
    expect(minDeg).toBeGreaterThan(0.5 * sp);
  }, 120_000);
});

describe('奇襲の波と波状攻撃の間（core/raid-policy・core/raid-doctrine）', () => {
  it('奇襲の 1 波: 4 隊（奇襲 3）までは wave_size・8 隊（奇襲 7）は 4 隊＝波は waves_max（2）まで', () => {
    expect(st.wavesMax).toBe(2);
    for (const [squads, size] of [[2, st.waveSize], [3, st.waveSize], [4, st.waveSize], [6, 3], [8, 4]] as const) {
      const w = raidWorld(squads, 0, 'decoy_stealth', 1);
      raidRun(w, 1, () => undefined);
      expect(w.doctrine).toBe(RAID_DOCTRINE_DECOY_STEALTH);
      const stealth = w.squads.filter((q) => q.role === RAID_ROLE_STEALTH).length;
      expect(stealth, `${squads} 隊`).toBe(squads - 1);
      expect(raidStealthWaveSize(w), `${squads} 隊`).toBe(size);
      expect(Math.ceil(stealth / raidStealthWaveSize(w))).toBeLessThanOrEqual(st.wavesMax);
    }
  });

  it('波状攻撃の間: 4 隊までは wave_interval_s（25 秒）・8 隊は wave_window_s ÷ 7', () => {
    const w4 = raidWorld(4, 0, 'waves', 1);
    raidRun(w4, 1, () => undefined);
    expect(raidWavesIntervalS(w4)).toBe(fk.waveIntervalS);
    const w8 = raidWorld(8, 0, 'waves', 1);
    raidRun(w8, 1, () => undefined);
    expect(raidWavesIntervalS(w8)).toBeCloseTo(fk.waveWindowS / 7, 9);
    expect(raidWavesIntervalS(w8)).toBeLessThan(fk.waveIntervalS);
  });
});

describe('夜明けの締め切り（core/raid-deadline）', () => {
  it('間に合わなくなる境: 残りの秒 ≤ 寄る秒 × approach_factor ＋ 魚雷の秒 ＋ margin_s', () => {
    const w = raidWorld(1, 0, 'envelop', 1);
    const sq = w.squads[0]!;
    const lead = sq.boats[sq.leader]!;
    placeSquad(w, sq, 90, 3400);
    const su = w.setup;
    const fr = fk.fireRangeM;
    const need = ((3400 - fr) / (su.boat.speedMaxMps * su.timeScale)) * dl.approachFactor + fr / (su.torpedo.speedMps * su.timeScale) + dl.marginS;
    w.nowS = su.stage.durationS - need - 0.5;
    expect(raidDawnLate(w, lead, fr)).toBe(false);
    w.nowS = su.stage.durationS - need + 0.5;
    expect(raidDawnLate(w, lead, fr)).toBe(true);
    // 420 秒の夜なら、3,400 m で待つ隊が突撃するのは残り 1 分ほど（夜の大半は方針どおり待てる）
    expect(need).toBeGreaterThan(40);
    expect(need).toBeLessThan(90);
  });

  it('締め切りを過ぎた待つ隊: 奇襲は破れた扱い・側面は合図・陽動は強襲に変わる。強襲・人の操縦・撃つ段の隊は替えない。初めての秒を残す', () => {
    const w = raidWorld(6, 0, 'envelop', 1);
    const [stealth, flank, decoy, assault, manual, attacking] = w.squads as RaidSquad[];
    stealth!.role = RAID_ROLE_STEALTH;
    stealth!.phase = RAID_PH_RUN_IN;
    flank!.role = RAID_ROLE_FLANK;
    flank!.phase = RAID_PH_APPROACH;
    decoy!.role = RAID_ROLE_DECOY;
    decoy!.phase = RAID_PH_ORBIT;
    assault!.role = RAID_ROLE_ASSAULT;
    assault!.phase = RAID_PH_APPROACH;
    manual!.role = RAID_ROLE_FLANK;
    manual!.phase = RAID_PH_APPROACH;
    manual!.manual = true;
    attacking!.role = RAID_ROLE_STEALTH;
    attacking!.phase = RAID_PH_ATTACK;
    w.squads.forEach((q, i) => placeSquad(w, q, 60 * i, 3400));
    w.nowS = 0;
    stepRaidDeadline(w);
    expect(Number.isNaN(w.dawnRushS)).toBe(true);
    expect(stealth!.blown || flank!.released || decoy!.decoyDone).toBe(false);
    w.nowS = w.setup.stage.durationS - 5;
    stepRaidDeadline(w);
    expect(stealth!.blown).toBe(true);
    expect(flank!.released).toBe(true);
    expect(decoy!.role).toBe(RAID_ROLE_ASSAULT);
    expect(decoy!.decoyDone).toBe(true);
    expect(decoy!.phase).toBe(RAID_PH_APPROACH);
    expect(assault!.role).toBe(RAID_ROLE_ASSAULT);
    expect(manual!.released).toBe(false);
    expect(attacking!.blown).toBe(false);
    expect(w.dawnRushS).toBe(w.setup.stage.durationS - 5);
    // 2 回目は秒を替えない
    w.nowS += 1;
    flank!.released = false;
    stepRaidDeadline(w);
    expect(w.dawnRushS).toBe(w.setup.stage.durationS - 5);
  });

  it('夜明けの近い 4 面（111 秒。v0.13.1 IP7-2b で 109 → 111）: 4 隊の包囲連携・波状攻撃・陽動＋奇襲で、魚雷を持ったまま撃たずに夜明けを迎える隊が無い（v0.10.3 は 1 夜に 1〜3 隊）', () => {
    const s4 = raidSetup(4);
    for (const doctrine of ['envelop', 'waves', 'decoy_stealth']) {
      for (const seed of [1, 2, 3, 4, 5]) {
        const w = raidWorld(4, 2, doctrine, seed, s4);
        raidRun(w, s4.stage.durationS + 1, () => undefined);
        // 夜明けまで浮いて海域にいた隊は撃っている（撃つ前に沈んだ・海域を出た隊は除く）
        for (const q of w.squads) if (raidSquadActive(q) > 0) expect(q.fired, `${doctrine} seed ${seed} 第 ${q.index + 1} 隊`).toBeGreaterThan(0);
      }
    }
  }, 120_000);

  it('突撃の出来事の文', () => {
    expect(raidEventJa(RAID_EV_DAWN_RUSH, 0, 0)).toBe('夜明けが近い: 待っていた隊が突撃');
  });
});
