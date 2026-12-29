// 陸の絵を焼く（v0.13.17。assets/land-bake ほか・Phaser と canvas に依らない）: 海へ出る限り・川・切れの継ぎ目・区切り方に依らない画素・焼けるまでの塗りの色・GPU の量。
import { describe, expect, it, vi } from 'vitest';
import { landBytes, LAND_SURF_BAND, landTiles, type BakeRect, type LandTile } from '../src/assets/land-tiles';
import type { LandPixels } from '../src/assets/land-sprite';
import { creekAt } from '../src/assets/land-creeks';
import { LAND_BANDS, LAND_GPU_MAX, LAND_NODE, LAND_OUT_MAX_M } from '../src/config/land-art-config';
import { LAND_LIGHT_RANGE } from '../src/config/land-relief-config';
import { allCoasts, bake, bakerOf, coastOf, finish, freshBaker, LAND_MISSIONS } from './land-kit';

vi.setConfig({ testTimeout: 60_000 });
/** 絵の行 j の、岸の線からの奥行き m */
const depthOf = (q: BakeRect, j: number): number => q.d0 + ((q.sign > 0 ? j : q.h - 1 - j) + 0.5) / q.s;
const rowsOf = (o: LandPixels, q: BakeRect): { d: number; solid: number }[] => Array.from({ length: q.h }, (_, j) => {
  let n = 0;
  for (let i = 0; i < q.w; i++) if (o.px[(j * q.w + i) * 4 + 3]! > 128) n++;
  return { d: depthOf(q, j), solid: n / q.w };
});

