// 右の盤の合図（v0.13.20。ui/pad-cues・core/aim-view の照準の判定）: 金の「今撃て」が嘘をつかないこと・煙幕の呼びかけは見つかった瞬間の 3 拍だけ・断った押しの秒。
import { describe, expect, it } from 'vitest';
import hitRate from '../data/hit_rate_model.json';
import { ARM_M, LOCK_IN_M, LOCK_MIN_RANGE_M, LOCK_OUT_M, createAimView, goodShotM, reticleLock, reticleNear } from '../src/core/aim-view';
import { STEALTH_LIT, STEALTH_SAFE, STEALTH_SEEN, SWITCH_NONE, createHudView, type HudView } from '../src/core/hud-view';
import { G_HIDDEN, G_UNDERWAY } from '../src/core/evac-data';
import type { BoatTelemetry } from '../src/core/boat-telemetry';
import { CUES, PadCues } from '../src/ui/pad-cues';
import { SMOKE_ON_SEEN, SMOKE_QUIET, SMOKE_UNDER_GUNS, createPadHints, writeMissionHints } from '../src/ui/pad-hints';

const DT = 1 / 60;
const ready = (o: Partial<HudView> = {}): HudView => Object.assign(createHudView(), { aboard: 4, tubes: 4, torpOk: true, enemyDeg: 10 }, o);
const run = (c: PadCues, v: HudView, aim: ReturnType<typeof createAimView>, s: number): void => { for (let t = 0; t < s; t += DT) c.step(DT, v, aim); };

describe('照準の判定（艇首の線と見越し点）', () => {
  it('前にあって横のずれが 34 m より小さい時だけ合い、合った後は 42 m まで保つ', () => {
    expect(reticleLock(0, -600, 0, false)).toBe(true);
    expect(reticleLock(LOCK_IN_M - 1, -600, 0, false)).toBe(true);
    expect(reticleLock(LOCK_IN_M + 1, -600, 0, false)).toBe(false);
    expect(reticleLock(LOCK_IN_M + 1, -600, 0, true)).toBe(true);
    expect(reticleLock(LOCK_OUT_M + 1, -600, 0, true)).toBe(false);
    expect(reticleLock(0, 600, 0, true)).toBe(false); // 後ろ
    expect(reticleLock(600, 0, 90, false)).toBe(true); // 東へ向いて東の点
  });
});

describe('距離の決めは data と同じ', () => {
  it('武装の前の距離と、よく当たる距離（400〜800 yd の帯の外の端）', () => {
    expect(ARM_M).toBe(hitRate.torpedo_launch.arming_distance_m);
    expect(LOCK_MIN_RANGE_M).toBe(ARM_M + 40);
    expect(goodShotM(hitRate.kpi_by_range)).toBe(732);
    expect(goodShotM([])).toBe(0);
  });
  it('内に入れば 4% 外へ出るまで内のまま', () => {
    expect([reticleNear(732, 732, false), reticleNear(740, 732, false), reticleNear(740, 732, true), reticleNear(765, 732, true), reticleNear(1, 0, false)]).toEqual([true, false, true, false, false]);
  });
});

describe('金の「今撃て」', () => {
  it('合っているが遠い間は、盤は真鍮のまま金の縁だけ（合った瞬間の輪も出さない）。寄れば金', () => {
    const aim = Object.assign(createAimView(), { lock: true });
    const c = new PadCues();
    run(c, ready(), aim, 0.5);
    expect([c.ready, c.gold01, c.rim01, c.flash01]).toEqual([false, 0, 1, 0]);
    aim.near = true;
    c.step(DT, ready(), aim);
    expect([c.ready, c.flash01 > 0.9]).toEqual([true, true]);
    run(c, ready(), aim, 0.5);
    expect([c.gold01, c.rim01]).toEqual([1, 0]);
    run(c, ready({ torpOk: false }), aim, 0.5);
    expect([c.gold01, c.rim01]).toEqual([0, 0]);
  });
  it('合っていて、見えている艦がいて、撃てる時だけ', () => {
    const aim = createAimView();
    aim.lock = aim.near = true;
    const cases: [Partial<HudView>, number][] = [[{}, 1], [{ aboard: 0 }, 0], [{ torpOk: false }, 0], [{ enemyDeg: NaN }, 0]];
    for (const [o, want] of cases) {
      const c = new PadCues();
      run(c, ready(o), aim, 0.5);
      expect(c.gold01).toBe(want);
    }
  });
  it('輪が合っていなければ（輪の無い出撃と殴り込みはいつも）金にならない・外れれば消える', () => {
    const aim = createAimView();
    const c = new PadCues();
    run(c, ready(), aim, 1);
    expect(c.gold01).toBe(0);
    aim.lock = aim.near = true;
    run(c, ready(), aim, 0.3);
    expect(c.gold01).toBe(1);
    aim.lock = false;
    run(c, ready(), aim, 0.3);
    expect(c.gold01).toBe(0);
  });
});

