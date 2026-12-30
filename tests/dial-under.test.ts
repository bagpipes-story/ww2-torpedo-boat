// 舵輪の下の海（core/dial-under。v0.13.20）: 見えている敵の船・味方の船・沿岸砲・見越し点が円に掛かれば透かす合図。海の上の字だけでは透かさない。透かしは決めた秒で入り、決めた秒で戻る。
import { describe, expect, it } from 'vitest';
import { DIAL_UNDER, DIAL_X, DIAL_Y } from '../src/config/hud-dial-config';
import { seaUnder, slide01 } from '../src/core/dial-under';
import { SEA_BATTERY, SEA_ENEMY, SEA_FRIEND, SEA_LABEL, createSeaView, pushSeaBox } from '../src/core/sea-view';

const under = (f: (v: ReturnType<typeof createSeaView>) => void): boolean => {
  const v = createSeaView();
  f(v);
  return seaUnder(v, DIAL_X, DIAL_Y, DIAL_UNDER.r, 23);
};

describe('core/dial-under', () => {
  it('船・味方・沿岸砲の箱が円に掛かれば真、字は数えない・離れていれば偽', () => {
    expect(under(() => undefined)).toBe(false);
    for (const k of [SEA_ENEMY, SEA_FRIEND, SEA_BATTERY]) expect(under((v) => pushSeaBox(v, k, DIAL_X + 150, DIAL_Y, 40, 10)), `${k}`).toBe(true);
    expect(under((v) => pushSeaBox(v, SEA_LABEL, DIAL_X, DIAL_Y, 40, 10))).toBe(false);
    expect(under((v) => pushSeaBox(v, SEA_ENEMY, DIAL_X + 180, DIAL_Y, 40, 10))).toBe(false);
    // 角: 箱の一番近い点で決める（真ん中どうしの遠さではない）
    expect(under((v) => pushSeaBox(v, SEA_ENEMY, DIAL_X + 140, DIAL_Y - 140, 40, 40))).toBe(false);
    expect(under((v) => pushSeaBox(v, SEA_ENEMY, DIAL_X + 130, DIAL_Y - 130, 40, 40))).toBe(true);
  });
  it('見越し点は出ている時だけ', () => {
    expect(under((v) => Object.assign(v, { leadOn: true, leadX: DIAL_X - 140, leadY: DIAL_Y }))).toBe(true);
    expect(under((v) => Object.assign(v, { leadOn: false, leadX: DIAL_X, leadY: DIAL_Y }))).toBe(false);
  });
  it('0.15 秒で透け、0.4 秒で戻る', () => {
    let a = 0;
    for (let i = 0; i < 9; i++) a = slide01(a, true, DIAL_UNDER.inS, DIAL_UNDER.outS, 1 / 60);
    expect(a).toBe(1);
    for (let i = 0; i < 23; i++) a = slide01(a, false, DIAL_UNDER.inS, DIAL_UNDER.outS, 1 / 60);
    expect(a).toBeGreaterThan(0);
    for (let i = 0; i < 2; i++) a = slide01(a, false, DIAL_UNDER.inS, DIAL_UNDER.outS, 1 / 60);
    expect(a).toBe(0);
  });
});
