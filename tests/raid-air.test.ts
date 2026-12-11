// 殴り込みの夜の水上機（v0.10.4 S2。ユーザーの決め U-A12: 空母と艦載機は出さず、艦隊の水上機が夜に照明弾と爆弾で隊を襲う。core/raid-air）。
// 1〜9 面が前と 1 ビットも同じことは tests/raid-air-baseline。ここは 10 面の水上機の規則（発進の順と上限・航跡の隊だけ・照明弾の見つけ方・回避・積む艦が沈めば飛べない・V-G9）。
import { describe, expect, it } from 'vitest';
import { validateRaid } from '../src/config/raid-data';
import { raidAirborne } from '../src/core/raid-air';
import { raidAaAim, raidAirDodge } from '../src/core/raid-air-aa';
import { raidSortieShips } from '../src/core/raid-air-data';
import { raidSinkShip } from '../src/core/raid-enemy';
import { RAID_HANDMADE_STAGES } from '../src/core/raid-data';
import { runRaidNight } from '../src/core/raid-sim';
import { raidSetManual } from '../src/core/raid-units';
import { SP_APPROACH, SP_DONE, SP_IDLE, SP_PATROL } from '../src/core/seaplane';
import { RAID_EV_AIR_BOMB_HIT, RAID_EV_AIR_DOWN, RAID_EV_AIR_FLARE, RAID_EV_AIR_FLARE_ME, RAID_EV_AIR_GROUNDED, RAID_EV_AIR_LAUNCH, RAID_EV_AIR_RUN_ME, createRaidEventLog } from '../src/core/raid-events';
import { AA_FIRING } from '../src/core/aa-fire';
import { raidManualGun, raidManualGunRelease } from '../src/core/raid-manual';
import { RaidFxBridge } from '../src/systems/raid-fx-bridge';
import { buildRaidSetup, raidForceOf } from '../src/systems/raid-setup';
import { RAID_TONE_BAD, RAID_TONE_GOOD, raidEndAirLineJa, raidEndPanelLines, raidEventJa, raidEventTone } from '../src/ui/raid-lines';
import { RAID_RULES, raidDataWith, raidRun, raidSetup, raidWorld } from './raid-kit';
import { gameData } from '../src/config/game-data';
import { getAntiAircraftParams } from '../src/config/loadout-data';

type Rec = Record<string, unknown>;
const S10 = raidSetup(10);