describe('煙幕の呼びかけ', () => {
  const beats = (v: HudView, s: number, c = new PadCues()): number => {
    const aim = createAimView();
    c.step(DT, ready({ stealth: STEALTH_SAFE, squadNo: v.squadNo }), aim);
    let n = 0;
    let up = false;
    for (let t = 0; t < s; t += DT) {
      c.step(DT, v, aim);
      const hi = c.call01 > 0.5;
      if (hi && !up) n++;
      up = hi;
    }
    return n;
  };
  it('見つかった瞬間に 3 拍だけ呼び、見つかり続けても続けない', () => {
    expect(beats(ready({ stealth: STEALTH_SEEN }), 10)).toBe(CUES.beats);
  });
  it('使えない間は呼ばない・張れば止まる', () => {
    expect(beats(ready({ stealth: STEALTH_SEEN, smokeCoolS: 5 }), 3)).toBe(0);
    const c = new PadCues();
    const aim = createAimView();
    c.step(DT, ready(), aim);
    c.step(DT, ready({ stealth: STEALTH_LIT }), aim);
    expect(c.callS).toBeGreaterThan(0);
    c.step(DT, ready({ stealth: STEALTH_LIT, smokeLeftS: 4 }), aim);
    expect(c.call01).toBe(0);
  });
  it('乗り換えた先の隊がもう見つかっていても呼ばない', () => {
    const c = new PadCues();
    const aim = createAimView();
    run(c, ready({ squadNo: 0 }), aim, 0.1);
    run(c, ready({ squadNo: 1, stealth: STEALTH_SEEN }), aim, 0.1);
    expect(c.callS).toBe(0);
  });
  it('盤が金の間は控え、撃ち終えるか外れた時に鳴らす（呼ぶ盤は一度に 1 つ）', () => {
    const c = new PadCues();
    const aim = Object.assign(createAimView(), { lock: true, near: true });
    run(c, ready(), aim, 0.3);
    run(c, ready({ stealth: STEALTH_SEEN }), aim, 3);
    expect(c.callS).toBe(0);
    aim.lock = aim.near = false;
    c.step(DT, ready({ stealth: STEALTH_SEEN }), aim);
    expect(c.callS).toBe(CUES.callS);
    // 呼んでいる途中で金になれば引っ込め、終われば鳴らし直す
    aim.lock = aim.near = true;
    c.step(DT, ready({ stealth: STEALTH_SEEN }), aim);
    expect([c.callS, c.ready]).toEqual([0, true]);
    aim.near = false;
    c.step(DT, ready({ stealth: STEALTH_SEEN }), aim);
    expect(c.callS).toBe(CUES.callS);
    // 金の間に見失われれば、後でも鳴らさない
    const d = new PadCues();
    aim.near = true;
    run(d, ready(), aim, 0.3);
    run(d, ready({ stealth: STEALTH_SEEN }), aim, 0.3);
    run(d, ready({ stealth: STEALTH_SAFE }), aim, 0.3);
    aim.near = false;
    run(d, ready({ stealth: STEALTH_SAFE }), aim, 0.3);
    expect(d.callS).toBe(0);
  });
  it('魚雷を押している間も控え、離した後に鳴らす（親指は 1 本）', () => {
    const c = new PadCues();
    const aim = createAimView();
    run(c, ready(), aim, 0.1);
    aim.count = 2;
    run(c, ready({ stealth: STEALTH_SEEN }), aim, 1.5);
    expect(c.callS).toBe(0);
    aim.count = 0;
    c.step(DT, ready({ stealth: STEALTH_SEEN }), aim);
    expect(c.callS).toBe(CUES.callS);
  });
  it('機銃で戦う任務: 大発に気づかれても呼ばない・沿岸砲に狙われたら呼ぶ', () => {
    const c = new PadCues();
    const aim = createAimView();
    const h = createPadHints();
    h.smoke = SMOKE_QUIET;
    c.step(DT, ready(), aim, h);
    c.step(DT, ready({ stealth: STEALTH_LIT }), aim, h);
    expect(c.callS).toBe(0);
    h.smoke = SMOKE_UNDER_GUNS;
    c.step(DT, ready({ stealth: STEALTH_SEEN }), aim, h);
    expect(c.callS).toBe(CUES.callS);
  });
  it('断った押しの秒は 0.8 秒で消える', () => {
    const c = new PadCues();
    c.deny();
    run(c, ready({ smokeCoolS: 9 }), createAimView(), 0.7);
    expect(c.denyS).toBeGreaterThan(0);
    run(c, ready({ smokeCoolS: 9 }), createAimView(), 0.2);
    expect(c.denyS).toBe(0);
  });
});

