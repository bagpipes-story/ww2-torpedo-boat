// v0.9.1 IP2（実機 2 回目のユーザーの要望 2026-12-01 の 4 つ）: (1) 炎上（中破＝沈む溜まりの半分）と撃沈が離れる（炎上から 5 秒の内に沈む夜は少ない・沈む文に「炎上」を入れない）、
// (2) 中破の煙の点（core/damage-smoke。沈む本数 2 以上で命中が半分以上・輸送船は砲の炎上）と絵だけの揺れ（乱数を引かない hash）、(3) 輸送船の近くの機銃（enemies.json の close_guns・
// config/transport-mg-data・core/gunnery の firesWhenSighted と minDispersionM。300 m の内で見つけていれば照らされなくても撃つ・撃つまで乱数を引かない・煙幕への乱射はしない・
// ほかの砲は今のまま）、(4) 艦を撃っている状態の文は無い（tests/arms-lines）。
import { describe, expect, it } from 'vitest';
import { gameData, getPrototypeMission } from '../src/config/game-data';
import { GUNFIRE_BLAST_JA, GUNFIRE_BURNT_JA, GUNFIRE_FIRE_JA } from '../src/config/gunfire-hud-config';
import { getBoatShipEffective, getLoadout } from '../src/config/loadout-data';
import { FIXED_STEP_S } from '../src/config/step-config';
import { getTransportCloseGuns, withCloseGuns } from '../src/config/transport-mg-data';
import type { BoatState } from '../src/core/boat-motion';
import { damageSmokeAlpha, damageSmokeRadiusM, smokeHash01, torpedoHalfDamaged } from '../src/core/damage-smoke';
import { createGunBattery, stepGunBatteryOf, type GunEvents } from '../src/core/gun-battery';
import { createGunneryState, updateGuns, type GunneryParams } from '../src/core/gunnery';
import { createMagazine, magazineSpend, magazineTick } from '../src/core/magazine';
import { SeededRng } from '../src/core/rng';
import { createSmokeBarrageState, smokeBarrageParamsFromData, stepSmokeBarrage, type SmokeBarrageDataRecord } from '../src/core/smoke-barrage';
import { TG_NONE, TRANSPORT_GUNFIRE_SEED_OFFSET, createTransportGunfire, hitTransportWithGun, transportGunfireParamsFromData } from '../src/core/transport-gunfire';
import { buildWorldSetup } from '../src/systems/world-setup';
import { code, scanAllocations } from './core-rules-kit';

type Rec = Record<string, unknown>;
const rec = (id: string): Rec => gameData.enemies.enemies.find((e) => e.id === id) as unknown as Rec;
const rngState = (r: SeededRng): number => (r as unknown as { state: number }).state;
const S02 = buildWorldSetup(gameData, 'us_02');
const CLOSE = getTransportCloseGuns(gameData, 'ijn_transport');

