// 灯りに照らされた陸（v0.13.17。systems/land-light）と寄せ波（assets/land-surf・land-crowns）: 灯りの形の中だけを塗る・陸に掛からなければ何も描かない・小さい砲口では木がちらつかない・波は枝の上に掛からない・木の沼では淡い筋だけ。
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { crownFront } from '../src/assets/land-crowns';
import { landQuads } from '../src/assets/land-quads';
import { passesOf } from '../src/assets/land-scatter';
import { LAND_SURF_BAND } from '../src/assets/land-tiles';
import { LAND_LIT_HIGH_M, LAND_LIT_LOW_M, LAND_LIT_POOL } from '../src/config/land-light-config';
import { LIGHT_KIND } from '../src/systems/light-slots';
import { bake, bakerOf, coastOf, finish } from './land-kit';

vi.setConfig({ testTimeout: 60_000 });
/** 画面の物（Phaser の型）に触るファイルは、型の検査（tsconfig.node）に入れずに読む */
const lit = (await import(/* @vite-ignore */ new URL('../src/systems/land-light.ts', import.meta.url).pathname)) as {
  litLand: unknown[]; landPool(pen: unknown, q: unknown, p: number): void; landBeam(pen: unknown, b: unknown): void; landFire(pen: unknown, L: unknown, i: number): void;
};
interface Patch { x0: number; y0: number; x1: number; y1: number; u0: number; v0: number; loc: number[]; top: number; low: number; c: number[]; kind: number }
const H = 2500;
function fakePen(): { pen: Record<string, unknown>; out: Patch[]; used: unknown[] } {
  const out: Patch[] = [], used: unknown[] = [];
  const pen = {
    kind: 0, near: () => true, picture: (t: unknown) => used.push(t),
    patch(x0: number, y0: number, x1: number, y1: number, u0: number, v0: number, _u1: number, _v1: number, loc: Float64Array, ...c: number[]) { const a = c.map((q) => q >>> 24); out.push({ x0, y0, x1, y1, u0, v0, loc: [...loc], top: Math.max(a[0]!, a[1]!), low: Math.max(a[2]!, a[3]!), c: a, kind: this.kind }); },
  };
  return { pen, out, used };
}
/** 南の岸の切れ 2 枚（幅 300 m・奥行き −12〜450 m） */
const corner = ([alphaTopLeft, alphaTopRight, alphaBottomLeft, alphaBottomRight]: Four): object => ({ alphaTopLeft, alphaTopRight, alphaBottomLeft, alphaBottomRight });
type Four = readonly [number, number, number, number];
/** a は四隅の濃さ [左上, 右上, 左下, 右下]。Phaser の Image と同じく、四隅を書いても alpha は 1 のまま */
const tile = (x0: number, a: number | Four = 1, visible = true, litL = 1, litR = 1): object => ({ img: { visible, alpha: 1, ...corner(typeof a === 'number' ? [a, a, a, a] : a), frame: { glTexture: `t${x0}` } }, litL, litR, x0, x1: x0 + 300, y0: H - 12, y1: H + 450, u0: 0, ku: 1 / 300, v0: 0, kv: 1 / 462, shoreY: H, sign: 1 });
const pool = (x: number, y: number, R: number): object => ({ img: { x, y, displayWidth: 2 * R }, base: 1, softM: 0 });

