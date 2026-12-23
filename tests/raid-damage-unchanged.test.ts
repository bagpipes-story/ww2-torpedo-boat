// v0.13.1 IP7-2d（見直しの直し）: 殴り込みの艦の傷みの効きが「掛からない所」を動きで見る（source の pin だけが守っていた所。tests/raid-damage の pin は残す）。
// 倍率は data の写し（tests/raid-damage-kit の ON＝敵は設計の値・味方は別の値）。
// - 敵の艦: 旋回の速さと加速は同じ（倍率は命じた速さだけ）・AI の時計・見張りの時計・探照灯と星弾の時計・弾の飛ぶ秒は本当の秒のまま・目標の無い艦の砲の時計にも倍率
// - 味方の艦: 九三式の本数でも段が進む・縁を避け始める余白は全速の旋回半径のまま（遅い艦でも同じ所で曲がり始める）
import { describe, expect, it } from 'vitest';
import { raidAllyDamageLevel, raidShipDamageLevel } from '../src/core/raid-damage';
import { raidEdgeMargin } from '../src/core/raid-edge';
import { RAID_TIER_BB, RAID_TIER_CL } from '../src/core/raid-refit';
import { RAID_FLAGSHIP, type RaidWorld } from '../src/core/raid-types';
import { stepRaidWorld } from '../src/core/raid-world';
import { wrapDeg180 } from '../src/core/units';
import { ON_ALLIES, ON_ENEMY, damageWorld, hitsFor, parkBoats, steps } from './raid-damage-kit';

/** 艇を遠い角に置いたまま 1 ステップ（艦は何も見つけない） */
function quietStep(w: RaidWorld): void {
  parkBoats(w);
  stepRaidWorld(w);
}

describe('敵の艦: 倍率が掛かるのは命じた速さと砲の時計だけ', () => {
  it('大破の旗艦: 旋回は無傷の写しと 1 ビットも同じ・行き足は記録の加速のまま落ちる（旋回と加速に倍率は掛からない）', () => {
    const hurt = damageWorld(1, true, 1, [], 3);
    const twin = damageWorld(1, true, 1, [], 3);
    const f = hurt.ships[RAID_FLAGSHIP]!;
    const g = twin.ships[RAID_FLAGSHIP]!;
    const dt = hurt.setup.stepS * hurt.setup.timeScale;
    const fleet = hurt.setup.stage.fleetSpeedMps;
    const slow = fleet * ON_ENEMY.heavy_speed;
    f.hitsTaken = hitsFor(f.kit.hitsToSink, 0.75);
    expect(f.state.speedMps).toBe(fleet);
    let swept = 0;
    let slowing = 0;
    let prevHeading = f.state.headingDeg;
    let prevSpeed = f.state.speedMps;
    for (let i = 0; i < Math.round(10 / hurt.setup.stepS); i++) {
      quietStep(hurt);
      quietStep(twin);
      expect([f.aiState.mode, g.aiState.mode]).toEqual(['cruise', 'cruise']);
      expect(f.state.headingDeg, `ステップ ${i} の針路`).toBe(g.state.headingDeg);
      const turned = Math.abs(wrapDeg180(f.state.headingDeg - prevHeading));
      expect(turned).toBeLessThanOrEqual(f.ai.turnRateDegS * dt + 1e-9);
      swept += turned;
      const want = Math.max(slow, prevSpeed - f.ai.accelMps2 * dt);
      expect(f.state.speedMps, `ステップ ${i} の速さ`).toBe(want);
      if (want > slow) slowing++;
      prevHeading = f.state.headingDeg;
      prevSpeed = f.state.speedMps;
    }
    expect(swept).toBeGreaterThan(5); // 之字で回っている
    expect(slowing).toBeGreaterThan(3); // 何ステップもかけて行き足が落ちた
    expect([f.state.speedMps, g.state.speedMps]).toEqual([slow, fleet]);
  });
  it('目標の無い大破・中破の艦: 砲の時計は倍率で減り、星弾の冷却・体当たりの冷却・弾の飛ぶ秒は無傷の艦と同じ（本当の秒）', () => {
    const w = damageWorld(1, true, 1, [], 3);
    const realDt = w.setup.stepS;
    const dt = realDt * w.setup.timeScale;
    const flag = w.ships[RAID_FLAGSHIP]!;
    const heavy = w.ships[1]!;
    const clean = w.ships[2]!;
    flag.hitsTaken = hitsFor(flag.kit.hitsToSink, 0.5);
    heavy.hullHp = heavy.kit.hullHp * 0.25;
    expect([flag, heavy, clean].map((s) => raidShipDamageLevel(w.setup.rules.damage, s))).toEqual([1, 2, 0]);
    for (const s of [flag, heavy, clean]) {
      s.gunnery.gunCooldownS.fill(100);
      s.gunnery.star.cooldownLeftS = 50;
      s.aiState.ramCooldownLeftS = 50;
      Object.assign(s.gunnery.shells[0]!, { active: true, x: 1000, y: 2000, vx: 300, vy: -400, leftS: 5, impactX: 0, impactY: 0, gunIndex: 0 });
    }
    quietStep(w);
    const rate = [ON_ENEMY.medium_gun_rate, ON_ENEMY.heavy_gun_rate, 1];
    [flag, heavy, clean].forEach((s, i) => {
      expect(s.target, `艦 ${s.index} は目標なし`).toBe(-1);
      expect([...s.gunnery.gunCooldownS]).toEqual(s.gunnery.gunCooldownS.map(() => 100 - realDt * rate[i]!));
      expect(s.gunnery.star.cooldownLeftS).toBe(50 - realDt);
      expect(s.aiState.ramCooldownLeftS).toBe(50 - realDt);
      const sh = s.gunnery.shells[0]!;
      expect([sh.active, sh.leftS, sh.x, sh.y]).toEqual([true, 5 - dt, 1000 + 300 * dt, 2000 - 400 * dt]);
    });
  });
  it('大破の艦の見張りの時計（見失うまでの秒）は本当の秒で減る', () => {
    const w = damageWorld(1, true, 1, [], 3);
    const heavy = w.ships[1]!;
    const clean = w.ships[2]!;
    heavy.hullHp = heavy.kit.hullHp * 0.25;
    const u = w.boats[0]!.unit;
    parkBoats(w);
    heavy.seenLeftS[u] = 5;
    clean.seenLeftS[u] = 5;
    stepRaidWorld(w);
    expect(heavy.seenLeftS[u]).toBe(Math.fround(5 - w.setup.stepS));
    expect(clean.seenLeftS[u]).toBe(heavy.seenLeftS[u]);
  });
  it('開戦の後に艇を見つけた大破の艦: 探照灯の点灯遅れは realDt ずつ減り、無傷の写しと同じステップで灯る', () => {
    const litAt = (hurt: boolean): number => {
      const w = damageWorld(1, true, 1, [], 3);
      const realDt = w.setup.stepS;
      const e = w.ships[1]!;
      if (hurt) e.hullHp = e.kit.hullHp * 0.25;
      steps(w, Math.ceil((w.setup.rules.enemy.openFireS + 0.2) / realDt), parkBoats);
      parkBoats(w);
      stepRaidWorld(w);
      const delay = e.gunnery.light.onDelayLeftS;
      expect(delay).toBeGreaterThan(1);
      expect(e.gunnery.light.on).toBe(false);
      const b = w.boats[0]!;
      for (let i = 1; i <= Math.ceil(delay / realDt) + 2; i++) {
        b.state.x = e.state.x + 200;
        b.state.y = e.state.y;
        stepRaidWorld(w);
        expect(e.target).toBe(b.unit);
        if (e.gunnery.light.on) return i;
        expect(e.gunnery.light.onDelayLeftS).toBeCloseTo(delay - i * realDt, 9);
      }
      return -1;
    };
    const hurtAt = litAt(true);
    expect(hurtAt).toBeGreaterThan(30);
    expect(hurtAt).toBe(litAt(false));
  });
});

