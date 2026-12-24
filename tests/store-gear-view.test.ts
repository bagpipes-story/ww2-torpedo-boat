// ストアの「艇の装備」のタブ（v0.13.7。ui/store-gear-view・store-gear-strip・store-gear-card・store-gear-layout）の振る舞い: 札の番号は表の順・並びは種類の順、押しと払いの見分け（本当の払いと、道具の座標の無い押し）、
// 選んだ札はいつも見える（1〜40 品・幅の全部）、端のボタン、種類の帯（種類の頭から見せる）、絵の上の払い、交換の瞬間を 1 回だけ。置き方は tests/store-gear-place。字・押す枠・絵の列は偽物（tests/store-gear-kit）。
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('phaser', async () => (await import('./store-gear-kit')).PHASER);
vi.mock('../src/config/game-config', () => ({ DEPTH: { hud: 1000 }, RENDER_SCALE: 1 }));
vi.mock('../src/ui/store-label', async () => { const k = await import('./store-gear-kit'); return { StoreLabel: k.KitLabel, StoreNextTag: k.KitNextTag }; });
vi.mock('../src/ui/menu-ui', async () => ({ MenuButton: (await import('./store-gear-kit')).KitButton }));
vi.mock('../src/assets/store-art-queue', async () => ({
  STORE_THUMB_W: 152, storeKey: (n: string) => `tex-store-${n}`, StoreArtQueue: (await import('./store-gear-kit')).KitQueue, ensureThumb: (_s: unknown, id: string) => ({ key: `thumb-${id}`, jobs: [] }),
  ensureBoat: (_s: unknown, t: string) => [{ key: `boat-${t}`, jobs: [] }],
}));
vi.mock('../src/assets/store-spark-art', () => ({ STORE_GLOW_PX: 128, ensureSparks: () => ({ glow: 'glow', spark: 'spark' }) }));
vi.mock('../src/assets/store-gear-misc', () => ({ STORE_GLYPH_UNITS: 26, storeGlyphKey: (c: string) => c }));
vi.mock('../src/assets/trophy-art', async () => { const { thing } = await import('./store-gear-kit'); return { addTrophyImage: () => thing('cup') }; });
const moments: string[] = [];
vi.mock('../src/ui/store-moment', () => ({ storeTap: () => moments.push('tap'), storeFlash: () => moments.push('flash'), storeFit: () => moments.push('fit'), storeBurst: () => moments.push('burst') }));
const stages: { sel: number; fx: unknown; aims: number[]; arms: boolean[]; landed: (i: number) => void; dead: boolean }[] = [];
vi.mock('../src/ui/store-gear-stage', () => ({
  gearArtId: (it: { id: string }) => it.id,
  StoreGearStage: class {
    aims: number[] = [];
    arms: boolean[] = [];
    dead = false;
    constructor(_h: unknown, _g: unknown, _i: unknown, _q: unknown, readonly sel: number, readonly fx: unknown, readonly landed: (i: number) => void) { stages.push(this); }
    aim(i: number): void { this.aims.push(i); }
    arm(v: boolean): void { this.arms.push(v); }
    sway(): void {}
    destroy(): void { this.dead = true; }
  },
}));
const facts: unknown[][] = [];
vi.mock('../src/ui/store-gear-facts', () => ({ StoreGearFacts: class { request(): void {} show(...a: unknown[]): void { facts.push(a); } captions(v: boolean): void { facts.push(['captions', v]); } destroy(): void {} } }));

import { gameData } from '../src/config/game-data';
import { storeCatIndex } from '../src/config/store-gear-config';
import { emptyStoreState, type StoreItem, type StoreState } from '../src/core/store';
import { stripGeo } from '../src/core/store-strip';
import { storeEntriesOf, type StoreEntry } from '../src/ui/store-entries';
import { KitButton, KitLabel, KitQueue, KitScene, load, type Thing } from './store-gear-kit';

interface Card { rect: Thing }
interface View {
  cards: Card[]; last: Record<string, number>; strip: { px: number; geo: { k: number; pitch: number } };
  show(i: number): void; preview(p: number): void; scroll(): number; captions(v: boolean): void; destroy(): void;
}
const { StoreGearView } = await load<{ StoreGearView: new (host: unknown, shell: unknown, info: unknown, last?: object) => View }>('ui', 'store-gear-view.ts');

