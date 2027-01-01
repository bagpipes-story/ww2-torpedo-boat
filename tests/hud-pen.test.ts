// 描き手（v0.13.20。systems/quad-pen・hud-pen・canvas-pen）: 四角と輪が「正しい所・正しい絵の座標・正しい色」で頂点の列へ入る（Phaser の batchVert と同じ並び）・画面の外と透き通った物は積まない・
// 列がいっぱいなら流してから積む・WebGL の無い端末でも同じ所に描く。
import { describe, expect, it, vi } from 'vitest';
import { NUM_CHARS, NUM_PX } from '../src/config/hud-atlas-config';
import { SeededRng } from '../src/core/rng';

interface Frame { w: number; h: number; u0: number; v0: number; u1: number; v1: number }
interface Sink {
  scale: number; use(t: unknown): void; cut(): void;
  row(x0: number, y0: number, u0: number, v0: number, t0: number, x1: number, y1: number, u1: number, v1: number, t1: number): void;
  arc(cx: number, cy: number, ri: number, ro: number, r0: number, r1: number, n: number, u: number, v0: number, v1: number, rgb: number, a0: number, a1: number): void;
  sprite(x: number, y: number, w: number, h: number, cos: number, sin: number, u0: number, v0: number, u1: number, v1: number, tint: number): void;
}
interface QuadPenLike extends Sink { begin(p: unknown, src: unknown, cam: unknown): void }
interface HudPenLike {
  begin(s: Sink): void; alpha: number; frameOf(n: string): Frame; numWidth(size: number, n: number): number;
  img(f: Frame, x: number, y: number, t?: number, a?: number, k?: number, deg?: number): void; bar(x: number, y: number, w: number, h: number, t: number, a?: number): void;
  arc(cx: number, cy: number, r: number, w: number, d0: number, d1: number, t: number, a0?: number, a1?: number, soft?: boolean): void; plate(f: Frame, x: number, y: number, w: number, h: number, t?: number, a?: number): void;
  num(size: number, n: number, x: number, y: number, t: number): number; clock(size: number, s: number, x: number, y: number, t: number): number;
}
// 描き手は DOM の型を辿るので計算したパスで読む（tests/hud-card と同じ）
const load = async (m: string): Promise<Record<string, unknown>> => (await import(/* @vite-ignore */ ['..', 'src', 'systems', m].join('/'))) as Record<string, unknown>;
const { QuadPen, packTint } = (await load('quad-pen')) as unknown as { QuadPen: new () => QuadPenLike; packTint(rgb: number, a: number): number };
const { HudPen } = (await load('hud-pen')) as unknown as { HudPen: new (t: unknown, f: ReadonlyMap<string, Frame>) => HudPenLike };
const { CanvasPen } = (await load('canvas-pen')) as unknown as { CanvasPen: new (a: unknown) => Sink & { begin(c: unknown, cam: unknown): void; end(): void } };