describe('陸の切れ', () => {
  it('GPU の絵は 1 つの任務で LAND_GPU_MAX（24 MB）まで・どの辺も 2,048 px まで・1 枚は 0.19M px まで・幅は節の倍数（隣と同じ節で補間する）', () => {
    for (const c of allCoasts()) {
      expect(landBytes(c.tiles), c.id).toBeLessThanOrEqual(LAND_GPU_MAX);
      for (const list of c.tiles) for (const { q, band, key } of list) {
        expect(Math.max(q.w, q.h), key).toBeLessThanOrEqual(2048);
        expect(q.w * q.h, key).toBeLessThanOrEqual(190_000);
        expect(Math.abs(q.x0 * q.s - Math.round(q.x0 * q.s)), key).toBeLessThan(1e-6); // 切れの左の端は画素の境
        const last = list.filter((t) => t.band === band).at(-1)!.key === key;
        if (!last && band !== LAND_SURF_BAND) expect(q.w % LAND_NODE, key).toBe(0);
      }
      for (const list of c.tiles) expect(new Set(list.map((t) => t.key)).size).toBe(list.length);
    }
  });

  it('画素の粗い端末（lean）: 半分の写しを足しても上限まで・手前の段だけが写しを持ち、幅と高さは偶数（最後の 1 枚のほか）・寄せ波の幅は節 4 の倍数', () => {
    for (const c of allCoasts()) {
      const lean = landTiles(c.shores, true);
      expect(landBytes(lean), c.id).toBeLessThanOrEqual(LAND_GPU_MAX);
      for (const list of lean) for (const [i, t] of list.entries()) {
        if (t.half) expect(t.band).toBe(0);
        if (t.half && list[i + 1]?.band === 0) expect([t.q.w % 2, t.q.h % 2], t.key).toEqual([0, 0]);
        if (t.band === LAND_SURF_BAND && list[i + 1]) expect(t.q.w % 4, t.key).toBe(0);
      }
      for (const list of c.tiles) expect(list.some((t) => t.half)).toBe(false);
    }
  });

  it.each(LAND_MISSIONS)('%s: 濃い陸の画素は、論理の縁から沖へ 8 m を超えない（行ごと）・30 m より奥の岸は陸で埋まる（川と水道と沼の水路のほか）', (id) => {
    const c = coastOf(id);
    c.shores.forEach((s, k) => {
      const b = bakerOf(c, k);
      const near = c.tiles[k]!.filter((t) => t.band === 0);
      for (const t of [near[near.length >> 1]!, near[Math.floor(near.length * 0.8)]!]) {
        const rows = rowsOf(bake(b, t), t.q);
        for (const r of rows) if (r.d < -LAND_OUT_MAX_M) expect(r.solid, `${t.key} d ${r.d.toFixed(1)}`).toBe(0);
        const out = rows.filter((r) => r.d < -4);
        expect(Math.max(...out.map((r) => r.solid)), `${t.key} 4 m より沖`).toBeLessThan(0.45); // 岩の岬だけ
        const { x0, wM } = t.q;
        const open = s.gaps.some((g) => g.x1 > x0 - 500 && g.x0 < x0 + wM + 500) || (s.place.rivers ?? []).some((r) => r.x > x0 - 160 && r.x < x0 + wM + 160);
        const creeks = [s.place.look, ...(s.place.parts ?? []).map((p) => p.look)].some((l) => l.veg === 'swampForest'); // 沼の水路は下の海が透ける
        if (!open && !creeks) for (const r of rows) if (r.d > 34 && r.d < LAND_BANDS[1][0]) expect(r.solid, `${t.key} d ${r.d.toFixed(1)}`).toBe(1);
      }
    });
  });

  it('隣り合う切れの継ぎ目: 2 枚を 1 枚の広さで焼いた絵と、同じ画素（丸めの 1 段まで。手前・奥・寄せ波・北の岸・目印の上）', () => {
    for (const [id, k, band, x] of [['us_03', 0, 0, 4700], ['us_04', 0, 1, 3000], ['us_07', 0, 0, 5160], ['us_07', 0, 1, 1600], ['jp_02', 0, 0, 3900], ['jp_03', 1, 0, 700], ['us_03', 0, 2, 1900]] as const) {
      const c = coastOf(id), list = c.tiles[k]!.filter((t) => t.band === band);
      const i = Math.max(0, Math.min(list.length - 2, list.findIndex((t) => t.q.x0 + t.q.wM > x)));
      const [a, b] = [list[i]!, list[i + 1]!];
      const wide: LandTile = { ...a, q: { ...a.q, w: a.q.w + b.q.w, wM: a.q.wM + b.q.wM } };
      const baker = bakerOf(c, k), W = bake(baker, wide), A = bake(baker, a), B = bake(baker, b);
      let [bad, off] = [0, 0];
      const same = (o: LandPixels, i: number, w: number): void => {
        if (o.px32[i] === W.px32[w]) return;
        off++;
        for (let q = 0; q < 4; q++) if (Math.abs(o.px[i * 4 + q]! - W.px[w * 4 + q]!) > 1) bad++;
      };
      for (let j = 0; j < a.q.h; j++) {
        for (let n = 0; n < a.q.w; n++) same(A, j * a.q.w + n, j * wide.q.w + n);
        for (let n = 0; n < b.q.w; n++) same(B, j * b.q.w + n, j * wide.q.w + a.q.w + n);
      }
      expect([bad, off < 20], `${id} ${band} ${a.key} ${off}`).toEqual([0, true]);
    }
  });

  it.each([['us_03', 0], ['us_04', 1], ['us_05', 0], ['us_07', 0], ['jp_01', 0], ['jp_02', 0], ['jp_03', 0], ['jp_03', 1], ['jp_04', 0]] as const)('%s: 岸の 1 周の境（海域の縁）で絵が続く: 縁をまたぐ同じ所を、左の端と右の端のどちらから焼いても同じ画素（丸めの 1 段まで）', (id, k) => {
    const c = coastOf(id), b = bakerOf(c, k), P = c.shores[k]!.period, t = c.tiles[k]!.find((q) => q.band === 0)!, W = 200;
    const x0 = -100 / t.q.s;
    const at = (x: number): LandPixels => bake(b, { ...t, q: { ...t.q, x0: x, w: W, wM: W / t.q.s } });
    const [A, B] = [at(x0), at(x0 + P)];
    let off = 0;
    for (let i = 0; i < A.px.length; i++) if (Math.abs(A.px[i]! - B.px[i]!) > 1) off++;
    expect(off / A.px.length).toBeLessThan(0.0005);
  });

  it('どう区切って進めても、どの順に焼いても同じ画素: 続けて焼いた 1 枚と、別の切れと 1 仕事ずつ交互に進めた 1 枚', () => {
    const c = coastOf('us_04'), [t, u] = [c.tiles[1]!.find((q) => q.band === 0 && q.q.x0 >= 2500)!, c.tiles[1]!.find((q) => q.band === 1)!];
    const plain = bake(freshBaker(c, 1), t);
    const other = freshBaker(c, 1);
    finish(other.prepare());
    const [g, h] = [other.tile(t), other.tile(u)];
    let r = g.next();
    while (!r.done) { h.next(); r = g.next(); }
    expect(Buffer.compare(Buffer.from(plain.px.buffer), Buffer.from(r.value.px.buffer))).toBe(0);
  });

  it('1 枚は細かい仕事に分かれる（1 仕事の行は少ない。時間は端末ごとなので数で確かめる）', () => {
    const c = coastOf('us_07'), b = freshBaker(c, 0), n = { n: 0 }, m = { n: 0 };
    finish(b.prepare(), n);
    finish(b.tile(c.tiles[0]!.find((t) => t.band === 0)!), m);
    expect(n.n).toBeGreaterThan(150);
    expect(m.n).toBeGreaterThan(500);
  });

  it.each(LAND_MISSIONS)('%s: 焼けるまでの塗りの色（表の avg）は、焼けた陸の平均の色に近い', (id) => {
    const c = coastOf(id);
    c.shores.forEach((s, k) => {
      const b = bakerOf(c, k), sum = [0, 0, 0, 0];
      const list = c.tiles[k]!.filter((t) => t.band === 1);
      for (const t of [list[1] ?? list[0]!, list.at(-2) ?? list[0]!]) {
        const o = bake(b, t);
        for (let i = 0; i < o.px.length; i += 4) if (o.px[i + 3] === 255) { sum[0]! += o.px[i]!; sum[1]! += o.px[i + 1]!; sum[2]! += o.px[i + 2]!; sum[3]!++; }
      }
      for (let q = 0; q < 3; q++) expect(Math.abs(sum[q]! / sum[3]! - s.place.look.avg[q]!), `${id} ${s.north ? 'n' : 's'} ${sum.slice(0, 3).map((v) => Math.round(v / sum[3]!))}`).toBeLessThan(16);
    });
  });
  it('沼の水路（アランデル島）: 海から水路を伝って届く所だけが水（林の中に離れた水の点を残さない）・奥は海を塗らない所の手前で閉じる', () => {
    const b = bakerOf(coastOf('us_04'), 1), S = 4, nx = b.shore.period / S, nd = 75;
    finish(b.prepare());
    const wet = Array.from({ length: nx * nd }, (_, o) => { const x = (o % nx) * S, d = Math.floor(o / nx) * S; return b.plan.dist.at(x, d) < 0 ? 2 : creekAt(b.zones, x, d) > 0.5 ? 1 : 0; });
    const todo = wet.flatMap((v, o) => (v === 2 ? [o] : [])), seen = new Set(todo);
    for (let k = 0; k < todo.length; k++) {
      const o = todo[k]!, i = o % nx;
      for (const u of [-1, 0, 1]) for (const v of [-nx, 0, nx]) { const q = o - i + ((i + u + nx) % nx) + v; if (wet[q] && !seen.has(q)) { seen.add(q); todo.push(q); } }
    }
    expect(wet.filter((v) => v === 1).length).toBeGreaterThan(100);
    expect(wet.filter((v, o) => v === 1 && !seen.has(o)).length).toBe(0);
    for (let x = 0; x < b.shore.period; x += 7) expect(creekAt(b.zones, x, 280)).toBe(0);
  });
  it('アランデル島の沼の水路は浅く閉じている: 縁から 30 m より奥で下の海は見えない（泥の底の見える浅い水だけ）＝入れるように見える湾が無い。岸のそばでは口が開いている', () => {
    const c = coastOf('us_04'), b = bakerOf(c, 1);
    let mouths = 0, creeks = 0;
    for (const t of c.tiles[1]!.filter((q) => q.band === 0 && q.q.x0 >= 2050)) {
      const o = bake(b, t), { w } = t.q, row = (d: number): number => Math.round((d - t.q.d0) * t.q.s - 0.5);
      for (let d = 2; d <= 220; d += 3) for (let i = 0; i < w; i += 3) {
        const a = o.px[(row(d) * w + i) * 4 + 3]!, x = t.q.x0 + i / t.q.s;
        if (d > 30) expect(a, `${Math.round(x)} d ${d}`).toBeGreaterThan(180);
        else if (d > 14 && a < 110) mouths++;
        if (d > 40 && creekAt(b.zones, x, d) > 0.7) creeks++;
      }
    }
    expect(mouths).toBeGreaterThan(20);
    expect(creeks).toBeGreaterThan(20);
  });
  it('丘の陰は黒い染みにならない（下限）', () => {
    const c = coastOf('us_04'), b = bakerOf(c, 0);
    finish(b.prepare());
    expect(Math.min(...b.plan.light.v)).toBeGreaterThanOrEqual(LAND_LIGHT_RANGE[0] - 1e-6);
    expect(LAND_LIGHT_RANGE[0]).toBeGreaterThanOrEqual(0.5);
  });
});