/** この試験の札（v0.13.7 の 9 品。data に品が増えても番号が替わらない）と、増やした表（見せ方の試しだけ） */
const NINE = ['fuel_tank', 'smoke_large', 'torp_mk13', 'torp_rack6', 'gun_37mm', 'gun_40mm', 'engine_tuned', 'radar_so', 'crew_veteran'];
function entries(n: number): StoreEntry[] {
  const all = storeEntriesOf(gameData, 'gear');
  const base = NINE.map((id) => all.find((e) => e.id === id)!);
  return Array.from({ length: n }, (_, i) => {
    if (i < base.length) return base[i]!;
    const b = base[[0, 1, 2, 4, 5][i % 5]!]!;
    return { ...b, id: `item_${i}`, price: 2500 + i * 100, item: { ...b.item!, id: `item_${i}`, price: 2500 + i * 100, reward: false } as StoreItem };
  });
}
interface Kit { s: KitScene; v: View; picks: number[]; spends: number[][]; infos: Record<string, unknown>[]; list: StoreEntry[] }
function open(o: { n?: number; W?: number; state?: Partial<StoreState>; sel?: number; first?: number; fx?: unknown; last?: object } = {}): Kit {
  const s = new KitScene();
  if (o.fx) s.registry.set('store-gear-fx', o.fx);
  const list = entries(o.n ?? 9);
  const picks: number[] = [];
  const spends: number[][] = [];
  const infos: Record<string, unknown>[] = [];
  const k = { s, picks, spends, infos, list } as Kit;
  const host = {
    scene: s, data: gameData, width: o.W ?? 1560, entries: list, state: { ...emptyStoreState(), points: 21_400, ...o.state }, progress: { done: 6, total: 13 }, first: o.first ?? 0,
    pick: (i: number) => { picks.push(i); k.v.show(i); }, branch: () => undefined, armSwitch: () => undefined,
  };
  k.v = new StoreGearView(host, { spend: (a: number, b: number) => spends.push([a, b]) }, { show: (v: Record<string, unknown>) => infos.push(v) }, o.last);
  k.v.show(o.sel ?? 0);
  return k;
}
const tap = (c: Card, id = 93): void => { const p = { id, wasCanceled: false }; c.rect.emit('pointerdown', p); c.rect.emit('pointerup', p); };
/** 本当の指: 札の上で下ろし、動かし、離す（物の up の後にシーンの up も来る） */
function swipe(k: Kit, from: Card, xs: readonly number[], canceled = false, dt = 16): void {
  let t = 1000;
  const p = { id: 1, worldX: xs[0]!, worldY: 640, downTime: t, moveTime: t, upTime: t, wasCanceled: false };
  from.rect.emit('pointerdown', p);
  for (const x of xs.slice(1)) {
    t += dt;
    Object.assign(p, { worldX: x, moveTime: t });
    k.s.input.emit('pointermove', p);
  }
  Object.assign(p, { upTime: t, wasCanceled: canceled });
  from.rect.emit('pointerup', p);
  k.s.input.emit('pointerup', p);
}
const at = (k: Kit, id: string): number => k.list.findIndex((e) => e.id === id);
const seen = (k: Kit, i: number): boolean => k.v.cards[i]!.rect.visible;
afterEach(() => { KitButton.all = []; KitLabel.all = []; KitQueue.wants = []; stages.length = moments.length = facts.length = 0; });

