// 殴り込みの魚雷艇のロケット弾（v0.14.0。ユーザーの要望 2027-01-02「５つ枠があるので、３つは既存の大型煙幕、MK13、機関で残り２つは耐久力上昇とあと一つあなたの方で考えてください」の、あと 1 つ）の世界の規則:
// 買っていない夜は持ち物が無く 1 ビットも同じ・開戦の 6 秒は撃たない・隊ごとの回数と冷却・旗艦は撃たない（勝ちは旗艦の撃沈だけ＝U-A11）・当たった護衛の灯と砲が止まる・人が乗っている隊は自分が撃った時だけ・
// 同じ種なら同じ夜・毎ステップ確保しない。絵と知らせは tests/raid-rocket-view。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import { raidSortieData } from '../src/config/raid-loadout';
import { validateRaid } from '../src/config/raid-data';
import { raidManualFire, raidManualGun } from '../src/core/raid-manual';
import { raidRocketCall, raidRocketFlash, raidShipSuppressed, RAID_SEED_BOAT_ROCKET, type RaidRockets } from '../src/core/raid-rockets';
import { RAID_END_NONE, RAID_FLAGSHIP, RAID_PH_ATTACK, RAID_PH_ORBIT, type RaidFx, type RaidShip, type RaidWorld } from '../src/core/raid-types';
import { raidSetManual } from '../src/core/raid-units';
import { createRaidWorld, stepRaidWorld } from '../src/core/raid-world';
import { stepRaidRockets } from '../src/core/raid-rocket-step';
import { SeededRng } from '../src/core/rng';
import { buildRaidSetup, raidForceOf } from '../src/systems/raid-setup';
import { fitSetup, fitWorld, put } from './raid-fittings-kit';

const LV = ['raid_pt_rocket', 'raid_pt_rocket_2', 'raid_pt_rocket_3'];
const upTo = (k: number): string[] => LV.slice(0, k);
const REAL_DT = 1 / 60;
const R3 = fitSetup(1, LV).rules.player.rockets;
const openS = fitSetup(1, LV).rules.enemy.openFireS;

interface Salvo { readonly squad: number; readonly aim: number; readonly t: number }
interface Seen { readonly salvos: Salvo[]; launched: number; readonly impacts: [number, boolean][]; readonly hushed: [number, number][] }
/** 出来事を覚える口を付けた世界（1 ステップずつ進める試し用） */
function watched(stage: number, ids: readonly string[], squads: number, seed = 3, doctrine = 'auto'): { w: RaidWorld; seen: Seen } {
  const seen: Seen = { salvos: [], launched: 0, impacts: [], hushed: [] };
  const w: RaidWorld = createRaidWorld(fitSetup(stage, ids), raidForceOf(squads, 0, doctrine), seed, {
    onRocketSalvo: (squad: number, aim: number) => void seen.salvos.push({ squad, aim, t: w.nowS }),
    onRocketLaunch: () => void seen.launched++,
    onRocketImpact: (ship: number, _x: number, _y: number, hit: boolean) => void seen.impacts.push([ship, hit]),
    onShipSuppressed: (ship: number, squad: number) => void seen.hushed.push([ship, squad]),
    onShellFire() {}, onShellImpact() {}, onTorpedoLaunch() {}, onTorpedoHit() {}, onUnitSunk() {}, onShipSinking() {}, onTorpedoShot() {}, onTorpedoShotDown() {},
  } as unknown as RaidFx);
  return { w, seen };
}
/** 世界は止めたまま、ロケット弾の 1 ステップだけを s 実秒ぶん進める（隊と艦は動かない＝決まりだけを見る） */
function rocketsFor(w: RaidWorld, s: number): void {
  for (let k = 0; k < Math.round(s / REAL_DT); k++) {
    w.nowS += REAL_DT;
    stepRaidRockets(w, w.rockets!, REAL_DT * w.setup.timeScale, REAL_DT);
  }
}
/** 第 1 隊を艇首 0 度で原点の近くに、護衛 ship を前方 rangeM に止めて置く（ほかの護衛は遠くへ）。見つかっている・撃つ段 */
function stage(w: RaidWorld, ships: readonly (readonly [number, number])[], squad = 0): void {
  for (const s of w.ships) put(s, 12000, 200 + s.index * 100, 90, 0);
  for (const [i, rangeM] of ships) put(w.ships[i]!, 3000 + i * 60, 8000 - rangeM, 90, 0);
  const sq = w.squads[squad]!;
  sq.boats.forEach((b, i) => Object.assign(b.state, { x: 3000 + i * 60, y: 8000 + i * 60, headingDeg: 0, speedMps: 0 }));
  sq.detected = true;
  sq.phase = RAID_PH_ATTACK;
  w.nowS = openS;
}
const aimsOf = (rk: RaidRockets): number[] => [...new Set([...rk.aim].filter((a) => a >= 0))];

