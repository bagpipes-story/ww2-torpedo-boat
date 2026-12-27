// v0.9.1 IP1（実機 1 回目のユーザーの要望 2026-12-01「機関砲で撃ち続けたら輸送船なら燃料誘爆か、機関部炎上などで沈められるように」・答え「積んでいれば常に（推奨）」）:
// core/transport-gunfire の規則（溜まり・距離の倍率・炎上・誘爆の確率の曲線・天井・seed+50 の決定性・引く回数）と data（enemies.json の ijn_transport の gun_sinking・
// boats.json と store.json の重い組の ship_effective）、世界の側（systems/arms-step の tgun）: 軽い組と輸送船でない艦は効かない・沈む口は 1 回・作らない世界は系列も作らない。
// 模擬の表（scripts/transport-gunfire-sim と同じ回し方の縮小）: 止まった Elco 80 が 300 m で 40〜70 秒・500 m・600 m は明らかに遅い。
import { describe, expect, it } from 'vitest';
import { gameData, getPrototypeMission } from '../src/config/game-data';
import { getBoatShipEffective, getLoadout } from '../src/config/loadout-data';
import { FIXED_STEP_S } from '../src/config/step-config';
import { ST_SHIP } from '../src/core/arms-cue';
import type { BoatState } from '../src/core/boat-motion';
import { createGunBattery, stepGunBatteryOf, type GunBatteryParams, type GunEvents } from '../src/core/gun-battery';
import { createMagazine, magazineSpend, magazineTick } from '../src/core/magazine';
import { createInputState } from '../src/core/input-state';
import { SeededRng } from '../src/core/rng';
import {
  TG_BLAST,
  TG_BURNT,
  TG_FIRE,
  TG_NONE,
  TRANSPORT_GUNFIRE_SEED_OFFSET,
  createTransportGunfire,
  hitTransportWithGun,
  transportBlastChance,
  transportDamageFactor,
  transportGunfireParamsFromData,
  type TransportGunfireParams,
} from '../src/core/transport-gunfire';
import { ArmsStep, type ArmsWorld } from '../src/systems/arms-step';
import { buildWorldSetup } from '../src/systems/world-setup';
import { code, imports, scanAllocations } from './core-rules-kit';

type Rec = Record<string, unknown>;
const rec = (id: string): Rec => gameData.enemies.enemies.find((e) => e.id === id) as unknown as Rec;
const P: TransportGunfireParams = transportGunfireParamsFromData(rec('ijn_transport')['gun_sinking'], 'ijn_transport')!;
const rngState = (r: SeededRng): number => (r as unknown as { state: number }).state;

