// 陸の切れの並べ方（v0.13.17。assets/land-quads・land-tiles・systems/land-fx）: すき間なく並び、同じ世界の点では濃さが同じ。縁の外は反対の端の続きで溶ける。近い順の遠さは縁の外の写しも数える。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { landShare } from '../src/assets/land-beyond';
import { landQuads, surfPhase, type LandQuad } from '../src/assets/land-quads';
import { LAND_SURF_BAND, tileGapX } from '../src/assets/land-tiles';
import { LAND_BANDS } from '../src/config/land-art-config';
import { LAND_BEYOND } from '../src/config/sea-art-config';
import { coastOf, LAND_MISSIONS } from './land-kit';

const F = LAND_BEYOND.fadeM;
/** 岸 k の全部の四角（奥行き d に掛かる物だけ） */
const at = (id: string, k: number, d: number, soft = 0): (LandQuad & { q: number })[] => {
  const c = coastOf(id), s = c.shores[k]!, y = s.y + s.sign * d;
  return c.tiles[k]!.filter((t) => t.band !== LAND_SURF_BAND).flatMap((t) => landQuads(s, t, soft).filter((q) => q.y <= y && q.y + q.h > y).map((q) => ({ ...q, q: t.band }))).sort((a, b) => a.x - b.x);
};