describe('札', () => {
  it('番号は entries と同じ（表の順）・画面の並びは種類の順（ご褒美は最後）・名は card-<id>', () => {
    const k = open();
    expect(k.v.cards.map((c) => c.rect.name)).toEqual(k.list.map((e) => `card-${e.id}`));
    const byX = k.v.cards.map((c, i) => ({ i, x: c.rect.x })).sort((a, b) => a.x - b.x).map((c) => k.list[c.i]!);
    expect(byX.map((e) => e.id)).toEqual(['torp_mk13', 'torp_rack6', 'gun_37mm', 'gun_40mm', 'fuel_tank', 'engine_tuned', 'smoke_large', 'radar_so', 'crew_veteran']);
    expect(byX.map((e) => storeCatIndex(e.item!))).toEqual([...byX.map((e) => storeCatIndex(e.item!))].sort((a, b) => a - b));
  });
  it('道具の押し（座標の無い down・up）は選ぶ。帯の外の札でも選べて、見える所まで動く。取り消しは選ばない', () => {
    const k = open({ n: 30, sel: 2 });
    expect(seen(k, at(k, 'crew_veteran'))).toBe(false);
    tap(k.v.cards[at(k, 'crew_veteran')]!);
    expect(k.picks).toEqual([at(k, 'crew_veteran')]);
    expect(moments).toEqual(['tap']);
    k.s.run(300);
    expect(seen(k, at(k, 'crew_veteran'))).toBe(true);
    const p = { id: 5, wasCanceled: true };
    k.v.cards[0]!.rect.emit('pointerdown', p);
    k.v.cards[0]!.rect.emit('pointerup', p);
    expect(k.picks).toHaveLength(1);
  });
  it('本当の指: 払える帯は 17 px までは押し・18 px からは払い（選ばない。戻っても選ばない）・取り消しも選ばない', () => {
    const k = open({ n: 30, sel: 2 });
    const c = k.v.cards[3]!;
    const x = c.rect.x;
    swipe(k, c, [x, x + 5, x + 17]);
    expect(k.picks).toEqual([3]);
    swipe(k, c, [x, x - 18]);
    swipe(k, c, [x, x - 60, x]);
    swipe(k, c, [x, x + 4], true);
    expect(k.picks).toEqual([3]);
  });
  it('帯から上へ滑らせて離せば選ばない（種類の帯・主ボタン・絵の上で離しても）', () => {
    const k = open({ sel: 2 });
    const r = k.v.cards[0]!.rect;
    for (const y of [571, 520, 300]) {
      const p = { id: 1, worldX: r.x, worldY: 640, downTime: 1000, moveTime: 1000, upTime: 1000, wasCanceled: false };
      r.emit('pointerdown', p);
      Object.assign(p, { worldY: y, moveTime: 1030 });
      k.s.input.emit('pointermove', p);
      Object.assign(p, { upTime: 1060 });
      k.s.input.emit('pointerup', p); // 札の外で離した＝シーンの up だけが来る
    }
    expect(k.picks).toEqual([]);
  });
  it('全部見えている帯（9 品・1560）: 札の内なら縦に 40 px・横に 60 px 動いて離しても押し。札の外にいる間は光が消え、戻れば光って選べる', () => {
    const k = open({ sel: 2 });
    const c = k.v.cards[0]!.rect;
    const lit = k.s.things.filter((t) => t.kind === 'rectangle').at(-1)!; // 触れた札の光は札の後に作る
    const drift = (...pts: [number, number][]): boolean[] => {
      const p = { id: 1, worldX: c.x, worldY: 640, downTime: 1000, moveTime: 1000, upTime: 1000, wasCanceled: false };
      c.emit('pointerdown', p);
      k.s.run(70);
      const out = [lit.visible];
      for (const [dx, dy] of pts) {
        Object.assign(p, { worldX: c.x + dx, worldY: 640 + dy });
        k.s.input.emit('pointermove', p);
        out.push(lit.visible);
      }
      k.s.input.emit('pointerup', p);
      return out;
    };
    expect(drift([10, 40], [60, 40])).toEqual([true, true, true]);
    expect(k.picks).toEqual([0]);
    expect(drift([120, 0], [30, 0])).toEqual([true, false, true]);
    expect(k.picks).toEqual([0, 0]);
    expect(drift([30, -80], [30, 0])).toEqual([true, false, false]);
    expect(drift([120, 0])).toEqual([true, false]);
    expect(k.picks).toEqual([0, 0]);
  });
  it('種類のボタンの後の滑りの途中で帯に触れても、選んだ札は最後まで見える所へ来る。触れた札の押しも効く', () => {
    const k = open({ W: 1280, sel: 2 });
    KitButton.all.find((b) => b.spec.name === 'rail-crew')!.tap();
    k.s.run(50);
    const crew = at(k, 'crew_veteran');
    expect(k.v.strip.px).toBeGreaterThan(0);
    const back = k.s.things.find((t) => t.kind === 'zone')!; // 札の間に触れて離す
    const p = { id: 1, worldX: 640, worldY: 640, downTime: 1000, moveTime: 1000, upTime: 1050, wasCanceled: false };
    back.emit('pointerdown', p);
    back.emit('pointerup', p);
    k.s.run(400);
    const g = k.v.strip.geo;
    const card = k.v.cards[crew]!.rect;
    expect([k.v.strip.px, seen(k, crew)]).toEqual([k.v.scroll() * g.pitch, true]);
    expect(card.x).toBeLessThan(74 + g.k * g.pitch);
    k.v.show(2);
    k.s.run(50);
    swipe(k, k.v.cards[3]!, [500, 503]);
    expect(k.picks.at(-1)).toBe(3);
  });
  it('払うと札の境で止まる・勢いで先へ進む・選びは変わらない。滑っている間に触れると止まるだけ', () => {
    const k = open({ n: 30, sel: 2 });
    const c = k.v.cards[2]!;
    const { pitch } = k.v.strip.geo;
    swipe(k, c, [900, 880, 860, 840, 820, 800]);
    expect(k.v.scroll()).toBeGreaterThan(1);
    k.s.run(60);
    expect(k.v.strip.px % pitch).not.toBe(0); // 滑っている途中
    swipe(k, k.v.cards[5]!, [500]);
    expect(k.picks).toEqual([]);
    k.s.run(400);
    expect(k.v.strip.px).toBe(k.v.scroll() * pitch);
  });
  it('全部入る帯（9 品・1560）は払っても動かず、払いは選ばない', () => {
    const k = open();
    const x = k.v.cards.map((c) => c.rect.x);
    swipe(k, k.v.cards[1]!, [900, 700, 500]);
    k.s.run(300);
    expect(k.v.cards.map((c) => c.rect.x)).toEqual(x);
    expect(k.picks).toEqual([]);
  });
  it('選んだ札はいつも丸ごと見える（1〜40 品・幅 1,280〜1,584・どの札を選んでも・作り直しの後も）', () => {
    for (const n of [1, 5, 9, 16, 30, 40]) {
      for (const W of [1280, 1432, 1560, 1584]) {
        const k = open({ n, W });
        const g = stripGeo(W, n);
        for (let i = 0; i < n; i++) {
          k.v.show(i);
          k.s.run(260);
          const c = k.v.cards[i]!.rect;
          expect(seen(k, i), `${n} ${W} ${i}`).toBe(true);
          expect(c.x - g.w / 2, `${n} ${W} ${i}`).toBeGreaterThanOrEqual(g.x0 - 0.01);
          expect(c.x + g.w / 2, `${n} ${W} ${i}`).toBeLessThanOrEqual(g.x0 + g.k * g.pitch - 10 + 0.01);
        }
        const last = k.v.scroll();
        const again = open({ n, W, sel: n - 1, first: last, last: k.v.last });
        expect([again.v.scroll(), again.v.strip.px, seen(again, n - 1)], `${n} ${W}`).toEqual([last, last * g.pitch, true]); // 作り直しは同じ位置に、動かずに
      }
    }
  }, 60_000);
  it('端のボタンは 1 枚を残して 1 ページ・隠れた札が無い側は動かない', () => {
    const k = open({ n: 30, sel: 2 });
    expect(k.v.scroll()).toBe(0);
    const [l, r] = k.s.things.filter((t) => t.kind === 'zone').slice(1);
    const press = (z: Thing): void => { z.emit('pointerdown', { id: 1 }); z.emit('pointerup', { id: 1, wasCanceled: false }); k.s.run(260); };
    press(l!);
    expect(k.v.scroll()).toBe(0);
    press(r!);
    expect(k.v.scroll()).toBe(k.v.strip.geo.k - 1);
    press(l!);
    expect(k.v.scroll()).toBe(0);
    expect(k.picks).toEqual([]);
  });
});

