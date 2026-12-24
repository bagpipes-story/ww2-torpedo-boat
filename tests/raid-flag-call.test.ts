// 殴り込みの水上機母艦の追加装備「魚雷艇の誘導」（v0.13.9。core/raid-blackcat）: ブラックキャットが 100・70・50 秒おきに次の航過の的を旗艦に替えて照らす＝15 秒の間 旗艦は艇を目標にしない・逃げもしない。
// 艦隊で 1 つの時計（母艦と機の数に依らない）・最初は機が輪に着いてから間隔の内の夜ごとの一時・買った夜だけ seed+65 を 1 回多く引く・母艦がみな沈めば終わる。
import { describe, expect, it } from 'vitest';
import { CAT_PH_ORBIT, CAT_PH_RUN } from '../src/core/raid-blackcat';
import { RAID_TIER_AV, RAID_TIER_CL } from '../src/core/raid-refit';
import { RAID_FLAGSHIP, RAID_SEED_BLACK_CAT, type RaidFx, type RaidWorld } from '../src/core/raid-types';
import { raidSetManual, raidSinkAlly } from '../src/core/raid-units';
import { createRaidWorld, stepRaidWorld } from '../src/core/raid-world';
import { raidForceOf } from '../src/systems/raid-setup';
import { MUTE_FX, fitSetup, fitWorld, holdFire, run, untouched } from './raid-fittings-kit';

const CALL = ['raid_av_call', 'raid_av_call_2', 'raid_av_call_3'];
const EVERY = [100, 70, 50];

interface Log {
  arriveS: number;
  /** 旗艦へ替えた秒・呼ばれて旗艦を照らした秒・投下の並び（的の艦） */
  assigned: number[];
  lit: number[];
  drops: number[];
}
/** 長い夜（旗艦も護衛も沈まない・艇は遠く・敵は撃たない）を seconds 秒。sinkOnCall 番目の求めで機が旗艦へ向かった所で母艦をみな沈める */
function night(ids: readonly string[], tenders: number, seed: number, seconds: number, sinkOnCall = Infinity): { w: RaidWorld; log: Log } {
  const s0 = fitSetup(1, ids);
  const w = createRaidWorld({ ...s0, stage: { ...s0.stage, durationS: 1e6 } }, raidForceOf(1, tenders, 'auto', undefined, Array.from({ length: tenders }, () => RAID_TIER_AV)), seed);
  holdFire(w);
  const log: Log = { arriveS: NaN, assigned: [], lit: [], drops: [] };
  (w as { fx: RaidFx }).fx = {
    ...MUTE_FX,
    onCatArrive: () => {
      if (Number.isNaN(log.arriveS)) log.arriveS = w.nowS;
    },
    onCatDrop: (_c, ship) => void log.drops.push(ship),
    onFlagCall: () => void log.lit.push(w.nowS),
  };
  let sent = 0;
  run(w, seconds, () => {
    for (const s of w.ships) Object.assign(s, { hitsTaken: 0, hullHp: s.kit.hullHp, gunTorpedoAcc: 0 });
    for (const b of w.boats) Object.assign(b.state, { x: 11_900, y: 9900 });
    for (const a of w.allies) a.hp = a.maxHp;
    const called = w.cats!.cats.filter((c) => c.called).length;
    if (called > sent) log.assigned.push(w.nowS);
    sent = called;
    if (log.assigned.length >= sinkOnCall) for (const a of w.allies) raidSinkAlly(w, a);
  });
  return { w, log };
}

describe('魚雷艇の誘導: 時計', () => {
  it('最初の求めは機が輪に着いてから間隔の内（夜ごとに違う秒）・その後は 100・70・50 秒おき（次の航過まで待つので少し後ろへ）', () => {
    CALL.forEach((id, k) => {
      const every = EVERY[k]!;
      const firsts: number[] = [];
      for (const seed of [1, 2, 3, 4, 5]) {
        const { w, log } = night([id], 1, seed, 420);
        const wait = w.setup.blackCat.harassGapS * 2 + 10; // 2 機のどちらかが次の航過に出るまで
        firsts.push(log.assigned[0]! - log.arriveS);
        expect(log.assigned[0]! - log.arriveS, `${id} ${seed}`).toBeGreaterThan(0);
        expect(log.assigned[0]! - log.arriveS, `${id} ${seed}`).toBeLessThanOrEqual(every + wait);
        for (let i = 1; i < log.assigned.length; i++) {
          const gap = log.assigned[i]! - log.assigned[i - 1]!;
          expect(gap, `${id} ${seed}`).toBeGreaterThanOrEqual(every);
          expect(gap, `${id} ${seed}`).toBeLessThanOrEqual(every + wait);
        }
        expect([w.cats!.flagCalls, log.lit.length - log.assigned.length === 0 || log.lit.length === log.assigned.length - 1]).toEqual([log.lit.length, true]);
        expect(log.assigned.length).toBeGreaterThanOrEqual(Math.floor((420 - log.arriveS - every) / (every + wait)));
      }
      expect(new Set(firsts.map((s) => Math.round(s))).size, id).toBeGreaterThan(2);
    });
  }, 60_000);
  it('母艦 4 隻（8 機）でも回数は増えない: 間隔は 1 隻の夜と同じ下限・420 秒の回数の差は 1 回まで', () => {
    for (const seed of [1, 2, 3]) {
      const one = night([CALL[2]!], 1, seed, 420).log.assigned;
      const four = night([CALL[2]!], 4, seed, 420).log.assigned;
      for (let i = 1; i < four.length; i++) expect(four[i]! - four[i - 1]!).toBeGreaterThanOrEqual(50);
      expect(four.length).toBeLessThanOrEqual(Math.ceil(420 / 50));
      expect(Math.abs(four.length - one.length), `seed ${seed}`).toBeLessThanOrEqual(2);
    }
  }, 60_000);
  it('母艦がみな沈めば終わる（呼ばれて向かう途中の機も数えない）', () => {
    const { w, log } = night([CALL[2]!], 2, 3, 300, 2); // 2 回目の求めで旗艦へ向かう途中に沈む
    expect([log.assigned.length, log.lit.length, w.cats!.flagCalls]).toEqual([2, 1, 1]);
    expect(w.nowS - log.assigned[1]!).toBeGreaterThan(50);
    expect(w.cats!.cats.some((c) => c.called)).toBe(false);
    expect(w.cats!.onStation).toBe(0);
  });
});