describe('味方の艦: 段と縁の余白', () => {
  it('九三式 1 本の軽巡（2 本で沈む）・2 本の戦艦（3 本で沈む）は船体が満ちていても中破の速さ（全速 × 味方の中破の倍率）に落ち着く', () => {
    const w = damageWorld(1, true, 1, [RAID_TIER_CL, RAID_TIER_BB], 4);
    const [cl, bb] = w.allies;
    cl!.torpedoHitsTaken = 1;
    bb!.torpedoHitsTaken = 2;
    for (const a of [cl!, bb!]) expect(raidAllyDamageLevel(w.setup.rules.damage, a, w.setup.allyTiers[a.tier]!.torpedoHitsToSink)).toBe(1);
    // 開戦の前（艦は撃たない＝船体は満ちたまま）に全速まで: 中破の速さから始めて、その速さのまま
    for (const a of [cl!, bb!]) a.state.speedMps = a.kit.ai.maxSpeedMps;
    steps(w, Math.round((w.setup.rules.enemy.openFireS - 0.5) / w.setup.stepS));
    for (const a of [cl!, bb!]) {
      expect([a.afloat, a.hp]).toEqual([true, a.maxHp]);
      expect(a.state.speedMps, `段 ${a.tier}`).toBe(a.kit.ai.maxSpeedMps * ON_ALLIES.medium_speed);
    }
  });
  it('大破の戦艦は無傷の写しと同じ所で縁を避け始める（余白は全速の旋回半径のまま。遅い速さの余白なら縁へ向いたまま）', () => {
    const turnAfter = (hurt: boolean): number => {
      const w = damageWorld(1, true, 1, [RAID_TIER_BB], 4);
      const a = w.allies[0]!;
      const tr = w.setup.allyTiers[a.tier]!;
      const full = raidEdgeMargin(a.kit.boundsMarginM, tr.edgeMarginM, a.kit.ai.maxSpeedMps, a.kit.ai.turnRateDegS);
      const slowed = raidEdgeMargin(a.kit.boundsMarginM, tr.edgeMarginM, a.kit.ai.maxSpeedMps * ON_ALLIES.heavy_speed, a.kit.ai.turnRateDegS);
      expect(full - slowed).toBeGreaterThan(20);
      if (hurt) a.hp = a.maxHp * 0.25;
      // 北の縁から、全速の余白の内で遅い速さの余白の外。旗艦は東のわずかに北（輪より遠い）＝寄る針路は東のわずかに北＝縁へ向かう分がある
      const y = (full + slowed) / 2;
      Object.assign(a.state, { x: 3000, y, headingDeg: 90 });
      Object.assign(w.ships[RAID_FLAGSHIP]!.state, { x: 3000 + tr.holdRangeM + 1500, y: y - 60 });
      stepRaidWorld(w);
      return a.state.headingDeg;
    };
    const hurt = turnAfter(true);
    expect(hurt).toBeGreaterThan(90); // 内（南）へ回り始めた
    expect(hurt).toBe(turnAfter(false));
  });
});
