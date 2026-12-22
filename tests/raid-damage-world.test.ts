// v0.13.1 IP7-2（ユーザーの要望 2026-12-22「中破と大破は速力と砲撃力に影響あっていいと思います」・範囲の答え「殴り込みだけ（推奨）」）: 殴り込みの世界での傷みの効き。
// 倍率は data の写し（tests/raid-damage-kit の ON＝設計の値 中破 速力 0.8・砲 0.7／大破 速力 0.65・砲 0.4、OFF＝8 つとも 1）で見る＝今の data/raid.json の値に依らない。
// - 速さ: 命じた速さに掛かる（旗艦が遅くなれば艦隊ごと・大破の護衛は位置の遊びの縁まで遅れるが列から落ちない）。aiState の命じた速さは書き換えない
// - 砲の時計: light・priority・main の組と味方の艦の次の 1 発までの秒が realDt × 倍率で減る。探照灯の点灯遅れ・魚雷への射撃・護衛の雷撃の間・味方の斉射の間隔は本当の実秒
// - 水上機母艦: 友軍に着いていく間は傷んでいても無傷の写しと同じ動き・砲撃に向かった後は掛かる
// - 最初の中破までは 8 つとも 1 の夜と 1 ビットも同じ（その後は同じ側の砲の乱数の列がずれる）
import { describe, expect, it } from 'vitest';
import { raidAllyDamageLevel, raidShipDamageLevel } from '../src/core/raid-damage';
import { RAID_TIER_AV, RAID_TIER_DD } from '../src/core/raid-refit';
import { raidLaunchAt } from '../src/core/raid-torpedoes';
import { RAID_END_NONE, RAID_FLAGSHIP, type RaidShip, type RaidWorld } from '../src/core/raid-types';
import { stepRaidWorld } from '../src/core/raid-world';
import { bearingDeg } from '../src/core/ship-ai';
import { damageWorld, hitsFor } from './raid-damage-kit';
import { dist, raidRun } from './raid-kit';

const steps = (w: RaidWorld, n: number, each?: (w: RaidWorld) => void): void => {
  for (let i = 0; i < n && stepRaidWorld(w) === RAID_END_NONE; i++) each?.(w);
};
/** 護衛の今の位置（旗艦の哨戒の針路から測った点）からの遅れ m */
function stationLag(w: RaidWorld, s: RaidShip): number {
  const f = w.ships[RAID_FLAGSHIP]!;
  const a = ((f.aiState.patrolHeadingDeg + s.stationBearingDeg) * Math.PI) / 180;
  return dist(f.state.x + Math.sin(a) * s.stationRangeM, f.state.y - Math.cos(a) * s.stationRangeM, s.state.x, s.state.y);
}
const coolAll = (s: RaidShip, v: number): void => {
  for (const g of [s.gunnery, s.priority?.state, s.main?.state]) if (g) g.gunCooldownS.fill(v);
};