describe('殴り込みの夜の水上機の設定（V-G1・V-G9）', () => {
  it('1〜9 面には無く、10 面と 11 面（10 面から伸びる＝S2b）にある。10 面は水上機母艦 日進 4・妙高 1＋1 を 1 機ずつ交互に発進（v0.10.4 S2c。S2a は大和 2・金剛 1＋1・妙高 1＋1）', () => {
    for (let n = 1; n < RAID_HANDMADE_STAGES; n++) expect(raidSetup(n).air).toBeNull();
    expect(S10.air).not.toBeNull();
    expect(S10.air!.sortieShips).toEqual([10, 3, 4, 10, 10, 10]);
    expect(raidSetup(11).air!.sortieShips).toEqual([10, 3, 4, 10, 10, 10, 10]);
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
  it('V-G1: 積む艦の番号の重なり・面の艦の外・発進の和が 16 を超える（v0.10.4 S2b で 8 → 16）・同時に飛ぶ数が発進より多い は止まる', () => {
    const fp = (r: Rec): Rec => stage(r, 9)['floatplanes'] as Rec;
    expect(broken((r) => (fp(r)['sources'] = [{ escort: 0, sorties: 1 }, { escort: 0, sorties: 1 }]))).toThrow(/V-G1.*重なる/);
    expect(broken((r) => (fp(r)['sources'] = [{ escort: 10, sorties: 1 }]))).toThrow(/V-G1/);
    expect(broken((r) => (fp(r)['sources'] = [{ escort: 0, sorties: 9 }, { escort: 1, sorties: 8 }]))).toThrow(/V-G1.*16/);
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
  }, 60_000);
  it('積む艦が沈めば、まだ発進していない機は飛ばず、哨戒中の機は終わる', () => {
    const w = raidWorld(4, 2, 'auto', 7, S10);
    const myoko = w.ships[3]!;
    raidRun(w, 1);
    raidSinkShip(w, myoko, false);
    raidRun(w, 200);
    const mine = w.air!.sorties.filter((o) => o.ship === 3);
    expect(mine.length).toBe(1);
    expect(mine[0]!.launched).toBe(false);
    expect(mine[0]!.grounded).toBe(true);
    expect(w.air!.grounded).toBeGreaterThanOrEqual(1);
    for (const o of w.air!.sorties) if (o.ship === 3) expect([SP_IDLE, SP_DONE]).toContain(o.state.phase);
  });
  it('v0.10.4 S2c: 水上機母艦 日進は主な母艦＝沈めれば発進していない機はみな飛べず、残りは妙高型の 2 機だけ', () => {
    const w = raidWorld(4, 2, 'auto', 7, S10);
    expect(w.ships[10]!.kit.enemyId).toBe('ijn_seaplane_tender_nisshin');
    raidRun(w, 1);
    const flown = w.air!.sorties.filter((o) => o.ship === 10 && o.launched).length;
    raidSinkShip(w, w.ships[10]!, false);
    raidRun(w, 420);
    const tender = w.air!.sorties.filter((o) => o.ship === 10);
    expect(tender.length).toBe(4);
    expect(tender.filter((o) => o.grounded).length).toBe(4 - flown);
    // 飛べない機の数は、発進していない機と、発進して哨戒していた機（攻撃中でなければ終わる）
    expect(w.air!.grounded).toBeGreaterThanOrEqual(4 - flown);
    expect(w.air!.grounded).toBeLessThanOrEqual(4);
    expect(w.air!.launched).toBeLessThanOrEqual(flown + 2);
    for (const o of tender) expect([SP_IDLE, SP_DONE]).toContain(o.state.phase);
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
  }, 60_000); // 6 夜で単独 4 秒ほど（v0.10.4 S2c で 10 面が 11 隻に。並べて走らせると 5 秒の既定を越えることがある）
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
    raidSinkShip(w, w.ships[3]!, false);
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

describe('殴り込みの水上機の S2b（ユーザーの答え 2026-12-10: 警告 2 つ・音・機銃で撃てる・結果の板・面が進むと機が増える）', () => {
  it('11 面から機が増える: 発進は面ごとに 1 機ずつ 12 機まで・同時に飛ぶ数は 2 面ごとに 1 機ずつ 4 機まで（10 面はそのまま）', () => {
    const rows = [10, 11, 12, 13, 14, 15, 16, 20].map((n) => {
      const a = raidSetup(n).air!;
      return [n, a.sortieShips.length, a.airborneMax];
    });
    expect(rows).toEqual([[10, 6, 2], [11, 7, 2], [12, 8, 3], [13, 9, 3], [14, 10, 4], [15, 11, 4], [16, 12, 4], [20, 12, 4]]);
    // 増えた発進は積む艦へ 1 機ずつ順に（11 面は日進 5 機。v0.10.4 S2c）
    expect(raidSetup(11).air!.sortieShips.filter((s) => s === 10).length).toBe(5);
  });
  it('V-G9: 伸びの上限が 10 面より少ないと止まる', () => {
    expect(() => validateRaid(raidDataWith((r) => ((r['endless'] as Rec)['floatplane_sorties_max'] = 5)))).toThrow(/V-G9.*floatplane_sorties_max/);
    expect(() => validateRaid(raidDataWith((r) => ((r['endless'] as Rec)['floatplane_airborne_max'] = 1)))).toThrow(/V-G9/);
  });
  /** 10 面で第 1 隊に乗って全速で直進する夜（&airnow と同じく最初の接近は哨戒点を待たない）。hold は機銃を押す */
  function boardedNight(seed: number, hold: boolean, sure = false): ReturnType<typeof raidWorld> {
    const setup = sure ? { ...S10, air: { ...S10.air!, aa: { ...S10.air!.aa, hitChancePerRound: 1 } } } : S10;
    const w = raidWorld(4, 0, 'auto', seed, setup);
    for (const o of w.air!.sorties) o.check.forceTrigger = true;
    raidSetManual(w, 0, true);
    w.squads[0]!.manualInput.headingDeg = 0;
    w.squads[0]!.manualInput.speed01 = 1;
    raidRun(w, 120, (x) => {
      raidManualGunRelease(x);
      if (hold) raidManualGun(x, 0);
    });
    return w;
  }
  it('機銃を押していなければ機へ撃たない（乱数 +64 を引かない）・押せば射程の内の機へ撃つ', () => {
    const off = boardedNight(4, false);
    expect(off.air!.aaRounds).toBe(0);
    expect(off.air!.downed).toBe(0);
    const on = boardedNight(4, true);
    expect(on.air!.aaRounds).toBeGreaterThan(0);
  });
  it('撃墜: 1 発で落ちる写しでは押していれば機が落ち（段は終わり）、出来事の行に「水上機を撃墜！」', () => {
    const w = boardedNight(4, true, true);
    expect(w.air!.downed).toBeGreaterThanOrEqual(1);
    expect(w.air!.sorties.some((o) => o.launched && o.state.phase === SP_DONE)).toBe(true);
    expect(raidEventJa(RAID_EV_AIR_DOWN, 0, 0)).toBe('水上機を撃墜！');
    expect(raidEventTone(RAID_EV_AIR_DOWN)).toBe(RAID_TONE_GOOD);
  });
  it('v0.10.4 IP4（ユーザーの決め U-A15「900mでお願いします」→「やっぱり800mにしてください」）: 殴り込みの機銃が機を撃てる距離は 800 m（data の enemy.air.aa_range_m）。13 任務の対空は 650 m のまま・撃墜の確率と閃光は任務と同じ', () => {
    const mission = getAntiAircraftParams(gameData);
    expect(mission.rangeM).toBe(650);
    expect(RAID_RULES.enemy.air.aaRangeM).toBe(800);
    expect(S10.air!.aa).toEqual({ ...mission, rangeM: 800 });
    expect(() => validateRaid(raidDataWith((r) => ((((r['enemy'] as Rec)['air'] as Rec)['aa_range_m']) = 600)))).toThrow(/V-G9.*aa_range_m/);
  });
  it('v0.10.4 IP4: 押していれば 650 m より遠く 800 m の内の機へも撃つ（800 m より遠い機へは撃たない）', () => {
    let far = 0;
    let most = 0;
    for (const seed of [4, 5, 6]) {
      const w = raidWorld(4, 0, 'auto', seed, S10);
      for (const o of w.air!.sorties) o.check.forceTrigger = true;
      raidSetManual(w, 0, true);
      w.squads[0]!.manualInput.headingDeg = 0;
      w.squads[0]!.manualInput.speed01 = 1;
      raidRun(w, 120, (x) => {
        raidManualGunRelease(x);
        raidManualGun(x, 0);
        const air = x.air!;
        for (const b of x.squads[0]!.boats) {
          const st = air.aaStates[b.unit]!;
          if (st.status !== AA_FIRING || st.target < 0 || st.target >= air.targets.n) continue;
          const d = Math.hypot(air.targets.x[st.target]! - b.state.x, air.targets.y[st.target]! - b.state.y);
          most = Math.max(most, d);
          if (d > 650) far++;
        }
      });
    }
    expect(far).toBeGreaterThan(0);
    expect(most).toBeLessThanOrEqual(800 + 1e-6);
  }, 60_000);
  it('撃っている間の曳光弾の向き: raidAaAim は撃っている機の位置（撃っていなければ null）', () => {
    const w = raidWorld(2, 0, 'auto', 1, S10);
    const air = w.air!;
    const out = { x: 0, y: 0 };
    expect(raidAaAim(air, 0, out)).toBeNull();
    air.targets.n = 1;
    air.targets.x[0] = 123;
    air.targets.y[0] = 456;
    air.targets.live[0] = true;
    air.aaStates[0]!.target = 0;
    air.aaStates[0]!.status = AA_FIRING;
    expect(raidAaAim(air, 0, out)).toEqual({ x: 123, y: 456 });
  });
  it('乗っている隊への警告は「照明弾！」と「爆撃進路！ 転舵でかわせ」だけ（ほかの隊の照明弾は今までどおり第 N 隊）', () => {
    expect(raidEventJa(RAID_EV_AIR_FLARE_ME, 0, 0)).toBe('照明弾！');
    expect(raidEventJa(RAID_EV_AIR_RUN_ME, 0, 0)).toBe('爆撃進路！ 転舵でかわせ');
    expect(raidEventTone(RAID_EV_AIR_RUN_ME)).toBe(RAID_TONE_BAD);
    const log = createRaidEventLog(256);
    const fx = new RaidFxBridge(log, 4);
    const w = raidWorld(4, 0, 'auto', 4, S10);
    fx.w = w;
    fx.boarded = 0;
    w.air!.fx = fx;
    for (const o of w.air!.sorties) o.check.forceTrigger = true;
    raidSetManual(w, 0, true);
    w.squads[0]!.manualInput.headingDeg = 0;
    w.squads[0]!.manualInput.speed01 = 1;
    raidRun(w, 120);
    const kinds: number[] = [];
    const as: number[] = [];
    for (let k = 0; k < Math.min(log.seq, log.kind.length); k++) {
      kinds.push(log.kind[k]!);
      as.push(log.a[k]!);
    }
    expect(kinds).toContain(RAID_EV_AIR_FLARE_ME);
    expect(kinds).toContain(RAID_EV_AIR_RUN_ME);
    for (let k = 0; k < kinds.length; k++) {
      if (kinds[k] === RAID_EV_AIR_FLARE_ME || kinds[k] === RAID_EV_AIR_RUN_ME) expect(as[k]).toBe(0);
      if (kinds[k] === RAID_EV_AIR_FLARE) expect(as[k]).not.toBe(0);
    }
  });
  it('夜の終わりの板: 水上機のいる面だけ「敵の水上機: 照明弾 N 発 ・ 爆弾 M 発（命中 K）・ 撃墜 D 機」を沈んだ艇の行の下に', () => {
    expect(raidEndAirLineJa({ flares: 3, bombs: 5, bombHits: 1, downed: 2 })).toBe('敵の水上機: 照明弾 3 発 ・ 爆弾 5 発（命中 1）・ 撃墜 2 機');
    const w = raidWorld(4, 2, 'auto', 3, S10);
    raidRun(w, 420);
    const lines = raidEndPanelLines(w, '大和の艦隊', null);
    expect(lines[4]).toMatch(/^敵の水上機: 照明弾 \d+ 発 ・ 爆弾 \d+ 発（命中 \d+）・ 撃墜 0 機$/);
    const w9 = raidWorld(4, 2, 'auto', 3, raidSetup(9));
    raidRun(w9, 420);
    expect(raidEndPanelLines(w9, '高速戦艦の夜襲', null).some((l) => l.startsWith('敵の水上機'))).toBe(false);
  });
});
