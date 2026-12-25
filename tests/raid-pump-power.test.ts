// 殴り込みの追加装備「排水ポンプ」（重巡。core/raid-ally）と「応急電源」（戦艦。systems/raid-ally-setup の damageSpeed・damageGunRate）（v0.13.9）:
// ポンプは満ちた船体の 8・16・24 % を毎分戻す（満ちれば止まる・九三式の本数は戻らない・沈んだ艦は戻らない）。大破から立ち直れば速力と砲も戻る（ユーザーの決め U-A28 の傷みの効きは残る）。
// 応急電源は大破で失う速力と砲の発射の速さを取り戻すが、1 には届かない。
import { describe, expect, it } from 'vitest';
import { raidAllyDamageLevel } from '../src/core/raid-damage';
import { RAID_TIER_BB, RAID_TIER_CA, RAID_TIER_CL } from '../src/core/raid-refit';
import type { RaidWorld } from '../src/core/raid-types';
import { raidSinkAlly } from '../src/core/raid-units';
import { fitWorld, holdFire, put, quiet, run } from './raid-fittings-kit';

/** 友軍艦 1 隻が、撃たない敵から離れて走っている海 */
function sea(ids: readonly string[], tier: number): RaidWorld {
  const w = fitWorld(1, ids, [tier], 9);
  quiet(w);
  holdFire(w);
  put(w.ships[0]!, 6000, 1500, 90, 0);
  put(w.allies[0]!, 6000, 9000, 0);
  return w;
}
const park = (w: RaidWorld): void => {
  put(w.ships[0]!, 6000, 1500, 90, 0);
  for (const b of w.boats) Object.assign(b.state, { x: 11_900, y: 9900 });
};
const level = (w: RaidWorld): number => raidAllyDamageLevel(w.setup.rules.damage, w.allies[0]!, w.setup.allyTiers[w.allies[0]!.tier]!.torpedoHitsToSink);

describe('排水ポンプ（重巡）', () => {
  it('毎分 8・16・24 %（満ちた船体の割合。応急修理で延びた船体にも）。満ちれば止まる', () => {
    ['raid_ca_pump', 'raid_ca_pump_2', 'raid_ca_pump_3'].forEach((id, k) => {
      for (const extra of [[], ['raid_ca_repair_5']]) {
        const w = sea([id, ...extra], RAID_TIER_CA);
        const a = w.allies[0]!;
        a.hp = a.maxHp * 0.5;
        run(w, 60, park);
        expect(a.hp / a.maxHp, `${id} ${extra.join()}`).toBeCloseTo(0.5 + [0.08, 0.16, 0.24][k]!, 4);
      }
    });
    const w = sea(['raid_ca_pump_3'], RAID_TIER_CA);
    const a = w.allies[0]!;
    a.hp = a.maxHp * 0.95;
    run(w, 30, (v) => {
      park(v);
      expect(a.hp).toBeLessThanOrEqual(a.maxHp);
    });
    expect(a.hp).toBe(a.maxHp);
  });
  it('九三式の穴は直らない（1 本受けた重巡は船体が満ちていても中破のまま）・沈んだ艦の船体は戻らない・買っていない重巡と軽巡も戻らない', () => {
    const w = sea(['raid_ca_pump_3'], RAID_TIER_CA);
    w.allies[0]!.torpedoHitsTaken = 1;
    run(w, 60, park);
    expect([w.allies[0]!.torpedoHitsTaken, w.allies[0]!.hp === w.allies[0]!.maxHp, level(w)]).toEqual([1, true, 1]);
    const sunk = sea(['raid_ca_pump_3'], RAID_TIER_CA);
    sunk.allies[0]!.hp = 0;
    raidSinkAlly(sunk, sunk.allies[0]!);
    run(sunk, 30, park);
    expect([sunk.allies[0]!.hp, sunk.allies[0]!.afloat]).toEqual([0, false]);
    for (const [ids, tier] of [[[], RAID_TIER_CA], [['raid_ca_pump_3'], RAID_TIER_CL]] as const) {
      const v = sea(ids, tier);
      v.allies[0]!.hp = 300;
      run(v, 30, park);
      expect(v.allies[0]!.hp).toBe(300);
    }
  });
  it('大破（船体 18 %）から中破へ、中破から小破へ立ち直ると、速力と砲の時計がその段の値に戻る', () => {
    const w = sea(['raid_ca_pump_3'], RAID_TIER_CA);
    const a = w.allies[0]!;
    a.hp = a.maxHp * 0.18; // 約 18 秒で 1/4・約 80 秒で半分
    const seen: { level: number; speed: number; rate: number }[] = [];
    const gun = a.gunnery;
    for (let i = 0; i < 9; i++) {
      run(w, 10, park);
      gun.gunCooldownS.fill(100);
      run(w, 1, park);
      seen.push({ level: level(w), speed: a.state.speedMps / a.kit.ai.maxSpeedMps, rate: 100 - gun.gunCooldownS[0]! });
    }
    expect([...new Set(seen.map((s) => s.level))]).toEqual([2, 1, 0]);
    const d = w.setup.rules.damage.allies;
    for (const s of seen) expect(s.rate).toBeCloseTo(d.gunRate[s.level]!, 1);
    for (const lv of [2, 1]) expect(seen.filter((s) => s.level === lv).at(-1)!.speed, `段 ${lv}`).toBeCloseTo(d.speed[lv]!, 2);
  });
});

describe('応急電源（戦艦）', () => {
  it('大破の戦艦: 速力 65 → 72・77・82.5 %、砲の時計 40 → 52・61・70 %。両用砲の別の組も同じ時計。1 には届かない', () => {
    [[], ['raid_bb_power'], ['raid_bb_power_2'], ['raid_bb_power_3']].forEach((ids, k) => {
      const w = sea([...ids, 'raid_bb_battery'], RAID_TIER_BB);
      const a = w.allies[0]!;
      a.hp = a.maxHp * 0.2;
      run(w, 25, park);
      expect(a.state.speedMps / a.kit.ai.maxSpeedMps, String(ids)).toBeCloseTo([0.65, 0.72, 0.7725, 0.825][k]!, 6);
      a.gunnery.gunCooldownS.fill(100);
      a.battery!.state.gunCooldownS.fill(100);
      run(w, 1, park);
      const want = [0.4, 0.52, 0.61, 0.7][k]!;
      for (const c of [...a.gunnery.gunCooldownS, ...a.battery!.state.gunCooldownS]) expect(100 - c, String(ids)).toBeCloseTo(want, 6);
    });
  });
  it('中破の戦艦も失った分のうち keep を取り戻す・傷みの無い戦艦と、ほかの艦級の大破は今のまま', () => {
    const at = (tier: number, share: number): number => {
      const w = sea(['raid_bb_power_3'], tier);
      w.allies[0]!.hp = w.allies[0]!.maxHp * share;
      run(w, 25, park);
      return w.allies[0]!.state.speedMps / w.allies[0]!.kit.ai.maxSpeedMps;
    };
    expect(at(RAID_TIER_BB, 0.4)).toBeCloseTo(0.8 + 0.2 * 0.5, 6);
    expect(at(RAID_TIER_BB, 1)).toBeCloseTo(1, 6);
    expect(at(RAID_TIER_CA, 0.2)).toBeCloseTo(0.65, 6);
  });
});