describe('陸の四角', () => {
  it.each(LAND_MISSIONS)('%s: 岸の続く所は、縁の外 1,800 m までどの奥行きでもすき間なく並ぶ。絵の中の px は整数', (id) => {
    const c = coastOf(id);
    c.shores.forEach((s, k) => {
      for (const d of [40, 300, 900, 1500]) {
        const list = at(id, k, d);
        for (const q of list) for (const v of [q.fx, q.fy, q.fw, q.fh]) expect(Number.isInteger(v) && v >= 0, id).toBe(true);
        for (let x = s.left ? 5 - F : 5; x < (s.right ? s.width + F - 5 : s.width - 5); x += 23) {
          if (s.gaps.some((g) => x > g.x0 - 700 && x < g.x1 + 700)) continue;
          expect(list.some((q) => q.x <= x && q.x + q.w >= x), `${id} ${s.key} x ${x} d ${d}`).toBe(true);
        }
      }
    });
  });
  it('濃さは縁の内で 1・縁の外は LAND_BEYOND の濃さ（重なる段で濃い帯にならない＝縁の外は 1 点に 1 枚だけ）', () => {
    for (const q of at('us_03', 0, 40)) {
      if (q.x >= 0 && q.x + q.w <= 6000) expect(q.a).toEqual([1, 1, 1, 1]);
      else expect([q.a[0], q.a[1]]).toEqual([landShare(Math.max(-q.x, q.x - 6000)), landShare(Math.max(-q.x - q.w, q.x + q.w - 6000))]);
    }
    for (const d of [LAND_BANDS[1][0] + 20, 990, 1040]) for (const x of [-700, 6700, 7300]) expect(at('us_03', 0, d).filter((q) => q.x < x && q.x + q.w > x), `x ${x} d ${d}`).toHaveLength(1);
  });
  it('焼いている間の端の帯: 左右の帯だけが隣の印を持ち、帯を足した広さは同じ', () => {
    const c = coastOf('us_03'), t = c.tiles[0]![3]!, [a, b] = [landQuads(c.shores[0]!, t), landQuads(c.shores[0]!, t, 90)];
    const area = (l: LandQuad[]): number => l.reduce((s, q) => s + q.w * q.h, 0);
    expect(area(b)).toBeCloseTo(area(a), 3);
    expect(a.every((q) => q.side[0] === 0 && q.side[1] === 0)).toBe(true);
    expect([...new Set(b.map((q) => q.side.join()))].sort()).toEqual(['-1,0', '0,0', '0,1']);
  });
  it.each(LAND_MISSIONS)('%s: 寄せ波は、隣の切れとも縁の外の写しとも、境で同じ時・同じ濃さ・同じ高さ（縦の線で段にならない）', (id) => {
    const c = coastOf(id);
    c.shores.forEach((s, k) => {
      for (const surf of [0, 1]) {
        const list = c.tiles[k]!.filter((t) => t.band === LAND_SURF_BAND).flatMap((t) => landQuads(s, t).filter((q) => q.surf === surf).map((q) => ({ ...q, l: surfPhase(s, t, q.fx), r: surfPhase(s, t, q.fx + q.fw) }))).sort((a, b) => a.x - b.x);
        let joints = 0;
        for (const a of list) {
          const next = list.filter((b) => b !== a && Math.abs(a.x + a.w - b.x) < 1e-6 && (b.a[0] > 0 || b.a[2] > 0)); // まだ見えない写し（us_04 の水道の先へ溶かして重ねる始まり）は境でない
          if (next.length === 0) continue;
          joints++;
          expect(next.some((b) => Math.abs(a.r - b.l) < 0.02 && a.a[1] === b.a[0] && a.a[3] === b.a[2] && a.y === b.y && a.h === b.h), `${s.key} x ${a.x + a.w}`).toBe(true); // 重ねて溶かす所は 2 枚あり、それぞれが自分の続きを持つ
        }
        expect(joints, s.key).toBeGreaterThan(0);
        expect(Math.max(...list.map((q) => q.l)) - Math.min(...list.map((q) => q.l)), s.key).toBeGreaterThan(0.3); // 岸に沿ってずれてはいる
      }
    });
    const src = readFileSync('src/systems/land-fx.ts', 'utf8'), up = src.slice(src.indexOf('for (let i = 0; i < this.surfs.length'), src.indexOf('/** 波の時 u の白さ'));
    expect(up).toMatch(/const u = this\.t \* w - q\.surf \* [\d.]+;/); // 高さのずれは切れに依らない（ph は白さだけ）
    expect(up.split('\n').find((l) => l.includes('img.y ='))).not.toContain('ph');
  });
  it('四隅の濃さを持てない描画（Canvas）: 縁の外を細かく切り、1 段の濃さの差は 0.08 まで。広さは同じ', () => {
    const c = coastOf('us_03'), s = c.shores[0]!, near = c.tiles[0]!.filter((t) => t.band === 0), of = (fine: boolean): LandQuad[] => near.flatMap((t) => landQuads(s, t, 0, fine)).filter((q) => q.x + q.w <= 0 || q.x >= 6000);
    const area = (l: LandQuad[]): number => l.reduce((a, q) => a + q.w * q.h, 0);
    expect(area(of(true))).toBeCloseTo(area(of(false)), 1);
    expect(Math.max(...of(true).map((q) => Math.abs(q.a[1] - q.a[0])))).toBeLessThanOrEqual(0.081);
    expect(Math.max(...of(false).map((q) => Math.abs(q.a[1] - q.a[0])))).toBeGreaterThan(0.2);
  });
  it('近い順の遠さ: 右の縁のそばでは、縁の外に写しの出る左端の切れも近い', () => {
    const c = coastOf('us_07'), s = c.shores[0]!, first = c.tiles[0]![0]!;
    expect(tileGapX(first, s, 5900, 0)).toBeCloseTo(100, 6);
    expect(tileGapX(first, s, 3000, 0)).toBeGreaterThan(2500);
  });
});

it('持ち主: 毎フレームの口で新しい物を作らない（作るのは焼けた時の place・fill・settle だけ）・測る道具を残さない', () => {
  const s = readFileSync('src/systems/land-fx.ts', 'utf8');
  for (const m of ['update', 'rest', 'wake', 'fade']) {
    const i = s.search(new RegExp(`\\n  (private )?${m}\\(`)), body = s.slice(i, s.indexOf('\n  }\n', i));
    expect(i, m).toBeGreaterThan(0);
    expect(body, m).not.toMatch(/\bnew\s|\.map\(|\.filter\(|scene\.add/);
  }
  for (const f of ['src/systems/land-fx.ts', 'src/assets/land-art.ts', 'src/assets/land-bake.ts']) expect(readFileSync(f, 'utf8'), f).not.toMatch(/registry|landStats|console\./);
});