interface Vert { x: number; y: number; u: number; v: number; unit: number; fx: number; t: number }
/** Phaser の列の偽物（cap は頂点の数の上限） */
function pipe(cap = 6000): { p: unknown; verts: () => Vert[]; flushed: number[] } {
  const buf = new ArrayBuffer(cap * 28);
  const F = new Float32Array(buf);
  const U = new Uint32Array(buf);
  const flushed: number[] = [];
  const p = {
    manager: { set: () => undefined }, vertexViewF32: F, vertexViewU32: U, currentShader: { vertexComponentCount: 7 }, currentBatch: { start: 0, count: 0 }, vertexCount: 0,
    shouldFlush: (n: number): boolean => p.vertexCount + n > cap, flush: (): void => { flushed.push(p.vertexCount); p.vertexCount = 0; }, setTexture2D: (): number => 3,
  };
  return { p, flushed, verts: () => Array.from({ length: p.vertexCount }, (_, i) => ({ x: F[i * 7]!, y: F[i * 7 + 1]!, u: F[i * 7 + 2]!, v: F[i * 7 + 3]!, unit: F[i * 7 + 4]!, fx: F[i * 7 + 5]!, t: U[i * 7 + 6]! })) };
}
const M = { a: 1.2, b: 0.5, c: -0.5, d: 1.2, e: 30, f: -12 };
const cam = { matrix: M, scrollX: 100, scrollY: 40, width: 1344, height: 720, zoom: 1, addToRenderList: () => undefined };
const flat = { ...cam, matrix: { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }, scrollX: 0, scrollY: 0 };
const put = (x: number, y: number): [number, number] => [M.a * (x - 100) + M.c * (y - 40) + M.e, M.b * (x - 100) + M.d * (y - 40) + M.f];
const start = (c: unknown = cam, cap = 6000): { q: QuadPenLike; k: ReturnType<typeof pipe> } => {
  const k = pipe(cap);
  const q = new QuadPen();
  q.begin(k.p, {}, c);
  q.use('tex');
  return { q, k };
};
const near = (v: Vert, x: number, y: number, u: number, w: number, t: number): void => {
  expect(v.x).toBeCloseTo(x, 3);
  expect(v.y).toBeCloseTo(y, 3);
  expect([v.u, v.v]).toEqual([Math.fround(u), Math.fround(w)]);
  expect([v.t, v.unit, v.fx]).toEqual([t, 3, 0]);
};

describe('数の書き手の限り（systems/hud-pen）', () => {
  it('数でない・負・終わりのない値は何も描かず、止まらず、幅も 0（描く途中の例外は画面ごと止まる）', () => {
    const { q, k } = start(flat);
    const p = new HudPen(null, new Map([...NUM_CHARS].flatMap((ch) => NUM_PX.map((_, n) => [`n${n}${ch}`, { w: 20, h: 30, u0: 0, v0: 0, u1: 1, v1: 1 }] as const))));
    p.begin(q);
    for (const n of [NaN, -1, Infinity, -Infinity, 1e6]) {
      expect(p.num(1, n, 100, 50, 0xffffff), `${n}`).toBe(100);
      if (n !== -1) expect(p.numWidth(1, n), `${n}`).toBe(0);
    }
    expect(k.verts()).toHaveLength(0);
    expect(p.num(1, 999_999, 100, 50, 0xffffff)).toBeGreaterThan(200);
    expect(k.verts()).toHaveLength(6 * 6);
  });
});