describe('買っていない夜', () => {
  it('持ち物は null・乱数を引かない・人の求めも止まっているかの問いも何もしない。規則の値（回数 0・秒 0）は Boot の検査が見る', () => {
    const w = fitWorld(10, [], [0, 0], 5, 4);
    expect(w.rockets).toBeNull();
    raidRocketCall(w, 0);
    expect([raidShipSuppressed(w, 1), raidRocketFlash(w, 0)]).toEqual([false, false]);
    expect(w.setup.rules.player.rockets).toMatchObject({ salvos: 0, suppressS: 0 });
    const raid = structuredCloneOf(gameData.raid) as { player: { rockets: Record<string, unknown> } };
    raid.player.rockets['suppress_s'] = 5;
    expect(() => validateRaid({ ...gameData, raid } as unknown as typeof gameData)).toThrow('salvos と suppress_s は両方 0 か両方正');
  });
  it('買った夜も、初めて撃つまでは買っていない夜と同じ世界（撃つ前の乱数・位置・船体）', () => {
    const a = fitWorld(10, [], [0], 7, 4);
    const b = fitWorld(10, LV, [0], 7, 4);
    while (b.rockets!.salvosFired === 0 && stepRaidWorld(b) === RAID_END_NONE) {
      if (b.rockets!.salvosFired > 0) break;
      stepRaidWorld(a);
    }
    expect(b.rockets!.salvosFired).toBeGreaterThan(0);
    expect(b.nowS).toBeGreaterThan(openS);
    expect(a.ships.map((s) => [s.hullHp, s.hitsTaken])).toEqual(b.ships.map((s) => [s.hullHp, s.hitsTaken]));
    stepRaidWorld(a); // 同じステップへ（このステップで撃ち始めた弾はまだ何も変えていない）
    expect(a.boats.map((x) => [x.state.x, x.state.y, x.damage.hp])).toEqual(b.boats.map((x) => [x.state.x, x.state.y, x.damage.hp]));
    expect(a.rng.lookout.next()).toBe(b.rng.lookout.next());
  });
});