describe('data: 輸送船の gun_sinking と重い組の印', () => {
  it('ijn_transport だけが gun_sinking を持つ（駆逐艦・巡洋艦・戦艦・駆潜艇・大発・PT・機は持たない＝今どおり砲で沈まない）', () => {
    const with_ = gameData.enemies.enemies.filter((e) => (e as unknown as Rec)['gun_sinking'] !== undefined).map((e) => e.id);
    expect(with_).toEqual(['ijn_transport']);
    expect(P).toEqual({ fireDamage: 480, sinkDamage: 960, blastChancePerDamage: 0.00003, blastChanceMax: 0.03, fullDamageM: 300, farDamageM: 600, farDamageFactor: 0.4 });
  });
  it('重い組の印は 40mm・37mm の組だけ（Elco 80・Higgins の 40mm_37mm とストアの 37mm・40mm）。軽い組と日本の艇には無い', () => {
    const marked: string[] = [];
    for (const b of gameData.boats.boats as unknown as Rec[]) {
      const gb = b['gun_battery'] as Rec | undefined;
      for (const g of (gb?.['groups'] as Rec[] | undefined) ?? []) if (g['ship_effective'] === true) marked.push(`${String(b['id'])}:${String(g['id'])}`);
    }
    expect(marked).toEqual(['us_elco80:40mm_37mm', 'us_higgins78:40mm_37mm']);
    const items = (gameData.store as unknown as { items: Array<{ id: string; effect: Rec }> }).items.filter((it) => it.effect['kind'] === 'boat_gun_heavy');
    expect(items.map((it) => [it.id, (it.effect['group'] as Rec)['ship_effective']])).toEqual([['gun_37mm', true], ['gun_40mm', true]]);
    expect(getBoatShipEffective(gameData, 'us_elco80')).toEqual([true, false]);
    expect(getBoatShipEffective(gameData, 'us_elco77')).toEqual([false]);
    expect(getBoatShipEffective(gameData, 'jp_t14')).toEqual([false]);
    expect(Object.keys(getLoadout(gameData, getPrototypeMission(gameData, 'us_02')).gun!.groups[0]!)).not.toContain('ship_effective'); // 砲の params（凍結の型）には載せない
  });
  it('検査（V-G1）: 無い・壊れた block', () => {
    expect(transportGunfireParamsFromData(undefined, 'x')).toBeNull();
    const ok = rec('ijn_transport')['gun_sinking'] as Rec;
    expect(() => transportGunfireParamsFromData({ ...ok, fire_fraction: 1 }, 'x')).toThrow(/V-G1/);
    expect(() => transportGunfireParamsFromData({ ...ok, sink_damage: 0 }, 'x')).toThrow(/V-G1/);
    expect(() => transportGunfireParamsFromData({ ...ok, fire_damage: 240 }, 'x')).toThrow(/知らない鍵/); // IP1 の鍵（v0.9.1 IP2 で fire_fraction に）
    expect(() => transportGunfireParamsFromData({ ...ok, blast_chance_max: 2 }, 'x')).toThrow(/V-G1/);
    expect(() => transportGunfireParamsFromData({ ...ok, extra: 1 }, 'x')).toThrow(/知らない鍵/);
    expect(() => transportGunfireParamsFromData({ ...ok, source: 'historical' }, 'x')).toThrow(/source/);
  });
});