describe('速さ（命じた速さ × 倍率。core/raid-enemy・core/raid-ally）', () => {
  it.each([[0.5, 0.8], [0.75, 0.65]] as const)('旗艦が沈む本数の %f まで当たると艦隊の速さ × %f に落ち着き、位置の内の護衛も同じ速さ。命じた速さ（aiState）は艦隊の速さのまま', (share, factor) => {
    for (const on of [true, false]) {
      const w = damageWorld(1, on, 1, [], 3);
      const f = w.ships[RAID_FLAGSHIP]!;
      const fleet = w.setup.stage.fleetSpeedMps;
      f.hitsTaken = hitsFor(f.kit.hitsToSink, share);
      let followed = 0;
      steps(w, Math.round(12 / w.setup.stepS), (x) => {
        expect(f.aiState.mode).toBe('cruise');
        expect(f.aiState.desiredSpeedMps).toBe(fleet);
        if (x.nowS < 6) return;
        for (const s of x.ships) {
          if (s.index === RAID_FLAGSHIP || stationLag(x, s) > x.setup.rules.enemy.stationSlackM - 1) continue;
          expect(s.aiState.desiredSpeedMps).toBe(f.state.speedMps);
          expect(s.state.speedMps).toBe(f.state.speedMps);
          followed++;
        }
      });
      expect(f.state.speedMps, on ? '設計の値' : '8 つとも 1').toBe(on ? fleet * factor : fleet);
      expect(followed).toBeGreaterThan(100);
    }
  });
  it('大破の護衛（船体 1/4）は位置の遊びの縁まで遅れるが列から落ちない・無傷の護衛は位置を保つ', () => {
    const w = damageWorld(1, true, 1, [], 3);
    const e = w.ships[2]!;
    const other = w.ships[3]!;
    e.hullHp = e.kit.hullHp * 0.25;
    const slack = w.setup.rules.enemy.stationSlackM;
    let worst = 0;
    let slow = 0;
    steps(w, Math.round(60 / w.setup.stepS), (x) => {
      worst = Math.max(worst, stationLag(x, e));
      if (e.state.speedMps < x.setup.stage.fleetSpeedMps * 0.7) slow++;
      expect(stationLag(x, other)).toBeLessThan(slack);
    });
    expect(slow).toBeGreaterThan(100); // 位置の内では艦隊の速さ × 0.65
    expect(worst).toBeGreaterThan(slack * 0.8);
    expect(worst).toBeLessThan(slack + 40);
    // 8 つとも 1 の写しでは遅れない
    const off = damageWorld(1, false, 1, [], 3);
    off.ships[2]!.hullHp = off.ships[2]!.kit.hullHp * 0.25;
    steps(off, Math.round(30 / off.setup.stepS), (x) => expect(stationLag(x, x.ships[2]!)).toBeLessThan(slack));
  });
  it('味方の駆逐艦: 船体の半分で全速 × 0.8・1/4 で × 0.65（8 つとも 1 の写しは全速のまま）', () => {
    for (const [on, f0, f1] of [[true, 0.8, 0.65], [false, 1, 1]] as const) {
      const w = damageWorld(1, on, 1, [RAID_TIER_DD, RAID_TIER_DD, RAID_TIER_DD], 4);
      const [a, b, c] = w.allies;
      a!.hp = a!.maxHp * 0.5;
      b!.hp = b!.maxHp * 0.25;
      steps(w, Math.round(16 / w.setup.stepS)); // 止まった所から全速まで約 13 秒
      expect([a!.afloat, b!.afloat, c!.afloat]).toEqual([true, true, true]);
      expect(a!.state.speedMps).toBe(a!.kit.ai.maxSpeedMps * f0);
      expect(b!.state.speedMps).toBe(b!.kit.ai.maxSpeedMps * f1);
      expect(c!.state.speedMps).toBe(c!.kit.ai.maxSpeedMps);
    }
  });
});

