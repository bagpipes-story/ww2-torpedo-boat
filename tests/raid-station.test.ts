// 殴り込みモード（v0.10.1 IP1）の「円を回って正横で待つ」（core/raid-station）・奇襲の側・側面の正横の割り振り（core/raid-doctrine）を固定する。ユーザーの実機（2026-12-04）
// 「奇襲の隊が途中で謎のUターンしてまた敵に向かっていき魚雷を撃つ」: 着いた点で行き過ぎて戻る・円の内から外へ戻ってまた寄る・陽動を照らす探照灯で側が替わる・真反対の点で回る向きが揺れる、が無い。
import { describe, expect, it } from 'vitest';
import { RAID_DOCTRINE_ENVELOP, RAID_ROLE_DECOY, RAID_ROLE_FLANK, RAID_ROLE_STEALTH } from '../src/core/raid-data';
import { raidSetDoctrine } from '../src/core/raid-doctrine';
import { raidCircleSign, raidStationStep, raidStealthSide } from '../src/core/raid-station';
import { RAID_FLAGSHIP, RAID_PH_APPROACH, RAID_PH_RUN_IN, type RaidSquad, type RaidWorld } from '../src/core/raid-types';
import { bearingDeg } from '../src/core/ship-ai';
import { degToRad, wrapDeg180 } from '../src/core/units';
import { RAID_SETUP, raidRun, raidWorld } from './raid-kit';

const st = RAID_SETUP.rules.doctrines.stealth;
const SEEDS = [1, 2, 3, 4, 5, 6];

/** 隊長艇（と僚艇）を旗艦から見た方位 brg・距離 d の所へ置く */
function placeSquad(w: RaidWorld, sq: RaidSquad, brg: number, d: number): void {
  const f = w.ships[RAID_FLAGSHIP]!.state;
  const a = degToRad(brg);
  for (const b of sq.boats) {
    b.state.x = f.x + Math.sin(a) * d;
    b.state.y = f.y - Math.cos(a) * d;
  }
}

/** 隊長艇の指令の速度（m/s）を ux・uy の向きへ投げた成分 */
function commanded(w: RaidWorld, out: { headingDeg: number; speed01: number }, ux: number, uy: number): number {
  const v = out.speed01 * w.setup.boat.speedMaxMps;
  const h = degToRad(out.headingDeg);
  return v * (Math.sin(h) * ux - Math.cos(h) * uy);
}

/**
 * 夜の間の隊長艇の針路を 0.5 秒おきに見て、寄る前（APPROACH・RUN_IN）の奇襲と側面の役の隊が 6 秒の内に 150° 以上向きを返した回数（照らされた・破れた・役が替わった窓は除く＝
 * 照らされて寄る・陽動が強襲に変わるのは理由が見える）
 */
function reversals(w: RaidWorld, maxS: number): number {
  const hist: number[][] = w.squads.map(() => []);
  const ok: boolean[][] = w.squads.map(() => []);
  // v0.10.1 IP2: 側面の役の「そろって寄れ」の合図（released）の瞬間の向き直しは数えない（艦隊が向きを変えた後に艦隊と並んで走っていた隊が、合図で旗艦へ向き直る＝離れてから戻る謎の動きではない。
  // 味方の駆逐艦が早く沈むようになって 1 面の包囲連携の seed 3 で初めて出た）。合図の後の 13 標本（6.5 秒）を窓から外し、その後はまた確かめる
  const releasedAt = w.squads.map(() => -Infinity);
  const wasReleased = w.squads.map(() => false);
  let n = 0;
  let k = 0;
  raidRun(w, maxS, () => {
    if (k++ % 30 !== 0) return;
    w.squads.forEach((sq, i) => {
      const lead = sq.leader >= 0 ? sq.boats[sq.leader]! : null;
      hist[i]!.push(lead ? lead.state.headingDeg : NaN);
      if (sq.released && !wasReleased[i]) releasedAt[i] = hist[i]!.length;
      wasReleased[i] = sq.released;
      const afterRelease = hist[i]!.length - releasedAt[i]! < 13;
      ok[i]!.push(!!lead && !sq.lit && !sq.blown && !afterRelease && (sq.role === RAID_ROLE_STEALTH || sq.role === RAID_ROLE_FLANK) && (sq.phase === RAID_PH_APPROACH || sq.phase === RAID_PH_RUN_IN));
      const h = hist[i]!;
      const o = ok[i]!;
      if (h.length < 13 || !o.slice(-13).every(Boolean)) return;
      let turn = 0;
      for (let j = h.length - 12; j < h.length; j++) turn += wrapDeg180(h[j]! - h[j - 1]!);
      if (Math.abs(turn) >= 150 && Math.abs(wrapDeg180(h[h.length - 1]! - h[h.length - 13]!)) >= 150) {
        n++;
        o.fill(false);
      }
    });
  });
  return n;
}

