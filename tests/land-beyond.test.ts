// 海域の縁の外の陸（assets/land-beyond・systems/land-fill・coast-fx・backdrop-fx・shoal-fx）: 陸と岸の帯は縁で四角に切れず、模様のまま外へ続いて海の色へ溶ける。縁の内の絵は前と同じ・世界は読まない。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { coastBobs } from '../src/assets/coast-shape';
import { extendTiles, landCells, landShare, splitTiles, type LandTile } from '../src/assets/land-beyond';
import { COAST_STRIP_LEN_M as P, LAND_BEYOND, SEA_BEYOND } from '../src/config/sea-art-config';

const F = LAND_BEYOND.fadeM;
/** 並びの点 x の、絵の中の列 */
const columnAt = (t: LandTile, x: number): number => (t.flipX ? t.cut + (t.x + t.w - x) : t.cut + (x - t.x));

describe('縁の外の陸', () => {
  it('濃さは縁で 1・外へ下がり続け・fadeM で 0。海の波が消えかける所（波の濃さ 5%）でもまだ陸の方が濃い', () => {
    expect([landShare(-5), landShare(0), landShare(F), landShare(F * 3)]).toEqual([1, 1, 0, 0]);
    for (let d = 0, a = 1; d <= F; d += 20) {
      expect(landShare(d)).toBeLessThanOrEqual(a);
      a = landShare(d);
    }
    const calm = SEA_BEYOND.fadeM * (1 - Math.sqrt(0.05 / SEA_BEYOND.share));
    expect(landShare(calm)).toBeGreaterThan(0.7);
    expect(F).toBeGreaterThanOrEqual(1560 / 0.5 / 2); // 見張り（0.5 倍）で縁に寄っても、画面の端まで続く
  });
  it.each([[-600, 6600, 6000], [-400, 3600, 3200], [-600, 700, 6000], [1900, 6600, 6000]])('帯 %s〜%s（幅 %s）: 縁の内は前と同じ列・切れ目も重なりも無く fadeM まで・縁の線と節で濃さが続く', (x0, x1, W) => {
    const bobs = coastBobs(x0, x1);
    const [left, right] = [x0 < 0, x1 > W];
    const { inner, outer } = splitTiles(extendTiles(bobs, P, left, right, W), W);
    const all = [...inner, ...outer].sort((a, b) => a.x - b.x);
    expect(all[0]!.x).toBe(left ? -F : x0);
    const e = all[all.length - 1]!;
    expect(e.x + e.w).toBe(right ? W + F : x1);
    for (let i = 0; i < all.length; i++) {
      const t = all[i]!;
      expect(t.cut >= 0 && t.cut + t.w <= P, `${i}`).toBe(true);
      if (i === 0) continue;
      const p = all[i - 1]!;
      expect(p.x + p.w).toBeCloseTo(t.x, 6);
      expect(((columnAt(p, t.x) - columnAt(t, t.x)) % P + P) % P).toBeCloseTo(0, 6); // 隣と同じ列（周期）
    }
    for (const t of inner) {
      const mid = t.x + t.w / 2;
      const b = bobs.find((q) => mid >= q.x && mid < q.x + q.w)!;
      expect(columnAt(t, mid)).toBe(columnAt(b, mid));
      expect(t.flipX).toBe(b.flipX);
    }
    // 透明へ落とした端（行 1）は、海域の中の本当の陸の端（水道）だけに残る
    expect(all.filter((t) => t.row === 1).length).toBe((left ? 0 : 1) + (right ? 0 : 1));
    for (const t of outer) expect([t.aL, t.aR]).toEqual([landShare(Math.max(-t.x, t.x - W)), landShare(Math.max(-t.x - t.w, t.x + t.w - W))]);
  });
  it('陸の塗り: 濃い四角（縁の内 × depthM）のまわりを隙間なく囲み、隣り合う角の濃さが同じ。水道の側へは出ない', () => {
    for (const [x0, x1] of [[-600, 6600], [-600, 700], [1900, 6600]] as const) {
      const cells = landCells(x0, x1, 6000);
      const corner = new Map<string, number>();
      for (const c of cells) [[c.x, c.d], [c.x + c.w, c.d], [c.x, c.d + c.h], [c.x + c.w, c.d + c.h]].forEach(([x, d], i) => {
        const k = `${x},${d}`;
        if (corner.has(k)) expect(c.a[i]).toBe(corner.get(k));
        corner.set(k, c.a[i]!);
      });
      const [a, b] = [x0 < 0 ? -F : x0, x1 > 6000 ? 6000 + F : x1];
      const solid = (Math.min(6000, x1) - Math.max(0, x0)) * LAND_BEYOND.depthM;
      expect(cells.reduce((s, c) => s + c.w * c.h, 0) + solid).toBeCloseTo((b - a) * (LAND_BEYOND.depthM + F), 3);
      expect(Math.min(...cells.map((c) => c.x))).toBe(a);
      expect(cells.length).toBeLessThanOrEqual(50);
      expect(Math.max(...cells.map((c) => c.a[3]))).toBeLessThanOrEqual(1);
    }
  });
  it('絵だけ: どの持ち主も起動時に作るだけ（毎フレームの仕事なし）。世界の側（core・data）は読まない', () => {
    const src = (f: string): string => readFileSync(`src/${f}`, 'utf8');
    for (const f of ['entities/shallows', 'systems/evac-terrain', 'systems/strait-terrain']) expect(src(`${f}.ts`), f).toContain('drawLand(g, ');
    for (const f of ['systems/coast-fx', 'systems/backdrop-fx', 'systems/shoal-fx']) expect(src(`${f}.ts`), f).toContain('splitTiles(');
    expect(src('systems/land-fill.ts')).not.toMatch(/\bupdate\(|\.clear\(\)/);
    expect(src('assets/land-beyond.ts')).not.toMatch(/phaser'|from '\.\.\/core/);
  });
});
