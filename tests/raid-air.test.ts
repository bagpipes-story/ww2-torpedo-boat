// 殴り込みの夜の水上機（v0.10.4 S2。ユーザーの決め U-A12: 空母と艦載機は出さず、艦隊の水上機が夜に照明弾と爆弾で隊を襲う。core/raid-air）。
// 1〜9 面が前と 1 ビットも同じことは tests/raid-air-baseline。ここは 10 面の水上機の規則（発進の順と上限・航跡の隊だけ・照明弾の見つけ方・回避・積む艦が沈めば飛べない・V-G9）。
import { describe, expect, it } from 'vitest';
import { validateRaid } from '../src/config/raid-data';
import { raidAirborne, raidAirDodge } from '../src/core/raid-air';
import { raidSortieShips } from '../src/core/raid-air-data';
import { raidSinkShip } from '../src/core/raid-enemy';
import { RAID_HANDMADE_STAGES } from '../src/core/raid-data';
import { runRaidNight } from '../src/core/raid-sim';
import { raidSetManual } from '../src/core/raid-units';
import { SP_APPROACH, SP_DONE, SP_IDLE, SP_PATROL } from '../src/core/seaplane';
import { RAID_EV_AIR_BOMB_HIT, RAID_EV_AIR_FLARE, RAID_EV_AIR_GROUNDED, RAID_EV_AIR_LAUNCH, createRaidEventLog } from '../src/core/raid-events';
import { RaidFxBridge } from '../src/systems/raid-fx-bridge';
import { buildRaidSetup, raidForceOf } from '../src/systems/raid-setup';
import { RAID_TONE_BAD, RAID_TONE_GOOD, raidEventJa, raidEventTone } from '../src/ui/raid-lines';
import { RAID_RULES, raidDataWith, raidRun, raidSetup, raidWorld } from './raid-kit';

type Rec = Record<string, unknown>;
const S10 = raidSetup(10);

describe('殴り込みの夜の水上機の設定（V-G1・V-G9）', () => {
  it('1〜9 面には無く、10 面と 11 面（10 面の写し）にある。10 面は大和 2・金剛 1＋1・妙高 1＋1 を 1 機ずつ交互に発進', () => {
    for (let n = 1; n < RAID_HANDMADE_STAGES; n++) expect(raidSetup(n).air).toBeNull();
    expect(S10.air).not.toBeNull();
    expect(S10.air!.sortieShips).toEqual([0, 1, 2, 3, 4, 0]);
    expect(raidSetup(11).air!.sortieShips).toEqual([0, 1, 2, 3, 4, 0]);
    expect(raidSortieShips({ sources: [{ escort: 2, sorties: 1 }, { escort: 0, sorties: 3 }], airborneMax: 1, firstLaunchS: 0, launchGapS: 0 })).toEqual([2, 0, 0, 0]);
  });
  it('機は任務と同じ凍結の式で、照明弾で見つかる距離だけ殴り込みの値（奇襲の円より内）', () => {
    const a = S10.air!;
    expect(a.plane.flareRevealM).toBe(RAID_RULES.enemy.air.flareRevealM);
    expect(a.flareReveal2).toBe(a.plane.flareRevealM ** 2);
    expect(a.plane.flareRevealM).toBeLessThan(RAID_RULES.doctrines.stealth.standoffM - RAID_RULES.doctrines.stealth.arriveBandM);
    expect(a.dodgeReactS + a.dodgeHoldS).toBeGreaterThanOrEqual(a.plane.overpassS + a.plane.bombFallFeelS);
  });
  const broken = (f: (raid: Rec) => void): (() => void) => () => validateRaid(raidDataWith(f));
  const stage = (raid: Rec, i: number): Rec => (raid['stages'] as Rec[])[i]!;
  it('V-G9: 1 面に置く・駆逐艦に積む・照明弾の距離が円の外・回避が着弾を覆わない は Boot で止まる', () => {
    expect(broken((r) => (stage(r, 0)['floatplanes'] = { sources: [{ escort: 0, sorties: 1 }], airborne_max: 1, first_launch_s: 0, launch_gap_s: 0 }))).toThrow(/V-G9/);
    expect(broken((r) => ((stage(r, 9)['floatplanes'] as Rec)['sources'] = [{ escort: 6, sorties: 2 }]))).toThrow(/V-G9.*ijn_destroyer/);
    expect(broken((r) => (((r['enemy'] as Rec)['air'] as Rec)['flare_reveal_m'] = 3200))).toThrow(/V-G9.*flare_reveal_m/);
    expect(broken((r) => (((r['enemy'] as Rec)['air'] as Rec)['dodge_hold_s'] = 2))).toThrow(/V-G9.*dodge/);
  });
  it('V-G1: 積む艦の番号の重なり・面の艦の外・発進の和が 8 を超える・同時に飛ぶ数が発進より多い は止まる', () => {
    const fp = (r: Rec): Rec => stage(r, 9)['floatplanes'] as Rec;
    expect(broken((r) => (fp(r)['sources'] = [{ escort: 0, sorties: 1 }, { escort: 0, sorties: 1 }]))).toThrow(/V-G1.*重なる/);
    expect(broken((r) => (fp(r)['sources'] = [{ escort: 10, sorties: 1 }]))).toThrow(/V-G1/);
    expect(broken((r) => (fp(r)['sources'] = [{ escort: 0, sorties: 5 }, { escort: 1, sorties: 4 }]))).toThrow(/V-G1.*8/);
    expect(broken((r) => (fp(r)['airborne_max'] = 7))).toThrow(/V-G1/);
  });
});