describe('砲の時計（次の 1 発までの秒だけ × 倍率）と、本当の実秒のままの時計', () => {
  it('敵の 3 つの組と味方の艦: 中破は realDt × 0.7・大破は × 0.4・無傷は realDt ずつ減る。護衛の雷撃の間・魚雷への射撃・味方の斉射の間隔は realDt', () => {
    for (const [on, m, h] of [[true, 0.7, 0.4], [false, 1, 1]] as const) {
      const w = damageWorld(1, on, 1, [RAID_TIER_DD, RAID_TIER_DD], 3, 'assault');
      const dt = w.setup.stepS;
      steps(w, Math.ceil((w.setup.rules.enemy.openFireS + 0.5) / dt)); // 砲の組と護衛の雷撃は開戦の後だけ進む
      const flag = w.ships[RAID_FLAGSHIP]!;
      const heavy = w.ships[1]!;
      const clean = w.ships[3]!;
      expect([flag.main !== null, flag.priority !== null, heavy.priority !== null, heavy.torpedoesLeft > 0]).toEqual([true, true, true, true]);
      flag.hitsTaken = hitsFor(flag.kit.hitsToSink, 0.5);
      heavy.hullHp = heavy.kit.hullHp * 0.25;
      expect([raidShipDamageLevel(w.setup.rules.damage, flag), raidShipDamageLevel(w.setup.rules.damage, heavy), raidShipDamageLevel(w.setup.rules.damage, clean)]).toEqual([1, 2, 0]);
      for (const s of [flag, heavy, clean]) coolAll(s, 100);
      heavy.torpedoGapS = 50;
      // 大破の護衛のそばに艇と、護衛へ向かう魚雷（艦は艇を見つけている＝魚雷への射撃の準備の秒が進む）
      const b = w.boats[0]!;
      b.state.x = heavy.state.x + 300;
      b.state.y = heavy.state.y;
      expect(raidLaunchAt(w, b.unit, b.state.x, b.state.y, bearingDeg(b.state.x, b.state.y, heavy.state.x, heavy.state.y), 300, w.setup.reliability, w.setup.erraticBiasDeg)).toBe(true);
      expect(w.setup.torpedoWakeVisible).toBe(true);
      w.defense.inRangeForS[heavy.index] = 0;
      const [a0, a1] = w.allies;
      a0!.hp = a0!.maxHp * 0.5;
      a1!.hp = a1!.maxHp * 0.25;
      for (const a of [a0!, a1!]) a.gunnery.gunCooldownS.fill(100);
      Object.assign(a0!, { salvoLeft: 2, salvoCount: 2, salvoTimerS: 50 });
      stepRaidWorld(w);
      const left = (s: RaidShip): number[] => [...s.gunnery.gunCooldownS, ...(s.priority?.state.gunCooldownS ?? []), ...(s.main?.state.gunCooldownS ?? [])];
      expect(left(flag), `旗艦（中破）${on}`).toEqual(left(flag).map(() => 100 - dt * m));
      expect(left(flag).length).toBeGreaterThanOrEqual(3);
      expect(left(heavy), `護衛（大破）${on}`).toEqual(left(heavy).map(() => 100 - dt * h));
      expect(left(clean), `護衛（無傷）${on}`).toEqual(left(clean).map(() => 100 - dt));
      expect([...a0!.gunnery.gunCooldownS]).toEqual(a0!.gunnery.gunCooldownS.map(() => 100 - dt * m));
      expect([...a1!.gunnery.gunCooldownS]).toEqual(a1!.gunnery.gunCooldownS.map(() => 100 - dt * h));
      // 本当の実秒のまま
      expect(heavy.torpedoGapS).toBe(50 - dt);
      expect(heavy.target).toBe(b.unit);
      expect(w.defense.inRangeForS[heavy.index]).toBe(Math.fround(dt));
      expect(a0!.salvoTimerS).toBe(50 - dt);
      expect(a0!.salvoLeft).toBe(2);
    }
  });
  it('探照灯の点灯遅れは大破の艦でも realDt ずつ減る（開戦の前に見つけた艇）', () => {
    const w = damageWorld(1, true, 1, [], 3);
    const dt = w.setup.stepS;
    const e = w.ships[1]!;
    e.hullHp = e.kit.hullHp * 0.25;
    const delay = e.gunnery.light.onDelayLeftS;
    expect(delay).toBeGreaterThan(1);
    const b = w.boats[0]!;
    const n = 30;
    for (let i = 1; i <= n; i++) {
      b.state.x = e.state.x + 200;
      b.state.y = e.state.y;
      stepRaidWorld(w);
      expect(e.target).toBe(b.unit);
      expect(e.gunnery.light.onDelayLeftS).toBeCloseTo(delay - i * dt, 9);
    }
    expect(w.nowS).toBeLessThan(w.setup.rules.enemy.openFireS);
  });
});

describe('水上機母艦（U-A27: 着いていく間は遅くしない・砲撃に向かった後は掛かる）', () => {
  it('着いていく母艦は船体が 4 割でも無傷の写しと同じ動き（段は中破）', () => {
    const make = (): RaidWorld => damageWorld(1, true, 2, [RAID_TIER_DD, RAID_TIER_AV], 5);
    const hurt = make();
    const twin = make();
    const t = hurt.allies.find((a) => a.tier === RAID_TIER_AV)!;
    const u = twin.allies.find((a) => a.tier === RAID_TIER_AV)!;
    t.hp = t.maxHp * 0.4;
    expect(raidAllyDamageLevel(hurt.setup.rules.damage, t, hurt.setup.allyTiers[t.tier]!.torpedoHitsToSink)).toBe(1);
    let moved = 0;
    for (let i = 0; i < Math.round(25 / hurt.setup.stepS); i++) {
      stepRaidWorld(hurt);
      stepRaidWorld(twin);
      expect([t.state.x, t.state.y, t.state.headingDeg, t.state.speedMps]).toEqual([u.state.x, u.state.y, u.state.headingDeg, u.state.speedMps]);
      if (t.state.speedMps > 0) moved++;
    }
    expect([t.afloat, u.afloat, t.tenderAttack, u.tenderAttack]).toEqual([true, true, false, false]);
    expect(moved).toBeGreaterThan(100);
  });
  it('砲撃に向かった母艦は船体の半分で最大速力 × 0.8・砲の時計 × 0.7（無傷の写しは最大速力）', () => {
    for (const hp of [0.5, 1]) {
      const w = damageWorld(1, true, 2, [RAID_TIER_AV], 5);
      const t = w.allies[0]!;
      t.tenderAttack = true;
      t.hp = t.maxHp * hp;
      steps(w, Math.round(20 / w.setup.stepS));
      expect(t.afloat).toBe(true);
      expect(t.state.speedMps).toBe(t.kit.ai.maxSpeedMps * (hp < 1 ? 0.8 : 1));
      t.gunnery.gunCooldownS.fill(100);
      stepRaidWorld(w);
      expect([...t.gunnery.gunCooldownS]).toEqual(t.gunnery.gunCooldownS.map(() => 100 - w.setup.stepS * (hp < 1 ? 0.7 : 1)));
    }
  });
});

