// 海域の縁の外の陸（assets/land-beyond・systems/backdrop-fx・shoal-fx。陸の絵の並べ方は tests/land-quads）: 丘と浅瀬は縁で四角に切れず、模様のまま外へ続いて海の色へ溶ける。縁の内の絵は前と同じ・世界は読まない。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { extendTiles, landShare, splitTiles, type LandTile } from '../src/assets/land-beyond';
import { LAND_BEYOND, SEA_BEYOND } from '../src/config/sea-art-config';

const F = LAND_BEYOND.fadeM;
const P = 512;
/** 丘の並べ方（systems/backdrop-fx と同じ: 1 枚おきに反転） */
const row = (x0: number, x1: number): LandTile[] => Array.from({ length: Math.ceil((x1 - x0) / P) }, (_, k) => ({ x: x0 + k * P, row: 0, cut: 0, w: P, flipX: k % 2 === 1 }));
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
  it.each([[-600, 6000], [-400, 3200]])('並び %s〜（幅 %s）: 縁の内は前と同じ列・切れ目も重なりも無く両側の fadeM まで・縁の線と節で濃さが続く', (x0, W) => {
    const bobs = row(x0, W);
    const { inner, outer } = splitTiles(extendTiles(bobs, P, true, true, W), W);
    const all = [...inner, ...outer].sort((a, b) => a.x - b.x);
    expect(all[0]!.x).toBe(-F);
    const e = all[all.length - 1]!;
    expect(e.x + e.w).toBe(W + F);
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
    for (const t of outer) expect([t.aL, t.aR]).toEqual([landShare(Math.max(-t.x, t.x - W)), landShare(Math.max(-t.x - t.w, t.x + t.w - W))]);
  });
  it('絵だけ: どの持ち主も起動時に作るだけ（毎フレームの仕事なし）。世界の側（core・data）は読まない', () => {
    const src = (f: string): string => readFileSync(`src/${f}`, 'utf8');
    expect(src('systems/shoal-fx.ts')).toContain('splitTiles(');
    expect(src('assets/land-beyond.ts')).not.toMatch(/phaser'|from '\.\.\/core/);
  });
});
