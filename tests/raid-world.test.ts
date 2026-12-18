// 殴り込みモード（v0.10.0 S0・S0b）の世界（core/raid-world）: 固定長の確保・seed で決まる・決着（勝ち・夜明け・撃ち尽くし・全滅）・人の操縦の旗（S0 は口だけ）・陽動が効く仕組み（目標の粘りと見張りの目）。
import { describe, expect, it } from 'vitest';
import { raidSinkShip } from '../src/core/raid-enemy';
import { runRaidNight } from '../src/core/raid-sim';
import { RAID_END_DAWN, RAID_END_NONE, RAID_END_SPENT, RAID_END_WIN, RAID_END_WIPED, RAID_FLAGSHIP, RAID_PH_APPROACH, RAID_PH_WITHDRAW } from '../src/core/raid-types';
import { raidSetManual, raidSinkBoat } from '../src/core/raid-units';
import { createRaidWorld, stepRaidWorld } from '../src/core/raid-world';
import { raidForceOf } from '../src/systems/raid-setup';
import { RAID_SETUP, dist, raidRun, raidSetup, raidWorld } from './raid-kit';

const rules = RAID_SETUP.rules;

describe('世界の確保は編成の上限の固定長', () => {
  it('艇 12・味方の駆逐艦 2・艦は旗艦＋護衛・魚雷のプールは艇 × 4 ＋ 駆逐艦 × 本数・unit ごとの見えている表', () => {
    const w = raidWorld(4, 2, 'auto', 1);
    expect(w.boats.length).toBe(12);
    expect(w.allies.length).toBe(2);
    expect(w.units).toBe(14);
    expect(w.ships.length).toBe(RAID_SETUP.stage.kits.length);
    expect(w.defense.target.length).toBe(w.ships.length * w.defense.slots);
    expect(w.defense.eligible.length).toBe(w.torpedoes.length);
    expect(w.radarSeen.length).toBe(14);
    expect(w.torpedoes.length).toBe(12 * RAID_SETUP.torpedoCount + 2 * rules.allies.torpedoes);
    for (const s of w.ships) expect(s.seenLeftS.length).toBe(14);
    for (const sq of w.squads) expect(sq.smoke.puffs.length).toBe(rules.player.smokePool);
    // 回しても配列は同じ物・同じ長さ（プールを作り直さない）
    const pool = w.torpedoes;
    const first = pool[0];
    raidRun(w, 30);
    expect(w.torpedoes).toBe(pool);
    expect(w.torpedoes[0]).toBe(first);
    expect(w.torpedoes.length).toBe(12 * RAID_SETUP.torpedoCount + 2 * rules.allies.torpedoes);
  });

  it('編成の検査: 隊の数・味方の駆逐艦の数は data の上限の内・全体方針は 5 つの番号', () => {
    expect(() => raidWorld(9, 0, 'auto', 1)).toThrow(/隊の数/); // v0.10.3 IP1 から隊の上限は 8（ストアの第 8 隊）
    expect(() => raidWorld(8, 4, 'auto', 1)).not.toThrow(); // v0.13.0 IP2 から駆逐艦の上限は 4（ストアの 4 番艦）
    expect(() => raidWorld(1, 5, 'auto', 1)).toThrow(/駆逐艦/); // v0.10.3 から 3・v0.13.0 IP2 から 4
    expect(() => runRaidNight(RAID_SETUP, { squads: 1, destroyers: 0, doctrine: 5 }, 1)).toThrow(/方針の番号 5/);
  });
});

