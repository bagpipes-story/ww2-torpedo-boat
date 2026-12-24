// ストアの「艇の装備」の絵の置き方（v0.13.7。ui/store-gear-layout。純粋）: 吊る品は画面の内で軌道を隠さず、台は艦橋の 2 人にも説明の列にも掛からない・台から輪への線は縦の長い物だけ・
// 艇の下の左右の一言の間・任務の絵の切り抜き・破線の輪。幅 1,280〜1,584 の全部と、新しい品（種類の付く所）も。
import { describe, expect, it } from 'vitest';
import { storeCrewSpot } from '../src/assets/store-boat-parts';
import { gameData } from '../src/config/game-data';
import { getStoreCatalogue } from '../src/config/store-data';
import {
  STORE_BOAT_IDS, STORE_BOAT_NAME, STORE_CATS, STORE_FIT_BY_CAT, STORE_GEAR_ART, STORE_STANDING_GUNS, storeGearArt, storeShownBoat, storeShownBoatJa, storeStandingJa, type StoreBoatId, type StoreFit,
} from '../src/config/store-gear-config';
import { STORE_HINT_JA } from '../src/config/store-layout-config';
import { GEAR_CAPTION, STAGE_INFO, STAGE_M, gearGeo } from '../src/config/store-stage-config';
import { STORE_EN } from '../src/i18n/en/store';
import { STORE_STAGE_EN } from '../src/i18n/en/store-stage';
import { LEADER_MIN, captionRoom, cellCrop, dashedEllipse, hangSpot, storeMenBox } from '../src/ui/store-gear-layout';
import { storeNoteLines } from '../src/ui/store-info-layout';
import { estimateTextPx } from '../src/ui/store-texts';

const ITEMS = getStoreCatalogue(gameData).items;
const WIDTHS = Array.from({ length: 39 }, (_, i) => 1280 + 8 * i);
/** 今の品は図の艇で、新しい品（種類の付く所）はどの艇でも */
const FITS: readonly (readonly [string, StoreFit, StoreBoatId])[] = [
  ...ITEMS.map((it) => [it.id, storeGearArt(it).fit, storeShownBoat(it)] as const), ...STORE_CATS.flatMap((c) => STORE_BOAT_IDS.map((b) => [c, STORE_FIT_BY_CAT[c], b] as const)),
];