describe('円を回る向き（circle_keep_deg の揺れ止め）', () => {
  it('未定なら近い回り。決まっていれば今の向きのまま、反対回りが 2 × keep より短い時だけ替える', () => {
    expect(raidCircleSign(0, 30, 30)).toBe(1);
    expect(raidCircleSign(0, -30, 30)).toBe(-1);
    // 真反対の近く: 今の向き（+1）で 190° 回るのは保つ・220° なら替える
    expect(raidCircleSign(1, -170, 30)).toBe(1);
    expect(raidCircleSign(1, -140, 30)).toBe(-1);
    expect(raidCircleSign(-1, 175, 30)).toBe(-1);
    expect(raidCircleSign(-1, 120, 30)).toBe(1);
  });
});

describe('正横の点で待つ（速度合わせ）', () => {
  const holder = (seed: number): { w: RaidWorld; sq: RaidSquad } => {
    const w = raidWorld(2, 0, 'decoy_stealth', seed);
    raidRun(w, 1);
    const sq = w.squads[1]!;
    expect(sq.role).toBe(RAID_ROLE_STEALTH);
    return { w, sq };
  };

  it('点で艦隊と並んで走る: 円の上の点にいれば、指令は旗艦の速度とほぼ同じ（行き過ぎて戻らない）', () => {
    const { w, sq } = holder(1);
    const f = w.ships[RAID_FLAGSHIP]!.state;
    placeSquad(w, sq, sq.sideDeg, st.standoffM);
    const out = { headingDeg: NaN, speed01: 0 };
    raidStationStep(w, sq, sq.boats[0]!, out, sq.sideDeg, st.standoffM);
    expect(sq.ready).toBe(true);
    expect(Math.abs(wrapDeg180(out.headingDeg - f.headingDeg))).toBeLessThan(5);
    expect(out.speed01 * w.setup.boat.speedMaxMps).toBeCloseTo(f.speedMps, 1);
  });

  it('円の内で正しい方位にいる隊は外へ戻らない（今の距離のまま並んで走る）', () => {
    const { w, sq } = holder(2);
    const f = w.ships[RAID_FLAGSHIP]!.state;
    placeSquad(w, sq, sq.sideDeg, st.standoffM - 800);
    const out = { headingDeg: NaN, speed01: 0 };
    raidStationStep(w, sq, sq.boats[0]!, out, sq.sideDeg, st.standoffM);
    const a = degToRad(sq.sideDeg);
    const outward = commanded(w, out, Math.sin(a), -Math.cos(a));
    const fOut = f.speedMps * (Math.sin(degToRad(f.headingDeg)) * Math.sin(a) + Math.cos(degToRad(f.headingDeg)) * Math.cos(a));
    expect(outward).toBeLessThanOrEqual(fOut + 0.05);
  });

  it('点より艦首の側へ hold_ahead_m を超えて出た着いた隊は止まり、旗艦へ艇首を向けて待つ（後ろへ走って向きを返さない）', () => {
    const { w, sq } = holder(3);
    const f = w.ships[RAID_FLAGSHIP]!;
    const bow = f.aiState.patrolHeadingDeg;
    // 正横から艦首の側へ 20°（arrive_ahead_deg の内・点から約 1,200 m 前）
    const brg = sq.sideDeg + (wrapDeg180(bow - sq.sideDeg) > 0 ? 20 : -20);
    placeSquad(w, sq, brg, st.standoffM);
    const out = { headingDeg: NaN, speed01: 0 };
    raidStationStep(w, sq, sq.boats[0]!, out, sq.sideDeg, st.standoffM);
    expect(sq.ready).toBe(true);
    expect(out.speed01).toBe(0);
    const lb = sq.boats[0]!.state;
    expect(out.headingDeg).toBeCloseTo(bearingDeg(lb.x, lb.y, f.state.x, f.state.y), 6);
    // 点のすぐ前（hold_ahead_m の内）なら艦隊の向きへ走る（後ろへは走らない）
    placeSquad(w, sq, sq.sideDeg + (wrapDeg180(bow - sq.sideDeg) > 0 ? 2 : -2), st.standoffM);
    raidStationStep(w, sq, sq.boats[0]!, out, sq.sideDeg, st.standoffM);
    expect(out.speed01).toBeGreaterThan(0);
    const p = degToRad(bow);
    expect(commanded(w, out, Math.sin(p), -Math.cos(p))).toBeGreaterThan(0);
  });

  it('待ち始めた隊は、旗艦の今の艦首から hold_keep_deg の内にいる間は点を過ぎても待ち続け、外へ出れば並んで走る。hold_regrip_s の内なら待ち伏せへ戻る（v0.10.3 IP3）', () => {
    const { w, sq } = holder(3);
    const f = w.ships[RAID_FLAGSHIP]!;
    const bow = f.aiState.patrolHeadingDeg;
    const toBow = wrapDeg180(bow - sq.sideDeg) > 0 ? 1 : -1;
    const out = { headingDeg: NaN, speed01: 0 };
    // 点より前で待ち始める（上の検査と同じ）
    placeSquad(w, sq, sq.sideDeg + toBow * 20, st.standoffM);
    raidStationStep(w, sq, sq.boats[0]!, out, sq.sideDeg, st.standoffM);
    expect(out.speed01).toBe(0);
    expect(sq.holdAtS).toBe(w.nowS);
    // 点まで来た（hold_ahead_m の内）が、旗艦が隊の方へ曲がって今の艦首から 30° の内: 待ち続ける（走り出すと艇首を 150° 返す）
    placeSquad(w, sq, sq.sideDeg, st.standoffM);
    const lb = sq.boats[0]!.state;
    const brg = bearingDeg(f.state.x, f.state.y, lb.x, lb.y);
    f.state.headingDeg = brg - toBow * 30;
    raidStationStep(w, sq, sq.boats[0]!, out, sq.sideDeg, st.standoffM);
    expect(sq.ready).toBe(true);
    expect(out.speed01).toBe(0);
    expect(out.headingDeg).toBeCloseTo(bearingDeg(lb.x, lb.y, f.state.x, f.state.y), 6);
    // 艦首から hold_keep_deg より外（80°）: 並んで走る（向き直しは 180° − 80° ほど）
    f.state.headingDeg = brg - toBow * 80;
    raidStationStep(w, sq, sq.boats[0]!, out, sq.sideDeg, st.standoffM);
    expect(out.speed01).toBeGreaterThan(0);
    // hold_regrip_s の内に旗艦がまた艦首から 30° の内へ曲がれば待ち伏せへ戻る・過ぎれば戻らない
    w.nowS += st.holdRegripS * 0.5;
    f.state.headingDeg = brg - toBow * 30;
    raidStationStep(w, sq, sq.boats[0]!, out, sq.sideDeg, st.standoffM);
    expect(out.speed01).toBe(0);
    w.nowS += st.holdRegripS * 1.5;
    raidStationStep(w, sq, sq.boats[0]!, out, sq.sideDeg, st.standoffM);
    expect(out.speed01).toBeGreaterThan(0);
  });
});