describe('撃つ決まり', () => {
  it('開戦の撃たない間（ユーザーの決め U-A26 の 6 秒）は撃たない・その秒から撃つ。隊長艇の距離の内・艇首の側の護衛だけで、旗艦は撃たない', () => {
    const { w, seen } = watched(1, LV, 1);
    stage(w, [[RAID_FLAGSHIP, 700], [1, 900]]);
    w.nowS = openS - 1;
    rocketsFor(w, 0.9);
    expect(seen.salvos).toEqual([]);
    rocketsFor(w, 0.2);
    expect(seen.salvos.map((s) => [s.squad, s.aim])).toEqual([[0, 1]]);
    for (const [ships, why] of [[[[RAID_FLAGSHIP, 700]], '旗艦だけ'], [[[1, R3.rangeM + 30]], '遠い'], [[[1, -600]], '後ろ']] as [[number, number][], string][]) {
      const o = watched(1, LV, 1);
      stage(o.w, ships);
      rocketsFor(o.w, 3);
      expect(o.seen.salvos, why).toEqual([]);
      expect(o.w.rockets!.salvosLeft[0], `${why}: 回数は減らない`).toBe(3);
    }
  });
  it('見つかっていない隊・陽動の輪の隊は撃たない（黙って寄る隊の居場所をばらさない・敵の目を引くのが役目）', () => {
    for (const set of [(w: RaidWorld) => (w.squads[0]!.detected = false), (w: RaidWorld) => (w.squads[0]!.phase = RAID_PH_ORBIT)]) {
      const { w, seen } = watched(1, LV, 1);
      stage(w, [[1, 900]]);
      set(w);
      rocketsFor(w, 3);
      expect(seen.salvos).toEqual([]);
    }
  });
  it('1 回で隊の 3 隻がそれぞれ 8 発。護衛が 1 隻なら 3 隻とも同じ艦へ・3 隻いれば別々の艦へ分かれる', () => {
    const one = watched(1, LV, 1);
    stage(one.w, [[1, 1500]]); // 僚艇は 1,600 m より少し遠くてもいっしょに撃つ
    rocketsFor(one.w, 2);
    expect([one.seen.salvos.length, one.seen.launched, aimsOf(one.w.rockets!)]).toEqual([1, 3 * R3.rounds, [1]]);
    const three = watched(1, LV, 1);
    stage(three.w, [[1, 900], [2, 950], [3, 1000]]);
    rocketsFor(three.w, 0.1);
    expect(aimsOf(three.w.rockets!).sort()).toEqual([1, 2, 3]);
  });
  it('1 夜の回数は段の数まで・次までは冷却の秒。止まっている艦へは重ねて撃たない', () => {
    for (const k of [1, 2, 3]) {
      const { w, seen } = watched(1, upTo(k), 1);
      stage(w, [[1, 900]]);
      rocketsFor(w, 120);
      expect(seen.salvos.length, `Lv${k}`).toBe(k);
      seen.salvos.slice(1).forEach((s, i) => expect(s.t - seen.salvos[i]!.t).toBeGreaterThanOrEqual(R3.cooldownS));
      expect([w.rockets!.salvosLeft[0], w.rockets!.launched]).toEqual([0, k * 3 * R3.rounds]);
    }
    const { w, seen } = watched(1, LV, 2);
    stage(w, [[1, 900]], 0);
    w.rockets!.suppressedUntilS[1] = Infinity;
    rocketsFor(w, 5);
    expect(seen.salvos).toEqual([]);
  });
  it('人が乗っている隊は、見つかっていても自分では撃たない。魚雷を撃つか機銃を押すと撃つ（近くに護衛がいなければ、いる所まで押し続けた時に）', () => {
    for (const act of [raidManualGun, (w: RaidWorld, i: number): number => raidManualFire(w, i, 1)]) {
      const { w, seen } = watched(1, LV, 1);
      stage(w, [[1, 900]]);
      raidSetManual(w, 0, true);
      w.squads[0]!.detected = true;
      rocketsFor(w, 3);
      expect(seen.salvos).toEqual([]);
      expect(act(w, 0)).toBe(3);
      rocketsFor(w, 0.1);
      expect(seen.salvos.length).toBe(1);
    }
    const { w, seen } = watched(1, LV, 1);
    stage(w, [[1, 3000]]);
    raidSetManual(w, 0, true);
    raidManualGun(w, 0);
    rocketsFor(w, 1);
    expect(seen.salvos).toEqual([]);
    put(w.ships[1]!, 3000, 7000, 90, 0);
    rocketsFor(w, 1);
    expect(seen.salvos, '求めは取っておかない').toEqual([]);
    raidManualGun(w, 0);
    rocketsFor(w, 0.1);
    expect(seen.salvos.length).toBe(1);
  });
  it('撃つ艇は機銃と同じ閃光で見つかる。絵は機銃の曳光弾を出さない（raidRocketFlash）・機銃も撃てば出す', () => {
    const { w } = watched(1, LV, 1);
    stage(w, [[1, 900]]);
    rocketsFor(w, 0.5);
    const hold = w.setup.rules.doctrines.decoy.flashHoldS;
    expect(w.squads[0]!.boats.map((b) => b.flashLeftS)).toEqual([hold, hold, hold]);
    expect(raidRocketFlash(w, 0)).toBe(true);
    raidSetManual(w, 0, true);
    raidManualFire(w, 0, 1); // 魚雷だけなら曳光弾は出さない
    expect(raidRocketFlash(w, 0)).toBe(true);
    raidManualGun(w, 0); // 斉射の途中でも（［機銃］を押すとロケット弾も出る＝押し始めの 1 秒ほどがいつもここ）
    rocketsFor(w, 0.1);
    expect([w.rockets!.roundsLeft[0]! > 0, raidRocketFlash(w, 0)]).toEqual([true, false]);
  });
});

