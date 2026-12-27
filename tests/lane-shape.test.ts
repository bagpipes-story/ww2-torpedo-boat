// 水路の帯の輪郭（assets/lane-shape。us_07）: 1 つの多角形・どの頂点も水路の本当の広さ（区間から half m）の内・区間の両脇を覆う＝機雷の無い所だけを、角ばらずに塗る。
import { describe, expect, it } from 'vitest';
import { laneBands, laneOutline, type LaneSeg } from '../src/assets/lane-shape';

const LANES: readonly LaneSeg[] = [{ x0: 0, y0: 0, x1: 900, y1: -300 }, { x0: 900, y0: -300, x1: 1700, y1: -350 }, { x0: 1700, y0: -350, x1: 2300, y1: 200 }];
const dist = (l: LaneSeg, x: number, y: number): number => {
  const dx = l.x1 - l.x0;
  const dy = l.y1 - l.y0;
  const t = Math.min(1, Math.max(0, ((x - l.x0) * dx + (y - l.y0) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - l.x0 - dx * t, y - l.y0 - dy * t);
};
const inside = (P: readonly { x: number; y: number }[], x: number, y: number): boolean => {
  let r = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i]!.y > y !== P[j]!.y > y && x < ((P[j]!.x - P[i]!.x) * (y - P[i]!.y)) / (P[j]!.y - P[i]!.y) + P[i]!.x) r = !r;
  return r;
};

describe('水路の帯の輪郭', () => {
  it('us_07 の 5 本: 本線 4 本は 1 つの帯・帰投の輪からの枝は別の帯で、本線の縁の手前で止まる（重なって濃くならない）', () => {
    const S: LaneSeg[] = [[5150, 1850, 3750, 1450], [3750, 750, 3750, 1450], [3750, 1450, 3250, 1400], [3250, 1400, 2700, 1850], [2700, 1850, 2550, 2300]].map(([x0, y0, x1, y1]) => ({ x0: x0!, y0: y0!, x1: x1!, y1: y1! }));
    const b = laneBands(S, 150);
    expect(b.map((x) => x.length)).toEqual([4, 1]);
    expect(b[1]![0]).toEqual({ x0: 3750, y0: 750, x1: 3750, y1: 1300 });
  });
  it('頂点はどれも区間から half m（内の角は区間の内）・真ん中の線の両脇 0.9 倍までを覆い、1.1 倍の外は塗らない', () => {
    const P = laneOutline(LANES, 120);
    for (const p of P) expect(Math.min(...LANES.map((l) => dist(l, p.x, p.y)))).toBeLessThanOrEqual(120.001);
    for (const l of LANES) {
      const len = Math.hypot(l.x1 - l.x0, l.y1 - l.y0);
      for (let t = 0.05; t < 1; t += 0.1) for (const s of [-1, 1]) {
        const q = (k: number): [number, number] => [l.x0 + (l.x1 - l.x0) * t - ((l.y1 - l.y0) / len) * 120 * k * s, l.y0 + (l.y1 - l.y0) * t + ((l.x1 - l.x0) / len) * 120 * k * s];
        expect(inside(P, ...q(0.9))).toBe(true);
        const [x, y] = q(1.1);
        if (Math.min(...LANES.map((m) => dist(m, x, y))) > 120.5) expect(inside(P, x, y)).toBe(false);
      }
    }
  });
});