describe('奇襲の側（raidStealthSide）', () => {
  it('quiet_m の内では替えない。外では、陽動と味方の駆逐艦を照らす探照灯は数えず、ほかの艇を照らす探照灯が今の側へ side_flip_hold_s 続いた時だけ反対の正横へ', () => {
    const w = raidWorld(3, 1, 'decoy_stealth', 4);
    raidRun(w, 1);
    const decoy = w.squads[0]!;
    const sq = w.squads[1]!;
    expect(decoy.role).toBe(RAID_ROLE_DECOY);
    const flag = w.ships[RAID_FLAGSHIP]!;
    const side = sq.sideDeg;
    const dt = RAID_SETUP.stepS;
    const steps = Math.ceil((st.sideFlipHoldS + 1) / dt);
    // 旗艦の探照灯を今の側へ向け、目標を陽動の艇に
    const aim = (u: number): void => {
      flag.target = u;
      flag.gunnery.light.on = true;
      flag.gunnery.light.bearingDeg = side;
    };
    aim(decoy.boats[0]!.unit);
    for (let i = 0; i < steps; i++) expect(raidStealthSide(w, sq, side, st.quietM + 500, dt)).toBe(side);
    aim(w.boats.length); // 味方の駆逐艦
    for (let i = 0; i < steps; i++) expect(raidStealthSide(w, sq, side, st.quietM + 500, dt)).toBe(side);
    // 奇襲の隊（ほかの隊）を照らす探照灯: quiet_m の内なら替えない
    aim(w.squads[2]!.boats[0]!.unit);
    for (let i = 0; i < steps; i++) expect(raidStealthSide(w, sq, side, st.quietM - 10, dt)).toBe(side);
    // 外なら side_flip_hold_s 続いたところで反対へ（その前は替えない）
    let flippedAt = -1;
    for (let i = 0; i < steps && flippedAt < 0; i++) {
      const s = raidStealthSide(w, sq, side, st.quietM + 500, dt);
      if (Math.abs(wrapDeg180(s - side)) > 90) flippedAt = (i + 1) * dt;
    }
    expect(flippedAt).toBeGreaterThanOrEqual(st.sideFlipHoldS - dt);
    expect(flippedAt).toBeLessThanOrEqual(st.sideFlipHoldS + dt);
  });

  it('夜の間、quiet_m の内にいる奇襲の隊は側を替えない（6 夜・全戦力・陽動＋奇襲）', () => {
    for (const seed of SEEDS) {
      const w = raidWorld(4, 2, 'decoy_stealth', seed);
      const last: number[] = w.squads.map(() => NaN);
      let flips = 0;
      raidRun(w, RAID_SETUP.rules.sea.durationS, () => {
        const f = w.ships[RAID_FLAGSHIP]!.state;
        w.squads.forEach((sq, i) => {
          if (sq.role !== RAID_ROLE_STEALTH || sq.leader < 0 || sq.phase !== RAID_PH_APPROACH) {
            last[i] = NaN;
            return;
          }
          const lb = sq.boats[sq.leader]!.state;
          const inside = Math.hypot(lb.x - f.x, lb.y - f.y) <= st.quietM;
          if (inside && Number.isFinite(last[i]!) && Math.abs(wrapDeg180(sq.sideDeg - last[i]!)) > 90) flips++;
          last[i] = inside ? sq.sideDeg : NaN;
        });
      });
      expect(flips, `seed ${seed}`).toBe(0);
    }
  }, 60_000);
});

