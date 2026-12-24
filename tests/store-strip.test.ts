// ストアの「艇の装備」の札の帯の規則（v0.13.7。core/store-strip）: 1〜40 品・1280〜1584 の全部の幅で丸ごとの札だけが並ぶ・選んだ札はいつも見える所へ・押しと払いを取り違えない。
import { describe, expect, it } from 'vitest';
import {
  STRIP_GAP, STRIP_MAX_W, STRIP_MIN_W, STRIP_TAP_PX, STRIP_X0, STRIP_Y0, STRIP_Y1, StripDrag, stripCardX, stripGeo, stripHidden, stripOrder, stripPage, stripReveal, type StripGeo,
} from '../src/core/store-strip';

const WIDTHS = Array.from({ length: 39 }, (_, i) => 1280 + i * 8);
const COUNTS = Array.from({ length: 40 }, (_, i) => i + 1);

describe('札の幅と並び', () => {
  it('設計の数（9・16・30 品）', () => {
    const at = (W: number, n: number): [boolean, number, number, number] => {
      const g = stripGeo(W, n);
      return [g.scroll, g.k, g.w, g.x0];
    };
    expect(at(1280, 9)).toEqual([true, 7, 153, 74]);
    expect(at(1560, 9)).toEqual([false, 9, 159, 24]);
    expect(at(1584, 9)).toEqual([false, 9, 161, 24]);
    expect(at(1280, 30)).toEqual([true, 7, 153, 74]);
    expect(at(1560, 16)).toEqual([true, 8, 167, 74]);
    expect(at(1584, 30)).toEqual([true, 9, 150, 74]);
  });

  it('どの幅と数でも: 札は 150〜200・重ならず・見える札は余白の内（払う時は端のボタンの内）', () => {
    for (const W of WIDTHS) {
      for (const n of COUNTS) {
        const g = stripGeo(W, n);
        expect(g.w, `${W} ${n}`).toBeGreaterThanOrEqual(STRIP_MIN_W);
        expect(g.w).toBeLessThanOrEqual(STRIP_MAX_W);
        expect(g.pitch - g.w).toBe(STRIP_GAP);
        expect(g.k).toBeLessThanOrEqual(n);
        const right = stripCardX(g, g.k - 1, 0) + g.w;
        expect(right).toBeLessThanOrEqual(W - (g.scroll ? STRIP_X0 : 24));
        expect(g.maxFirst).toBe(g.scroll ? n - g.k : 0);
      }
    }
  });

  it('並びは 種類 → 表の順・ご褒美は種類の最後', () => {
    expect(stripOrder([2, 3, 0, 0, 1, 1, 2, 3, 4], [false, false, false, false, false, false, false, false, true])).toEqual([2, 3, 4, 5, 0, 6, 1, 7, 8]);
    expect(stripOrder([0, 0, 0], [true, false, false])).toEqual([1, 2, 0]);
  });
});

describe('選んだ札を見せる・ページ・隠れた札', () => {
  const inside = (g: StripGeo, first: number, i: number): boolean => i >= first && i < first + g.k;
  it('どの札を選んでも、どこからでも、選んだ札が見える（見えていれば動かない・動きは最小）', () => {
    for (const W of [1280, 1424, 1560, 1584]) {
      for (const n of COUNTS) {
        const g = stripGeo(W, n);
        for (let from = 0; from <= g.maxFirst; from++) {
          for (let i = 0; i < n; i++) {
            const f = stripReveal(g, from, i);
            expect(inside(g, f, i)).toBe(true);
            if (inside(g, from, i)) expect(f).toBe(from);
            else expect(Math.min(Math.abs(f - i), Math.abs(f + g.k - 1 - i))).toBe(0);
          }
        }
      }
    }
  });
  it('種類の頭からは: 頭の札が左端（帯の終わりで止まる）・選んだ札が入らない時だけ、その札が右端に来るまで先へ', () => {
    for (const W of [1280, 1424, 1560, 1584]) {
      for (const n of [9, 16, 30, 40]) {
        const g = stripGeo(W, n);
        for (let head = 0; head < n; head++) {
          for (let i = head; i < n; i++) {
            const f = stripReveal(g, head, i);
            expect(inside(g, f, i)).toBe(true);
            expect(f, `${W} ${n} ${head} ${i}`).toBe(Math.min(g.maxFirst, i < head + g.k ? head : i - g.k + 1));
          }
        }
      }
    }
  });
  it('ページは 1 枚を残して送り、端で止まる・隠れた数と選んだ札の側', () => {
    const g = stripGeo(1280, 30);
    expect(stripPage(g, 0, 1)).toBe(6);
    expect(stripPage(g, 20, 1)).toBe(23);
    expect(stripPage(g, 3, -1)).toBe(0);
    expect(stripHidden(g, 5, 3)).toEqual({ left: 5, right: 18, selLeft: true, selRight: false });
    expect(stripHidden(g, 5, 12)).toEqual({ left: 5, right: 18, selLeft: false, selRight: true });
    expect(stripHidden(g, 5, 11)).toEqual({ left: 5, right: 18, selLeft: false, selRight: false });
  });
});

