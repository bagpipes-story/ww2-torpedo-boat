// 水路の帯の形（assets/lane-shape。us_07）: 1 つにつながった行の並び・どの点も水路の本当の広さ（区間から half m）の内・区間の両脇を覆う＝機雷の無い所だけを、角ばらずに塗る。塗りは 1 回だけ（重ね塗りにしない）。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LANE_LINE, LANE_ROW, laneBands, laneLines, laneRows, type LaneSeg } from '../src/assets/lane-shape';

const LANES: readonly LaneSeg[] = [{ x0: 0, y0: 0, x1: 900, y1: -300 }, { x0: 900, y0: -300, x1: 1700, y1: -350 }, { x0: 1700, y0: -350, x1: 2300, y1: 200 }];
const US07: LaneSeg[] = [[5150, 1850, 3750, 1450], [3750, 750, 3750, 1450], [3750, 1450, 3250, 1400], [3250, 1400, 2700, 1850], [2700, 1850, 2550, 2300]].map(([x0, y0, x1, y1]) => ({ x0: x0!, y0: y0!, x1: x1!, y1: y1! }));
const dist = (l: LaneSeg, x: number, y: number): number => {
  const dx = l.x1 - l.x0;
  const dy = l.y1 - l.y0;
  const t = Math.min(1, Math.max(0, ((x - l.x0) * dx + (y - l.y0) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - l.x0 - dx * t, y - l.y0 - dy * t);
};
/** 行の並びから、点 (x, y) の濃さ（縁 0・芯 1。間は直線）。3 本の帯の四角を 2 つずつの三角形で */
function inkAt(r: Float32Array, x: number, y: number): number {
  let sum = 0;
  for (let o = LANE_ROW; o < r.length; o += LANE_ROW) {
    for (let k = 0; k < 3; k++) {
      const p = [o - LANE_ROW, o].flatMap((q) => [k, k + 1].map((c) => [r[q + c * 2]!, r[q + c * 2 + 1]!, c === 0 || c === 3 ? 0 : r[q + 8]!] as const));
      for (const [a, b, c] of [[p[0]!, p[2]!, p[3]!], [p[0]!, p[3]!, p[1]!]] as const) {
        const d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
        if (Math.abs(d) < 1e-6) continue;
        const u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / d;
        const v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d;
        if (u >= 0 && v >= 0 && u + v < 1) sum += u * a[2] + v * b[2] + (1 - u - v) * c[2];
      }
    }
  }
  return sum;
}

describe('水路の帯の形', () => {
  it('us_07 の 5 本: 本線 4 本は 1 つの帯・帰投の輪からの枝は別の帯。枝のつなぎ目でも濃さは 1 を大きく超えず、切れ目も無い', () => {
    expect(laneBands(US07).map((x) => x.length)).toEqual([4, 1]);
    const rows = laneRows(US07, 150, 36);
    const at = (x: number, y: number): number => rows.reduce((s, r) => s + inkAt(r, x, y), 0);
    for (let y = 900; y < 1440; y += 7) {
      expect(at(3751, y), `${y}`).toBeGreaterThan(0.75);
      expect(at(3751, y), `${y}`).toBeLessThan(1.35);
    }
  });
  it('どの点も区間から half m の内・芯の広さは濃さ 1・縁で 0', () => {
    const [r] = laneRows(LANES, 120, 30);
    for (let o = 0; o < r!.length; o += LANE_ROW) for (let c = 0; c < 4; c++) expect(Math.min(...LANES.map((l) => dist(l, r![o + c * 2]!, r![o + c * 2 + 1]!)))).toBeLessThanOrEqual(120.01);
    for (const l of LANES) {
      const len = Math.hypot(l.x1 - l.x0, l.y1 - l.y0);
      for (let t = 0.1; t < 0.95; t += 0.1) for (const s of [-1, 1]) {
        const q = (m: number): [number, number] => [l.x0 + (l.x1 - l.x0) * t - ((l.y1 - l.y0) / len) * m * s, l.y0 + (l.y1 - l.y0) * t + ((l.x1 - l.x0) / len) * m * s];
        expect(inkAt(r!, ...q(80))).toBeCloseTo(1, 1);
        const [x, y] = q(121);
        if (Math.min(...LANES.map((m) => dist(m, x, y))) > 120.5) expect(inkAt(r!, x, y)).toBe(0);
      }
    }
  });
  it('両縁の光の筋: 縁の内側 w m に沿い（どの点も水路の本当の広さの内）、縁ごとに 1 本。ほかの帯の口を横切る所では消える＝枝の入口をふさがない', () => {
    const lines = laneLines(US07, 150, 16);
    expect(lines).toHaveLength(4); // 帯 2 つ × 両縁
    let mouth = 1;
    let most = 0;
    for (const r of lines) for (let o = 0; o < r.length; o += LANE_LINE) {
      const [ox, oy, px, py, ix, iy, a] = Array.from(r.subarray(o, o + LANE_LINE)) as [number, number, number, number, number, number, number];
      expect(Math.min(...US07.map((l) => dist(l, ox, oy)))).toBeLessThanOrEqual(150.01);
      expect(Math.hypot(px - ox, py - oy)).toBeCloseTo(Math.hypot(px - ix, py - iy), 3);
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThanOrEqual(1);
      most = Math.max(most, a);
      if (Math.abs(px - 3750) < 100 && py < 1400 && py > 1250) mouth = Math.min(mouth, a);
    }
    expect(most).toBeGreaterThan(0.8);
    expect(mouth).toBe(0);
  });
  it('描く側は 1 回の塗り（Graphics の重ね塗りに戻さない・描く間に確保しない）', () => {
    const src = readFileSync('src/systems/lane-view.ts', 'utf8');
    const draw = src.slice(src.indexOf('addQuadLayer(scene, depth'), src.indexOf('/** Canvas の描画'));
    expect(draw).not.toMatch(/new |\[\]|\.map\(|\.filter\(|fillPoints/);
    expect(src.match(/fillPoints/g)).toHaveLength(1);
    expect(readFileSync('src/systems/rescue-view.ts', 'utf8')).not.toContain('graphics()');
  });
});
