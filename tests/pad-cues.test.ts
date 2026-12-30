// 右の盤の合図（v0.13.20。ui/pad-cues・core/aim-view の照準の判定）: 金の「今撃て」が嘘をつかないこと・煙幕の呼びかけは見つかった瞬間の 3 拍だけ・断った押しの秒。
import { describe, expect, it } from 'vitest';
import { LOCK_IN_M, LOCK_OUT_M, createAimView, reticleLock } from '../src/core/aim-view';
import { STEALTH_LIT, STEALTH_SAFE, STEALTH_SEEN, createHudView, type HudView } from '../src/core/hud-view';
import { CUES, PadCues } from '../src/ui/pad-cues';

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

describe('金の「今撃て」', () => {
  it('合っていて、見えている艦がいて、撃てる時だけ', () => {
    const aim = createAimView();
    aim.lock = true;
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
    aim.lock = true;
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
  it('断った押しの秒は 0.8 秒で消える', () => {
    const c = new PadCues();
    c.deny();
    run(c, ready({ smokeCoolS: 9 }), createAimView(), 0.7);
    expect(c.denyS).toBeGreaterThan(0);
    run(c, ready({ smokeCoolS: 9 }), createAimView(), 0.2);
    expect(c.denyS).toBe(0);
  });
});