describe('規則', () => {
  it('距離の倍率: 300 m 以内 1・600 m 以遠 0.4・間は直線', () => {
    expect([150, 300, 450, 600, 900].map((d) => transportDamageFactor(P, d))).toEqual([1, 1, 0.7, 0.4, 0.4]);
  });
  it('誘爆の確率: 炎上（中破＝沈む溜まりの半分 480）の前は 0、炎上の点で 0 から溜まるほど上がる（天井の手前で 1.44%）、上限 3%', () => {
    expect(transportBlastChance(P, 479)).toBe(0);
    expect(transportBlastChance(P, 480)).toBe(0);
    expect(transportBlastChance(P, 720)).toBeCloseTo(0.0072, 12);
    expect(transportBlastChance(P, 959)).toBeCloseTo(0.01437, 12);
    expect(transportBlastChance(P, 1600)).toBe(0.03);
  });
  it('溜まり → 炎上は 480（沈む溜まり 960 の半分）に届いた命中で 1 回（乱数に依らない）→ 天井 960 で必ず沈む。重い組の命中ごとにちょうど 1 回引き、沈んだ後は引かない', () => {
    const never = { next: (): number => 0.999999 } as unknown as SeededRng; // 誘爆しない
    const s = createTransportGunfire();
    const out: number[] = [];
    for (let k = 0; k < 200; k++) out.push(hitTransportWithGun(s, P, 8, 300, never));
    expect(out.indexOf(TG_FIRE)).toBe(59); // 60 発目で 480
    expect(out.filter((x) => x === TG_FIRE).length).toBe(1);
    expect(out.indexOf(TG_BURNT)).toBe(119); // 120 発目で 960
    expect(s.sunkBy).toBe(TG_BURNT);
    expect([s.hits, s.draws]).toEqual([120, 120]);
    expect(out.slice(120).every((x) => x === TG_NONE)).toBe(true);
    const far = createTransportGunfire();
    for (let k = 0; k < 140; k++) hitTransportWithGun(far, P, 8, 600, never);
    expect(far.burning).toBe(false); // 600 m は 1 発 3.2＝150 発で炎上
    expect(far.damage).toBeCloseTo(448, 9);
  });
  it('誘爆: 炎上の後に確率の内なら TG_BLAST で沈む（溜まりが同じなら決まった値）', () => {
    const always = { next: (): number => 0 } as unknown as SeededRng;
    const s = createTransportGunfire();
    const out: number[] = [];
    for (let k = 0; k < 70; k++) out.push(hitTransportWithGun(s, P, 8, 300, always));
    expect(out.slice(0, 61)).toEqual([...Array(59).fill(TG_NONE), TG_FIRE, TG_BLAST]); // 炎上の命中では引いても誘爆しない・次の命中は (488 − 480) × 0.00003 > 0
    expect(s.sunkBy).toBe(TG_BLAST);
  });
  it('seed+50 の決定性: 同じ seed は同じ結末と秒、違う seed は違う', () => {
    const run = (seed: number): string => {
      const rng = new SeededRng((seed + TRANSPORT_GUNFIRE_SEED_OFFSET) >>> 0);
      const s = createTransportGunfire();
      let k = 0;
      while (s.sunkBy === TG_NONE) {
        hitTransportWithGun(s, P, 8, 350, rng);
        k++;
      }
      return `${s.sunkBy}:${k}`;
    };
    expect(run(1)).toBe(run(1));
    expect(new Set([1, 2, 3, 4, 5, 6, 7, 8].map(run)).size).toBeGreaterThan(1);
    expect(TRANSPORT_GUNFIRE_SEED_OFFSET).toBe(50);
  });
  it('core は phaser を引かず、確保は作る時と data の読み出しだけ', () => {
    expect(imports('src/core/transport-gunfire.ts').every((m) => !m.includes('phaser'))).toBe(true);
    expect(scanAllocations('src/core/transport-gunfire.ts', ['createTransportGunfire', 'transportGunfireParamsFromData']).bad).toEqual([]);
    expect(code('src/core/transport-gunfire.ts')).not.toContain('Math.random');
  });
});

/** 模擬（scripts/transport-gunfire-sim の縮小）: 止まった艇が d m 先の止まった輸送船の舷側を押し続け、沈むまでの体感秒 */
function sinkSeconds(gun: GunBatteryParams, d: number, seed: number): number {
  const s = buildWorldSetup(gameData, 'us_02');
  const hs = s.transport!.spec.hitScale;
  const g = createGunBattery(gun, 64);
  const mag = createMagazine(gun.magazine!);
  const rng = new SeededRng((seed + 25) >>> 0);
  const trng = new SeededRng((seed + TRANSPORT_GUNFIRE_SEED_OFFSET) >>> 0);
  const st = createTransportGunfire();
  const boat: BoatState = { x: 0, y: 0, headingDeg: 90, speedMps: 0 };
  const ship: BoatState = { x: 0, y: -d, headingDeg: 90, speedMps: 0 };
  let t = 0;
  const ev: GunEvents = {
    onFire: () => {},
    onMiss: () => {},
    onHit: (_i, gi) => {
      if (EFF80[gi]) hitTransportWithGun(st, P, gun.groups[gi]!.damage, d, trng);
    },
  };
  while (st.sunkBy === TG_NONE && t < 600) {
    t += FIXED_STEP_S;
    magazineTick(mag, gun.magazine!, FIXED_STEP_S);
    const before = g.shots;
    stepGunBatteryOf(g, gun, boat, 'stop', mag.reloadLeftS <= 0, true, [ship], () => true, () => false, (s.transport!.spec.lengthM * hs) / 2, (s.transport!.spec.beamM * hs) / 2, Infinity, rng, FIXED_STEP_S, FIXED_STEP_S * s.timeScale, ev);
    magazineSpend(mag, gun.magazine!, g.shots - before);
  }
  return t;
}