describe('種類の帯・絵の上の払い・約束', () => {
  const rail = (cat: string): KitButton => KitButton.all.find((b) => b.spec.name === `rail-${cat}`)!;
  it('種類のボタンは飛ぶだけ（絞り込まない）: 前に選んだ品 → 次の目標 → 最初の品', () => {
    const k = open({ state: { owned: ['fuel_tank'] } });
    rail('gun').tap();
    expect(k.list[k.picks[0]!]!.id).toBe('gun_37mm'); // 一番安いまだの品
    k.v.show(at(k, 'gun_40mm'));
    rail('torp').tap();
    expect(k.list[k.picks[1]!]!.id).toBe('torp_mk13');
    rail('gun').tap();
    expect(k.list[k.picks[2]!]!.id).toBe('gun_40mm'); // 前に選んだ品
    expect(k.v.cards).toHaveLength(9);
    const again = open({ last: k.v.last });
    KitButton.all.slice(5).find((b) => b.spec.name === 'rail-torp')!.tap();
    expect(again.list[again.picks[0]!]!.id).toBe('torp_mk13'); // 作り直しをまたぐ
  });
  it('種類のボタンと初めて開いた時は種類の頭の札が左端に来る（帯の終わりで止まる・選んだ札が入らなければその先まで）。札の押し・絵の払い・作り直しは最小の動き', () => {
    for (const n of [9, 30]) {
      for (const W of [1280, 1560]) {
        const g = stripGeo(W, n);
        const order = (k: Kit): number[] => k.v.cards.map((c, i) => ({ i, x: c.rect.x })).sort((a, b) => a.x - b.x).map((c) => c.i);
        const cat = (k: Kit, i: number): number => storeCatIndex(k.list[i]!.item!);
        const want = (k: Kit, i: number): number => {
          const o = order(k);
          const head = o.findIndex((q) => cat(k, q) === cat(k, i));
          return Math.max(Math.min(head, g.maxFirst), o.indexOf(i) - g.k + 1);
        };
        for (const [sel, name] of [[2, 'torp'], [4, 'gun'], [0, 'eng'], [6, 'eng'], [7, 'elec'], [8, 'crew'], [n - 1, '']] as const) {
          const tag = `${n} ${W} ${sel}`;
          const k = open({ n, W, sel });
          expect([k.v.scroll(), k.v.strip.px, seen(k, sel)], tag).toEqual([want(k, sel), want(k, sel) * g.pitch, true]); // 開いた時は動かさずに
          if (name === '') continue;
          const far = open({ n, W, sel: name === 'crew' ? 2 : 8 });
          KitButton.all.filter((b) => b.spec.name === `rail-${name}`).at(-1)!.tap();
          far.s.run(260);
          const i = far.picks.at(-1)!;
          expect([far.v.scroll(), seen(far, i)], tag).toEqual([want(far, i), true]);
        }
      }
    }
    // 種類の札が帯より多い時: 前に選んだ奥の品まで進む
    const k = open({ n: 30, W: 1280, sel: 2 });
    const guns = k.list.map((_, i) => i).filter((i) => storeCatIndex(k.list[i]!.item!) === 1);
    expect(guns.length).toBeGreaterThan(k.v.strip.geo.k);
    k.v.show(guns.at(-1)!);
    k.v.show(2);
    KitButton.all.filter((b) => b.spec.name === 'rail-gun').at(-1)!.tap();
    k.s.run(260);
    expect([k.picks.at(-1), seen(k, guns.at(-1)!)]).toEqual([guns.at(-1), true]);
    // 札の押しと作り直しは、見えていれば動かない
    const from = k.v.scroll();
    tap(k.v.cards[guns.at(-2)!]!);
    k.s.run(260);
    expect(k.v.scroll()).toBe(from);
    const again = open({ n: 30, W: 1280, sel: guns.at(-2)!, first: from, last: k.v.last });
    expect(again.v.scroll()).toBe(from);
  });
  it('絵の上を 70 px 払うと前・次の品（札の並びの順・端では動かない）・札やボタンの上から始めた払いは数えない', () => {
    const k = open({ sel: 2 }); // Mk 13（並びの頭）
    const go = (x0: number, x1: number, over: unknown[] = [], y = 300): void => { k.s.input.emit('pointerdown', { worldX: x0, worldY: y }, over); k.s.input.emit('pointerup', { worldX: x1, worldY: y, wasCanceled: false }); };
    go(1200, 1130);
    expect(k.list[k.picks[0]!]!.id).toBe('torp_rack6');
    go(1000, 1071);
    expect(k.list[k.picks[1]!]!.id).toBe('torp_mk13');
    go(1000, 1200);
    go(1200, 1131.5);
    go(1200, 1000, [{}]);
    go(300, 100);
    go(1200, 1000, [], 600);
    expect(k.picks).toHaveLength(2);
  });
  it('絵の上の払いは始めた指だけ: 主ボタンを押している指が離れても品は替わらない・取り消された指も', () => {
    const k = open({ sel: 2 });
    const down = (id: number, x: number, over: unknown[] = []): void => k.s.input.emit('pointerdown', { id, worldX: x, worldY: 300 }, over);
    const up = (id: number, x: number, wasCanceled = false): void => k.s.input.emit('pointerup', { id, worldX: x, worldY: 300, wasCanceled });
    down(1, 1371, [{}]); // 主ボタンの上
    up(1, 1371);
    down(2, 1200);
    up(1, 700);
    expect(k.picks).toEqual([]);
    up(2, 1100);
    expect(k.list[k.picks[0]!]!.id).toBe('torp_rack6');
    down(3, 1200);
    up(3, 900, true);
    expect(k.picks).toHaveLength(1);
  });
  it('「次の目標」は今の点で交換できる品が無い間だけ（貯めている間の一番安い品）', () => {
    const next = (points: number, owned: string[]): string[] => {
      const k = open({ sel: 0, state: { points, owned } });
      const out: string[] = [];
      k.list.forEach((e, i) => { k.v.show(i); if (k.infos.at(-1)!['next']) out.push(e.id); });
      return out;
    };
    expect(next(100, ['fuel_tank'])).toEqual(['gun_37mm']);
    expect(next(3000, ['fuel_tank'])).toEqual([]); // 37mm が交換できる＝琥珀の値段の帯が言う
  });
  it('交換の瞬間は保存の印がある時に 1 回だけ: 財布は前の点から・印は読んで消す・別の品の印は捨てる・付いた時に札が光る', () => {
    const k = open({ sel: 7, state: { points: 11_400, owned: ['radar_so'] }, fx: { id: 'radar_so', price: 10_000 } });
    expect(k.spends).toEqual([[21_400, 10_000]]);
    expect(stages[0]!.fx).toEqual({ id: 'radar_so', price: 10_000 });
    expect(k.s.registry.get('store-gear-fx')).toBeUndefined();
    stages[0]!.landed(7);
    expect(moments).toEqual(['flash']);
    const other = open({ sel: 0, fx: { id: 'radar_so', price: 10_000 } });
    expect([stages[1]!.fx, other.spends, other.s.registry.get('store-gear-fx')]).toEqual([null, [], undefined]);
    const toggle = open({ sel: 0, state: { owned: ['fuel_tank'] }, fx: { id: 'fuel_tank', price: 0 } });
    expect([stages[2]!.fx, toggle.spends]).toEqual([{ id: 'fuel_tank', price: 0 }, []]);
  });
  it('初めの絵の頼み: 見える札の絵が、隠れた札とほかの艇より先', () => {
    const k = open({ n: 30, sel: 2 });
    const thumbs = KitQueue.wants.filter((x) => x.startsWith('thumb-'));
    expect(thumbs).toHaveLength(30);
    expect(thumbs.slice(0, k.v.strip.geo.k)).toContain('thumb-torp_mk13');
    expect(KitQueue.wants.slice(-2)).toEqual(['boat-us_elco80', 'boat-us_elco77']);
  });
  it('説明: 装着中は青・まだは琥珀、ご褒美のまだの札だけ金の条件・見出しは種類の名だけ（n/m は持っている数にしか使わない）・任務の id は番号で。閉じる時に聞き手を全部外す', () => {
    const k = open({ sel: 0, state: { owned: ['fuel_tank'] } });
    expect(k.infos[0]).toMatchObject({ meta: '機関・燃料', glyph: 'eng', next: false, accent: '#a9d6ff' });
    expect(k.infos[0]!['warn']).toBeUndefined();
    k.v.show(8);
    expect(k.infos[1]).toMatchObject({ meta: '乗員', accent: '#ffe0a8', warn: k.list[8]!.subJa, warnColor: '#ffd76a' });
    expect(facts[0]!.slice(1)).toEqual(['us_elco80', true]);
    k.v.show(7);
    expect(k.infos[2]!['text']).not.toMatch(/us_\d/);
    k.v.show(8);
    k.v.preview(3000);
    k.v.preview(-1);
    expect([stages[0]!.arms, stages[0]!.aims]).toEqual([[true, false], [8, 7, 8]]);
    k.v.destroy();
    expect([k.s.input.count(), k.s.events.count(), stages[0]!.dead]).toEqual([0, 0, true]);
    expect(KitLabel.all.every((l) => l.dead)).toBe(true);
    expect(k.s.things.filter((t) => !t.dead).map((t) => t.kind)).toEqual([]);
  });
});
