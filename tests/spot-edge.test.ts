// 見つかった瞬間の決め（core/spot-edge。v0.13.20）: 段が変わった時だけ 1 回・間を空ける・別の艇に乗った時（［切替］）は、その艇がもう見つかっていても「今見つかった」と言わない。
import { describe, expect, it } from 'vitest';
import { STEALTH_LIT, STEALTH_SAFE, STEALTH_SEEN, createHudView } from '../src/core/hud-view';
import { SpotEdge } from '../src/core/spot-edge';

const DT = 1 / 60;
const run = (e: SpotEdge, v: ReturnType<typeof createHudView>, s: number, gap = 3): { spots: number; lits: number; boards: number } => {
  const n = { spots: 0, lits: 0, boards: 0 };
  for (let i = 0; i < s * 60; i++) {
    e.step(v, gap, DT);
    n.spots += e.spotted ? 1 : 0;
    n.lits += e.lit ? 1 : 0;
    n.boards += e.boarded ? 1 : 0;
  }
  return n;
};

describe('core/spot-edge', () => {
  it('見つかった時に 1 回・続く間は言わない・見失われてから間を空けてまた見つかれば、また 1 回', () => {
    const e = new SpotEdge();
    const v = createHudView();
    expect(run(e, v, 1).spots).toBe(0);
    v.stealth = STEALTH_SEEN;
    expect(run(e, v, 5)).toEqual({ spots: 1, lits: 0, boards: 0 });
    v.stealth = STEALTH_LIT; // 見つかったまま照らされた
    expect(run(e, v, 1)).toEqual({ spots: 0, lits: 1, boards: 0 });
    v.stealth = STEALTH_SAFE;
    run(e, v, 0.1);
    v.stealth = STEALTH_SEEN;
    expect(run(e, v, 1).spots).toBe(1);
    v.stealth = STEALTH_SAFE;
    run(e, v, 0.1);
    v.stealth = STEALTH_SEEN; // 間（3 秒）の内
    expect(run(e, v, 1).spots).toBe(0);
    expect(e.seq).toBe(2);
  });
  it('［切替］でもう見つかっている隊に乗っても言わない。見つかっていない隊に乗ってから見つかれば言う', () => {
    const e = new SpotEdge();
    const v = createHudView();
    run(e, v, 1);
    v.seat = 4;
    v.stealth = STEALTH_LIT;
    expect(run(e, v, 2)).toEqual({ spots: 0, lits: 0, boards: 1 });
    v.seat = 7;
    v.stealth = STEALTH_SAFE;
    expect(run(e, v, 1).boards).toBe(1);
    v.stealth = STEALTH_SEEN;
    expect(run(e, v, 1).spots).toBe(1);
  });
});
