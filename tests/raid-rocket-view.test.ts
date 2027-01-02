// 殴り込みの魚雷艇のロケット弾（v0.14.0）の見え方と知らせ: 出来事の口（systems/raid-fx-bridge → raid-rocket-news）・上の 1 行の文（日本語と英語）・絵（raid-rocket-view＝煙の筋・推進の火・黙った艦の爆煙）。
// どれも見た目だけ＝世界は読むだけで、積んでいない夜は何も作らない。規則は tests/raid-rockets。絵の持ち主は計算したパスで読む（tests/raid-night-fittings と同じ）。
import { afterEach, describe, expect, it } from 'vitest';
import { ROCKET_CORE_TINT, ROCKET_HALO_TINT, ROCKET_HUSH_OUT_S, ROCKET_HUSH_PUFFS, ROCKET_HUSH_TINT, ROCKET_SPLASH_TALL_M, ROCKET_TRAIL_HOT, ROCKET_TRAIL_S, ROCKET_TRAIL_TINT } from '../src/config/raid-rocket-art-config';
import { RAID_HUSH_EVENT_GAP_S } from '../src/config/raid-hud-config';
import { RAID_EV_HUSHED, RAID_EV_ROCKET, createRaidEventLog, raidEventIndex, type RaidEventLog } from '../src/core/raid-events';
import { RAID_END_NONE, type RaidWorld } from '../src/core/raid-types';
import { createRaidWorld, stepRaidWorld } from '../src/core/raid-world';
import { setLang } from '../src/i18n/lang';
import { RaidFxBridge, type RaidFxOut } from '../src/systems/raid-fx-bridge';
import { raidForceOf } from '../src/systems/raid-setup';
import { RAID_TONE_GOOD, raidEventJa, raidEventTone } from '../src/ui/raid-lines';
import { raidEventEn } from '../src/ui/raid-lines-en';
import { fitSetup } from './raid-fittings-kit';

const LV = ['raid_pt_rocket', 'raid_pt_rocket_2', 'raid_pt_rocket_3'];
function night(ids: readonly string[], stage = 10, squads = 3): { w: RaidWorld; fx: RaidFxBridge; log: RaidEventLog; calls: unknown[][] } {
  const log = createRaidEventLog(64);
  const fx = new RaidFxBridge(log, squads);
  const w = createRaidWorld(fitSetup(stage, ids), raidForceOf(squads, 0, 'auto'), 1, fx);
  fx.w = w;
  const calls: unknown[][] = [];
  const rec = (n: string) => (...a: unknown[]) => void calls.push([n, ...a]);
  fx.out = { muzzle() {}, splash() {}, torpedoHit() {}, unitSunk() {}, shotDown() {}, bigMuzzle() {}, bigSplash() {}, rocketSalvo: rec('salvo'), rocketLaunch: rec('launch'), rocketImpact: rec('impact') } as unknown as RaidFxOut;
  return { w, fx, log, calls };
}
const said = (log: RaidEventLog): number[][] => Array.from({ length: log.seq }, (_, i) => raidEventIndex(log, i + 1)).map((i) => [log.kind[i]!, log.a[i]!, log.b[i]!]);
afterEach(() => setLang('ja'));