describe('［切替］の呼びかけと任務の事情（ui/pad-hints）', () => {
  it('乗っている隊が隠れて外にまだ隊があれば、3 拍を 8 秒おきに', () => {
    const c = new PadCues();
    const aim = createAimView();
    const h = Object.assign(createPadHints(), { swap: true });
    const v = ready({ squadNo: 0, nextSquad: 1 });
    let n = 0;
    let up = false;
    for (let t = 0; t < 11.9; t += DT) {
      c.step(DT, v, aim, h);
      if (c.swap01 > 0.5 && !up) n++;
      up = c.swap01 > 0.5;
    }
    expect(n).toBe(CUES.beats * 2);
    // 乗り換えた先ももう隠れていた: 8 秒を待たずに、すぐまた呼ぶ
    for (let t = 0; t < 3; t += DT) c.step(DT, v, aim, h);
    expect(c.swapS).toBe(0);
    const next = ready({ squadNo: 5, nextSquad: 2 });
    c.step(DT, next, aim, h);
    expect(c.swapS).toBeGreaterThan(CUES.callS - 0.1);
    h.swap = false;
    c.step(DT, v, aim, h);
    expect(c.swap01).toBe(0);
    h.swap = true;
    c.step(DT, ready({ nextSquad: SWITCH_NONE }), aim, h);
    expect(c.swapS).toBe(0);
  });
  it('テレメトリから: 機銃の任務の煙幕は沿岸砲だけ・jp_03 は隠れて外に艇が残る時だけ', () => {
    const evac = { enabled: false, settled: false, phase: G_UNDERWAY, nextSwitch: 1, survivors: 15, hiddenBoats: 3 };
    const t = (o: object, e: object = {}): BoatTelemetry => ({ gunMission: false, batteryAlerted: false, evac: { ...evac, ...e }, ...o }) as unknown as BoatTelemetry;
    const of = (x: BoatTelemetry): [number, boolean] => { const h = createPadHints(); writeMissionHints(h, x); return [h.smoke, h.swap]; };
    expect([of(t({})), of(t({ gunMission: true })), of(t({ gunMission: true, batteryAlerted: true })), of(t({ batteryAlerted: true }))]).toEqual([[SMOKE_ON_SEEN, false], [SMOKE_QUIET, false], [SMOKE_UNDER_GUNS, false], [SMOKE_ON_SEEN, false]]);
    const on = { enabled: true, phase: G_HIDDEN };
    expect(of(t({}, on))[1]).toBe(true);
    expect([of(t({}, { ...on, phase: G_UNDERWAY }))[1], of(t({}, { ...on, survivors: 3 }))[1], of(t({}, { ...on, nextSwitch: -1 }))[1], of(t({}, { ...on, settled: true }))[1]]).toEqual([false, false, false, false]);
  });
});