describe('殴り込みの夜の水上機の世界（10 面）', () => {
  it('水上機のいない面は w.air が null・10 面は作られる', () => {
    expect(raidWorld(4, 2, 'auto', 1, raidSetup(9)).air).toBeNull();
    expect(raidWorld(4, 2, 'auto', 1, S10).air).not.toBeNull();
  });
  it('同時に飛ぶのは airborne_max 機まで・発進は launch_gap_s おき・同じ seed なら同じ夜', () => {
    const w = raidWorld(8, 3, 'auto', 3, S10);
    let most = 0;
    const launchS: number[] = [];
    raidRun(w, 420, (x) => {
      most = Math.max(most, raidAirborne(x.air!));
      for (const o of x.air!.sorties) if (o.launched && !launchS.includes(o.launchS)) launchS.push(o.launchS);
    });
    expect(most).toBeLessThanOrEqual(S10.air!.airborneMax);
    expect(w.air!.launched).toBeGreaterThanOrEqual(2);
    launchS.sort((a, b) => a - b);
    for (let i = 1; i < launchS.length; i++) expect(launchS[i]! - launchS[i - 1]!).toBeGreaterThanOrEqual(S10.air!.launchGapS - 1e-9);
    const a = runRaidNight(S10, raidForceOf(8, 3), 3);
    const b = runRaidNight(S10, raidForceOf(8, 3), 3);
    expect(a.air).toEqual(b.air);
    expect(a.endS).toBe(b.endS);
  });
  it('航跡の無い隊（止まった隊）には機が寄らない（史実の夜の PT が航跡を消してやり過ごした形）', () => {
    const w = raidWorld(4, 0, 'auto', 5, S10);
    for (let i = 0; i < w.squads.length; i++) {
      raidSetManual(w, i, true);
      w.squads[i]!.manualInput.speed01 = 0;
    }
    let approached = false;
    raidRun(w, 150, (x) => {
      for (const o of x.air!.sorties) if (o.launched && o.state.phase >= SP_APPROACH && o.state.phase !== SP_PATROL && o.state.phase !== SP_DONE) approached = true;
    });
    expect(w.air!.launched).toBeGreaterThanOrEqual(2);
    expect(approached).toBe(false);
    expect(w.air!.flares).toBe(0);
  });
  it('照明弾の光の中の艇は flare_reveal_m の内の艦がみな見つける（煙幕の内でも）', () => {
    let checked = 0;
    for (const seed of [1, 2, 3, 4]) {
      const w = raidWorld(8, 3, 'auto', seed, S10);
      const r2 = (S10.air!.plane.flareRevealM - 100) ** 2;
      raidRun(w, 420, (x) => {
        const air = x.air!;
        for (const b of x.boats) {
          if (air.lit[b.unit] !== 1 || !b.afloat || b.gone) continue;
          for (const s of x.ships) {
            if (s.sinking) continue;
            const dx = b.state.x - s.state.x;
            const dy = b.state.y - s.state.y;
            if (dx * dx + dy * dy > r2) continue;
            checked++;
            expect(s.seenLeftS[b.unit]!).toBeGreaterThan(0);
          }
        }
      });
    }
    expect(checked).toBeGreaterThan(0);
  });
  it('積む艦が沈めば、まだ発進していない機は飛ばず、哨戒中の機は終わる', () => {
    const w = raidWorld(4, 2, 'auto', 7, S10);
    const kongo = w.ships[1]!;
    raidRun(w, 1);
    raidSinkShip(w, kongo, false);
    raidRun(w, 200);
    const mine = w.air!.sorties.filter((o) => o.ship === 1);
    expect(mine.length).toBe(1);
    expect(mine[0]!.launched).toBe(false);
    expect(mine[0]!.grounded).toBe(true);
    expect(w.air!.grounded).toBeGreaterThanOrEqual(1);
    for (const o of w.air!.sorties) if (o.ship === 1) expect([SP_IDLE, SP_DONE]).toContain(o.state.phase);
  });
  it('回避: 反応の後の振っている間だけ針路と速さの下限を書く（反応の前・振り終えた後は触らない）', () => {
    const w = raidWorld(2, 0, 'auto', 1, S10);
    const air = w.air!;
    const out = { headingDeg: 10, speed01: 0.2 };
    air.dodgeLeftS[0] = 3;
    air.dodgeDelayS[0] = 0.5;
    air.dodgeHeadingDeg[0] = NaN;
    raidAirDodge(air, 0, out);
    expect(out).toEqual({ headingDeg: 10, speed01: 0.2 });
    air.dodgeDelayS[0] = 0;
    air.dodgeHeadingDeg[0] = 250;
    raidAirDodge(air, 0, out);
    expect(out).toEqual({ headingDeg: 250, speed01: S10.air!.dodgeSpeed01 });
    air.dodgeLeftS[0] = 0;
    const out2 = { headingDeg: 10, speed01: 0.9 };
    raidAirDodge(air, 0, out2);
    expect(out2).toEqual({ headingDeg: 10, speed01: 0.9 });
  });
  it('爆弾は艇にだけ当たり、当たった爆弾は投下の数を超えない（全戦力・自動の 6 夜）', () => {
    let dropped = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const t = runRaidNight(S10, raidForceOf(8, 3), seed);
      const a = t.air!;
      expect(a.bombsHitting).toBeLessThanOrEqual(a.bombsDropped);
      expect(a.boatsSunk).toBeLessThanOrEqual(t.boatsSunk);
      expect(a.dodges).toBeLessThanOrEqual(a.runs);
      dropped += a.bombsDropped;
    }
    expect(dropped).toBeGreaterThan(0);
  });
  it('floatplanes を null にした 10 面は w.air が null', () => {
    const d = raidDataWith((r) => ((r['stages'] as Rec[])[9]!['floatplanes'] = null));
    expect(buildRaidSetup(d, 10).air).toBeNull();
  });
});

