// ストアの殴り込みのタブの見せ方の振る舞い（v0.13.1 IP3-4c。見直し「IP3-4b の動き〔点・照らし・影・点滅・交換の瞬間〕はソースの pin だけで、壊れても試験が通る」の直し。v0.13.8 で母港の画面
// 〔ui/store-raid-view〕に作り直した＝組みは tests/store-raid-kit）: 偽のシーンで動かし、scenes/store-scene の選びと 1 回目の押し（preview(値段)）と取り消し（preview(−1)）を同じ順で呼ぶ。
// 見る物: 取り消しで点滅が止まる（繰り返しの tween が 0）・入渠の途中に照らしが替わっても艦が字と一緒に暗い・交換の後の見せ方は registry の値段を作る時に読んで消し、保存できた交換だけ（storeRaidFxPrice）・
// 隊は 3 隻が入り、財布は減り、着いた音は 1 つ・入れ替えは縮み伸びだけ・改装の値段の色。
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/ui/menu-ui', async () => (await import('./store-raid-kit')).mocks.menu);
vi.mock('../src/ui/store-label', async () => (await import('./store-raid-kit')).mocks.label);
vi.mock('../src/ui/store-moment', async () => (await import('./store-raid-kit')).mocks.moment);
vi.mock('../src/assets/store-art-queue', async () => (await import('./store-raid-kit')).mocks.queue);
vi.mock('../src/assets/store-pier-paint', async () => (await import('./store-raid-kit')).mocks.pier);
vi.mock('../src/assets/store-port-paint', async () => (await import('./store-raid-kit')).mocks.port);
vi.mock('../src/assets/store-upgrade-paint', async () => (await import('./store-raid-kit')).mocks.upgrade);
vi.mock('../src/assets/store-path-paint', async () => (await import('./store-raid-kit')).mocks.path);

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gameData, getEnemyRecord } from '../src/config/game-data';
import { raidTierRecordId } from '../src/config/raid-class-upgrades';
import { getRaidRules } from '../src/config/raid-data';
import { getRaidAllyCatalogue } from '../src/config/raid-store-data';
import { PORT_BERTH, PORT_DOCK } from '../src/config/store-port-config';
import { PORT_COL, STORE_RAID_ARRIVE_MS, STORE_RAID_BLINK_ALPHA, STORE_RAID_BOAT_GAP_MS, STORE_RAID_BOAT_MS, STORE_RAID_BURST, STORE_RAID_FX_KEY, STORE_RAID_SHINE } from '../src/config/store-raid-config';
import type { RaidTierId } from '../src/core/raid-refit';
import { SeededRng } from '../src/core/rng';
import { emptyStoreState, type StoreState } from '../src/core/store';
import { storeEntriesOf, storeEntryBuyable, storeEntryState, storeRaidFxPrice, storeRaidFxRead, storeRaidFxValue } from '../src/ui/store-entries';
import { storeEntriesOfEn, storeEntryStateEn } from '../src/ui/store-entries-en';
import { chip, dockAt, fits, loadRaidView, mount, trackAt, type Mounted } from './store-raid-kit';

await loadRaidView();
const P = { done: 0, total: 0 };
const RULES = getRaidRules(gameData);
const IDS = getRaidAllyCatalogue(gameData).allies.map((a) => a.id);
const lengthOf = (t: RaidTierId): number => getEnemyRecord(gameData, raidTierRecordId(RULES, t)).length_m;
/** 札 i の番号だけを知りたい時の組み */
const at = (owned: readonly string[], find: (m: Mounted) => number, off: readonly string[] = []): number => find(mount(owned, { off }));

