// 魚雷への射撃（v0.10.0 S0b。ユーザーの決め U-T1。core/torpedo-defense）の純粋な規則: 気づいている艦だけが・雷跡の見える・向かってくる・射程の内の魚雷を近い順に口の数だけ撃ち、
// 準備の秒の後に率で壊す。近くから撃った魚雷は撃たれる間が短い。確保は作る時だけ・seed で決まる。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import { getTorpedoDefenseParams, torpedoWakeVisible } from '../src/config/raid-data';
import { SeededRng } from '../src/core/rng';
import { createTorpedoState, launchTorpedo, stepTorpedo, torpedoParamsFromData, type TorpedoState } from '../src/core/torpedo';
import { TORPEDO_DEFENSE_SEED_OFFSET, createTorpedoDefense, markTorpedoDefense, stepTorpedoDefenseShip, torpedoDefenseEngagements, torpedoDefenseParamsFromData, type TorpedoDefenseParams } from '../src/core/torpedo-defense';
import { getTorpedoRecord } from '../src/config/game-data';

const P = getTorpedoDefenseParams(gameData);
const DT = 1 / 60;
const launch = gameData.hitRateModel.torpedo_launch;
const MK8 = torpedoParamsFromData(getTorpedoRecord(gameData, 'us_mk8'), launch.arming_distance_m, launch.erratic_period_s);
const TS = gameData.hitRateModel.world.time_scale;

/** 艦は原点。魚雷 n 本を南 rangeM（＋ i × gapM）から北（艦）へ */
function pool(n: number, rangeM: number, gapM = 0): TorpedoState[] {
  return Array.from({ length: n }, (_, i) => {
    const t = createTorpedoState();
    launchTorpedo(t, 0, rangeM + i * gapM, 0, false, false, 0, rangeM, 0);
    return t;
  });
}

describe('data（hit_rate_model.json の historical_mode.torpedo_defense）', () => {
  it('V-TD1 を通り、乱数の系列は seed+59・Mk 8 は雷跡が見える・電池の G7e は見えない', () => {
    expect(P.rangeM).toBeGreaterThan(0);
    expect(P.killRatePerS).toBeGreaterThan(0);
    expect(TORPEDO_DEFENSE_SEED_OFFSET).toBe(59);
    expect(torpedoWakeVisible(gameData, 'us_mk8')).toBe(true);
    expect(torpedoWakeVisible(gameData, 'de_g7e')).toBe(false);
  });
  it('壊した data は鍵を名指して止まる・倍率は率だけに掛かる', () => {
    const raw = (gameData.hitRateModel.historical_mode as unknown as Record<string, unknown>)['torpedo_defense'] as Record<string, unknown>;
    expect(() => torpedoDefenseParamsFromData({ ...raw, extra: 1 })).toThrow(/V-TD1.*鍵/);
    expect(() => torpedoDefenseParamsFromData({ ...raw, range_m: 0 })).toThrow(/V-TD1.*range_m/);
    expect(() => torpedoDefenseParamsFromData({ ...raw, source: 'historical' })).toThrow(/V-TD1.*source/);
    const twice = torpedoDefenseParamsFromData(raw, 2);
    expect(twice.killRatePerS).toBeCloseTo(P.killRatePerS * 2, 12);
    expect(twice.rangeM).toBe(P.rangeM);
  });
  it('口の数は軽い砲（夜間の有効射程が上限以下）の門数から: 駆逐艦 25mm × 4 → 2・扶桑型と最上 25mm × 8 → 4・軽い砲の無い輸送船は 0', () => {
    const of = (id: string): number => {
      const r = gameData.enemies.enemies.find((e) => e.id === id) as unknown as { guns: { count: number; effective_night_m: number }[] };
      return torpedoDefenseEngagements(P, r.guns.map((g) => ({ count: g.count, effectiveM: g.effective_night_m })));
    };
    expect([of('ijn_destroyer'), of('ijn_battleship_fuso'), of('ijn_cruiser_mogami'), of('ijn_transport'), of('ijn_subchaser')]).toEqual([2, 4, 4, 0, 1]);
  });
});