describe('魚雷艇の誘導: 効き', () => {
  it('照らされた旗艦は 15 秒の間、そばの艇も目標にせず、艦尾を向けて逃げない', () => {
    const w = fitWorld(1, [CALL[2]!], [RAID_TIER_AV], 2);
    holdFire(w);
    raidSetManual(w, 0, true); // 人の操縦＝艇は撃たない（雷跡の回避が混ざらない）
    const f = w.ships[RAID_FLAGSHIP]!;
    const near = (): void => {
      for (const b of w.boats) Object.assign(b.state, { x: f.state.x + 700, y: f.state.y + 700 });
      f.hitsTaken = 0;
    };
    let litAt = NaN;
    (w as { fx: RaidFx }).fx = { ...MUTE_FX, onFlagCall: () => void (litAt = w.nowS) };
    run(w, 15, near);
    expect(f.target).toBeGreaterThanOrEqual(0); // 照らされる前は艇を目標にして離れる
    expect(f.aiState.desiredSpeedMps).toBe(f.ai.maxSpeedMps);
    while (Number.isNaN(litAt) && stepRaidWorld(w) === 0) near();
    const distract = w.setup.blackCat.distractS;
    expect(f.distractUntilS - litAt).toBeCloseTo(distract, 6);
    let calm = 0;
    while (w.nowS < litAt + distract - 0.1) {
      stepRaidWorld(w);
      near();
      expect(f.target).toBe(-1);
      expect([f.aiState.mode, f.aiState.desiredSpeedMps]).toEqual(['cruise', f.ai.cruiseSpeedMps]);
      calm++;
    }
    expect(calm).toBeGreaterThan(800);
  });
  it('乱数: 航過ごとに的 1 回と爆弾 2 回。買った夜だけ 1 回多く（最初の機が着いた時）。買っていない夜の的の並びは今のまま', () => {
    const count = (ids: readonly string[], tiers: readonly number[]): { draws: number; runs: number; onWay: number; falling: number } => {
      const w = fitWorld(1, ids, tiers, 8);
      holdFire(w);
      const rng = w.cats!.rng;
      const next = rng.next.bind(rng);
      let draws = 0;
      rng.next = () => {
        draws++;
        return next();
      };
      run(w, 150, () => {
        for (const s of w.ships) Object.assign(s, { hitsTaken: 0, hullHp: s.kit.hullHp, gunTorpedoAcc: 0 });
        for (const b of w.boats) Object.assign(b.state, { x: 11_900, y: 9900 });
      });
      const cats = w.cats!.cats;
      return { draws, runs: w.cats!.runs, onWay: cats.filter((c) => c.phase === CAT_PH_RUN).length, falling: cats.filter((c) => !Number.isNaN(c.bombAtS)).length };
    };
    for (const [ids, extra] of [[[], 0], [[CALL[0]!], 1], [[CALL[2]!], 1]] as const) {
      const c = count(ids, [RAID_TIER_AV]);
      expect(c.runs).toBeGreaterThanOrEqual(6);
      expect(c.draws, String(ids)).toBe(c.runs * 3 + c.onWay - c.falling * 2 + extra);
    }
  });
  it('母艦のいない夜は何も作らない・機が着く前の夜は +65 を引かない', () => {
    expect(fitWorld(1, CALL, [RAID_TIER_CL], 5).cats).toBeNull();
    const w = fitWorld(1, CALL, [RAID_TIER_AV], 5);
    run(w, 19);
    expect(w.cats!.cats.every((c) => c.phase < CAT_PH_ORBIT)).toBe(true);
    expect(untouched(w.cats!.rng, 5, RAID_SEED_BLACK_CAT)).toBe(true);
  });
});