describe('知らせ（上の 1 行）', () => {
  it('発射は乗っている隊の夜の最初の 1 回だけ。絵と音の口は毎回', () => {
    const { fx, log, calls } = night(LV);
    fx.boarded = 1;
    fx.onRocketSalvo(0, 2);
    expect(log.seq).toBe(0);
    fx.onRocketSalvo(1, 2);
    fx.onRocketSalvo(1, 3);
    expect(said(log)).toEqual([[RAID_EV_ROCKET, 1, 0]]);
    fx.onRocketLaunch(5, 10, 20, 90);
    fx.onRocketImpact(2, 30, 40, true);
    fx.onRocketImpact(-1, 31, 41, false);
    expect(calls).toEqual([['salvo', 0], ['salvo', 1], ['salvo', 1], ['launch', 5, 10, 20], ['impact', 30, 40, true], ['impact', 31, 41, false]]);
  });
  it('沈黙は乗っている隊の分を間を空けて・ほかの隊の分は夜で初めての 1 回だけ', () => {
    const { w, fx, log } = night(LV);
    fx.boarded = 1;
    w.nowS = 40;
    fx.onShipSuppressed(3, 0);
    fx.onShipSuppressed(4, 2);
    expect(said(log)).toEqual([[RAID_EV_HUSHED, 3, w.ships[3]!.kit.classCode]]);
    fx.onShipSuppressed(5, 1);
    w.nowS += RAID_HUSH_EVENT_GAP_S - 0.1;
    fx.onShipSuppressed(6, 1);
    w.nowS += 0.2;
    fx.onShipSuppressed(6, 1);
    fx.onShipSuppressed(3, 0);
    expect(said(log).map((e) => e[1])).toEqual([3, 5, 6]);
  });
  it('文: 護衛の艦種で言う（日本語と英語）・良い知らせの色', () => {
    const { w } = night(LV);
    const dd = w.ships.find((s) => s.index > 0 && raidEventJa(RAID_EV_HUSHED, s.index, s.kit.classCode).includes('駆逐艦'))!;
    expect(raidEventJa(RAID_EV_ROCKET, 1, 0)).toBe('ロケット弾 発射 — 近くの護衛へ');
    expect(raidEventJa(RAID_EV_HUSHED, dd.index, dd.kit.classCode)).toBe('ロケット弾が命中 — 護衛の駆逐艦の灯と砲が沈黙');
    expect(raidEventTone(RAID_EV_HUSHED)).toBe(RAID_TONE_GOOD);
    setLang('en');
    expect(raidEventEn(RAID_EV_ROCKET, 1, 0)).toBe('Rockets away — at the nearest escort');
    expect(raidEventEn(RAID_EV_HUSHED, dd.index, dd.kit.classCode)).toBe('Rocket hit — escort destroyer goes dark and silent');
  });
});

interface View { launch(slot: number, x: number, y: number, boat: unknown): void; splash(x: number, y: number): void; update(dt: number): void; destroy(): void }
const { RaidRocketView } = (await import(/* @vite-ignore */ ['..', 'src', 'systems', 'raid-rocket-view'].join('/'))) as { RaidRocketView: { of(s: unknown, w: RaidWorld): View | null } };

/** 描き方を差し替えられる Image の偽物と、四角の頂点を受ける Phaser の列の偽物（tests/hud-pen と同じ並び） */
interface FakeImg { depth: number; destroyed: boolean; pipeline: unknown; renderWebGL?: (r: unknown, src: unknown, cam: unknown) => void }
interface Vert { x: number; y: number; rgb: number; a: number }
function fakeScene(): { imgs: FakeImg[]; draw(img: FakeImg): Vert[]; add: unknown; textures: unknown; sys: unknown } {
  const cap = 60_000;
  const buf = new ArrayBuffer(cap * 28);
  const F = new Float32Array(buf);
  const U = new Uint32Array(buf);
  const pipe = {
    manager: { set: () => undefined }, vertexViewF32: F, vertexViewU32: U, currentShader: { vertexComponentCount: 7 }, currentBatch: { start: 0, count: 0 }, vertexCount: 0,
    shouldFlush: (): boolean => false, flush: (): void => {}, setTexture2D: (): number => 0,
  };
  const imgs: FakeImg[] = [];
  const image = (): FakeImg => {
    const g: FakeImg & Record<string, unknown> = { depth: 0, destroyed: false, pipeline: pipe };
    for (const m of ['setVisible', 'setAlpha', 'setPosition', 'setScale', 'setOrigin', 'setTint', 'setPipeline']) g[m] = () => g;
    g['setDepth'] = (d: number) => { g.depth = d; return g; };
    g['destroy'] = () => { g.destroyed = true; };
    imgs.push(g);
    return g;
  };
  const cam = { matrix: { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }, scrollX: -1e5, scrollY: -1e5, width: 1e6, height: 1e6, zoom: 1, addToRenderList: () => undefined };
  return {
    imgs,
    draw(img) {
      pipe.vertexCount = 0;
      img.renderWebGL!(null, img, cam);
      return Array.from({ length: pipe.vertexCount }, (_, i) => ({ x: F[i * 7]! - 1e5, y: F[i * 7 + 1]! - 1e5, rgb: U[i * 7 + 6]! & 0xffffff, a: U[i * 7 + 6]! >>> 24 }));
    },
    add: { image }, textures: { exists: () => true, getFrame: () => ({ glTexture: {}, cutX: 0, cutY: 0 }) }, sys: { game: { renderer: { type: 2 } } },
  };
}
const BOAT = { rotation: 0, displayWidth: 6, displayHeight: 24 };