describe('四角のペン（systems/quad-pen）', () => {
  it('絵 1 枚: カメラの拡大と回転を掛けた 4 つの角が、三角 2 つ（左上・左下・右下 と 左上・右下・右上）の順に入る', () => {
    const r = new SeededRng(5);
    for (let i = 0; i < 40; i++) {
      const { q, k } = start();
      const [x, y, w, h, g] = [300 + r.next() * 500, 200 + r.next() * 200, 20 + r.next() * 90, 10 + r.next() * 60, r.next() * 7];
      const [co, si] = [Math.cos(g), Math.sin(g)];
      const t = packTint(0x4080c0, 0.8);
      q.sprite(x, y, w, h, co, si, 0.1, 0.2, 0.3, 0.4, t);
      const at = (sx: number, sy: number): [number, number] => put(x + sx * (w / 2) * co - sy * (h / 2) * si, y + sx * (w / 2) * si + sy * (h / 2) * co);
      const v = k.verts();
      expect(v).toHaveLength(6);
      const want: [number, number, number, number][] = [[-1, -1, 0.1, 0.2], [-1, 1, 0.1, 0.4], [1, 1, 0.3, 0.4], [-1, -1, 0.1, 0.2], [1, 1, 0.3, 0.4], [1, -1, 0.3, 0.2]];
      want.forEach(([sx, sy, u, w2], n) => near(v[n]!, ...at(sx, sy), u, w2, t));
    }
  });
  it('輪: 辺ごとの点は中心からの向き（0＝上・時計回り）と半径のとおり・濃さは両端の間を一様に', () => {
    const { q, k } = start();
    const [cx, cy, n] = [500, 300, 37];
    q.arc(cx, cy, 60, 80, 0.3, 5.9, n, 0.5, 0.6, 0.7, 0xff8040, 0.2, 1);
    const v = k.verts();
    expect(v).toHaveLength(n * 6);
    for (let i = 0; i < n; i++) {
      for (const [m, j, ro] of [[0, i, 60], [1, i + 1, 60], [2, i + 1, 80], [5, i, 80]] as const) {
        const d = 0.3 + (5.6 * j) / n;
        near(v[i * 6 + m]!, ...put(cx + Math.sin(d) * ro, cy - Math.cos(d) * ro), 0.5, ro === 60 ? 0.6 : 0.7, packTint(0xff8040, 0.2 + (0.8 * j) / n));
      }
    }
  });
  it('帯は前の行とだけつながり、cut で切れる', () => {
    const { q, k } = start(flat);
    const t = packTint(0xffffff, 1);
    q.row(100, 100, 0, 0, t, 120, 100, 1, 0, t);
    q.row(100, 150, 0, 1, t, 120, 150, 1, 1, t);
    q.cut();
    q.row(300, 100, 0, 0, t, 320, 100, 1, 0, t);
    const v = k.verts();
    expect(v.map((o) => [o.x, o.y])).toEqual([[100, 100], [100, 150], [120, 150], [100, 100], [120, 150], [120, 100]]);
  });
  it('透き通った物・画面の外の物は積まない。列がいっぱいなら流してから積む', () => {
    const { q, k } = start(flat, 18);
    q.sprite(400, 300, 20, 20, 1, 0, 0, 0, 1, 1, packTint(0xffffff, 0));
    q.sprite(-40, 300, 20, 20, 1, 0, 0, 0, 1, 1, packTint(0xffffff, 1));
    q.sprite(400, 760, 20, 20, 1, 0, 0, 0, 1, 1, packTint(0xffffff, 1));
    expect(k.verts()).toHaveLength(0);
    for (let i = 0; i < 4; i++) q.sprite(100 + i * 30, 300, 20, 20, 1, 0, 0, 0, 1, 1, packTint(0xffffff, 1));
    expect(k.flushed).toEqual([18]);
    expect(k.verts()).toHaveLength(6);
  });
});

const F = (w: number, h: number, i: number): Frame => ({ w, h, u0: i * 0.01, v0: 0.1, u1: i * 0.01 + 0.005, v1: 0.2 });
const FRAMES = new Map<string, Frame>([['band', F(8, 16, 1)], ['soft', F(8, 16, 2)], ['dot', F(6, 6, 3)], ['plate', F(44, 44, 4)], ...NUM_PX.flatMap((_, s) => [...NUM_CHARS].map((ch, i) => [`n${s}${ch}`, F(12, 20, 10 + i)] as const))]);