describe('(1) 炎上と撃沈が離れる', () => {
  const P = transportGunfireParamsFromData(rec('ijn_transport')['gun_sinking'], 'ijn_transport')!;
  const gun = getLoadout(gameData, getPrototypeMission(gameData, 'us_02')).gun!;
  const eff = getBoatShipEffective(gameData, 'us_elco80');
  /** 止まった Elco 80 が d m 先の輸送船の舷側を押し続ける（scripts/transport-gunfire-sim の縮小）: 炎上の秒と沈んだ秒 */
  const night = (d: number, seed: number): [number, number] => {
    const hs = S02.transport!.spec.hitScale;
    const g = createGunBattery(gun, 64);
    const mag = createMagazine(gun.magazine!);
    const rng = new SeededRng((seed + 25) >>> 0);
    const trng = new SeededRng((seed + TRANSPORT_GUNFIRE_SEED_OFFSET) >>> 0);
    const st = createTransportGunfire();
    const boat: BoatState = { x: 0, y: 0, headingDeg: 90, speedMps: 0 };
    const ship: BoatState = { x: 0, y: -d, headingDeg: 90, speedMps: 0 };
    let t = 0;
    let fireS = NaN;
    const ev: GunEvents = { onFire: () => {}, onMiss: () => {}, onHit: (_i, gi) => { if (eff[gi] && hitTransportWithGun(st, P, gun.groups[gi]!.damage, d, trng) !== TG_NONE && Number.isNaN(fireS)) fireS = t; } };
    while (st.sunkBy === TG_NONE && t < 600) {
      t += FIXED_STEP_S;
      magazineTick(mag, gun.magazine!, FIXED_STEP_S);
      const before = g.shots;
      stepGunBatteryOf(g, gun, boat, 'stop', mag.reloadLeftS <= 0, true, [ship], () => true, () => false, (S02.transport!.spec.lengthM * hs) / 2, (S02.transport!.spec.beamM * hs) / 2, Infinity, rng, FIXED_STEP_S, FIXED_STEP_S * S02.timeScale, ev);
      magazineSpend(mag, gun.magazine!, g.shots - before);
    }
    return [fireS, t];
  };
  it('300 m: 沈むまで平均 45〜62 秒、炎上は沈む溜まりの半分（約 30 秒）、炎上から 5 秒の内に沈む夜は 60 夜で 4 以下', () => {
    let sum = 0;
    let quick = 0;
    let fire = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const [f, s] = night(300, seed);
      sum += s;
      fire += f;
      if (s - f <= 5) quick++;
    }
    expect(sum / 60).toBeGreaterThan(45);
    expect(sum / 60).toBeLessThan(62);
    expect(fire / 60).toBeGreaterThan(25);
    expect(quick).toBeLessThanOrEqual(4);
  });
  it('沈む文に「炎上」を入れない（前の「輸送船が炎上して沈む！ 撃沈」は炎上と撃沈が同じ行に出た）', () => {
    expect(GUNFIRE_FIRE_JA).toContain('炎上');
    expect(GUNFIRE_BLAST_JA).not.toContain('炎上');
    expect(GUNFIRE_BURNT_JA).not.toContain('炎上');
  });
});

describe('(2) 中破の煙', () => {
  it('中破の点: 沈む本数 2 以上で命中が半分以上（駆逐艦 1/2・重巡 2/3・戦艦 3/6）。1 本で沈む艦は魚雷では中破にならない', () => {
    expect([0, 1].map((h) => torpedoHalfDamaged(h, 2))).toEqual([false, true]);
    expect([1, 2].map((h) => torpedoHalfDamaged(h, 3))).toEqual([false, true]);
    expect([2, 3].map((h) => torpedoHalfDamaged(h, 6))).toEqual([false, true]);
    expect([0, 1].map((h) => torpedoHalfDamaged(h, 1))).toEqual([false, false]);
    const hits = (id: string): number => rec(id)['torpedo_hits_to_sink'] as number;
    expect(['ijn_destroyer', 'ijn_cruiser_mogami', 'ijn_battleship_fuso'].map(hits)).toEqual([2, 3, 6]);
  });
  it('揺れは決まった hash（同じ数なら同じ値・0〜1）。半径は膨らみ、α は上がって下がり、見えない持ち主の玉は 0.3 秒で消える', () => {
    const v = [0, 1, 2, 3, 1 << 20, 12345].map(smokeHash01);
    expect(v).toEqual([0, 1, 2, 3, 1 << 20, 12345].map(smokeHash01));
    expect(v.every((x) => x >= 0 && x < 1)).toBe(true);
    expect(new Set(v).size).toBe(v.length);
    expect(damageSmokeRadiusM(0, 9, 40)).toBe(9);
    expect(damageSmokeRadiusM(1, 9, 40)).toBe(40);
    expect(damageSmokeAlpha(0, 0.6, 0.12, 0, 0.3)).toBe(0);
    expect(damageSmokeAlpha(0.12, 0.6, 0.12, 0, 0.3)).toBeCloseTo(0.528, 9);
    expect(damageSmokeAlpha(1, 0.6, 0.12, 0, 0.3)).toBe(0);
    expect(damageSmokeAlpha(0.5, 0.6, 0.12, 0.3, 0.3)).toBe(0);
  });
  it('絵だけ: 世界の乱数・Math.random を使わず、update で確保しない（core と systems の持ち主）', () => {
    for (const f of ['src/core/damage-smoke.ts', 'src/systems/damage-smoke-fx.ts', 'src/assets/damage-smoke-art.ts']) {
      expect(code(f), f).not.toMatch(/Math\.random|SeededRng|new SeededRng/);
    }
    expect(scanAllocations('src/core/damage-smoke.ts', []).bad).toEqual([]);
    expect(scanAllocations('src/systems/damage-smoke-fx.ts', ['constructor', 'of', 'destroy']).bad).toEqual([]);
    expect(code('src/config/damage-smoke-art-config.ts')).not.toMatch(/^import /m);
  });
});