describe('最初の中破までは 8 つとも 1 の夜と 1 ビットも同じ', () => {
  /** 世界の指紋（艦・味方の艦・艇の位置と速さ・被害・砲の残り秒・数え） */
  function print(w: RaidWorld): number {
    let h = w.end * 3 + w.torpedoesFired * 5 + w.escortsSunk * 7 + w.torpedoesShotDown * 11;
    for (const s of w.ships) {
      h += s.state.x + s.state.y * 3 + s.state.headingDeg * 5 + s.state.speedMps * 7 + s.hitsTaken * 11 + s.hullHp * 13 + s.target * 17 + (s.sinking ? 19 : 0);
      for (const g of [s.gunnery, s.priority?.state, s.main?.state]) if (g) for (const c of g.gunCooldownS) h += c * 23;
    }
    for (const a of w.allies) h += a.state.x + a.state.y * 3 + a.state.headingDeg * 5 + a.state.speedMps * 7 + a.hp * 13 + a.torpedoesLeft * 29 + (a.afloat ? 31 : 0);
    for (const b of w.boats) h += b.state.x + b.state.y * 3 + b.state.headingDeg * 5 + (b.afloat ? 37 : 0);
    return h;
  }
  /** 中破か大破の艦がいる（沈み始めた艦・沈んだ味方の艦も数える＝そのステップの中で効いたかもしれない） */
  function anyDamaged(w: RaidWorld): boolean {
    const d = w.setup.rules.damage;
    for (const s of w.ships) if (raidShipDamageLevel(d, s) > 0) return true;
    for (const a of w.allies) if (raidAllyDamageLevel(d, a, w.setup.allyTiers[a.tier]!.torpedoHitsToSink) > 0) return true;
    return false;
  }
  it('1 面・4 隊＋駆逐艦 2・自動・seed 1〜6: 中破の艦が出る前のステップはみな同じ指紋・出た後に少なくとも 1 夜は別の夜になる', () => {
    let differ = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const on = damageWorld(1, true, 4, [RAID_TIER_DD, RAID_TIER_DD], seed);
      const off = damageWorld(1, false, 4, [RAID_TIER_DD, RAID_TIER_DD], seed);
      let damaged = false;
      let same = 0;
      let apart = false;
      while (on.end === RAID_END_NONE || off.end === RAID_END_NONE) {
        stepRaidWorld(on);
        stepRaidWorld(off);
        if (!damaged && (anyDamaged(on) || anyDamaged(off))) damaged = true;
        const eq = print(on) === print(off) && on.end === off.end;
        if (!damaged) {
          if (!eq) throw new Error(`seed ${seed}: 中破の艦が出る前のステップ ${on.steps} で 8 つとも 1 の夜と違う`);
          same++;
        } else if (!eq) apart = true;
      }
      expect(same, `seed ${seed}: 中破の前のステップ`).toBeGreaterThan(600);
      if (apart) differ++;
    }
    expect(differ).toBeGreaterThanOrEqual(1);
  }, 120_000);
  it('中破の艦が出ない夜（1 隊だけの数秒）は終わりまで同じ', () => {
    const on = damageWorld(1, true, 1, [], 2);
    const off = damageWorld(1, false, 1, [], 2);
    raidRun(on, 20);
    raidRun(off, 20);
    expect(anyDamaged(on)).toBe(false);
    expect(print(on)).toBe(print(off));
  });
});