describe('押しと払い（StripDrag）', () => {
  const g = stripGeo(1280, 30);
  it('払える帯: 17 px までは押し（親指の転がり）・18 px は払い（選ばない）', () => {
    expect(STRIP_TAP_PX).toBe(18);
    const d = new StripDrag(g);
    expect(d.down(1, 300, 0, 4, 0)).toBe(4);
    expect(d.move(1, 300 + STRIP_TAP_PX - 1, 30)).toBe(false);
    expect(d.up(1, 300 + STRIP_TAP_PX - 1, 60)).toBe(4);
    expect(d.down(1, 300, 100, 4, 0)).toBe(4);
    expect(d.move(1, 300 - STRIP_TAP_PX, 130)).toBe(true);
    expect(d.scroll).toBe(STRIP_TAP_PX);
    expect(d.up(1, 300, 200)).toBe(-1); // 戻しても払いのまま
  });
  it('取り消し（コントロールセンターなど）と 2 本目の指は選ばない', () => {
    const d = new StripDrag(g);
    d.down(1, 300, 0, 4, 0);
    expect(d.down(2, 500, 10, 6, 0)).toBe(-1);
    expect(d.up(2, 500, 20)).toBe(-1);
    expect(d.active).toBe(true);
    expect(d.up(1, 300, 40, true)).toBe(-1);
    expect(d.active).toBe(false);
    expect(d.velocity()).toBe(0);
  });
  it('縦は帯の内なら押しのまま・帯の外へ出れば選ばない（戻しても同じ）・帯は動かない・横の払いは縦に外れても払いのまま', () => {
    const d = new StripDrag(g);
    for (const y of [STRIP_Y0, STRIP_Y1]) {
      d.down(1, 300, 0, 4, 0);
      expect([d.move(1, 304, 30, y), d.left]).toEqual([false, false]);
      expect(d.up(1, 304, 60, false, y)).toBe(4);
    }
    for (const y of [STRIP_Y0 - 1, STRIP_Y1 + 1]) {
      expect(d.down(1, 300, 100, 4, 0)).toBe(4);
      expect(d.move(1, 304, 130, y)).toBe(false);
      expect([d.left, d.moved, d.scroll]).toEqual([true, false, 0]);
      expect(d.up(1, 300, 160, false, 640)).toBe(-1);
    }
    // 離した所だけが外（途中の move が来ない）時も
    d.down(1, 300, 200, 4, 0);
    expect(d.up(1, 300, 260, false, 300)).toBe(-1);
    d.down(1, 300, 300, 4, 0);
    expect(d.move(1, 200, 330, 500)).toBe(true);
    expect([d.moved, d.scroll]).toEqual([true, 100]);
    expect(d.up(1, 200, 360, false, 500)).toBe(-1);
  });
  it('払えない帯（全部見えている）は払いにならない: 押した札の内で離せば押し・外で離せば選ばない・札の縁からの 17 px の転がりは押し', () => {
    const all = stripGeo(1560, 9);
    const d = new StripDrag(all);
    const x = stripCardX(all, 4, 0);
    const go = (from: number, ...xs: number[]): number => {
      d.down(1, from, 0, 4, 0);
      for (const q of xs) expect(d.move(1, q, 20, 640)).toBe(false);
      expect([d.dragging, d.moved, d.scroll]).toEqual([false, false, 0]);
      return d.up(1, xs.at(-1)!, 40, false, 640);
    };
    expect(all.scroll).toBe(false);
    expect(go(x + 5, x + all.w - 5)).toBe(4);
    expect(go(x + 80, x + all.w + 30)).toBe(-1);
    expect(go(x + 80, x - 30)).toBe(-1);
    expect(go(x + 80, x + all.w + 30, x + 80)).toBe(4); // 札の内へ戻った
    expect(go(x + all.w - 2, x + all.w + 15)).toBe(4);
    expect(go(x + all.w - 2, x + all.w + 16)).toBe(-1);
    d.down(1, x + 80, 100, 4, 0);
    d.move(1, x + all.w + 30, 120, 640);
    expect(d.left).toBe(true); // 外にいる間は光を消す
    d.move(1, x + 90, 140, 640);
    expect(d.left).toBe(false);
    expect(d.up(1, x + 90, 160, false, STRIP_Y0 - 1)).toBe(-1); // 上へ滑らせて離す
  });
  it('座標の無い押し（道具と試験）はその札', () => {
    const d = new StripDrag(g);
    d.down(91, NaN, 0, 7, 0);
    expect(d.up(91, NaN, 0)).toBe(7);
  });
  it('滑っている間に触れると止まるだけ（光らず・選ばず・近い札へ）', () => {
    const d = new StripDrag(g);
    expect(d.down(1, 300, 0, 4, 2.4 * g.pitch, true)).toBe(-1);
    expect(d.up(1, 300, 30)).toBe(-1);
    expect(d.settle()).toBe(2);
  });
  it('速い払いは勢いの先の札へ・止めてから離せば近い札へ', () => {
    const d = new StripDrag(g);
    d.down(1, 900, 0, 4, 0);
    for (let t = 16; t <= 96; t += 16) d.move(1, 900 - t * 2, t); // 左へ 2 px/ms
    expect(d.up(1, 900 - 192, 100)).toBe(-1);
    expect(d.velocity()).toBeLessThan(-1.7);
    expect(d.settle()).toBe(Math.round((192 - d.velocity() * 180) / g.pitch));
    d.down(1, 900, 1000, 4, 0);
    d.move(1, 700, 1100);
    d.move(1, 700, 1300);
    d.up(1, 700, 1400);
    expect(d.velocity()).toBe(0);
    expect(d.settle()).toBe(1);
  });
  it('端の外は 0.35 倍の重さで、離すと端の札へ', () => {
    const d = new StripDrag(g);
    d.down(1, 300, 0, 0, 0);
    d.move(1, 500, 50);
    expect(d.scroll).toBeCloseTo(-70, 6);
    d.up(1, 500, 60);
    expect(d.settle()).toBe(0);
    const max = g.maxFirst * g.pitch;
    d.down(1, 800, 100, 25, max);
    d.move(1, 600, 150);
    expect(d.scroll).toBeCloseTo(max + 70, 6);
    d.up(1, 600, 160);
    expect(d.settle()).toBe(g.maxFirst);
  });
});
