// 浅瀬の速さの上限の覚え（core/reef-watch。v0.13.20）: 警告は守った瞬間に消える（core/shallows）が、舵輪の輪は、浅瀬へ入って出るか、艇首がそれて 3 秒たつまで残る。
import { describe, expect, it } from 'vitest';
import { REEF_AWAY_S, ReefWatch } from '../src/core/reef-watch';
import { SHALLOW_APPROACHING, SHALLOW_GROUNDED, SHALLOW_INSIDE, SHALLOW_NONE } from '../src/core/shallows';

const KEEP = 600;
const step = (w: ReefWatch, state: number, ahead: number, s: number): boolean => {
  let on = w.on;
  for (let i = 0; i < Math.round(s * 60); i++) on = w.step(state, ahead, KEEP, 1 / 60);
  return on;
};

describe('core/reef-watch', () => {
  it('警告の前は出さない。先に浅瀬があるだけでは出さない', () => {
    expect(step(new ReefWatch(), SHALLOW_NONE, 300, 5)).toBe(false);
  });
  it('守って警告が消えても、艇首が浅瀬を向いている間はずっと残る（止まっていても）。入って出れば消える', () => {
    const w = new ReefWatch();
    expect(step(w, SHALLOW_APPROACHING, 0, 0.2)).toBe(true);
    expect(step(w, SHALLOW_NONE, 300, 20)).toBe(true);
    expect(step(w, SHALLOW_INSIDE, 0, 8)).toBe(true);
    expect(step(w, SHALLOW_NONE, Infinity, 1 / 60)).toBe(false);
  });
  it('抜けた先にまだ別の浅瀬があれば続ける', () => {
    const w = new ReefWatch();
    step(w, SHALLOW_APPROACHING, 0, 0.1);
    step(w, SHALLOW_INSIDE, 0, 1);
    expect(step(w, SHALLOW_NONE, 200, 2)).toBe(true);
  });
  it('艇首がそれて 3 秒で消える。途中でまた向けば数え直す', () => {
    const w = new ReefWatch();
    step(w, SHALLOW_APPROACHING, 0, 0.1);
    expect(step(w, SHALLOW_NONE, Infinity, REEF_AWAY_S - 0.2)).toBe(true);
    expect(step(w, SHALLOW_NONE, 400, 0.1)).toBe(true);
    expect(step(w, SHALLOW_NONE, KEEP + 1, REEF_AWAY_S - 0.2)).toBe(true); // 遠い浅瀬は「先に無い」
    expect(step(w, SHALLOW_NONE, KEEP + 1, 0.4)).toBe(false);
  });
  it('艇首の先にまだあるか（near）は、輪が残っている間も今の艇首で言う', () => {
    const w = new ReefWatch();
    step(w, SHALLOW_APPROACHING, 0, 0.1);
    step(w, SHALLOW_NONE, 400, 0.5);
    expect([w.on, w.near]).toEqual([true, true]);
    step(w, SHALLOW_NONE, Infinity, 1 / 60);
    expect([w.on, w.near]).toEqual([true, false]);
  });
  it('座礁したら覚えを消す', () => {
    const w = new ReefWatch();
    step(w, SHALLOW_APPROACHING, 0, 0.1);
    expect(step(w, SHALLOW_GROUNDED, 0, 0.1)).toBe(false);
  });
});