describe('規則', () => {
  const always: TorpedoDefenseParams = { ...P, killRatePerS: 1e9 };
  it('気づいていない艦・口の無い艦・印の無い（雷跡の見えない）魚雷・遠ざかる魚雷・射程の外の魚雷は撃たない', () => {
    const rng = new SeededRng(1);
    const mk = (): { st: ReturnType<typeof createTorpedoDefense>; t: TorpedoState[] } => {
      const t = pool(1, P.rangeM * 0.5);
      const st = createTorpedoDefense(always, 1, 1);
      markTorpedoDefense(st, 0, true);
      return { st, t };
    };
    const run = (st: ReturnType<typeof createTorpedoDefense>, t: TorpedoState[], aware: boolean, eng: number): number => {
      let k = 0;
      for (let i = 0; i < 600; i++) k += stepTorpedoDefenseShip(st, always, 0, eng, 0, 0, aware, t, DT, rng, null);
      return k;
    };
    let c = mk();
    expect(run(c.st, c.t, false, 2)).toBe(0);
    c = mk();
    expect(run(c.st, c.t, true, 0)).toBe(0);
    c = mk();
    markTorpedoDefense(c.st, 0, false);
    expect(run(c.st, c.t, true, 2)).toBe(0);
    c = mk();
    c.t[0]!.headingDeg = 180; // 南へ＝艦から遠ざかる
    expect(run(c.st, c.t, true, 2)).toBe(0);
    c = mk();
    c.t[0]!.y = P.rangeM * 1.2;
    expect(run(c.st, c.t, true, 2)).toBe(0);
    c = mk();
    expect(run(c.st, c.t, true, 2)).toBe(1);
    expect(c.t[0]!.active).toBe(false);
    expect(c.t[0]!.resolved).toBe(true);
  });

  it('準備の秒（reaction_s）の間は当たらず、撃つのは近い順に口の数だけ。壊した魚雷は fx に 1 回', () => {
    const t = pool(4, P.rangeM * 0.3, 50);
    const st = createTorpedoDefense(always, 1, 4);
    for (let i = 0; i < 4; i++) markTorpedoDefense(st, i, true);
    const rng = new SeededRng(1);
    const shot: number[] = [];
    const fx = { onTorpedoShotDown: (_s: number, i: number): number => shot.push(i) };
    const reactSteps = Math.ceil(P.reactionS / DT);
    for (let i = 0; i < reactSteps - 2; i++) expect(stepTorpedoDefenseShip(st, always, 0, 2, 0, 0, true, t, DT, rng, fx)).toBe(0);
    expect([...st.target.slice(0, 2)]).toEqual([0, 1]);
    for (let i = 0; i < 4; i++) stepTorpedoDefenseShip(st, always, 0, 2, 0, 0, true, t, DT, rng, fx);
    // 率が大きいので準備が明けたステップに近い 2 本、次のステップに残りの 2 本
    expect(shot).toEqual([0, 1, 2, 3]);
    expect(st.kills[0]).toBe(4);
    expect(t.every((x) => !x.active)).toBe(true);
  });

  it('近くから撃った魚雷は撃たれる間が短い: 壊される割合は発射の距離で増える（data の率・駆逐艦の口 2・1 本ずつ）', () => {
    const frac = (launchM: number): number => {
      let killed = 0;
      const n = 3000;
      const rng = new SeededRng(7 + TORPEDO_DEFENSE_SEED_OFFSET);
      for (let k = 0; k < n; k++) {
        const t = pool(1, launchM);
        const st = createTorpedoDefense(P, 1, 1);
        markTorpedoDefense(st, 0, true);
        // 艦に届く（50 m の内）まで
        while (t[0]!.active && t[0]!.y > 50) {
          stepTorpedo(t[0]!, MK8, DT * TS, DT);
          stepTorpedoDefenseShip(st, P, 0, 2, 0, 0, true, t, DT, rng, null);
        }
        if (!t[0]!.active) killed++;
      }
      return killed / n;
    };
    const near = frac(300);
    const mid = frac(700);
    const far = frac(1500);
    expect(near).toBeLessThan(mid);
    expect(mid).toBeLessThan(far);
    // 当たるはずの魚雷の約 1 割（まれ）: 射程の外から撃った 1 本で 5〜30%
    expect(far).toBeGreaterThan(0.05);
    expect(far).toBeLessThan(0.3);
  });

  it('同じ seed なら同じ結果（引くのは準備の後の撃っている口ごとに 1 ステップ 1 回）', () => {
    const once = (): number[] => {
      const t = pool(6, 900, 30);
      const st = createTorpedoDefense(P, 2, 6);
      for (let i = 0; i < 6; i++) markTorpedoDefense(st, i, true);
      const rng = new SeededRng(99);
      const out: number[] = [];
      for (let i = 0; i < 1200; i++) {
        for (const x of t) stepTorpedo(x, MK8, DT * TS, DT);
        for (let s = 0; s < 2; s++) stepTorpedoDefenseShip(st, P, s, 2, s * 200, 0, true, t, DT, rng, { onTorpedoShotDown: (_a, j) => void out.push(i * 10 + j) });
      }
      return out;
    };
    expect(once()).toEqual(once());
  });

  it('毎ステップの関数は確保しない（new・配列・オブジェクトのリテラルが create と data の読み出しの外に無い）・Math.random と平方根を使わない', () => {
    const src = readFileSync(join(__dirname, '..', 'src/core/torpedo-defense.ts'), 'utf8');
    const step = src.slice(src.indexOf('export function stepTorpedoDefenseShip'), src.indexOf('// ---------- data の読み出し'));
    expect(step).not.toMatch(/\bnew \w|= \[|=> \{|= \{/);
    expect(src).not.toMatch(/Math\.(random|sqrt|hypot)\b/);
    expect(src).not.toMatch(/from 'phaser'/);
  });
});