describe('当たった護衛', () => {
  const hitOne = (k: number): { w: RaidWorld; s: RaidShip } => {
    const { w } = watched(1, upTo(k), 1);
    stage(w, [[1, 600]]);
    const s = w.ships[1]!;
    while (w.rockets!.hits === 0 && w.nowS < 30) rocketsFor(w, REAL_DT);
    expect(w.rockets!.hits).toBeGreaterThan(0);
    return { w, s };
  };
  it('船体を 1 発 damage だけ削り、灯と砲が段の秒だけ止まる（Lv1・2・3 で 4・5・6 秒）。旗艦の本数は動かない', () => {
    [4, 5, 6].forEach((sec, i) => {
      const { w, s } = hitOne(i + 1);
      expect(s.hullHp).toBe(s.kit.hullHp - w.rockets!.hits * R3.damage);
      expect(w.rockets!.suppressedUntilS[1]! - w.nowS).toBeCloseTo(sec, 9);
      expect([w.rockets!.suppressions, w.ships[RAID_FLAGSHIP]!.hitsTaken, w.flagGunTorpedoes]).toEqual([1, 0, 0]);
    });
  });
  it('止まっている間は探照灯が消え、星弾も弾も魚雷への射撃も出ず、終われば点灯の遅れの後にまた照らして撃つ', () => {
    const w = fitWorld(1, LV, [], 4, 1);
    const s = w.ships[1]!;
    const b = w.squads[0]!.boats[0]!;
    const hp = b.damage.hp;
    for (const o of w.ships) if (o.index > 1) o.sinking = true;
    const hold = (): void => {
      for (const x of w.boats) Object.assign(x.state, { x: s.state.x, y: s.state.y + 1200, headingDeg: 90, speedMps: 0 });
      for (const x of w.boats) x.damage.hp = hp;
      b.flashLeftS = 1;
      w.rockets!.salvosLeft.fill(0);
    };
    const active = (): number => s.gunnery.shells.filter((x) => x.active).length;
    while (w.nowS < 30 && !s.gunnery.light.on) { hold(); stepRaidWorld(w); }
    expect(s.gunnery.light.on).toBe(true);
    w.rockets!.suppressedUntilS[1] = w.nowS + 6;
    const t0 = w.nowS;
    let lit = 0;
    let fresh = 0;
    let was = active();
    while (w.nowS < t0 + 5.9) {
      hold();
      stepRaidWorld(w);
      if (s.gunnery.light.on) lit++;
      if (active() > was) fresh++;
      was = active();
    }
    expect([lit, fresh]).toEqual([0, 0]);
    while (w.nowS < t0 + 12 && !s.gunnery.light.on) { hold(); stepRaidWorld(w); }
    expect(s.gunnery.light.on).toBe(true);
    expect(w.nowS - t0).toBeGreaterThan(6);
    expect(w.nowS - t0).toBeLessThan(6 + s.kit.gunnery.searchlight.onDelayS + 1);
  });
  it('沈んだ護衛は黙らせた数に入らない・護衛の撃沈に数える', () => {
    const { w, seen } = watched(1, LV, 1);
    stage(w, [[1, 600]]);
    w.ships[1]!.hullHp = 1;
    rocketsFor(w, 4);
    expect([w.ships[1]!.sinking, w.escortsSunk, seen.hushed.length]).toEqual([true, 1, 0]);
    expect(w.end).toBe(RAID_END_NONE);
  });
});