describe('HUD のペン（systems/hud-pen）', () => {
  const open = (): { p: HudPenLike; log: unknown[][] } => {
    const log: unknown[][] = [];
    const rec = (n: string) => (...a: unknown[]): void => void log.push([n, ...a]);
    const p = new HudPen('tex', FRAMES);
    p.begin({ scale: 1, use: rec('use'), cut: rec('cut'), row: rec('row'), arc: rec('arc'), sprite: rec('sprite') });
    log.length = 0;
    return { p, log };
  };
  it('数字は桁の順に等しい間で並び、右端を返す。時計は m:ss', () => {
    const { p, log } = open();
    const adv = NUM_PX[1]! * 0.602;
    expect(p.num(1, 305, 100, 50, 0xffffff)).toBeCloseTo(100 + adv * 3, 6);
    const digit = (l: unknown[]): string => NUM_CHARS[Math.round((l[7] as number) * 100) - 10]!;
    expect(log.map((l) => [digit(l), Math.round(l[1] as number)]).sort((a, b) => (a[1] as number) - (b[1] as number)).map((l) => l[0]).join('')).toBe('305');
    expect(p.numWidth(1, 305)).toBeCloseTo(adv * 3, 6);
    log.length = 0;
    p.clock(1, 67, 0, 0, 0xffffff);
    expect(log.sort((a, b) => (a[1] as number) - (b[1] as number)).map(digit).join('')).toBe('1:07');
  });
  it('板は角を伸ばさない 9 切りで、すき間なく箱を埋める・全体の濃さは掛け算・無い枠は何も描かない', () => {
    const { p, log } = open();
    p.alpha = 0.5;
    p.plate(p.frameOf('plate'), 10, 20, 300, 80, 0xffffff, 0.6);
    expect(log).toHaveLength(9);
    expect(log.reduce((s, l) => s + (l[3] as number) * (l[4] as number), 0)).toBeCloseTo(300 * 80, 6);
    expect([log[0]![3], log[0]![4]]).toEqual([12, 12]);
    expect((log[0]!.at(-1) as number) >>> 24).toBe(76); // 0.5 × 0.6 × 255
    log.length = 0;
    p.img(p.frameOf('無い'), 0, 0);
    p.arc(0, 0, 50, 4, 30, 30, 0xffffff);
    p.bar(0, 0, 0, 5, 0xffffff);
    expect(log).toEqual([]);
  });
  it('輪の辺の数は大きさから（小さい輪は粗く・大きい輪は細かく。弦と弧のずれは画面の 0.5 px まで）', () => {
    for (const r of [20, 58, 130, 400, 900]) {
      const { p, log } = open();
      p.arc(0, 0, r, 4, 0, 360, 0xffffff);
      const n = log[0]![7] as number;
      expect(r * (1 - Math.cos(Math.PI / n)), `${r}`).toBeLessThan(0.5);
      expect(n, `${r}`).toBeLessThanOrEqual(144);
    }
  });
});

describe('WebGL の無い端末（systems/canvas-pen）', () => {
  it('同じ呼び出しで、輪は同じ中心と向きの弧・絵は同じ所の drawImage（色を掛けた写しは 1 回だけ作る）・棒は塗り', () => {
    const calls: [string, ...unknown[]][] = [];
    const made: unknown[] = [];
    const ctx = (): unknown => new Proxy({} as Record<string, unknown>, { get: (s, k: string) => (k in s ? s[k] : (...a: unknown[]) => void calls.push([k, ...a])), set: (s, k: string, v) => ((s[k] = v), true) });
    vi.stubGlobal('document', { createElement: () => { const c = { width: 0, height: 0, getContext: ctx }; made.push(c); return c; } });
    const c = new CanvasPen({ canvas: { width: 1000, height: 500 }, frames: FRAMES });
    const p = new HudPen(null, FRAMES);
    c.begin(ctx(), { matrix: { a: 1, b: 0 }, scrollX: 0, scrollY: 0 });
    p.begin(c);
    p.arc(200, 300, 90, 6, 0, 90, 0xff0000);
    const arc = calls.find((l) => l[0] === 'arc')!;
    expect([arc[1], arc[2], arc[3]]).toEqual([200, 300, 90]);
    expect([arc[4], arc[5]]).toEqual([-Math.PI / 2, 0]); // 上から時計回りに右まで
    expect(calls.some((l) => l[0] === 'stroke')).toBe(true);
    calls.length = 0;
    p.img(p.frameOf('plate'), 50, 60, 0x4080c0);
    p.img(p.frameOf('plate'), 90, 60, 0x4080c0);
    expect(made).toHaveLength(1);
    expect(calls.filter((l) => l[0] === 'transform').map((l) => [l[5], l[6]])).toEqual([[50, 60], [90, 60]]);
    expect(calls.filter((l) => l[0] === 'drawImage' && l[1] === made[0])).toHaveLength(2);
    calls.length = 0;
    p.bar(10, 20, 100, 8, 0xffffff);
    expect(calls.filter((l) => l[0] === 'fillRect')).toEqual([['fillRect', -50, -4, 100, 8]]);
    calls.length = 0;
    p.img(p.frameOf('plate'), 50, 60, 0xffffff, 0);
    expect(calls.filter((l) => l[0] === 'drawImage')).toEqual([]);
    c.end();
    vi.unstubAllGlobals();
  });
});