describe('絵（積んだ夜だけ作る・世界は読むだけ）', () => {
  it('積んでいない夜は何も作らない', () => {
    const s = fakeScene();
    expect(RaidRocketView.of(s, night([]).w)).toBeNull();
    expect(s.imgs).toHaveLength(0);
  });
  it('飛んでいる弾に橙の火と煙の筋・着けば火は消え、筋は薄れて消える。白い光は出さない', () => {
    const s = fakeScene();
    const { w } = night(LV);
    const v = RaidRocketView.of(s, w)!;
    const layer = s.imgs[0]!;
    expect(s.draw(layer)).toHaveLength(0);
    const sh = w.rockets!.shells[0]!;
    v.launch(0, 5000, 5000, BOAT);
    Object.assign(sh, { active: true, x: 5300, y: 5000, impactX: 5600, impactY: 5000 });
    v.update(1);
    const fly = s.draw(layer);
    const tints = new Set(fly.map((p) => p.rgb));
    expect(tints.has(ROCKET_HALO_TINT) && tints.has(ROCKET_CORE_TINT)).toBe(true);
    expect(Math.max(...fly.map((p) => p.x))).toBeGreaterThan(5299);
    expect(Math.min(...fly.map((p) => p.x))).toBeLessThan(5030); // 出た所の煙は風に少し流れる
    sh.active = false;
    v.update(0.1);
    const after = s.draw(layer);
    expect(after.some((p) => p.rgb === ROCKET_CORE_TINT)).toBe(false);
    expect(after.length).toBeGreaterThan(0);
    const dense = (q: Vert[]): number => Math.max(...q.map((p) => p.a));
    v.update(0.4);
    expect(dense(s.draw(layer))).toBeLessThan(dense(after));
    v.update(ROCKET_TRAIL_S);
    v.update(0.01);
    expect(s.draw(layer)).toHaveLength(0);
    for (const t of [ROCKET_HALO_TINT, ROCKET_CORE_TINT, ROCKET_TRAIL_HOT, ROCKET_TRAIL_TINT, ROCKET_HUSH_TINT]) expect(t & 255, t.toString(16)).toBeLessThan(0xd0); // 青みが低い＝白く光らない
  });
  it('灯と砲の止まった艦だけ、船体の上に淡い爆煙。止まりが終わる・沈むと晴れる', () => {
    const s = fakeScene();
    const { w } = night(LV);
    const v = RaidRocketView.of(s, w)!;
    const layer = s.imgs[0]!;
    w.nowS = 30;
    w.rockets!.suppressedUntilS[3] = 35;
    v.update(1);
    const puffs = s.draw(layer);
    const at = w.ships[3]!;
    expect(puffs.length).toBeGreaterThanOrEqual(ROCKET_HUSH_PUFFS * 6);
    expect(puffs.every((p) => p.rgb === ROCKET_HUSH_TINT && Math.hypot(p.x - at.state.x, p.y - at.state.y) < at.kit.lengthM * 1.2)).toBe(true);
    at.sinking = true;
    for (let t = 0; t < ROCKET_HUSH_OUT_S + 0.1; t += 0.1) v.update(0.1);
    expect(s.draw(layer)).toHaveLength(0);
  });
  it('外れの飛沫は砲弾の柱より小さい・片付けで全部消える', () => {
    const s = fakeScene();
    const v = RaidRocketView.of(s, night(LV).w)!;
    v.splash(100, 100);
    v.update(0.2);
    expect(s.imgs.slice(1).some((g) => g.renderWebGL !== undefined && s.draw(g).length > 0)).toBe(true);
    expect(ROCKET_SPLASH_TALL_M).toBeLessThan(40);
    v.destroy();
    expect(s.imgs.every((g) => g.destroyed)).toBe(true);
  });
  it('口と絵は世界を変えない（同じ種の夜は、口があっても無くても同じ）', () => {
    const run = (withFx: boolean): string => {
      const { w, log } = night(LV, 5);
      const v = withFx ? w : createRaidWorld(w.setup, w.force, 1);
      for (let i = 0; i < 60 * 150; i++) if (stepRaidWorld(v) !== RAID_END_NONE) break;
      expect(v.rockets!.salvosFired).toBeGreaterThan(0);
      if (withFx) expect(said(log).filter((e) => e[0] === RAID_EV_HUSHED).length).toBeGreaterThan(0);
      return JSON.stringify([v.ships.map((x) => [x.state.x, x.state.y, x.hitsTaken, x.hullHp]), v.boats.map((b) => [b.state.x, b.damage.hp]), v.rockets!.hits, [...v.rockets!.suppressedUntilS]]);
    };
    expect(run(true)).toBe(run(false));
  }, 60_000);
});