describe('側面の役の正横の割り振り（包囲連携・波状攻撃）', () => {
  it('両方の正横へ同じ数（差は 1 まで）、どちらへ行くかは今いる方位に近い方', () => {
    const w = raidWorld(4, 0, 'envelop', 1);
    const f = w.ships[RAID_FLAGSHIP]!;
    const beam = f.aiState.patrolHeadingDeg + 90;
    // 隊 0・3 は右舷の正横の近く、隊 1・2 は左舷の正横の近く
    placeSquad(w, w.squads[0]!, beam + 20, 4000);
    placeSquad(w, w.squads[1]!, beam + 180 - 10, 4000);
    placeSquad(w, w.squads[2]!, beam + 180 + 25, 4000);
    placeSquad(w, w.squads[3]!, beam - 30, 4000);
    raidRun(w, RAID_SETUP.stepS);
    expect(w.squads.map((s) => s.role)).toEqual([RAID_ROLE_FLANK, RAID_ROLE_FLANK, RAID_ROLE_FLANK, RAID_ROLE_FLANK]);
    expect(w.squads.map((s) => s.flankSign)).toEqual([1, -1, -1, 1]);
    for (const sq of w.squads) expect(Math.abs(wrapDeg180(sq.sideDeg - (sq.flankSign > 0 ? beam : beam + 180)))).toBeLessThan(1e-9);
    // 3 隊がみな同じ側でも、少ない側（反対）へ一番近い隊を回す
    const w3 = raidWorld(3, 0, 'envelop', 1);
    placeSquad(w3, w3.squads[0]!, beam + 10, 4000);
    placeSquad(w3, w3.squads[1]!, beam + 60, 4000);
    placeSquad(w3, w3.squads[2]!, beam - 5, 4000);
    raidRun(w3, RAID_SETUP.stepS);
    expect(w3.squads.map((s) => s.flankSign)).toEqual([1, -1, 1]);
  });

  it('自動が包囲連携へ替えても、奇襲が破れて寄っている隊はそのまま（円へ戻さない）', () => {
    const w = raidWorld(3, 0, 'decoy_stealth', 2);
    raidRun(w, 5);
    const sq = w.squads[1]!;
    expect(sq.role).toBe(RAID_ROLE_STEALTH);
    sq.blown = true;
    raidSetDoctrine(w, RAID_DOCTRINE_ENVELOP);
    raidRun(w, RAID_SETUP.stepS);
    expect(sq.role).toBe(RAID_ROLE_STEALTH);
    expect(w.squads[2]!.role).toBe(RAID_ROLE_FLANK);
  });
});

describe('寄る前の隊は謎の U ターンをしない（ユーザーの実機 2026-12-04）', () => {
  it.each([['decoy_stealth'], ['envelop'], ['waves']])('1 面・全戦力・%s・6 夜: 6 秒の内に 150° 以上向きを返さない（照らされた・破れた時は除く）', (doctrine) => {
    let n = 0;
    for (const seed of SEEDS) n += reversals(raidWorld(4, 2, doctrine, seed), RAID_SETUP.rules.sea.durationS);
    expect(n).toBe(0);
  }, 60_000);
});
