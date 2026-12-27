// 艦と艇を照らす光の表（systems/ship-lights）と自動の切り下げ（ship-light-quality）: 橙の光 8 つと冷たい光 4 つを近くて強い順に・数の境で濃さがなめらかに 0 へ・遠い光は渡さない・任務の終わりで空・
// 船体に当たらない光だけを LightFx の玉が代わる・遅い時だけ焼いた絵へ（艦の無い画面でも同じだけ遅い端末では替えない）。絵だけ＝乱数も世界も使わない。
import { beforeEach, describe, expect, it } from 'vitest';
import { HULL_LAMPS, SHIP_LIGHT_COOL, SHIP_LIGHT_EASE, SHIP_LIGHT_MAX, SHIP_LIGHT_WARM, STEP_DOWN_MS, STEP_DOWN_S } from '../src/config/ship-light-config';
import { LIGHT_KIND } from '../src/systems/light-slots';
import { ShipLightQuality } from '../src/systems/ship-light-quality';
import { LIGHT_COL, LIGHT_DIR, LIGHT_POS, LIGHT_STATE, shipDay, shipLightOffer, shipLightShare, shipLightsBegin, shipLightsEnd, shipLightsReset } from '../src/systems/ship-lights';

const on = (i: number): boolean => LIGHT_COL[i * 4]! + LIGHT_COL[i * 4 + 1]! + LIGHT_COL[i * 4 + 2]! > 0;
const count = (a: number, b: number): number => { let n = 0; for (let i = a; i < b; i++) if (on(i)) n++; return n; };
const warm = (x: number, k: number, owner = -1): void => shipLightOffer(true, 1, owner, x, 0, 10, 400, k, k * 0.5, k * 0.2);
const cool = (x: number, w: number): void => shipLightOffer(false, w, -1, x, 0, 26, 3000, 0.5, 0.6, 0.6, 0.99, 1, 0, 90);
const DT = 1 / 60;
beforeEach(() => shipLightsReset());

describe('船体を照らす光の表', () => {
  it('何も無ければ 0・橙は 8 つ、冷たい光は 4 つまで（別々に数える＝爆発が続いても探照灯の光は消えない）・強い順に入る', () => {
    shipLightsBegin(0, 0, 1000);
    shipLightsEnd(DT);
    expect(count(0, SHIP_LIGHT_MAX)).toBe(0);
    shipLightsBegin(0, 0, 1000);
    cool(50, 1);
    for (let i = 0; i < 30; i++) warm(200, 1 + i);
    for (let i = 0; i < 9; i++) cool(60, 0.2 - i * 0.02);
    shipLightsEnd(DT);
    expect(count(0, SHIP_LIGHT_WARM)).toBe(SHIP_LIGHT_WARM);
    expect(count(SHIP_LIGHT_WARM, SHIP_LIGHT_MAX)).toBeLessThanOrEqual(SHIP_LIGHT_COOL);
    expect(LIGHT_COL[0]).toBe(30);
    expect(LIGHT_POS[SHIP_LIGHT_WARM * 4]).toBe(50);
    expect([LIGHT_DIR[3], LIGHT_DIR[SHIP_LIGHT_WARM * 4 + 3]]).toEqual([1, 0]); // 探照灯は橙に染めない
  });
  it('数の境: 次に強い光と同じ強さなら 0・少し強ければ全部の濃さ＝入れ替わる時にぱっと変わらない。持ち主へ当たっている割合を返す', () => {
    shipLightsBegin(0, 0, 1000);
    for (let i = 0; i < SHIP_LIGHT_WARM - 1; i++) warm(0, 10 + i, i);
    warm(0, 5, 90);
    warm(0, 5, 91);
    shipLightsEnd(DT);
    expect(shipLightShare(90)).toBe(0);
    expect(shipLightShare(91)).toBe(0);
    expect(shipLightShare(3)).toBe(1);
    shipLightsBegin(0, 0, 1000);
    for (let i = 0; i < SHIP_LIGHT_WARM - 1; i++) warm(0, 10 + i, i);
    warm(0, 5, 90);
    warm(0, 5 * (1 - SHIP_LIGHT_EASE / 2), 91);
    shipLightsEnd(DT);
    expect(shipLightShare(90)).toBeCloseTo(0.5, 2);
    shipLightsBegin(0, 0, 1000);
    warm(0, 5, 90);
    shipLightsEnd(DT);
    expect(shipLightShare(90)).toBe(1); // 数が足りていれば弱い光も全部
  });
  it('見えている所に届かない光は渡さない・並べ直しで消える・作り直しで空と夜へ戻る', () => {
    shipLightsBegin(0, 0, 500);
    warm(9000, 50);
    warm(10, 1);
    const v = LIGHT_STATE.version;
    shipLightsEnd(DT);
    expect(LIGHT_STATE.version).toBe(v + 1);
    expect(count(0, SHIP_LIGHT_MAX)).toBe(1);
    shipLightsBegin(0, 0, 500);
    shipLightsEnd(DT);
    expect(count(0, SHIP_LIGHT_MAX)).toBe(0);
    warm(10, 1);
    shipDay.t = 1;
    shipLightsReset();
    expect([shipDay.t, count(0, SHIP_LIGHT_MAX)]).toEqual([0, 0]);
  });
  it('火の光の色は白くならず、橙から赤へ冷える。水の中の光は船体を照らさない（light-slots の種類の順）', () => {
    expect(HULL_LAMPS).toHaveLength(Object.keys(LIGHT_KIND).length);
    expect(HULL_LAMPS[LIGHT_KIND.deep]).toBeNull();
    for (const l of HULL_LAMPS) {
      if (!l) continue;
      for (const c of [l.c0, l.c1]) {
        expect(c[1] / c[0]).toBeLessThan(0.7);
        expect(c[2] / c[0]).toBeLessThan(0.45);
      }
      expect(l.c1[1]).toBeLessThanOrEqual(l.c0[1]);
    }
    expect(HULL_LAMPS[LIGHT_KIND.blast]!.gain).toBeGreaterThan(HULL_LAMPS[LIGHT_KIND.mainGun]!.gain);
    expect(HULL_LAMPS[LIGHT_KIND.mainGun]!.gain).toBeGreaterThan(HULL_LAMPS[LIGHT_KIND.gun]!.gain);
  });
});

describe('自動の切り下げ', () => {
  const run = (q: ShipLightQuality, ms: number, ships: number, s: number): void => { for (let t = 0; t < s * 1000; t += ms) q.frame(ms, ships); };
  it('艦の出ている間だけ遅い（境を超えて 3 秒）なら焼いた絵へ・ふつうの速さなら替えない', () => {
    const ok = new ShipLightQuality();
    run(ok, 16.7, 0, 2);
    run(ok, 17, 12, 60);
    expect(ok.flat).toBe(false);
    const slow = new ShipLightQuality();
    run(slow, 16.7, 0, 2);
    run(slow, STEP_DOWN_MS * 1.5, 12, STEP_DOWN_S - 0.5);
    expect(slow.flat).toBe(false);
    run(slow, STEP_DOWN_MS * 1.5, 12, 6);
    expect(slow.flat).toBe(true);
  });
  it('艦の無い画面でも同じだけ遅い端末（低電力の 30 コマ）では替えない・裏へ回った 1 コマは数えない', () => {
    const q = new ShipLightQuality();
    run(q, 33.4, 0, 3);
    run(q, 34, 12, 30);
    q.frame(5000, 12);
    expect(q.flat).toBe(false);
  });
});
