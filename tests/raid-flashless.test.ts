// 殴り込みの軽巡の追加装備「無閃光火薬」（v0.13.9。core/raid-fittings の shellLength・core/raid-enemy・raid-enemy-guns）: 敵の砲弾の当たりを見る船体の半長を縮める＝艦首と艦尾の近くの弾が外れになり、
// 受ける敵弾が約 90・80・70 % に減る。くじは引かない・見つかりやすさは同じ・九三式には効かない・ほかの艦級と艇はそのまま。
// 長さの縮め方は説明の割合の 1.4 倍（data の flashless_length_gain）: 弾は船体の中ほどに寄って落ちるので、割合のまま縮めると 94・86・79 % にしかならなかった。
import { describe, expect, it } from 'vitest';
import type { GunneryState, GunParams } from '../src/core/gunnery';
import { RAID_TIER_CA, RAID_TIER_CL } from '../src/core/raid-refit';
import { RAID_FLAGSHIP, type RaidShip, type RaidWorld } from '../src/core/raid-types';
import { stepRaidWorld } from '../src/core/raid-world';
import { pointNearBoat } from '../src/core/shells';
import { fitSetup, fitWorld, holdFire, put, quiet, run, shootType93 } from './raid-fittings-kit';

const LV = ['raid_cl_flashless', 'raid_cl_flashless_2', 'raid_cl_flashless_3'];

/** 軽巡（か別の段）1 隻が旗艦の 2,500 m 南で止まり、旗艦に照らされている海（旗艦の砲は撃たない） */
function lit(ids: readonly string[], tier: number): RaidWorld {
  const w = fitWorld(1, ids, [tier], 9);
  quiet(w);
  const pin = (v: RaidWorld): void => {
    put(v.ships[RAID_FLAGSHIP]!, 6000, 3000, 90, 0);
    put(v.allies[0]!, 6000, 5500, 0, 0);
    for (const b of v.boats) Object.assign(b.state, { x: 11_900, y: 9900 });
    holdFire(v);
  };
  pin(w);
  run(w, 14, pin);
  expect(w.allies[0]!.lit).toBe(true);
  return w;
}
/** 敵の組 g の弾 1 発を、艦の中心から艦首へ alongM・右舷へ sideM の点に次のステップで落とす。戻りは船体が減ったか */
function drop(w: RaidWorld, g: GunneryState, alongM: number, sideM = 0): boolean {
  const a = w.allies[0]!;
  put(a, 6000, 5500, 0, 0); // 艦首は北
  const hp = (a.hp = a.maxHp);
  Object.assign(g.shells[0]!, { active: true, x: 0, y: 0, vx: 0, vy: 0, leftS: 0.001, impactX: 6000 + sideM, impactY: 5500 - alongM, gunIndex: 0 });
  stepRaidWorld(w);
  return a.hp < hp;
}
/** 旗艦（扶桑型）の 3 つの組: 照らして撃つ組・副砲の組・主砲の組 */
const groups = (s: RaidShip): [string, GunneryState][] => [['照らす組', s.gunnery], ['副砲の組', s.priority!.state], ['主砲の組', s.main!.state]];

describe('無閃光火薬', () => {
  it('艦首の先の 1 発は、買っていない軽巡には当たり、Lv3 の軽巡には外れる。中ほどの 1 発はどちらにも当たる（敵の 3 つの砲の組とも）', () => {
    const plain = lit([], RAID_TIER_CL);
    const quietGuns = lit([LV[2]!], RAID_TIER_CL);
    const half = plain.allies[0]!.kit.lengthM / 2;
    groups(plain.ships[RAID_FLAGSHIP]!).forEach(([name, g], i) => {
      const q = groups(quietGuns.ships[RAID_FLAGSHIP]!)[i]![1];
      for (const end of [half, -half]) {
        expect(drop(plain, g, end), name).toBe(true);
        expect(drop(quietGuns, q, end), name).toBe(false);
      }
      expect([drop(plain, g, 0), drop(quietGuns, q, 0), drop(quietGuns, q, half * 0.58)], name).toEqual([true, true, true]);
      expect([drop(plain, g, 0, 200), drop(quietGuns, q, 0, 200)], name).toEqual([false, false]);
    });
  });
  it('重巡には効かない（軽巡の品だけを買った夜の重巡の艦首に当たる）', () => {
    const w = lit(LV, RAID_TIER_CA);
    for (const [name, g] of groups(w.ships[RAID_FLAGSHIP]!)) expect(drop(w, g, w.allies[0]!.kit.lengthM / 2), name).toBe(true);
  });
  it('受ける敵弾は 90・80・70 % の ± 4 %（14 面の敵の砲ごと・2,000 m から届く所までの、散布の円の中の一様な着弾点）', () => {
    const kits = fitSetup(14).stage.kits;
    const guns = new Map<string, GunParams>();
    for (const k of kits) for (const p of [k.lightGunnery, k.priorityGunnery, k.mainGunnery]) for (const g of p?.guns ?? []) if (!g.id.startsWith('aa_')) guns.set(`${g.id}/${g.damage}`, g);
    expect(guns.size).toBeGreaterThanOrEqual(7);
    const cl = fitSetup(14).allyKits[RAID_TIER_CL]!;
    const boat = { x: 0, y: 0, headingDeg: 0, speedMps: 0 };
    const hits = (g: GunParams, distM: number, length: number): number => {
      const R = (g.dispersionM * distM) / g.effectiveM;
      const d = R / 40;
      let n = 0;
      for (let x = -R; x <= R; x += d) for (let y = -R; y <= R; y += d) if (x * x + y * y <= R * R && pointNearBoat(x, y, boat, (cl.lengthM / 2) * length, cl.beamM / 2 + g.splashRadiusM)) n++;
      return n;
    };
    LV.forEach((id, k) => {
      const fit = fitSetup(14, [id]).allyTiers[RAID_TIER_CL]!.fit;
      expect(fit.hitLength).toBeCloseTo([0.9, 0.8, 0.7][k]!, 12);
      let sum = 0;
      let n = 0;
      for (const g of guns.values()) for (let d = 2000; d <= g.effectiveM; d += 500) {
        sum += hits(g, d, fit.shellLength) / hits(g, d, 1);
        n++;
      }
      expect(Math.abs(sum / n - fit.hitLength), `${id} ${(sum / n).toFixed(3)}`).toBeLessThan(0.04);
    });
  });
  it('見つかりやすさと狙われやすさは同じ・九三式には効かない（2 本で沈む）', () => {
    const [a, b] = [fitSetup(1), fitSetup(1, LV)].map((s) => s.allyTiers[RAID_TIER_CL]!);
    expect([b!.detectFactor, b!.targetBias, b!.torpedoHitsToSink]).toEqual([a!.detectFactor, a!.targetBias, a!.torpedoHitsToSink]);
    const w = fitWorld(1, LV, [RAID_TIER_CL], 9);
    quiet(w);
    holdFire(w);
    const cl = w.allies[0]!;
    put(cl, 9000, 8000, 0, 0);
    for (const slot of [0, 1]) {
      shootType93(w, cl, 90, 300, 0, slot);
      run(w, 6);
    }
    expect([cl.torpedoHitsTaken, cl.afloat]).toEqual([2, false]);
  });
});