describe('照らされた陸', () => {
  beforeEach(() => { lit.litLand.length = 0; lit.litLand.push(tile(1000), tile(1300)); });
  it('光の溜まりが海の内に収まっていれば何も描かない。陸に掛かれば、円の外枠の内の四角だけ・岸の線より陸の側だけ・切れごとに自分の絵で', () => {
    const a = fakePen();
    lit.landPool(a.pen, pool(1300, H - 700, 600), 1);
    expect([a.out.length, a.used.length]).toEqual([0, 0]);
    lit.landPool(a.pen, pool(1300, H - 400, 600), 1);
    expect(a.used).toEqual(['t1000', 't1300']);
    for (const p of a.out) {
      expect(p.y0).toBeGreaterThanOrEqual(H - 1e-6);
      expect(p.y1).toBeLessThanOrEqual(H + 200 + 1e-6);
      const near = Math.max(0, p.y0 - (H - 400)), half = Math.sqrt(600 ** 2 - near ** 2);
      expect(p.x0).toBeGreaterThanOrEqual(1300 - half - 1e-6);
      expect(p.x1).toBeLessThanOrEqual(1300 + half + 1e-6);
      expect(p.loc[0]! + p.loc[1]! * 1300).toBeCloseTo(0, 6); // 円の真ん中が 0
      expect(p.loc[3]! + p.loc[5]! * (H + 200)).toBeCloseTo(1, 6); // 縁が 1
    }
  });
  it('奥へは薄れて消える（低い所の光ほど早い）・見えない切れと浮かぶ前の切れには描かない・強さは控えめ', () => {
    const a = fakePen();
    lit.landPool(a.pen, pool(1300, H, 900), 1);
    expect(Math.max(...a.out.map((p) => p.y1))).toBeLessThanOrEqual(H + LAND_LIT_HIGH_M[1] + 1e-6);
    expect(Math.min(...a.out.map((p) => p.low))).toBeLessThanOrEqual(1);
    expect(Math.max(...a.out.map((p) => p.top)) / 255).toBeLessThanOrEqual(LAND_LIT_POOL);
    lit.litLand.length = 0;
    lit.litLand.push(tile(1000, 0), tile(1300, 1, false));
    const b = fakePen();
    lit.landPool(b.pen, pool(1300, H, 900), 1);
    expect(b.out).toHaveLength(0);
  });
  it('浮かんでいる途中の切れと、縁の外で海へ溶ける四角は、その場所の濃さの分だけ照らす。上に別の絵が溶けて重なる所は光を 2 度足さない', () => {
    const strength = (t: object): Patch[] => { lit.litLand.length = 0; lit.litLand.push(t); const a = fakePen(); lit.landPool(a.pen, pool(1150, H, 5000), 1); return a.out; };
    const full = strength(tile(1000)), half = strength(tile(1000, 0.5)), melt = strength(tile(1000, [0.9, 0.1, 0.9, 0.1])), under = strength(tile(1000, 1, true, 1, 0));
    expect(full[0]!.c[0]).toBeGreaterThan(100);
    expect(Math.abs(half[0]!.c[0]! * 2 - full[0]!.c[0]!)).toBeLessThanOrEqual(2);
    for (const p of melt) for (const [k, share] of [[0, 0.9], [1, 0.1], [2, 0.9], [3, 0.1]] as const) expect(Math.abs(p.c[k]! - share * full[melt.indexOf(p)]!.c[k]!)).toBeLessThanOrEqual(1.5);
    expect([under[0]!.c[1], under[0]!.c[3]]).toEqual([0, 0]);
    expect(under[0]!.c[0]).toBe(full[0]!.c[0]);
    // 本物の絵の並べ方で: us_04 の右の縁の外は 2 枚が溶けて重なる。灯りの割合 × 濃さの和は、陸の濃さを超えない
    const c = coastOf('us_04'), s = c.shores[1]!, y = s.y + 60, x = 6000 + 300;
    const at = c.tiles[1]!.filter((t) => t.band === 0).flatMap((t) => landQuads(s, t)).filter((q) => q.x <= x && q.x + q.w > x && q.y <= y && q.y + q.h > y);
    expect(at.length).toBe(2);
    const sum = at.reduce((v, q) => { const u = (x - q.x) / q.w; return v + (q.a[0] + (q.a[1] - q.a[0]) * u) * (q.lit[0] + (q.lit[1] - q.lit[0]) * u); }, 0);
    expect(sum).toBeLessThanOrEqual(1.02);
    expect(sum).toBeGreaterThan(0.75);
  });
  it('探照灯: 扇の 3 つの角の内の段だけ・光源の位置が扇の始まり', () => {
    const a = fakePen(), img = { x: 1300, y: H - 600, displayHeight: 1000, displayWidth: 200, rotation: Math.PI, angle: 180, alpha: 1 };
    lit.landBeam(a.pen, { img, base: 1, lamp: true });
    expect(a.out.length).toBeGreaterThan(0);
    for (const p of a.out) {
      expect(p.y1).toBeLessThanOrEqual(H + LAND_LIT_LOW_M[1] + 1e-6);
      expect(p.x0).toBeGreaterThanOrEqual(1200 - 1e-6);
      expect(p.x1).toBeLessThanOrEqual(1400 + 1e-6);
      expect(p.loc[0]! + p.loc[1]! * 1300 + p.loc[2]! * (H - 600)).toBeCloseTo(0, 6);
      expect(p.loc[0]! + p.loc[2]! * (H + 400) + p.loc[1]! * 1300).toBeCloseTo(1, 6);
      expect(Math.abs(p.loc[3]! + p.loc[4]! * 1400 + p.loc[5]! * (H + 400))).toBeCloseTo(1, 6);
    }
  });
  it('火: 燃え続ける火と大きい爆発だけが木を照らす（砲口と命中の瞬きではちらつかない）', () => {
    const L = { n: 3, x: [1300, 1300, 1300], y: [H - 50, H - 50, H - 50], r: [300, 300, 300], rgb: [0xff9440, 0xff9440, 0xff9440], now: [1, 1, 1], kind: [LIGHT_KIND.gun, LIGHT_KIND.pop, LIGHT_KIND.fire] };
    const a = fakePen();
    lit.landFire(a.pen, L, 0);
    lit.landFire(a.pen, L, 1);
    expect(a.out).toHaveLength(0);
    lit.landFire(a.pen, L, 2);
    expect(a.out.length).toBeGreaterThan(0);
  });
  it('描く間に確保しない', () => {
    const s = readFileSync('src/systems/land-light.ts', 'utf8'), body = s.slice(s.indexOf('function edge('));
    expect(body).not.toMatch(/\bnew\s|\.map\(|\.filter\(|=>\s*\(\{/);
  });
});

describe('寄せ波', () => {
  it.each([['us_05', 0], ['us_04', 1], ['jp_01', 0]] as const)('%s: 葉の先より陸の側に泡は無い（枝の上に波が掛からない）', (id, k) => {
    const c = coastOf(id), b = bakerOf(c, k), t = c.tiles[k]!.filter((q) => q.band === LAND_SURF_BAND)[1]!, o = bake(b, t), { q } = t, rows = q.h / 2;
    const front = finish(crownFront(b.zones, passesOf(b.zones), { ...q, h: rows }));
    let over = 0, foam = 0;
    for (let j = 0; j < rows; j++) {
      const d = q.d0 + ((q.sign > 0 ? j : rows - 1 - j) + 0.5) / q.s;
      for (let i = 0; i < q.w; i++) for (const r of [j, j + rows]) {
        const a = o.px[(r * q.w + i) * 4 + 3]!;
        foam += a;
        if (d > front[i]! + 0.8 && a > 6) over++;
      }
    }
    expect(foam).toBeGreaterThan(0);
    expect(over).toBe(0);
  });
  it('強さは場所の表: 外海の浜（us_03）は強く、マングローブの岸（us_04 の南東）は淡い筋だけ', () => {
    const mean = (id: string, k: number, n: number): number => {
      const c = coastOf(id), t = c.tiles[k]!.filter((q) => q.band === LAND_SURF_BAND)[n]!, o = bake(bakerOf(c, k), t);
      let a = 0;
      for (let i = 3; i < o.px.length; i += 4) a += o.px[i]!;
      return a / (o.px.length / 4);
    };
    const [open, swamp] = [mean('us_03', 0, 1), mean('us_04', 1, 2)];
    expect(open).toBeGreaterThan(8);
    expect(swamp).toBeLessThan(open * 0.12);
    expect(swamp).toBeGreaterThan(0.02);
  });
});