describe('seed で決まる', () => {
  it('同じ seed と編成の夜は同じ記録・seed を変えると変わる', () => {
    const force = raidForceOf(3, 1, 'decoy_stealth');
    const a = runRaidNight(RAID_SETUP, force, 11);
    const b = runRaidNight(RAID_SETUP, force, 11);
    expect(b).toEqual(a);
    // 面と全体方針を替えても同じ seed は同じ夜
    for (const [stage, doctrine] of [[3, 'waves'], [5, 'envelop'], [4, 'auto']] as const) {
      const f = raidForceOf(4, 2, doctrine);
      expect(runRaidNight(raidSetup(stage), f, 5)).toEqual(runRaidNight(raidSetup(stage), f, 5));
    }
    const others = [12, 13, 14].map((s) => runRaidNight(RAID_SETUP, force, s));
    expect(others.some((t) => t.endS !== a.endS || t.fired !== a.fired)).toBe(true);
  }, 90_000);

  it('今夜の揺らぎ（seed+51）: 艦隊は東へ進む夜と、鏡に映って西へ進む夜がある', () => {
    const heads = new Set<number>();
    for (let s = 1; s <= 12; s++) heads.add(raidWorld(1, 0, 'auto', s).ships[RAID_FLAGSHIP]!.state.headingDeg);
    expect([...heads].sort((x, y) => x - y)).toEqual([90, 270]);
  });
});

describe('決着', () => {
  it('旗艦が沈み始めれば勝ち・決着の後のステップは何もしない', () => {
    const w = raidWorld(1, 0, 'assault', 1);
    raidRun(w, 1);
    raidSinkShip(w, w.ships[RAID_FLAGSHIP]!, false);
    expect(stepRaidWorld(w)).toBe(RAID_END_WIN);
    const steps = w.steps;
    expect(stepRaidWorld(w)).toBe(RAID_END_WIN);
    expect(w.steps).toBe(steps);
  });

  it('護衛が沈んでも勝ちではない', () => {
    const w = raidWorld(1, 0, 'assault', 1);
    raidSinkShip(w, w.ships[1]!, false);
    expect(stepRaidWorld(w)).toBe(RAID_END_NONE);
    expect(w.escortsSunk).toBe(1);
  });

  it('夜明け（duration_s）で負け', () => {
    const w = raidWorld(1, 0, 'assault', 1);
    w.nowS = rules.sea.durationS - RAID_SETUP.stepS / 2;
    expect(stepRaidWorld(w)).toBe(RAID_END_DAWN);
  });

  it('撃てる魚雷が無くなり走る魚雷も無ければ負け（撃ち尽くし）・隊がみな沈めば全滅', () => {
    const spent = raidWorld(1, 0, 'assault', 1);
    for (const b of spent.boats) b.torpedoesLeft = 0;
    expect(stepRaidWorld(spent)).toBe(RAID_END_SPENT);
    const wiped = raidWorld(1, 0, 'assault', 1);
    for (const b of wiped.boats) raidSinkBoat(wiped, b);
    raidRun(wiped, 1);
    expect(wiped.end).toBe(RAID_END_WIPED);
  });
});

describe('人の操縦の旗（ユーザーの決め U-A1。S0 は口だけ）', () => {
  it('乗っている間は方針が隊長艇を動かさず manualInput を読み、降りれば方針に戻る', () => {
    const w = raidWorld(1, 0, 'assault', 1);
    raidSetManual(w, 0, true);
    const sq = w.squads[0]!;
    sq.manualInput.headingDeg = 90;
    sq.manualInput.speed01 = 1;
    const lead = sq.boats[0]!;
    const y0 = lead.state.y;
    raidRun(w, 10);
    // 東へ走っただけ（方針の強襲なら北の艦隊へ寄る）・撃たない・段は寄るのまま
    expect(lead.state.headingDeg).toBeCloseTo(90, 5);
    expect(Math.abs(lead.state.y - y0)).toBeLessThan(40);
    expect(w.torpedoesFired).toBe(0);
    expect(sq.phase).toBe(RAID_PH_APPROACH);
    raidSetManual(w, 0, false);
    const f = w.ships[RAID_FLAGSHIP]!.state;
    const d0 = dist(lead.state.x, lead.state.y, f.x, f.y);
    raidRun(w, 10);
    expect(dist(lead.state.x, lead.state.y, f.x, f.y)).toBeLessThan(d0 - 500);
  });

  it('魚雷の無い隊は降りると離脱', () => {
    const w = raidWorld(2, 0, 'assault', 1);
    raidSetManual(w, 0, true);
    for (const b of w.squads[0]!.boats) b.torpedoesLeft = 0;
    raidSetManual(w, 0, false);
    expect(w.squads[0]!.phase).toBe(RAID_PH_WITHDRAW);
  });
});