describe('確かめる前の見せ方（1 回目の押し）は取り消しで戻る', () => {
  const CL = ['raid_destroyer_1', 'raid_destroyer_2', 'raid_dock_1_cl'];
  const cleared = (m: Mounted, why: string): void => {
    for (const s of [0, 1]) expect(m.view.raid.rows[s]!.blinkJ, `${why} 帯 ${s}`).toBe(-1);
    expect(m.scene.tweens.alive(true), `${why} 繰り返しの tween`).toBe(0);
    for (const d of m.view.docks) if (d.shade.shown) expect(d.shade.img.alpha, why).toBeCloseTo(PORT_DOCK.ghostA, 6);
    for (const b of m.view.raid.basin.next) expect([PORT_BERTH.nextA, PORT_BERTH.nextOnA], why).toContain(b.alpha);
  };
  it('強化: 次の段の印が点滅 → もう一方の帯・隊・ドック・別の艦級・3 秒の後で止まる（見直しの probe: 前の行の点滅が残り続けた）', () => {
    const m = mount(CL, { points: 200_000 });
    const cl0 = trackAt(m, 'cl', 0);
    const away: [string, () => void][] = [
      ['もう一方の帯', () => m.view.raid.rows[1]!.btn.tap()], ['隊', () => m.view.raid.basin.btn.tap()], ['同じ艦級のドック', () => m.view.docks[0]!.btn.tap()], ['別の艦級', () => chip(m, 'bb').tap()], ['3 秒の後', () => m.lapse()],
    ];
    for (const [why, go] of away) {
      m.select(cl0);
      m.press();
      expect(m.view.raid.rows[0]!.blinkJ, why).toBe(0);
      expect(m.scene.tweens.alive(true), why).toBe(1);
      m.scene.advance(500);
      go();
      cleared(m, why);
      m.scene.advance(3_000);
      cleared(m, `${why} の後`);
    }
  });
  it('隊: 次の隊の影 3 つが点滅。ドック: 次の改装の影が点滅（配備の後の影の現れの途中に押しても、点滅はいつもの α から）', () => {
    const q = mount(CL, { points: 200_000 });
    q.press();
    expect(q.scene.tweens.alive(true)).toBe(1);
    q.scene.advance(200);
    expect(q.view.raid.basin.next.map((b) => b.alpha < PORT_BERTH.nextOnA)).toEqual([true, true, true]);
    q.lapse();
    cleared(q, '隊');
    const m = mount(CL, { points: 200_000, sel: at(CL, (x) => dockAt(x, 2)), fx: 15_500 });
    const d = m.view.docks[1]!;
    expect(d.shade.shown).toBe(true);
    m.scene.advance(100); // 影の現れ（delay 600）の途中＝影の α は 0
    expect(d.shade.img.alpha).toBe(0);
    m.press();
    expect(m.scene.tweens.alive(true)).toBe(1);
    let lo = 1;
    for (let k = 0; k < 40; k++) {
      m.scene.advance(50);
      lo = Math.min(lo, d.shade.img.alpha);
    }
    expect(lo).toBeGreaterThanOrEqual(PORT_DOCK.ghostA * STORE_RAID_BLINK_ALPHA - 1e-9); // 点滅はいつもの α から（0 からではない）
    m.select(0);
    expect(m.scene.tweens.alive(true)).toBe(0);
    expect(d.shade.shown).toBe(false);
  });
  it('配備の入渠の途中に艦級を替えても、艦は字と一緒に暗くなる（見直しの probe: 入渠の tween が α を 1 へ運び、薄い字の横で艦だけ明るく残った）', () => {
    const m = mount(CL, { points: 50_000, sel: at(CL, (x) => dockAt(x, 2)), fx: 15_500 });
    const d = m.view.docks[1]!;
    m.scene.advance(100);
    expect(d.ship!.img.alpha).toBeGreaterThan(0);
    expect(d.ship!.img.alpha).toBeLessThan(1);
    m.select(trackAt(m, 'cl', 0)); // 軽巡を見る: 第 2 ドック（いま入った駆逐艦）は薄く
    expect(d.dim).toBe(true);
    m.scene.advance(STORE_RAID_ARRIVE_MS + 400);
    expect([d.ship!.img.alpha, d.ship!.img.tint]).toEqual([1, PORT_COL.dimShip]);
    expect(d.labels.map((x) => x.a)).toEqual([PORT_DOCK.dimText, PORT_DOCK.dimText, PORT_DOCK.dimText]);
    m.select(trackAt(m, 'dd', 0));
    expect([d.ship!.img.alpha, d.ship!.img.tint]).toEqual([1, null]);
  });
});