describe('(3) 輸送船の近くの機銃', () => {
  it('data: ijn_transport の close_guns は 13mm 2 挺・有効 300 m・照らされなくても撃つ印と最小散布つき（setup の砲には入らない＝snapshot は今のまま）', () => {
    expect(CLOSE.map((g) => [g.id, g.count, g.effectiveM, g.roundsPerMinPerGun, g.damage, g.dispersionM, g.minDispersionM, g.firesWhenSighted])).toEqual([['mg_13mm', 2, 300, 100, 2, 45, 36, true]]);
    expect(S02.transport!.gunnery.guns.map((g) => g.id)).toEqual(['deck_gun_76mm']);
    expect(gameData.enemies.enemies.filter((e) => (e as unknown as Rec)['close_guns'] !== undefined).map((e) => e.id)).toEqual(['ijn_transport']);
    const t = withCloseGuns(S02.transport!, CLOSE);
    expect(t.gunnery.guns.map((g) => g.id)).toEqual(['deck_gun_76mm', 'mg_13mm']);
    expect(withCloseGuns(S02.transport!, [])).toBe(S02.transport!);
    expect(getTransportCloseGuns(gameData, 'ijn_destroyer')).toEqual([]);
  });
  const P: GunneryParams = withCloseGuns(S02.transport!, CLOSE).gunnery;
  /** 輸送船（北向きで止まる）から東 d m の止まった自艇へ、lit（照らされた）・sighted（見つけていて煙幕なし）で sec 秒。戻りは砲ごとの発と乱数の状態 */
  const run = (d: number, lit: boolean, sighted: boolean, sec = 10): { shots: number[]; rng: number } => {
    const g = createGunneryState(P, 64, 0);
    g.illuminated = lit;
    const rng = new SeededRng(7);
    const ship: BoatState = { x: 0, y: 0, headingDeg: 0, speedMps: 0 };
    const boat: BoatState = { x: d, y: 0, headingDeg: 0, speedMps: 0 };
    const shots = [0, 0];
    const ev = { onFire: (i: number) => shots[i]!++, onImpact: () => {} };
    for (let t = 0; t < sec; t += FIXED_STEP_S) updateGuns(g, ship, boat, true, S02.boatHalfLengthM, S02.boatHalfBeamM, P, rng, FIXED_STEP_S, FIXED_STEP_S * S02.timeScale, ev, sighted);
    return { shots, rng: rngState(rng) };
  };
  it('300 m の内で見つけていれば照らされなくても機銃だけ撃つ・300 m の外や見つけていない間は撃たず乱数も引かない・76mm は今どおり照らされた時だけ', () => {
    const r0 = rngState(new SeededRng(7));
    expect(run(250, false, false).shots).toEqual([0, 0]);
    expect(run(250, false, false).rng).toBe(r0);
    expect(run(350, false, true).shots).toEqual([0, 0]);
    expect(run(350, false, true).rng).toBe(r0);
    const near = run(250, false, true);
    expect(near.shots[0]).toBe(0);
    expect(near.shots[1]).toBeGreaterThan(25); // 2 挺 × 100 発/分 × 10 秒 ≒ 33
    const lit = run(250, true, false);
    expect(lit.shots[0]).toBeGreaterThan(0);
    expect(lit.shots[1]).toBeGreaterThan(25); // 照らされていれば今の砲の規則でも撃つ
    expect(run(1000, true, true).shots[1]).toBe(0);
  });
  it('印の無い砲は sighted を読まない（今の砲の判断と乱数の引き方は同じ）', () => {
    const g0 = createGunneryState(S02.transport!.gunnery, 64, 0);
    const g1 = createGunneryState(S02.transport!.gunnery, 64, 0);
    const a = new SeededRng(3);
    const b = new SeededRng(3);
    const ship: BoatState = { x: 0, y: 0, headingDeg: 0, speedMps: 0 };
    const boat: BoatState = { x: 800, y: 0, headingDeg: 0, speedMps: 0 };
    let n0 = 0;
    let n1 = 0;
    for (let t = 0; t < 20; t += FIXED_STEP_S) {
      updateGuns(g0, ship, boat, true, 12, 3, S02.transport!.gunnery, a, FIXED_STEP_S, FIXED_STEP_S * 5, { onFire: () => n0++, onImpact: () => {} });
      updateGuns(g1, ship, boat, true, 12, 3, S02.transport!.gunnery, b, FIXED_STEP_S, FIXED_STEP_S * 5, { onFire: () => n1++, onImpact: () => {} }, true);
    }
    expect([n0, n1, rngState(a)]).toEqual([0, 0, rngState(b)]);
  });
  it('煙幕への乱射は近くの機銃を使わない（乱射の弾と乱数は v0.8.4 の砲のまま）', () => {
    const hb = (gameData.hitRateModel as unknown as { historical_mode: { smoke_barrage: SmokeBarrageDataRecord } }).historical_mode.smoke_barrage;
    const bp = smokeBarrageParamsFromData(hb);
    const fire = (gp: GunneryParams): number[] => {
      const b = createSmokeBarrageState(gp.guns.length, 64);
      const g = createGunneryState(gp, 64, 0);
      const rng = new SeededRng(5);
      const ship: BoatState = { x: 0, y: 0, headingDeg: 0, speedMps: 0 };
      const boat: BoatState = { x: 200, y: 0, headingDeg: 0, speedMps: 0 };
      const by = [0, 0];
      stepSmokeBarrage(b, bp, gp, g, ship, boat, true, false, true, false, null, rng, FIXED_STEP_S, { onFire: (i) => by[i]!++ }); // 見つけて最後に見た点を持つ
      for (let t = 0; t < 30; t += FIXED_STEP_S) stepSmokeBarrage(b, bp, gp, g, ship, boat, true, true, true, false, null, rng, FIXED_STEP_S, { onFire: (i) => by[i]!++ });
      return [...by, rngState(rng)];
    };
    const base = fire(S02.transport!.gunnery);
    const withMg = fire(P);
    expect(base[0]).toBeGreaterThan(0);
    expect(withMg).toEqual(base); // 76mm の乱射の発と乱数は同じ・機銃（添字 1）は 0
  });
  it('貧弱: 止まった Elco 80 が舷側 250 m で 50 秒撃たれても HP の減りは平均 12〜35（沈まない）', () => {
    let loss = 0;
    for (let seed = 1; seed <= 80; seed++) {
      const g = createGunneryState(P, 64, 90);
      const rng = new SeededRng((seed + 1) >>> 0);
      const ship: BoatState = { x: 0, y: -250, headingDeg: 90, speedMps: 0 };
      const boat: BoatState = { x: 0, y: 0, headingDeg: 90, speedMps: 0 };
      let hp = 100;
      const ev = { onFire: () => {}, onImpact: (gi: number, _x: number, _y: number, hit: boolean) => { if (hit) hp -= P.guns[gi]!.damage; } };
      for (let t = 0; t < 50; t += FIXED_STEP_S) updateGuns(g, ship, boat, true, S02.boatHalfLengthM, S02.boatHalfBeamM, P, rng, FIXED_STEP_S, FIXED_STEP_S * S02.timeScale, ev, true);
      loss += 100 - hp;
    }
    expect(loss / 80).toBeGreaterThan(12);
    expect(loss / 80).toBeLessThan(35);
  });
  it('世界: 近くの機銃は world-enemies が隊の輸送船にだけ足す・EnemyFire は見つけていて煙幕に遮られていない時を渡す', () => {
    expect(code('src/systems/world-enemies.ts')).toContain('withCloseGuns(s.transport, getTransportCloseGuns(data, s.transport.enemyId))');
    expect(code('src/systems/enemy-fire.ts')).toContain('this.events, detected && !losBlocked);');
    expect(code('src/core/smoke-barrage.ts')).toContain('if (gun.firesWhenSighted === true) continue;');
  });
});