describe('陽動が効く仕組み（data の retarget_ratio と面の engaged_lookout_factor）', () => {
  // 隊 0 の 1 隻（閃光を出し続ける）を旗艦の南 2,600 m、隊 1 の 1 隻（止まっている）を初めの 1 秒は遠く・その後は北 nearM に置く。どちらも人の操縦で止めておく（方針は動かさない）
  const stage = (nearM: number, flash: boolean): ReturnType<typeof raidWorld> => {
    const w = raidWorld(2, 0, 'assault', 3);
    const f = w.ships[RAID_FLAGSHIP]!.state;
    for (const sq of w.squads) {
      raidSetManual(w, sq.index, true);
      sq.boats[1]!.gone = true;
      sq.boats[2]!.gone = true;
    }
    const a = w.squads[0]!.boats[0]!;
    const b = w.squads[1]!.boats[0]!;
    for (let i = 0; i < 180; i++) {
      // 旗艦は動くので毎ステップ置き直す
      a.state.x = f.x;
      a.state.y = f.y + 2600;
      b.state.x = f.x;
      b.state.y = f.y - (i < 60 ? 6000 : nearM);
      if (flash) a.flashLeftS = 1;
      stepRaidWorld(w);
    }
    return w;
  };
  const en = rules.enemy;
  const sg = RAID_SETUP.stage;
  // 止まった艇を旗艦が見つける距離（半月）: 気を取られていない時と、目標を持つ時
  const base = sg.kits[0]!.baseDetectM * RAID_SETUP.vis.speedFactor.stop * RAID_SETUP.vis.moonFactor * sg.detectionMultiplier;
  const between = base * (1 + sg.engagedLookoutFactor) * 0.5;

  it('目標を持たない旗艦は base の内の止まった艇を見つけ、陽動に気を取られた旗艦は見つけない', () => {
    expect(between).toBeLessThan(base);
    expect(between).toBeGreaterThan(base * sg.engagedLookoutFactor);
    const alone = stage(between, false);
    expect(alone.ships[RAID_FLAGSHIP]!.target).toBe(alone.squads[1]!.boats[0]!.unit);
    const decoyed = stage(between, true);
    const flag = decoyed.ships[RAID_FLAGSHIP]!;
    expect(flag.target).toBe(decoyed.squads[0]!.boats[0]!.unit);
    expect(flag.seenLeftS[decoyed.squads[1]!.boats[0]!.unit]).toBeLessThanOrEqual(0);
  });

  it('気を取られた旗艦も、今の目標の retarget_ratio 倍より近い艇が見えれば目標を替える', () => {
    const near = base * sg.engagedLookoutFactor * 0.9;
    expect(near).toBeLessThan(2600 * en.retargetRatio);
    const w = stage(near, true);
    expect(w.ships[RAID_FLAGSHIP]!.target).toBe(w.squads[1]!.boats[0]!.unit);
  });
});