describe('交換の後の見せ方（registry の値段・保存できた交換だけ）', () => {
  it('storeRaidFxPrice: 味方の品を交換して保存できた時だけ値段・保存できない・断られた・艇の装備は null', () => {
    const ally = storeEntriesOf(gameData, 'ally', [])[0]!;
    const gear = storeEntriesOf(gameData, 'gear')[0]!;
    expect(storeRaidFxPrice({ ok: true, saved: true }, ally, 7_500)).toBe(7_500);
    expect(storeRaidFxPrice({ ok: true, saved: false }, ally, 7_500)).toBeNull();
    expect(storeRaidFxPrice({ ok: false }, ally, 7_500)).toBeNull();
    expect(storeRaidFxPrice({ ok: true, saved: true }, gear, 3_000)).toBeNull();
    // ストアの画面は保存できた交換と、保存できた入れ替えだけ registry に置く（見直しの probe: 保存できなかった交換で「−12,000 点」と光が出た）
    const s = readFileSync(join(__dirname, '..', 'src', 'scenes', 'store-scene.ts'), 'utf8');
    expect(s).toContain('const fx = storeRaidFxPrice(r, e, price);');
    expect(s).toContain('if (fx !== null) this.registry.set(STORE_RAID_FX_KEY, storeRaidFxValue(fx, e));'); // IP4-1b: ドックは出ていた艦の級も
    expect(s).toContain('const fx = storeDockSwitchFx(r, e.fit);');
    expect(s.match(/registry\.set\(STORE_RAID_FX_KEY/g)?.length).toBe(2);
  });
  it('強化: 値段が無ければ何も起きない・あれば作る時に読んで消し、財布が減り、帯の光と段の印の跳ねとその艦級のドックの光は 1 回で消える', () => {
    const owned = ['raid_destroyer_1', 'raid_dock_1_cl', 'raid_cl_repair'];
    const sel = at(owned, (m) => trackAt(m, 'cl', 1));
    const plain = mount(owned, { sel });
    expect([plain.spent, plain.view.raid.rows[1]!.flash.visible, plain.scene.tweens.list.length]).toEqual([[], false, 0]);
    fits.n = 0;
    fits.bursts.length = 0;
    const m = mount(owned, { sel, points: 3_000, fx: 12_000 });
    const row = m.view.raid.rows[1]!;
    expect(m.scene.registry.has(STORE_RAID_FX_KEY)).toBe(false);
    expect(m.spent).toEqual([[15_000, 12_000]]); // 引く前の点と、引いた点
    expect(fits.n).toBe(1);
    expect(row.flash.visible).toBe(true);
    expect(row.pips[0]!.scale).toBeGreaterThan(1); // 持った段（Lv1）の印が跳ねる
    // 軽巡のドックの艦の形の白い光（艦の絵は塗り替えない）と、中央の小さい火花 1 つ
    const light = m.scene.objects.find((o) => o.key === 'ship-cl-dock' && o.tint === STORE_RAID_SHINE.color)!;
    expect([light.alpha, light.visible, m.view.docks[0]!.ship!.img.tint, fits.bursts.length]).toEqual([STORE_RAID_SHINE.alpha, true, null, 1]);
    m.scene.advance(1_200);
    expect([row.flash.visible, light.visible, row.pips[0]!.scale, m.scene.tweens.alive()]).toEqual([false, false, 1, 0]);
    m.select(0);
    m.select(sel);
    expect(m.spent.length).toBe(1); // もう一度選んでも起きない
  });
  it('隊: 買った隊（最後の 3 隻）だけが沖から順に入って止まる・音は着いた時に 1 つ・次の隊の影は次の泊まる所', () => {
    fits.n = 0;
    const m = mount(['raid_squad_2'], { fx: 7_500, points: 100 });
    const boats = m.view.raid.basin.boats;
    expect(boats.length).toBe(6);
    const home = mount(['raid_squad_2']).view.raid.basin.boats.map((b) => b.img.x);
    expect(boats.map((b, i) => Math.abs(b.img.x - home[i]!) > 1)).toEqual([false, false, false, true, true, true]);
    expect(boats.slice(3).map((b) => b.img.alpha)).toEqual([0, 0, 0]);
    m.scene.advance(300);
    const left = boats.slice(3).map((b, i) => Math.abs(b.img.x - home[3 + i]!));
    expect(left[0]!).toBeLessThan(left[1]!);
    expect(left[1]!).toBeLessThan(left[2]!);
    expect(fits.n).toBe(0);
    m.scene.advance(STORE_RAID_BOAT_MS + 2 * STORE_RAID_BOAT_GAP_MS);
    boats.forEach((b, i) => expect([b.img.x, b.img.alpha]).toEqual([expect.closeTo(home[i]!, 6), 1]));
    expect([fits.n, m.scene.tweens.alive()]).toEqual([1, 0]);
    expect(m.spent).toEqual([[7_600, 7_500]]);
    // 未配備のドックを選んで隊の値段が残っていても、画面の外に物を作らない（見直しの probe: 幅 0 の札が x −609 に光った）
    const empty = mount(['raid_destroyer_1'], { fx: 15_500, sel: at(['raid_destroyer_1'], (x) => dockAt(x, 2)) });
    expect(empty.scene.objects.every((o) => o.x >= 0)).toBe(true);
  });
  it('配備: 水路の方から渠へ入り、水が引いて消える', () => {
    const owned = ['raid_destroyer_1'];
    const m = mount(owned, { fx: 12_500, sel: at(owned, (x) => dockAt(x, 1)) });
    const d = m.view.docks[0]!;
    const x1 = mount(owned).view.docks[0]!.ship!.img.x;
    const water = m.scene.objects.find((o) => o.tex === 'wet-0' && !o.destroyed)!;
    expect(d.ship!.img.x).toBeLessThan(x1);
    expect([d.ship!.img.alpha, water.alpha]).toEqual([0, 1]);
    m.scene.advance(300);
    expect(water.alpha).toBeCloseTo(1 - d.ship!.img.alpha, 6);
    m.scene.advance(STORE_RAID_ARRIVE_MS + 800);
    expect([d.ship!.img.x, d.ship!.img.alpha, water.destroyed, m.scene.tweens.alive()]).toEqual([expect.closeTo(x1, 6), 1, true, 0]);
  });
});

describe('改装の値段の色', () => {
  it('足りない色（poor）なら交換できず、値段の色（price）なら交換できる（日本語と英語・乱数の持ち物 300）。重巡のドックは水上機母艦が交換できれば足りない色にしない', () => {
    const r = new SeededRng(71);
    for (let n = 0; n < 300; n++) {
      const owned = IDS.filter(() => r.next() < 0.45);
      const st: StoreState = { ...emptyStoreState(), owned: [...owned], points: Math.floor(r.next() * 60_000) };
      const en = storeEntriesOfEn(gameData, 'ally', owned);
      storeEntriesOf(gameData, 'ally', owned).forEach((e, k) => {
        for (const tone of [storeEntryState(st, e, P).tone, storeEntryStateEn(st, en[k]!, P).tone]) {
          if (tone === 'price' || tone === 'poor') expect(tone === 'price', `${e.id} ${st.points}`).toBe(storeEntryBuyable(st, e));
        }
      });
    }
    const ca = ['raid_destroyer_1', 'raid_dock_1_cl', 'raid_dock_1_ca'];
    const st: StoreState = { ...emptyStoreState(), owned: ca, points: 35_000 };
    const dock = storeEntriesOf(gameData, 'ally', ca).find((e) => e.dock === 1)!;
    expect([dock.ship, dock.price, dock.alt?.price]).toEqual(['ca', 42_000, 30_000]);
    expect(storeEntryState(st, dock, P).tone).toBe('price');
    expect(storeEntryStateEn(st, storeEntriesOfEn(gameData, 'ally', ca).find((e) => e.dock === 1)!, P).tone).toBe('price');
    expect(storeEntryState({ ...st, points: 29_999 }, dock, P).tone).toBe('poor');
  });
});

describe('ドックの艦の入れ替えと改装の伸び（v0.13.1 IP4-1・IP4-1b）', () => {
  const OWN = ['raid_destroyer_1', 'raid_dock_1_cl', 'raid_dock_1_ca', 'raid_destroyer_2'];
  it('出撃する艦（fit）でドックの絵と照らし: 重巡を持っていて軽巡に替えたドックは軽巡の絵', () => {
    const m = mount(OWN, { off: ['raid_dock_1_ca'] });
    const e = m.entries[dockAt(m, 1)]!;
    expect([e.ship, e.fit, e.fits]).toEqual(['ca', 'cl', ['dd', 'cl', 'ca']]);
    expect(m.view.docks[0]!.ship!.img.tex).toBe('ship-cl-dock');
    m.select(trackAt(m, 'cl', 0));
    expect(m.view.docks.map((d) => d.dim)).toEqual([false, true, true, true]);
    m.select(trackAt(m, 'ca', 0));
    expect(m.view.docks.some((d) => d.dim)).toBe(false); // 重巡の艦はどのドックにもいない
  });
  it('替えた後（registry に前の艦の級の字）: 前の艦の長さから縮み、財布も音も無し・tween は残らない', () => {
    const off = ['raid_dock_1_cl', 'raid_dock_1_ca'];
    const sel = at(OWN, (x) => dockAt(x, 1), off);
    fits.n = fits.bursts.length = fits.flashes = 0;
    const m = mount(OWN, { sel, fx: 'ca', off });
    expect(m.scene.registry.has(STORE_RAID_FX_KEY)).toBe(false);
    const d = m.view.docks[0]!;
    expect(d.ship!.img.scale / d.shipScale).toBeCloseTo(lengthOf('ca') / lengthOf('dd'), 6); // 重巡の長さから駆逐艦へ縮む
    m.scene.advance(STORE_RAID_ARRIVE_MS + 800);
    expect(d.ship!.img.scale).toBeCloseTo(d.shipScale, 9);
    expect([m.spent, fits.n, fits.bursts.length, fits.flashes, m.scene.tweens.alive()]).toEqual([[], 0, 0, 0, 0]); // 無料の入れ替えは祝わない
    // 知らない字は何もしない（読んで消すのは値段か艦級の字だけ）
    const z = mount(OWN, { sel, fx: 'zz', off });
    expect(z.scene.registry.has(STORE_RAID_FX_KEY)).toBe(true);
    expect(z.view.docks[0]!.ship!.img.scale).toBe(z.view.docks[0]!.shipScale);
  });
  it('見直し: 駆逐艦へ下げていたドックを戦艦へ改装 → 出ていた駆逐艦の長さから伸び、財布は減る', () => {
    const off = ['raid_dock_1_cl', 'raid_dock_1_ca'];
    const before = mount(OWN, { off });
    const pre = before.entries[dockAt(before, 1)]!;
    expect([pre.ship, pre.fit]).toEqual(['ca', 'dd']);
    const fx = storeRaidFxValue(42_000, pre);
    expect(fx).toEqual({ price: 42_000, from: 'dd' });
    const own = [...OWN, 'raid_dock_1_bb'];
    const sel = at(own, (x) => dockAt(x, 1), off);
    const m = mount(own, { sel, fx, off });
    expect(m.entries[sel]!.fit).toBe('bb'); // 買った改装は off に無い＝出撃する艦
    fits.bursts.length = fits.flashes = 0;
    const d = m.view.docks[0]!;
    expect(d.ship!.img.scale / d.shipScale).toBeCloseTo(lengthOf('dd') / lengthOf('bb'), 6); // 重巡（205 m）でなく駆逐艦から
    expect(m.spent).toEqual([[42_000, 42_000]]);
    m.scene.advance(STORE_RAID_ARRIVE_MS - 32);
    expect([fits.bursts.length, fits.flashes]).toEqual([0, 0]); // 祝いは着いてから
    m.scene.advance(832);
    expect(d.ship!.img.scale).toBeCloseTo(d.shipScale, 9);
    expect([fits.flashes, fits.bursts.length, m.scene.tweens.alive()]).toEqual([1, STORE_RAID_BURST.at.length, 0]); // 行の光と、艦首・中央・艦尾の火花
    expect(fits.bursts.map((b) => b.x)).toEqual([...fits.bursts.map((b) => b.x)].sort((a, b) => a - b));
  });
  it('storeRaidFxValue・storeRaidFxRead: ドックの出ていた艦だけ {値段, 艦の級}・読みは 3 つの形と知らない値', () => {
    const es = storeEntriesOf(gameData, 'ally', OWN);
    const d1 = es.find((e) => e.dock === 1)!;
    const d3 = es.find((e) => e.dock === 3)!; // 未配備＝fit null
    const sq = es.find((e) => e.dock === 0 && !e.track)!;
    expect(storeRaidFxValue(42_000, d1)).toEqual({ price: 42_000, from: 'ca' });
    expect(storeRaidFxValue(18_500, d3)).toBe(18_500);
    expect(storeRaidFxValue(7_500, sq)).toBe(7_500);
    expect(storeRaidFxRead(7_500)).toEqual({ price: 7_500, from: null });
    expect(storeRaidFxRead('cl')).toEqual({ price: 0, from: 'cl' });
    expect(storeRaidFxRead({ price: 42_000, from: 'dd' })).toEqual({ price: 42_000, from: 'dd' });
    for (const v of [undefined, null, 'zz', {}, { price: 1, from: 'zz' }, { price: '1', from: 'dd' }]) expect(storeRaidFxRead(v)).toBeNull();
  });
});