describe('一夜の通し', () => {
  const run = (seed: number, ids: readonly string[] = LV): { w: RaidWorld; seen: Seen } => {
    const o = watched(5, ids, 4, seed);
    const arrays = [o.w.rockets!.shells, o.w.rockets!.suppressedUntilS, o.w.rockets!.aim];
    const n = o.w.rockets!.shells.length;
    while (stepRaidWorld(o.w) === RAID_END_NONE);
    expect([o.w.rockets!.shells, o.w.rockets!.suppressedUntilS, o.w.rockets!.aim].every((a, i) => a === arrays[i])).toBe(true);
    expect(o.w.rockets!.shells).toHaveLength(n); // 枠は作る時だけ（艇 × 1 回の発）
    expect(n).toBe(o.w.boats.length * R3.rounds);
    return o;
  };
  const key = (o: { w: RaidWorld; seen: Seen }): string => JSON.stringify([o.seen, o.w.end, o.w.steps, o.w.rockets!.hits, o.w.ships.map((s) => [s.state.x, s.hullHp]), o.w.boats.map((b) => [b.state.x, b.damage.hp]), o.w.rockets!.rng.next()]);
  it('同じ種は同じ夜・違う種は違う夜。隊ごとの回数・冷却・開戦の 6 秒・旗艦を撃たない決まりは通しでも守る', () => {
    const a = run(3);
    expect(key(run(3))).toBe(key(a));
    expect(key(run(4))).not.toBe(key(a));
    let hits = 0;
    for (const seed of [3, 4, 5]) {
      const { w, seen } = run(seed);
      hits += w.rockets!.hits;
      expect(seen.salvos.every((s) => s.t >= openS && s.aim !== RAID_FLAGSHIP)).toBe(true);
      expect(seen.impacts.every(([ship]) => ship !== RAID_FLAGSHIP)).toBe(true);
      for (let q = 0; q < 4; q++) {
        const mine = seen.salvos.filter((s) => s.squad === q);
        expect(mine.length).toBeLessThanOrEqual(3);
        mine.slice(1).forEach((s, i) => expect(s.t - mine[i]!.t).toBeGreaterThanOrEqual(R3.cooldownS));
      }
      expect(seen.salvos.length).toBe(w.rockets!.salvosFired);
      expect(seen.launched).toBe(w.rockets!.launched);
      expect(seen.hushed.length).toBe(w.rockets!.suppressions);
    }
    expect(hits).toBeGreaterThan(0);
  }, 120_000);
  it('乱数は seed + 68 だけ（1 発 2 回）', () => {
    const { w } = watched(1, LV, 1, 21);
    stage(w, [[1, 900]]);
    rocketsFor(w, 2);
    const r = new SeededRng((21 + RAID_SEED_BOAT_ROCKET) >>> 0);
    for (let i = 0; i < w.rockets!.launched * 2; i++) r.next();
    expect(w.rockets!.rng.next()).toBe(r.next());
  });
});

describe('§7・版の形', () => {
  const step = readFileSync(new URL('../src/core/raid-rocket-step.ts', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  it('毎ステップの関数は確保しない（new・配列・オブジェクト・閉包が無い）・Math.random を使わない・乱数は rk.rng だけ', () => {
    const body = step.slice(step.indexOf('function squadEngaged'));
    expect(body.length).toBeGreaterThan(2000);
    expect(body).not.toMatch(/\bnew\b|=>|[=(,:]\s*\[|\.\.\.|Math\.random|w\.rng/);
    expect(body.replace(/const \{[^}]*\} = rk\.shells\[slot\]!/, '')).not.toMatch(/[=(,:]\s*\{/); // 分割代入は確保しない
  });
  it('出撃の写し: 段の値だけが替わり、弾と距離と冷却は raid.json のまま', () => {
    const base = validateRaid(gameData).player.rockets;
    LV.forEach((_, i) => expect(buildRaidSetup(raidSortieData(gameData, upTo(i + 1)), 1).rules.player.rockets).toEqual({ ...base, salvos: i + 1, suppressS: 4 + i }));
  });
});

/** data の深い写し（JSON だけの物） */
function structuredCloneOf<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}