describe('置き方（ui/store-gear-layout）', () => {
  it('吊る品は絵の内・右の縁の内・軌道の灯りの下・輪の上。輪は画面の内（9 品と、新しい品の種類の付く所・幅の全部）', () => {
    for (const W of WIDTHS) {
      const g = gearGeo(W);
      for (const [id, f, type] of FITS) {
        const h = hangSpot(g, f, type);
        const tag = `${W} ${id} ${type}`;
        expect(h.x - h.half, tag).toBeGreaterThanOrEqual(g.heroX);
        expect(h.x + h.half, tag).toBeLessThanOrEqual(W - 60);
        expect(h.floor - (h.w * 340) / 760, tag).toBeGreaterThanOrEqual(127.9); // 絵の箱の上の辺は台車の鉤の下
        expect(h.w, tag).toBeGreaterThanOrEqual(270);
        expect(h.floor, tag).toBeLessThanOrEqual(288);
        if (f.cy <= 120) expect(h.my - h.ry - h.floor, tag).toBeGreaterThanOrEqual(23.9); // 低い所へ付く品は輪の上
        expect(h.mx - h.rx, tag).toBeGreaterThanOrEqual(g.heroX - 40);
        expect(h.mx + h.rx, tag).toBeLessThanOrEqual(W);
      }
    }
  });
  it('台は艦橋の 2 人に掛からない（脇か頭の上。どの艇・どの品・幅の全部）・左の説明の列に入らない', () => {
    for (const W of WIDTHS) {
      const g = gearGeo(W);
      for (const [id, f, type] of FITS) {
        const h = hangSpot(g, f, type);
        const men = storeMenBox(g, type);
        const tag = `${W} ${id} ${type}`;
        const beside = Math.max(men.x0 - (h.x + h.half + 8), h.x - h.half - 8 - men.x1); // 台の絵は半分の幅より 8 px 広い
        const above = men.top - (h.floor + 16);
        expect(beside >= 7.9 || above >= 3.9, `${tag} 脇 ${beside.toFixed(1)} 上 ${above.toFixed(1)}`).toBe(true);
        expect(h.x - h.half - 8, tag).toBeGreaterThan(STAGE_INFO.x + g.colW + 20);
        expect([h.x - h.half >= g.hangX0 - 0.01, h.x + h.half <= g.hangX1 + 0.01], tag).toEqual([true, true]);
      }
    }
  });
  it('2 人の箱は人の影と合う（足元の上に立ち、鉄帽まで約 43 単位）', () => {
    const g = gearGeo(1560);
    for (const type of STORE_BOAT_IDS) {
      const m = storeMenBox(g, type);
      const spot = storeCrewSpot(type);
      expect((m.x0 + m.x1) / 2, type).toBeCloseTo(g.boatX + spot.x * g.boatK, 0);
      expect(m.x1 - m.x0, type).toBeCloseTo((24 + 2 + 2 * 8.4 * 0.89) * g.boatK, -1);
      expect((g.boatY - m.top) / g.boatK - spot.y, type).toBeCloseTo(43.2, 0);
    }
  });
  it('引き出し線は縦だけ: 台の板の下の縁から輪の線まで・24 px より短ければ引かない・檣の上へ付く品には無い', () => {
    const drawn = new Set<string>();
    for (const W of WIDTHS) {
      const g = gearGeo(W);
      for (const [id, f, type] of FITS) {
        const { leader: l, ...h } = hangSpot(g, f, type);
        if (!l) continue;
        const tag = `${W} ${id} ${type}`;
        drawn.add(id);
        expect(l.y1 - l.y0, tag).toBeGreaterThanOrEqual(LEADER_MIN);
        expect(l.x, tag).toBe(h.mx);
        expect(Math.abs(l.x - h.x), tag).toBeLessThan(h.half);
        expect([l.y0 - h.floor, h.my - h.ry - l.y1], tag).toEqual([7, expect.closeTo(3)]); // 板は 9 px・輪は 4 px 外の太さ 2.6
        expect(f.cy, tag).toBeLessThanOrEqual(120);
      }
    }
    for (const id of ['fuel_tank', 'engine_tuned', 'smoke_large']) expect(drawn.has(id), id).toBe(true);
    for (const id of ['radar_so', 'crew_veteran', 'gun_40mm', 'gun_37mm']) expect(drawn.has(id), id).toBe(false);
  });
  it('艇の下の左右の一言は 32 px 以上離れる＝1 つの文に見えない（今の品で図に出る艇・日本語と英語・幅の全部。まだ出ない艇も 16 px）', () => {
    const shown = new Set(ITEMS.map(storeShownBoat));
    for (const W of WIDTHS) {
      const g = gearGeo(W);
      for (const en of [false, true]) {
        for (const id of STORE_BOAT_IDS) {
          const name = STORE_BOAT_NAME[id];
          const guns = STORE_STANDING_GUNS[id];
          const own = (en ? [STORE_STAGE_EN.shown(name), STORE_STAGE_EN.standing(guns)] : [storeShownBoatJa(name), storeStandingJa(guns)]).map((s) => estimateTextPx(s, GEAR_CAPTION.px));
          const hint = storeNoteLines((en ? STORE_EN.hint : STORE_HINT_JA).split('\n')[0]!, [captionRoom(g, W, own[0]!), captionRoom(g, W, own[1]!)], GEAR_CAPTION.px);
          expect(hint, `${W} ${en} ${id}`).toHaveLength(2);
          hint.forEach((s, i) => expect(W - STAGE_M - estimateTextPx(s, GEAR_CAPTION.px) - (g.boatX + 2 + own[i]!), `${W} ${s}`).toBeGreaterThanOrEqual(shown.has(id) ? 32 : 16));
        }
      }
    }
  });
  it('表の品はみな付く所を持ち、艇の装備の絵の表に余りが無い', () => {
    expect(Object.keys(STORE_GEAR_ART).sort()).toEqual(ITEMS.map((i) => i.id).sort());
  });
  it('任務の絵の切り抜きは升をちょうど覆う・破線の楕円は等しい長さで 1 周する', () => {
    for (const [iw, ih] of [[207, 122], [340, 200], [414, 244]] as const) {
      const c = cellCrop(iw, ih, 78, 44);
      expect([c.x + c.cx * c.k, c.y + c.cy * c.k].map((v) => Math.abs(v))).toEqual([expect.closeTo(0), expect.closeTo(0)]);
      expect([c.cw * c.k, c.ch * c.k]).toEqual([expect.closeTo(78), expect.closeTo(44)]);
      expect(c.cx).toBeGreaterThanOrEqual(0);
      expect(c.cy).toBeGreaterThanOrEqual(0);
      expect(c.cx + c.cw).toBeLessThanOrEqual(iw);
      expect(c.cy + c.ch).toBeLessThanOrEqual(ih);
    }
    const d = dashedEllipse(60, 30, 9, 6);
    const len = d.map((q) => { let s = 0; for (let i = 2; i < q.length; i += 2) s += Math.hypot(q[i]! - q[i - 2]!, q[i + 1]! - q[i - 1]!); return s; });
    expect(d.length).toBeGreaterThan(15);
    expect(Math.max(...len) - Math.min(...len)).toBeLessThan(0.6);
    for (const q of d) for (let i = 0; i < q.length; i += 2) expect((q[i]! / 60) ** 2 + (q[i + 1]! / 30) ** 2).toBeCloseTo(1, 1);
  });
});