const EFF80 = getBoatShipEffective(gameData, 'us_elco80');

describe('沈むまでの秒（模擬の表の縮小。止まった Elco 80 の既定＝us_02・us_06）', () => {
  const gun = getLoadout(gameData, getPrototypeMission(gameData, 'us_02')).gun!;
  const mean = (d: number): number => {
    let sum = 0;
    for (let seed = 1; seed <= 60; seed++) sum += sinkSeconds(gun, d, seed);
    return sum / 60;
  };
  it('300 m は平均 40〜70 秒、500 m・600 m は明らかに遅い（魚雷 1 本よりずっと遅い）', () => {
    const m300 = mean(300);
    const m500 = mean(500);
    const m600 = mean(600);
    expect(m300).toBeGreaterThan(40);
    expect(m300).toBeLessThan(70);
    expect(m500).toBeGreaterThan(m300 * 1.4);
    expect(m600).toBeGreaterThan(m300 * 2.2);
  });
});

describe('世界の側（systems/arms-step の tgun）', () => {
  /** us_02 の艇の砲・自艇は北向きで止まり、東 300 m に駆逐艦（添字 0）と、さらに東の輸送船（添字 1）。target で撃つ艦を決める（もう一方は out） */
  function rig(target: 0 | 1, o: { light?: boolean; noKit?: boolean } = {}) {
    const s = buildWorldSetup(gameData, 'us_02');
    const lo = getLoadout(gameData, getPrototypeMission(gameData, 'us_02'));
    const gun: GunBatteryParams = lo.gun!;
    const effective = o.light ? EFF80.map(() => false) : EFF80; // 軽い組だけの砲（重い組の印が無い）
    const boat: BoatState = { x: 3000, y: 3000, headingDeg: 0, speedMps: 0 };
    const mk = (x: number, out: boolean, spec: { lengthM: number; beamM: number; hitScale: number }) => {
      let sunk = 0;
      return { state: { x, y: 3000, headingDeg: 0, speedMps: 0 }, out, spec, sunk: () => sunk, hit: () => sunk++ };
    };
    const ships = [mk(boat.x + 300, target !== 0, s.destroyer!.spec), mk(boat.x + 300, target !== 1, s.transport!.spec)];
    const sinks: number[] = [];
    const input = createInputState();
    input.gunHeld = true;
    const w = {
      input, boat: { state: boat, sinking: false }, band: 'stop', atHome: false, grounded: false, stepTimeS: 0, detectRangeM: 500,
      visRange2: 4000 * 4000, smoke: null, smokeParams: null, hunt: null, pts: null,
      destroyers: { ships, transportIndex: 1 },
      dawn: { reached: false, strike: null }, patrol: null, seaplane: null, escort: null,
    } as unknown as ArmsWorld;
    const arms = new ArmsStep('noship', {
      gun, aa: lo.aa, seed: 11, world: w,
      transportGun: o.noKit ? null : { p: P, effective, sink: (i: number) => { sinks.push(i); ships[i]!.out = true; } },
    });
    const run = (sec: number): void => {
      for (let k = 0; k < Math.round(sec / FIXED_STEP_S); k++) {
        (w as { stepTimeS: number }).stepTimeS += FIXED_STEP_S;
        arms.stepShips(w, w.destroyers, FIXED_STEP_S * s.timeScale, FIXED_STEP_S);
        arms.stepAir(w, FIXED_STEP_S * s.timeScale, FIXED_STEP_S);
      }
    };
    return { arms, run, sinks };
  }
  it('重い組で輸送船を撃ち続けると炎上 → 沈む口を 1 回だけ呼ぶ。状態は艦を撃っている（ST_SHIP＝v0.9.1 IP2 から HUD は文を出さない）', () => {
    const r = rig(1);
    r.run(2);
    expect(r.arms.tgun!.state.hits).toBeGreaterThan(0);
    expect(r.arms.stCode).toBe(ST_SHIP);
    r.run(120);
    expect(r.sinks).toEqual([1]);
    expect(r.arms.tgun!.state.sunkBy === TG_BLAST || r.arms.tgun!.state.sunkBy === TG_BURNT).toBe(true);
    expect(r.arms.tgun!.evSeq).toBe(2); // 炎上と沈む
  });
  it('駆逐艦（輸送船でない艦）は撃ち続けても効かない（溜まらない・引かない）', () => {
    const r = rig(0);
    const s0 = rngState(r.arms.tgun!.rng);
    r.run(120);
    expect(r.arms.shipHits).toBeGreaterThan(50);
    expect([r.sinks.length, r.arms.tgun!.state.hits, r.arms.tgun!.evSeq, rngState(r.arms.tgun!.rng)]).toEqual([0, 0, 0, s0]);
    expect(r.arms.stCode).toBe(ST_SHIP);
  });
  it('軽い組（20mm・12.7mm）の弾が輸送船に当たっても溜まらず引かない', () => {
    const r = rig(1);
    const s0 = rngState(r.arms.tgun!.rng);
    for (let k = 0; k < 500; k++) r.arms.tgun!.hit(1, 1, 0, 0);
    expect([r.arms.tgun!.state.hits, r.arms.tgun!.state.damage, rngState(r.arms.tgun!.rng), r.sinks.length]).toEqual([0, 0, s0, 0]);
    r.arms.tgun!.hit(1, 0, 0, 0);
    expect(r.arms.tgun!.state.hits).toBe(1);
  });
  it('重い組の無い砲（Elco 77 の既定・軽い組だけ）と、輸送船の block の無い世界は tgun を作らない（seed+50 の系列も無い）', () => {
    const light = rig(1, { light: true });
    expect(light.arms.tgun).toBeNull();
    light.run(60);
    expect(light.sinks).toEqual([]);
    expect(rig(1, { noKit: true }).arms.tgun).toBeNull();
  });
  it('沈む道は魚雷と同じ playSinking・一斉発射の破棄・撃破の爆発（systems/world-arms の sinkTransportByGun）。魚雷の記録には触らない', () => {
    const s = code('src/systems/world-arms.ts');
    const body = s.slice(s.indexOf('function sinkTransportByGun'));
    expect(body).toContain('playSinking(w.stepTimeS');
    expect(body).toContain('if (g.allSettled) w.events.onDestroyerSunk();');
    expect(body).toContain('if (g.allOut) w.launcher.clearQueue();');
    expect(body).toContain("onSunk(x, y, 'ship');");
    expect(body).not.toMatch(/shots\.push|w\.hits|takeHit/);
  });
});

describe('輸送船のいる任務（us_02・us_06）の艇', () => {
  it('輸送船のいる任務の艇はみな重い組を積む（既定の装備で「積んでいれば常に」が効く）。Briefing の一言は「機銃は輸送船に効く」（「機銃は艦に効かない」と同じ 9 字＝行の幅は同じ）', async () => {
    const { briefingNumbers } = await import('../src/systems/world-setup');
    const ids = (gameData.missionsSeed.missions as unknown as Rec[]).filter((m) => (m['v0_1_prototype'] as Rec | undefined)?.['transport']).map((m) => String(m['id']));
    expect(ids).toEqual(['us_02', 'us_06']);
    for (const id of ids) {
      for (const hard of [false, true]) {
        const s = buildWorldSetup(gameData, id, { hard });
        expect(s.transport, id).not.toBeNull();
        expect(getBoatShipEffective(gameData, s.mission.playerBoatId).some((x) => x), id).toBe(true);
        expect(briefingNumbers(s).secondaryJa, id).toBe('機銃は輸送船に効く');
      }
    }
  });
});
