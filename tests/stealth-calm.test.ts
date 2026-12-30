// 札と舵輪に渡す「見つかり方」のちらつき止め（core/stealth-calm。v0.13.20）: 探照灯が 1 コマだけ掠めても「照射中！」に替わらず、離れても 0.6 秒は残る。
import { describe, expect, it } from 'vitest';
import { STEALTH_CLEAR, STEALTH_FLARE, STEALTH_LIT, STEALTH_SEEN, createHudView } from '../src/core/hud-view';
import { StealthCalm } from '../src/core/stealth-calm';

const DT = 1 / 60;
function run(frames: readonly number[], deg = 40): { shown: number[]; degs: number[] } {
  const c = new StealthCalm();
  const v = createHudView();
  const shown: number[] = [];
  const degs: number[] = [];
  for (const s of frames) {
    v.stealth = s as typeof v.stealth;
    v.litDeg = s === STEALTH_LIT ? deg : NaN;
    c.step(v, DT);
    shown.push(v.stealth);
    degs.push(v.litDeg);
  }
  return { shown, degs };
}
const times = (n: number, s: number): number[] => new Array<number>(n).fill(s);

describe('core/stealth-calm', () => {
  it('見つかっている間に 1 コマだけ照らされても、札は「発見された！」のまま', () => {
    const f = [...times(30, STEALTH_SEEN), ...Array.from({ length: 5 }, () => [STEALTH_LIT, ...times(29, STEALTH_SEEN)]).flat()];
    expect(new Set(run(f).shown)).toEqual(new Set([STEALTH_SEEN]));
  });
  it('照らされ続ければ 0.12 秒で替わり、光が外れても 0.6 秒は残って（向きも最後の値）、その後に戻る', () => {
    const { shown, degs } = run([...times(30, STEALTH_SEEN), ...times(30, STEALTH_LIT), ...times(60, STEALTH_SEEN)]);
    const on = shown.indexOf(STEALTH_LIT);
    expect(on - 30).toBeGreaterThan(4);
    expect(on - 30).toBeLessThan(11);
    const off = shown.lastIndexOf(STEALTH_LIT);
    expect((off - 59) * DT).toBeGreaterThan(0.5);
    expect((off - 59) * DT).toBeLessThan(0.7);
    for (let i = on; i <= off; i++) expect(degs[i]).toBe(40);
    expect(degs[off + 1]).toBeNaN();
  });
  it('別の艇に乗ったら（seat）、その艇の今の段をすぐ出す＝前の隊の「照射中！」を引きずらず、照らされている隊はすぐ「照射中！」', () => {
    const c = new StealthCalm();
    const v = createHudView();
    const put = (s: number, seat: number, deg = NaN): [number, number] => {
      Object.assign(v, { stealth: s, seat, litDeg: deg });
      c.step(v, DT);
      return [v.stealth, v.litDeg];
    };
    for (let i = 0; i < 30; i++) put(STEALTH_LIT, 1, 40);
    expect(put(STEALTH_SEEN, 1)[0]).toBe(STEALTH_LIT); // 同じ艇なら 0.6 秒は残る
    expect(put(STEALTH_SEEN, 2)).toEqual([STEALTH_SEEN, NaN]);
    expect(put(STEALTH_LIT, 3, 200)).toEqual([STEALTH_LIT, 200]);
  });
  it('見失った（見えない）時は待たずに消え、照明弾も同じ決め', () => {
    const { shown } = run([...times(30, STEALTH_LIT), ...times(3, STEALTH_CLEAR)]);
    expect(shown[30]).toBe(STEALTH_CLEAR);
    expect(run(times(30, STEALTH_FLARE)).shown[29]).toBe(STEALTH_FLARE);
  });
});
