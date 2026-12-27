// 光の溜まりに照らされた海を 1 回で塗る升（systems/sea-pool-sheet と systems/sea-shader の POOL の式）: 溜まりを 1 つずつ重ねて塗った時と同じ明るさ・縁は照明半径でちょうど 0・見えている海はちょうど 1 回だけ塗る（重ね塗りも穴も無い）・世界の縁の外は、溜まりは光だけ・いつもの海は薄く溶けていく。
import { beforeEach, describe, expect, it } from 'vitest';
import { POOL_EDGE, POOL_WATER_ALPHA, SEA_SHORE_FADE_M } from '../src/config/water-art-config';

/** 画面の物の型に触るファイルは、型の検査（tsconfig.node）に入れずに読む */
const load = async (f: string): Promise<Record<string, unknown>> => (await import(/* @vite-ignore */ new URL(f, import.meta.url).pathname)) as Record<string, unknown>;
interface Sheet { touches(x0: number, y0: number, x1: number, y1: number): boolean; add(pen: unknown, x: number, y: number, R: number, rgb: number, power: number): void; draw(pen: unknown, sea: boolean): void }
const PoolSheet = (await load('../src/systems/sea-pool-sheet.ts'))['PoolSheet'] as new () => Sheet;
const { gridLines } = (await load('../src/systems/sea-grid.ts')) as { gridLines: (o: Float64Array, lo: number, hi: number, size: number, pad: number) => number };
const SeaPlane = (await load('../src/systems/sea-plane.ts'))['SeaPlane'] as new (W: number, H: number) => { draw(pen: unknown, pools: Sheet | null, tint: number, alpha: number): void };
const { seaPhase } = (await load('../src/systems/sea-phase.ts')) as { seaPhase: { halfW: number; halfH: number } };
const { poolLight } = (await load('../src/systems/sea-light-draw.ts')) as { poolLight: (r: number) => number };
const { LIT_FS, POOL_FS, SEA_FS } = (await load('../src/systems/sea-shader.ts')) as Record<string, string>;

type V = readonly [x: number, y: number, u: number, v: number, tint: number];
interface Quad { readonly p: readonly [V, V, V, V]; readonly kind: number; readonly reach: number; readonly glow: number }
/** 升を覚えるペン（見えている四角 view） */
function fakePen(view: readonly [number, number, number, number]): { pen: Record<string, unknown>; quads: Quad[] } {
  const quads: Quad[] = [];
  let last: [V, V] | null = null;
  const pen: Record<string, unknown> = {
    scale: 1.6, kind: 0, reach: 0, glow: 0, near: () => true,
    cut: () => { last = null; },
    seenInto: (o: Float64Array) => { for (let i = 0; i < 4; i++) o[i] = view[i]!; },
    row: (x0: number, y0: number, u0: number, v0: number, t0: number, x1: number, y1: number, u1: number, v1: number, t1: number) => {
      const r: [V, V] = [[x0, y0, u0, v0, t0], [x1, y1, u1, v1, t1]];
      if (last) quads.push({ p: [last[0], last[1], r[0], r[1]], kind: pen['kind'] as number, reach: pen['reach'] as number, glow: pen['glow'] as number });
      last = r;
    },
  };
  return { pen, quads };
}
const has = (q: Quad, x: number, y: number): boolean => x >= q.p[0][0] && x < q.p[1][0] && y >= q.p[0][1] && y < q.p[2][1];
const smooth = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const fall = (x: number): number => 1 / (1 + 0.25 * x) ** 4;
/** GLSL の poolOf の α（起伏の絵の値 crest・body で）を、升の角の間は三角形ごとの直線で */
function cover(q: Quad, x: number, y: number, crest: number, body: number): number {
  const s = (x - q.p[0][0]) / (q.p[1][0] - q.p[0][0]);
  const t = (y - q.p[0][1]) / (q.p[2][1] - q.p[0][1]);
  const at = (f: (v: V) => number): number => { // 積み方と同じ対角線（左上 → 右下）
    const [a, b, c, d] = q.p.map(f) as [number, number, number, number];
    return s > t ? a + (b - a) * s + (d - b) * t : a + (c - a) * t + (d - c) * s;
  };
  const r2 = at((v) => v[2]) ** 2 + at((v) => v[3]) ** 2;
  const e = 1 - smooth((1 - POOL_EDGE) ** 2, 1, r2);
  const p = ((q.glow >>> 24) / 255) * e * (0.5 + 0.5 * fall(7.5 * r2));
  const L = (2 * at((v) => v[4] >>> 24)) / 255; // 和の半分で詰まっている
  const a = (L + p) * crest + (L + p * e) * body;
  const h = Math.max(0, q.kind) * (1 - e) + q.reach * e;
  return a * (1 - h * a * (0.5 - (a * Math.max(0, 2 * h - 1)) / 6));
}
const paint = (qs: readonly Quad[], x: number, y: number, c: number, b: number): number => qs.filter((q) => has(q, x, y)).reduce((s, q) => 1 - (1 - s) * (1 - cover(q, x, y, c, b)), 0);
/** 1 つずつ塗った時（縁の消え方は水の体の方が早い） */
const one = (p: readonly number[], x: number, y: number, c: number, b: number): number => {
  const r = Math.hypot(x - p[0]!, y - p[1]!) / p[2]!;
  const e = 1 - smooth((1 - POOL_EDGE) ** 2, 1, r * r);
  return POOL_WATER_ALPHA * p[3]! * poolLight(r) * (c + b * e);
};