describe('殴り込みの夜の水上機の出来事の行（上中央 3 行目）', () => {
  it('文と調子: 照明弾と爆弾の命中は悪い知らせ・積む艦が沈んで飛べない機はよい知らせ', () => {
    expect(raidEventJa(RAID_EV_AIR_LAUNCH, 0, 0)).toBe('敵の水上機が発進（航跡を狙う）');
    expect(raidEventJa(RAID_EV_AIR_FLARE, 6, 0)).toBe('照明弾！ 第 7 隊が照らされた');
    expect(raidEventJa(RAID_EV_AIR_FLARE, -1, 0)).toBe('照明弾！');
    expect(raidEventJa(RAID_EV_AIR_BOMB_HIT, 2, 1)).toBe('水上機の爆弾が第 3 隊に命中');
    expect(raidEventJa(RAID_EV_AIR_GROUNDED, 2, 0)).toBe('水上機を積む艦が沈んだ（2 機が飛べない）');
    expect(raidEventTone(RAID_EV_AIR_FLARE)).toBe(RAID_TONE_BAD);
    expect(raidEventTone(RAID_EV_AIR_BOMB_HIT)).toBe(RAID_TONE_BAD);
    expect(raidEventTone(RAID_EV_AIR_GROUNDED)).toBe(RAID_TONE_GOOD);
  });
  it('戦闘の口が書く: 最初の発進は 1 回だけ・照明弾は照らされた隊・積む艦が沈めば飛べない機の数', () => {
    const log = createRaidEventLog(256);
    const fx = new RaidFxBridge(log, 8);
    const w = raidWorld(8, 3, 'auto', 3, S10);
    fx.w = w;
    w.air!.fx = fx;
    raidRun(w, 1);
    raidSinkShip(w, w.ships[1]!, false);
    raidRun(w, 200);
    const kinds: number[] = [];
    const as: number[] = [];
    for (let k = 0; k < Math.min(log.seq, log.kind.length); k++) {
      kinds.push(log.kind[k]!);
      as.push(log.a[k]!);
    }
    expect(kinds.filter((k) => k === RAID_EV_AIR_LAUNCH).length).toBe(1);
    expect(kinds.filter((k) => k === RAID_EV_AIR_FLARE).length).toBe(w.air!.flares);
    for (let k = 0; k < kinds.length; k++) if (kinds[k] === RAID_EV_AIR_FLARE) expect(as[k]!).toBeGreaterThanOrEqual(0);
    expect(kinds.filter((k) => k === RAID_EV_AIR_BOMB_HIT).length).toBe(w.air!.bombsHitting);
    expect(as[kinds.indexOf(RAID_EV_AIR_GROUNDED)]).toBe(1);
  });
});