describe('面の違い（ユーザーの決め U-A4）', () => {
  it('夜明けの近い面は面の duration_s で終わる', () => {
    const setup = raidSetup(4);
    const w = raidWorld(1, 0, 'decoy_stealth', 1, setup);
    w.nowS = setup.stage.durationS - setup.stepS / 2;
    expect(stepRaidWorld(w)).toBe(RAID_END_DAWN);
    expect(setup.stage.durationS).toBeLessThan(rules.sea.durationS);
  });

  it('レーダーを積む艦の射程の内の艇は、止まっていても全艦に見える。積む艦が沈めば見えなくなる', () => {
    const setup = raidSetup(4);
    const stage = (sinkRadar: boolean): ReturnType<typeof raidWorld> => {
      const w = raidWorld(1, 0, 'assault', 3, setup);
      raidSetManual(w, 0, true);
      const sq = w.squads[0]!;
      sq.boats[1]!.gone = true;
      sq.boats[2]!.gone = true;
      const f = w.ships[setup.stage.radarShip]!;
      if (sinkRadar) raidSinkShip(w, w.ships[1]!, false);
      for (let i = 0; i < 90; i++) {
        // 目では見えない遠さ（レーダーの射程の 9 割）に止めておく
        sq.boats[0]!.state.x = f.state.x;
        sq.boats[0]!.state.y = f.state.y + setup.stage.radarRangeM * 0.9;
        stepRaidWorld(w);
      }
      return w;
    };
    expect(setup.stage.radarShip).toBe(RAID_FLAGSHIP);
    const seen = stage(false);
    for (const s of seen.ships) expect(s.seenLeftS[0]).toBeGreaterThan(0);
    // 1 面（レーダーなし）の同じ置き方では見えない
    const w1 = raidWorld(1, 0, 'assault', 3);
    raidSetManual(w1, 0, true);
    w1.squads[0]!.boats[1]!.gone = true;
    w1.squads[0]!.boats[2]!.gone = true;
    for (let i = 0; i < 90; i++) {
      const f = w1.ships[RAID_FLAGSHIP]!;
      w1.squads[0]!.boats[0]!.state.x = f.state.x;
      w1.squads[0]!.boats[0]!.state.y = f.state.y + setup.stage.radarRangeM * 0.9;
      stepRaidWorld(w1);
    }
    for (const s of w1.ships) expect(s.seenLeftS[0]).toBeLessThanOrEqual(0);
  });
});

describe('魚雷への射撃（ユーザーの決め U-T1。殴り込みは常に）', () => {
  it('気づいている旗艦は近づく魚雷を撃ち、壊した本数を数え、fx に知らせる。発射の時に雷跡の見える印が付く', () => {
    let shot = 0;
    let down = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const events: number[] = [];
      const fx = {
        onShellFire: () => {}, onShellImpact: () => {}, onTorpedoHit: () => {}, onShipSinking: () => {}, onUnitSunk: () => {}, onTorpedoLaunch: () => {}, onTorpedoShotDown: (_s: number, t: number) => void events.push(t),
        onGroupFire: () => {}, onGroupImpact: () => {}, onEnemyTorpedoLaunch: () => {}, onAllyTorpedoed: () => {},
      };
      const w = createRaidWorld(RAID_SETUP, raidForceOf(4, 2, 'envelop'), seed, fx);
      let engaged = false;
      raidRun(w, rules.sea.durationS, () => {
        for (let i = 0; i < w.defense.target.length; i++) if (w.defense.target[i]! >= 0) engaged = true;
      });
      expect(w.torpedoesFired).toBeGreaterThan(0);
      expect(engaged, `seed ${seed}`).toBe(true);
      expect(events.length).toBe(w.torpedoesShotDown);
      for (const t of events) expect(w.defense.eligible[t]).toBe(1);
      shot += w.torpedoesFired;
      down += w.torpedoesShotDown;
    }
    // まれ: 撃った魚雷のうち壊されるのは 3 割に届かない（v0.10.3 で 1 面の倍率 4 → 12＝装備なしの遅い Mk 8 は長く撃たれて 6 夜で 20.4%。v0.10.2 までは 2 割の物差し）
    expect(down).toBeGreaterThan(0);
    expect(down / shot).toBeLessThan(0.3);
  });
});