const VIEW = [3000, 2000, 6900, 3800] as const;
beforeEach(() => {
  seaPhase.halfW = 6000;
  seaPhase.halfH = 5000;
});

describe('光の溜まりに照らされた海の升', () => {
  it.each([
    ['1 つ', [[4800, 2900, 1510, 1]]],
    ['同じ所に 4 つ', [0, 1, 2, 3].map(() => [4800, 2900, 1510, 0.45])],
    ['ずれて 4 つ（縁も中も重なる）', [[4300, 2500, 1510, 0.4], [5200, 3300, 1510, 0.3], [5600, 2300, 1510, 0.35], [4900, 4600, 1510, 0.8]]],
    ['同じ所に 4 つ・どれも明るい（濃さの和が 1 を超える）', [0, 1, 2, 3].map((k) => [4800 + 90 * k, 2900, 1510, 0.45])],
    ['小さい溜まり', [[4000, 2600, 420, 1], [4500, 2800, 600, 0.5], [4100, 2650, 1510, 0.5]]],
  ] as const)('%s: 1 つずつ重ねて塗った時と同じ明るさ', (_n, pools) => {
    const f = fakePen(VIEW);
    const s = new PoolSheet();
    for (const p of pools) s.add(f.pen, p[0]!, p[1]!, p[2]!, 0xffffff, p[3]!);
    s.draw(f.pen, false);
    let worst = 0;
    for (let x = VIEW[0] + 3; x < VIEW[2]; x += 37) for (let y = VIEW[1] + 3; y < VIEW[3]; y += 41) for (const [c, b] of [[0.085, 0.27], [0.7, 0.2]] as const) {
      const want = pools.reduce((k, p) => 1 - (1 - k) * (1 - one(p, x, y, c, b)), 0);
      worst = Math.max(worst, Math.abs(paint(f.quads, x, y, c, b) - want));
    }
    expect(worst).toBeLessThan(0.03);
  });
  it('海も一緒に塗る時: 溜まりに掛かる升はどの点も海がちょうど 1 回・掛からない升は塗らない（いつもの海が塗る）・世界の縁の外は光だけ（岸へ SEA_SHORE_FADE_M まで）', () => {
    const f = fakePen([-300, 8800, 3600, 10600]);
    const s = new PoolSheet();
    s.add(f.pen, 400, 9700, 1510, 0xffffff, 1);
    s.add(f.pen, 900, 9400, 600, 0xffffff, 1);
    const cell = (v: number, size: number): [number, number] => [Math.floor(v / 128) * 128, Math.min(size, (Math.floor(v / 128) + 1) * 128)];
    const lit = (x: number, y: number): boolean => { const [x0, x1] = cell(x, 12000); const [y0, y1] = cell(y, 10000); return s.touches(x0, y0, x1, y1); };
    const want: (readonly [number, number, number])[] = [];
    for (let x = 1; x < 3600; x += 61) for (let y = 8801; y < 10000; y += 53) want.push([x, y, lit(x, y) ? 1 : 0]);
    expect([want.some((w) => w[2] === 0), want.some((w) => w[2] === 1)]).toEqual([true, true]);
    s.draw(f.pen, true);
    const seas = (x: number, y: number): number => f.quads.filter((q) => q.kind > -0.5 && has(q, x, y)).length;
    for (const [x, y, n] of want) expect(seas(x, y), `${x},${y}`).toBe(n);
    for (const [x, y] of [[-20, 9700], [400, 10030]] as const) {
      expect(seas(x, y)).toBe(0);
      expect(paint(f.quads, x, y, 0.1, 0.3)).toBeGreaterThan(0);
    }
    expect(paint(f.quads, 400, 10000 + SEA_SHORE_FADE_M + 5, 0.1, 0.3)).toBe(0);
  });
  it('溜まりが無ければ何も積まない・次のコマへ持ち越さない', () => {
    const f = fakePen(VIEW);
    const s = new PoolSheet();
    s.draw(f.pen, false);
    expect(f.quads).toHaveLength(0);
    s.add(f.pen, 4800, 2900, 1510, 0xffffff, 1);
    s.draw(f.pen, false);
    const n = f.quads.length;
    s.draw(f.pen, false);
    expect(f.quads).toHaveLength(n);
    s.draw(f.pen, true);
    expect(f.quads).toHaveLength(n);
  });
  it('格子の線は世界に固定・世界の縁でちょうど終わる（海と灯りが同じ線で割る）', () => {
    const o = new Float64Array(480);
    const at = (lo: number, hi: number, pad: number): number[] => Array.from(o.subarray(0, gridLines(o, lo, hi, 1000, pad)));
    expect(at(130, 390, 0)).toEqual([128, 256, 384, 512]);
    expect(at(-50, 200, 0)).toEqual([0, 128, 256]);
    expect(at(-50, 200, 70)).toEqual([-70, 0, 128, 256]);
    expect(at(900, 1200, 70)).toEqual([896, 1000, 1070]);
    expect(at(900, 1200, 0)).toEqual([896, 1000]);
  });
  it('海と一緒の時も起伏の絵は 1 回だけ読む・画素ごとの繰り返しが無い（重なりの数で重くならない）', () => {
    for (const s of [LIT_FS, POOL_FS, SEA_FS]) {
      expect(s!.split('texture2D(').length - 1).toBe(1);
      expect(s!.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/\bfor\s*\(|\bexp\s*\(|\bpow\s*\(/);
    }
  });
});

describe('いつもの海の升（systems/sea-plane）', () => {
  const W = 12000;
  const H = 9900; // 升で割り切れない高さも
  it.each([
    ['世界の中', [3000, 2000, 6900, 3800]],
    ['左上の角', [-900, -700, 1700, 800]],
    ['右下の角', [10900, 9000, 13800, 10600]],
    ['縁の外だけ', [12100, 4000, 13000, 4400]],
    ['世界より広い', [-2600, -2600, 14700, 12600]],
  ] as const)('%s: 見えている所はちょうど 1 回だけ塗る（溜まりに掛かる升は抜く）・縁の外は縁から離れるほど薄く、溶け切った先は塗らない', (_n, view) => {
    seaPhase.halfW = W / 2;
    seaPhase.halfH = H / 2;
    const f = fakePen(view);
    const pools = new PoolSheet();
    pools.add(f.pen, 4000, 2600, 700, 0xffffff, 1);
    pools.add(f.pen, 300, 200, 700, 0xffffff, 1);
    new SeaPlane(W, H).draw(f.pen, pools, 0xffffff, 1);
    const step = Math.max(61, (view[2] - view[0]) / 41);
    for (let x = view[0] + 3; x < view[2]; x += step) for (let y = view[1] + 3; y < view[3]; y += step * 1.1) {
      const qs = f.quads.filter((q) => has(q, x, y));
      const out = Math.hypot(Math.max(-x, 0, x - W), Math.max(-y, 0, y - H));
      if (out > 0) {
        expect(qs.length, `${x},${y}`).toBeLessThanOrEqual(1);
        if (out < 1400) expect(qs.length, `${x},${y}`).toBe(1);
        const a = qs.length === 0 ? 0 : Math.max(...qs[0]!.p.map((v) => v[4] >>> 24)) / 255;
        expect(a).toBeLessThanOrEqual(0.51);
        if (out > 1200) expect(a).toBeLessThan(0.06);
        continue;
      }
      const cell = qs.length === 0 ? null : qs[0]!;
      if (cell) expect(cell.p.every((v) => v[4] === 0xffffffff), `${x},${y}`).toBe(true);
      const gx = Math.floor(x / 128) * 128;
      const gy = Math.floor(y / 128) * 128;
      expect(qs.length, `${x},${y}`).toBe(pools.touches(gx, gy, Math.min(W, gx + 128), Math.min(H, gy + 128)) ? 0 : 1);
    }
  });
});
