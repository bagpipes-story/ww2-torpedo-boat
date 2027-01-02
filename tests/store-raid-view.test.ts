// ストアの「殴り込み」のタブ＝母港（v0.13.8。ui/store-raid-view・store-raid-panel・store-path・store-basin・store-dock・store-track-row）の選びの試験: spec §8 の表のとおり、どこを押しても
// 太い琥珀の枠は主ボタンが行う 1 つだけ・今のドックと見せている艦級と説明の列・2 択（重巡のドック）・無料で替える先・絵が描き終わる前の動き・作り直しをまたぐ覚え・改装の道の決め（ui/store-path-model）。
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/ui/menu-ui', async () => (await import('./store-raid-kit')).mocks.menu);
vi.mock('../src/ui/store-label', async () => (await import('./store-raid-kit')).mocks.label);
vi.mock('../src/ui/store-moment', async () => (await import('./store-raid-kit')).mocks.moment);
vi.mock('../src/assets/store-art-queue', async () => (await import('./store-raid-kit')).mocks.queue);
vi.mock('../src/assets/store-pier-paint', async () => (await import('./store-raid-kit')).mocks.pier);
vi.mock('../src/assets/store-port-paint', async () => (await import('./store-raid-kit')).mocks.port);
vi.mock('../src/assets/store-upgrade-paint', async () => (await import('./store-raid-kit')).mocks.upgrade);
vi.mock('../src/assets/store-path-paint', async () => (await import('./store-raid-kit')).mocks.path);

import { gameData, getEnemyRecord } from '../src/config/game-data';
import { raidTierRecordId } from '../src/config/raid-class-upgrades';
import { getRaidRules } from '../src/config/raid-data';
import { getRaidAllyCatalogue } from '../src/config/raid-store-data';
import { PORT_BAR, PORT_BARS, PORT_BERTHS, PORT_DOCK, portActionRect, portBarRect, portBasinRect, portBoatAt, portDockRect, portGeo, portPathRect, portPathShipK } from '../src/config/store-port-config';
import { PORT_COL } from '../src/config/store-raid-config';
import { STAGE_AMBER, STAGE_BLUE, STAGE_GOLD } from '../src/config/store-stage-config';
import { RAID_ALLY_EFFECT_KINDS, RAID_CLASS_UPGRADE_KINDS, RAID_TIER_UPGRADE_KINDS, RAID_UPGRADE_CLASSES, type RaidUpgradeClass } from '../src/core/raid-allies';
import { RAID_TIER_IDS } from '../src/core/raid-refit';
import { SeededRng } from '../src/core/rng';
import { emptyStoreState } from '../src/core/store';
import { STORE_RAID_EN } from '../src/i18n/en/store-raid';
import { setLang } from '../src/i18n/lang';
import { storeEntriesOf, storeEntryAction, storeEntryBuyable, storeRefitAction } from '../src/ui/store-entries';
import { dockForTier, dockNextTiers, packRaidView, pathCards, pathTap, unpackRaidView } from '../src/ui/store-path-model';
import { FakeArt, amber, chip, dockAt, labelsOf, loadRaidView, mount, seen, trackAt, type Mounted } from './store-raid-kit';

await loadRaidView();
const ALLIES = getRaidAllyCatalogue(gameData).allies;
const IDS = ALLIES.map((a) => a.id);
const RICH = 9_000_000;
const BARS = Array.from({ length: PORT_BARS }, (_, i) => i);
/** 1: 戦艦・2: 重巡・3: 軽巡・4: 未配備 */
const FLEET = ['raid_squad_2', 'raid_destroyer_1', 'raid_dock_1_cl', 'raid_dock_1_ca', 'raid_dock_1_bb', 'raid_destroyer_2', 'raid_dock_2_cl', 'raid_dock_2_ca', 'raid_destroyer_3', 'raid_dock_3_cl'];
const shownTier = (m: Mounted): RaidUpgradeClass => RAID_UPGRADE_CLASSES[m.view.raid.shown]!; // v0.14.0: 5 は魚雷艇（桟橋を選んだ時）
const last = (m: Mounted): Mounted['info'][number] => m.info[m.info.length - 1]!;

afterEach(() => {
  setLang('ja');
  FakeArt.hold = false;
  FakeArt.waiting = [];
  FakeArt.wants = [];
});

describe('押した所と、主ボタンが行う 1 つ（spec §8）', () => {
  it('ドック: そのドックの次の改装の札・今のドックの枠と影・帯は出撃する艦の級。未配備は駆逐艦・最終段は何も無い', () => {
    const m = mount(FLEET, { points: RICH });
    m.select(dockAt(m, 2));
    expect([amber(m), m.view.raid.dock, shownTier(m)]).toEqual([['bb'], 2, 'ca']);
    expect(m.view.docks.map((d) => d.frame.visible)).toEqual([false, true, false, false]);
    expect(m.view.docks.map((d) => (d.shade.shown ? d.ghostTier : null))).toEqual([null, 'bb', null, null]);
    expect(last(m).name).toEqual(['重巡', '戦艦']);
    expect(last(m).warn).toBe('最終段はどちらか 1 つ・替えられない');
    m.select(dockAt(m, 4));
    expect([amber(m), shownTier(m), last(m).name]).toEqual([['dd'], 'dd', ['未配備', '駆逐艦']]);
    m.select(dockAt(m, 1));
    expect([amber(m), shownTier(m), last(m).name]).toEqual([[], 'bb', '戦艦']);
    expect(m.view.docks[0]!.shade.shown).toBe(false);
  });
  it('重巡のドックの 2 択: 札で選ぶと 主ボタン（branch）・枠・影・説明・帯がその艦に。もう一度ドックを押すと戦艦へ戻る', () => {
    const m = mount(FLEET, { points: RICH });
    m.select(dockAt(m, 2));
    chip(m, 'av').tap();
    expect(m.at).toEqual({ sel: dockAt(m, 2), branch: 1, swap: null });
    expect([amber(m), shownTier(m), m.view.docks[1]!.ghostTier, last(m).name]).toEqual([['av'], 'av', 'av', ['重巡', '水上機母艦']]);
    chip(m, 'bb').tap();
    expect([m.at.branch, amber(m), shownTier(m), m.view.docks[1]!.ghostTier]).toEqual([0, ['bb'], 'bb', 'bb']);
    chip(m, 'av').tap();
    m.view.docks[1]!.btn.tap();
    expect([m.at.branch, amber(m), shownTier(m)]).toEqual([0, ['bb'], 'ca']);
  });
  it('水上機母艦の影は今の重巡より短い＝艦の上に出す（下に隠れない）。長い艦の影は下', () => {
    const m = mount(FLEET, { points: RICH });
    m.select(dockAt(m, 2));
    const d = m.view.docks[1]!;
    expect(d.shade.img.depth).toBeLessThan(d.ship!.img.depth);
    chip(m, 'av').tap();
    expect(d.shade.img.depth).toBeGreaterThan(d.ship!.img.depth);
  });
  it('持っている艦級の札: 替える先を渡し（ドックは選んだまま）替わる艦の絵（琥珀でない）を見せる・今の艦の札で取り消し・もう一度でその強化', () => {
    const m = mount(FLEET, { points: RICH });
    m.select(dockAt(m, 1));
    chip(m, 'dd').tap();
    expect(m.at).toEqual({ sel: dockAt(m, 1), branch: 0, swap: 'dd' });
    expect([amber(m), shownTier(m), last(m).name]).toEqual([['dd'], 'dd', ['戦艦', '駆逐艦']]);
    chip(m, 'cl').tap();
    expect([m.at.swap, amber(m)]).toEqual(['cl', ['cl']]);
    chip(m, 'bb').tap();
    expect([m.at.swap, amber(m), shownTier(m), last(m).name]).toEqual([null, [], 'bb', '戦艦']);
    chip(m, 'bb').tap();
    expect([m.at.sel, amber(m)]).toEqual([trackAt(m, 'bb', 0), ['row0']]);
    m.select(dockAt(m, 2));
    const d = m.view.docks[1]!;
    expect(d.shade.img.tint).toBe(STAGE_AMBER); // 改装は琥珀の形
    chip(m, 'cl').tap();
    // 無料の入れ替えは艦の絵そのまま: 今の重巡より短い軽巡は、暗くした重巡の上
    expect([d.shade.shown, d.ghostTier, d.shade.img.tint, d.shade.img.alpha, d.ship!.img.tint]).toEqual([true, 'cl', null, 1, PORT_COL.underShip]);
    expect(d.shade.img.depth).toBeGreaterThan(d.ship!.img.depth);
    chip(m, 'ca').tap(); // 取り消し＝戦艦の影へ戻り、重巡は元の色
    expect([d.ghostTier, d.shade.img.tint, d.ship!.img.tint]).toEqual(['bb', STAGE_AMBER, null]);
  });
  it('隊か強化を選んでいる時も、道の札は今のドックに効く（ドックを選んでから）', () => {
    const m = mount(FLEET, { points: RICH });
    m.select(dockAt(m, 2));
    m.view.raid.basin.btn.tap();
    expect([m.at.sel, amber(m), m.view.raid.dock, shownTier(m)]).toEqual([0, ['squad'], 2, 'pt']); // v0.14.0: 桟橋を押せば魚雷艇の強化 5 枚
    expect(m.view.docks.some((d) => d.frame.visible)).toBe(false);
    chip(m, 'av').tap();
    expect([m.at, amber(m)]).toEqual([{ sel: dockAt(m, 2), branch: 1, swap: null }, ['av']]);
    m.view.raid.basin.btn.tap();
    chip(m, 'dd').tap();
    expect([m.at, amber(m)]).toEqual([{ sel: dockAt(m, 2), branch: 0, swap: 'dd' }, ['dd']]);
    m.view.raid.rows[1]!.btn.tap(); // 駆逐艦の応急修理
    expect([m.at.sel, m.at.swap, amber(m)]).toEqual([trackAt(m, 'dd', 1), null, ['row1']]);
  });
  it('先の艦級と選ばなかった最終段の札はその強化・札の並び（1〜5 枚目）は艦級を替えても保つ', () => {
    const m = mount(FLEET, { points: RICH });
    m.select(dockAt(m, 3));
    m.view.raid.rows[1]!.btn.tap();
    expect(m.at.sel).toBe(trackAt(m, 'cl', 1));
    chip(m, 'bb').tap(); // 軽巡のドックの戦艦はまだ先
    expect([m.at.sel, amber(m), shownTier(m)]).toEqual([trackAt(m, 'bb', 1), ['row1'], 'bb']);
    expect(m.view.raid.dock).toBe(1); // 戦艦がいるドックへ移る
    chip(m, 'av').tap(); // 戦艦のドックの水上機母艦は選ばなかった
    expect(m.at.sel).toBe(trackAt(m, 'av', 1));
    expect(m.view.raid.dock).toBe(1); // どこにもいない艦級は今のドックのまま
  });
  it('強化を選ぶと、その艦級の艦がいないドックを薄く（いなければみな元のまま）・桟橋とドックを選べば戻る', () => {
    const m = mount(FLEET, { points: RICH });
    m.select(trackAt(m, 'ca', 0));
    expect(m.view.docks.map((d) => d.dim)).toEqual([true, false, true, true]);
    expect(m.view.docks.map((d) => d.ship?.img.tint ?? null)).toEqual([PORT_COL.dimShip, null, PORT_COL.dimShip, null]); // 透かさない（下の盤木が出る）
    expect(m.view.docks[0]!.ship!.img.alpha).toBe(1);
    expect(m.view.docks[0]!.labels.every((l) => l.a === PORT_DOCK.dimText)).toBe(true);
    m.select(trackAt(m, 'av', 0));
    expect(m.view.docks.some((d) => d.dim)).toBe(false);
    m.select(trackAt(m, 'ca', 0));
    m.select(dockAt(m, 1));
    expect(m.view.docks.some((d) => d.dim)).toBe(false);
    expect(m.view.docks[0]!.ship!.img.tint).toBeNull();
  });
  it('乱数の持ち物 40 × 手当たり次第に 25 回押す: 太い枠は多くても 1 つで、主ボタンの行き先と同じ物・今のドックの枠は 1 つまで・影は主ボタンがする事の 1 つ', () => {
    const r = new SeededRng(83);
    for (let n = 0; n < 40; n++) {
      const owned = IDS.filter(() => r.next() < 0.45);
      const m = mount(owned, { points: Math.floor(r.next() * 60_000) });
      for (let k = 0; k < 25; k++) {
        const v = m.view.raid;
        const all = [v.basin.btn, ...v.chips, ...v.rows.map((x) => x.btn), ...m.view.docks.map((d) => d.btn)];
        all[Math.floor(r.next() * all.length)]!.tap();
        const e = m.entries[m.at.sel]!;
        const why = `${n}/${k} ${e.id}`;
        const want = e.dock > 0 ? [m.at.swap ?? dockNextTiers(e)[m.at.branch]].filter((t) => t !== undefined) : e.track ? [`row${e.track.slot}`] : v.basin.frame ? ['squad'] : [];
        expect(amber(m), why).toEqual(want);
        expect(m.view.docks.filter((d) => d.frame.visible).length, why).toBe(e.dock > 0 || (e.track && e.track.cls !== 'pt') ? 1 : 0); // 魚雷艇はドックに入らない
        expect(m.view.docks.flatMap((d, j) => (d.shade.shown ? [j + 1] : [])), why).toEqual(e.dock > 0 && want.length > 0 ? [e.dock] : []);
        if (e.dock > 0) expect(v.dock, why).toBe(e.dock);
        if (e.track) expect(shownTier(m), why).toBe(e.track.cls);
        // 説明の列の題は、主ボタンが向かう艦
        const name = last(m).name;
        expect(typeof name === 'string' ? 1 : 2, why).toBe(e.dock > 0 && want.length > 0 ? 2 : 1);
      }
    }
  });
});

describe('改装の道（ui/store-path-model と札の字）', () => {
  const entry = (owned: readonly string[], n: number, off: readonly string[] = []) => storeEntriesOf(gameData, 'ally', owned, off).find((e) => e.dock === n)!;
  const cards = (owned: readonly string[], n: number, points = RICH, off: readonly string[] = []) => pathCards({ points, owned: [...owned] }, entry(owned, n, off), ALLIES);
  it('札ごとの状態: 未配備・駆逐艦・重巡・最終段・下げたドック・前のドックがまだ', () => {
    expect(cards([], 1).map((c) => c.state)).toEqual(['next', 'later', 'later', 'later', 'later']);
    expect(cards(FLEET, 2).map((c) => [c.state, c.branch])).toEqual([['owned', 0], ['owned', 0], ['service', 0], ['next', 0], ['next', 1]]);
    expect(cards(FLEET, 1).map((c) => c.state)).toEqual(['owned', 'owned', 'owned', 'service', 'gone']);
    const av = [...FLEET.filter((x) => x !== 'raid_dock_1_bb'), 'raid_dock_1_av'];
    expect(cards(av, 1).map((c) => c.state)).toEqual(['owned', 'owned', 'owned', 'gone', 'service']);
    expect(cards(FLEET, 2, RICH, ['raid_dock_2_cl', 'raid_dock_2_ca']).map((c) => c.state)).toEqual(['service', 'owned', 'owned', 'next', 'next']);
    expect(cards([], 2)[0]).toMatchObject({ state: 'next', locked: true, ok: false });
    expect(cards(['raid_destroyer_1'], 2)[0]).toMatchObject({ locked: false, ok: true });
  });
  it('値段は data の配備と改装の品・交換できるかは主ボタンの act が buy かと同じ（乱数の持ち物 200 × 4 つのドック）', () => {
    const r = new SeededRng(89);
    for (let n = 0; n < 200; n++) {
      const owned = IDS.filter(() => r.next() < 0.45);
      const points = Math.floor(r.next() * 60_000);
      const st = { ...emptyStoreState(), owned, points };
      for (let d = 1; d <= 4; d++) {
        const e = entry(owned, d);
        const list = cards(owned, d, points);
        const acts = [storeEntryAction(st, e, { done: 0, total: 0 }), ...(e.alt ? [storeRefitAction(st, e.alt)] : [])];
        const next = list.filter((c) => c.state === 'next');
        expect(next.map((c) => c.ok), `${n} ${d}`).toEqual(next.map((c) => acts[c.branch]!.act === 'buy'));
        expect(next.map((c) => c.price), `${n} ${d}`).toEqual(next.map((c) => (c.branch === 1 ? e.alt!.price : e.price)));
        expect(next.map((c) => c.tier)).toEqual(dockNextTiers(e));
        expect(list.filter((c) => c.state === 'service').map((c) => c.tier)).toEqual(e.fit ? [e.fit] : []);
        expect(list.filter((c) => c.state === 'owned' || c.state === 'service').map((c) => c.tier)).toEqual(e.fits);
        for (const c of list) expect(c.price, `${n} ${d} ${c.tier}`).toBeGreaterThan(0);
      }
    }
  });
  it('押した時: 次 → 改装・持っている → 替える先・今の艦 → 取り消しか強化・先と選ばなかった → 強化', () => {
    const [dd, , ca, bb, av] = cards(FLEET, 2);
    expect(pathTap(bb!, null)).toEqual({ to: 'refit', branch: 0 });
    expect(pathTap(av!, null)).toEqual({ to: 'refit', branch: 1 });
    expect(pathTap(dd!, null)).toEqual({ to: 'swap', tier: 'dd' });
    expect(pathTap(ca!, 'dd')).toEqual({ to: 'swap', tier: null });
    expect(pathTap(ca!, null)).toEqual({ to: 'track' });
    expect(pathTap(cards(FLEET, 1)[4]!, null)).toEqual({ to: 'track' });
  });
  it('札の字: 出撃する艦・無料で替える・値段・選ばなかった（日本語と英語）・強化の段と点', () => {
    for (const lang of ['ja', 'en'] as const) {
      setLang(lang);
      const m = mount(FLEET, { points: 35_000 });
      m.select(dockAt(m, 2));
      const word = (k: number): string => m.view.raid.path.cards[k]!.words.find((w) => w?.shown)!.text;
      expect([0, 1, 2, 3, 4].map(word)).toEqual(lang === 'ja' ? ['無料で替える', '無料で替える', '出撃する艦', '42,000 点', '30,000 点'] : ['Swap (free)', 'Swap (free)', 'In service', '42,000 pts', '30,000 pts']);
      // ドックの行の値段は主ボタンがしている方・選んでいなければ安い方の「〜」（35,000 点で戦艦は足りず、水上機母艦は足りる＝選ぶと水上機母艦の方）
      const state = (): string => labelsOf(m.scene).find((l) => l.name === 'dock-2-state')!.text.replace(/\u00a0/g, ' ');
      const dot = (): boolean => (m.view.docks[1] as unknown as { dot: { visible: boolean } }).dot.visible;
      expect([state(), dot()]).toEqual([lang === 'ja' ? '改装 30,000 点' : 'Refit 30,000 pts', true]);
      chip(m, 'bb').tap();
      expect([state(), dot()]).toEqual([lang === 'ja' ? '改装 42,000 点' : 'Refit 42,000 pts', false]);
      chip(m, 'av').tap();
      expect([state(), dot()]).toEqual([lang === 'ja' ? '改装 30,000 点' : 'Refit 30,000 pts', true]);
      m.select(dockAt(m, 1));
      expect([state(), dot()]).toEqual([lang === 'ja' ? '改装 30,000 点〜' : 'From 30,000 pts', true]);
      expect(word(4)).toBe(lang === 'ja' ? '選ばなかった' : 'Not chosen');
      expect(seen(m).filter((s) => s === (lang === 'ja' ? '無料で替える' : 'Swap (free)')).length).toBe(3);
      expect(labelsOf(m.scene).filter((l) => /^class-/.test(l.name)).map((l) => l.text)).toEqual(lang === 'ja' ? ['駆逐艦', '軽巡', '重巡', '戦艦', '水上機母艦'] : ['Destroyer', 'Light cruiser', 'Heavy cruiser', 'Battleship', 'Seaplane tender']);
      expect(labelsOf(m.scene).find((l) => l.name === 'dock-2-class')!.text).toBe(lang === 'ja' ? '重巡' : 'Heavy cruiser');
      expect(m.scene.named('class-dot-ca')).toBeDefined();
    }
  });
  it('▲ は見せている艦級の札の真ん中・点は その艦級の強化のどれかが今の点で交換できる時だけ（乱数の持ち物 60 × 点 3 つ）', () => {
    const r = new SeededRng(67);
    for (let n = 0; n < 60; n++) {
      const owned = IDS.filter(() => r.next() < 0.4);
      for (const points of [0, 14_000, 999_999]) {
        const m = mount(owned, { points, W: 1280 });
        const st = { ...emptyStoreState(), owned, points };
        const got = RAID_TIER_IDS.filter((t) => m.scene.named(`class-dot-${t}`) !== undefined);
        expect(got, `${n} ${points}`).toEqual(RAID_TIER_IDS.filter((t) => m.entries.some((e) => e.track?.cls === t && storeEntryBuyable(st, e))));
        if (shownTier(m) === 'pt') continue; // 桟橋から始まる画面（tests/store-raid-pt-view）
        const c = portPathRect(m.view.raid.shown, 1280);
        expect(m.view.raid.path.notch.img.x).toBeCloseTo(c.x + c.w / 2, 6);
        const line = (m.view as unknown as { base: { x: number; width: number } }).base; // 帯の下の青い線は ▲ まで届く（水上機母艦の ▲ は主ボタンの下）
        expect(line.x + line.width).toBeGreaterThanOrEqual(c.x + c.w / 2);
      }
    }
  });
});

describe('強化の札 5 枚（v0.13.9。ui/store-track-row）', () => {
  const up = (id: string, n: number): string[] => Array.from({ length: n }, (_, k) => (k ? `${id}_${k + 1}` : id));
  const word = (m: Mounted, s: number): string => m.view.raid.rows[s]!.words.find((w) => w?.shown)!.text;
  it('艦級を選ぶと 5 枚がその艦級の鎖の順（特別の強化・応急修理・追加装備 3 つ）で、押すとその鎖の札を選ぶ。どの札も枠は 1 つ', () => {
    for (const lang of ['ja', 'en'] as const) {
      setLang(lang);
      const m = mount(FLEET, { points: RICH });
      for (const t of RAID_TIER_IDS) for (const s of BARS) {
        m.select(trackAt(m, t, 0));
        m.view.raid.rows[s]!.btn.tap();
        expect([m.at.sel, amber(m)], `${t} ${s}`).toEqual([trackAt(m, t, s), [`row${s}`]]);
        const e = m.entries[m.at.sel]!;
        expect(m.view.raid.rows[s]!.emblem.img.tex).toBe(`up-${RAID_TIER_UPGRADE_KINDS[t][s]!}`);
        expect(m.view.raid.rows[s]!.name.text).toBe(lang === 'ja' ? e.nameJa : STORE_RAID_EN.card[RAID_TIER_UPGRADE_KINDS[t][s]!]);
        expect(last(m).name).toBe(e.nameJa); // 説明の列は長い名
      }
    }
  });
  it('段ごとの見た目: 今押せば進む（選んだ）琥珀・交換できる茶と点・足りない割合の帯・まだの錠・最大の金と済', () => {
    const own = [...FLEET, ...up('raid_cl_flashless', 3), ...up('raid_cl_star', 1)];
    const m = mount(own, { points: 12_000 });
    m.select(trackAt(m, 'cl', 4)); // Mk 8 レーダー 10,000 点
    const row = (s: number) => m.view.raid.rows[s]!;
    const strip = (s: number): unknown[] => [row(s).strip.fill, word(m, s), row(s).dot.visible, row(s).gauge.visible, row(s).mark.shown ? row(s).mark.img.tex : ''];
    expect(strip(4)).toEqual([PORT_COL.gold, '10,000 点', true, false, '']);
    expect(strip(3)).toEqual([PORT_COL.buyFill, '12,000 点', true, false, '']); // 星弾 Lv2 はちょうど足りる
    expect(strip(2)).toEqual([PORT_COL.maxFill, '最大', false, false, 'mark-check']);
    const rapid = m.entries[trackAt(m, 'cl', 0)]!;
    expect(rapid.price).toBeGreaterThan(12_000);
    expect(strip(0)).toEqual([PORT_COL.darkFill, `${rapid.price.toLocaleString('en-US')} 点`, false, true, '']);
    expect(row(0).gauge.scale).toBeCloseTo(12_000 / rapid.price, 6);
    // 段の印: 持っている青・みな持っていれば金・選んだ札の次の段は琥珀の枠
    expect(row(2).pips.filter((p) => p.visible).map((p) => p.fill)).toEqual([STAGE_GOLD, STAGE_GOLD, STAGE_GOLD]);
    expect([row(3).pips[0]!.fill, row(3).pips.filter((p) => p.visible).length]).toEqual([STAGE_BLUE, 3]);
    expect([row(4).pips[0]!.stroke, row(3).pips[1]!.stroke]).toEqual([STAGE_AMBER, PORT_COL.pipNext]);
    // まだの艦級: 錠と値段・点なし・暗い地
    chip(m, 'av').tap();
    m.select(trackAt(m, 'av', 3));
    for (const s of BARS) expect([row(s).mark.img.tex, row(s).mark.shown, row(s).dot.visible, row(s).plate.img.tex], `${s}`).toEqual(['mark-lock', true, false, 'card-lock']);
    // 戻れば同じ見た目（錠も割合の帯も残らない）
    m.select(trackAt(m, 'cl', 4));
    expect([strip(4), strip(2), row(3).mark.shown]).toEqual([[PORT_COL.gold, '10,000 点', true, false, ''], [PORT_COL.maxFill, '最大', false, false, 'mark-check'], false]);
  });
  it('1 回目の押しで次の段の印が点滅し、3 秒で止まる・交換の後は買った札が 1 回光る（追加装備の札でも）', () => {
    const own = [...FLEET, 'raid_bb_battery'];
    const m = mount(own, { points: RICH });
    m.select(trackAt(m, 'bb', 3));
    m.press();
    expect(m.view.raid.rows.map((r) => r.blinkJ)).toEqual([-1, -1, -1, 1, -1]);
    m.lapse();
    expect(m.view.raid.rows.every((r) => r.blinkJ === -1)).toBe(true);
    const b = mount(own, { points: 5, sel: trackAt(m, 'bb', 3), fx: 14_000 });
    expect(b.view.raid.rows.map((r) => r.flash.visible)).toEqual([false, false, false, true, false]);
    expect(b.view.raid.rows[3]!.pips[0]!.scale).toBeGreaterThan(1);
    b.scene.advance(1_200);
    expect([b.view.raid.rows[3]!.flash.visible, b.scene.tweens.alive()]).toEqual([false, 0]);
  });
  it('値の行は入る一番長い形: 広い札は単位まで・狭い英語の札は名か単位を落とす・買うまで無い働きは矢印なし', () => {
    setLang('en');
    const wide = mount(FLEET, { points: 0 });
    wide.select(trackAt(wide, 'cl', 0));
    expect(wide.view.raid.rows.map((r) => r.value.text)).toEqual(['Rate 8→9/min', 'Hull 900→1,080', 'Hits taken 100→90%', 'Ally spread 100→90%', 'Range 5,000→5,400\u00a0m']);
    const slim = mount(FLEET, { points: 0, W: 1280 });
    slim.select(trackAt(slim, 'cl', 0));
    expect(slim.view.raid.rows[4]!.value.text).toBe('5,000→5,400\u00a0m');
    expect(slim.view.raid.rows.slice(2, 4).map((r) => r.value.text)).toEqual(['Hit by 100→90%', 'Spread 100→90%']); // 狭い札は長い名をやめて短い名
    setLang('ja');
    const ja = mount(FLEET, { points: 0 });
    ja.select(trackAt(ja, 'av', 0));
    expect(ja.view.raid.rows.map((r) => r.value.text).slice(2)).toEqual(['発進 20→17 秒', '旗艦照明 100 秒ごと', '威力 100→150']);
    const jaSlim = mount(FLEET, { points: 0, W: 1280 });
    jaSlim.select(trackAt(jaSlim, 'av', 0));
    expect(jaSlim.view.raid.rows[3]!.value.text).toBe('照明 100 秒ごと');
  });
});

describe('作り直しをまたぐ覚え・絵が描き終わる前', () => {
  it('今のドック・見せている艦級・帯の並びは 1 つの数で渡り、壊れた数は第 1 ドック', () => {
    for (let dock = 1; dock <= 4; dock++) for (let shown = 0; shown < 6; shown++) for (const slot of BARS) expect(unpackRaidView(packRaidView({ dock, shown, slot }), 4)).toEqual({ dock, shown, slot });
    for (const n of [0, -3, 7, 320, 999, 1.5, NaN]) expect(unpackRaidView(n, 4)).toMatchObject({ dock: 1, slot: 0 });
    // 前の版（強化 2 本＝slot 0・1）の数は同じ所を開く: 第 3 ドック・軽巡・1 本目と 2 本目
    expect([3 + 8 * 2, 3 + 8 * 2 + 64].map((n) => unpackRaidView(n, 4))).toEqual([{ dock: 3, shown: 1, slot: 0 }, { dock: 3, shown: 1, slot: 1 }]);
    const a = mount(FLEET, { points: RICH });
    a.select(dockAt(a, 3));
    a.view.raid.rows[3]!.btn.tap(); // 追加装備の札（v0.13.9。0〜4 のどれも覚える）
    a.view.raid.basin.btn.tap();
    const b = mount([...FLEET, 'raid_squad_3'], { points: RICH, sel: 0, first: a.view.scroll() }); // 隊を交換した後の画面
    expect([b.view.raid.dock, shownTier(b), amber(b)]).toEqual([3, 'pt', ['squad']]);
    chip(b, 'bb').tap();
    expect(b.at.sel).toBe(trackAt(b, 'bb', 3)); // 4 枚目のまま
  });
  it('dockForTier: 今のドックにいればそのまま・いなければ一番若いドック・どこにもいなければそのまま', () => {
    const es = storeEntriesOf(gameData, 'ally', [...FLEET, 'raid_destroyer_4', 'raid_dock_4_cl']);
    expect([dockForTier(es, 4, 'cl'), dockForTier(es, 1, 'cl'), dockForTier(es, 2, 'av'), dockForTier(es, 2, 'dd')]).toEqual([4, 3, 2, 2]);
  });
  it('絵が描き終わる前は隠れていて、押しても落ちない。描けたら今の選びの絵だけが出る（影は選んだドックだけ・待つ間に替わった艦級の印は出ない）', () => {
    FakeArt.hold = true;
    const m = mount(FLEET, { points: RICH });
    m.select(dockAt(m, 2));
    chip(m, 'av').tap();
    m.press();
    m.scene.advance(200);
    m.lapse();
    expect(m.view.docks[0]!.ship!.img.visible).toBe(false);
    m.select(dockAt(m, 3));
    FakeArt.release();
    m.scene.advance(400);
    expect(m.view.docks.map((d) => d.ship?.img.visible ?? null)).toEqual([true, true, true, null]);
    expect(m.view.docks.map((d) => d.shade.img.visible)).toEqual([false, false, true, false]);
    expect(m.view.docks[2]!.shade.img.tex).toBe('tier-ca');
    expect(m.view.docks[0]!.ship!.img.alpha).toBe(1);
    expect(m.scene.tweens.alive()).toBe(0);
    const em = (m.view.raid.rows[0] as unknown as { emblem: { img: { tex: string } } }).emblem.img.tex;
    expect(em).toBe('up-ally_gun_rate'); // 軽巡の速射
  });
  it('まだ見えていない絵（ほかの艦級の強化の印・ドックの大きさの艦）も列の最後に頼む', () => {
    mount([], { points: 0 });
    expect(FakeArt.wants.slice(-RAID_ALLY_EFFECT_KINDS.length - 5)).toEqual([...RAID_ALLY_EFFECT_KINDS.map((k) => `up-${k}`), ...RAID_TIER_IDS.map((t) => `ship-${t}-dock`)]);
    // 見せている 5 枚が先（桟橋から始まる画面は魚雷艇の鎖の順。v0.14.0）
    expect(FakeArt.wants.filter((k) => k.startsWith('up-')).slice(0, 5)).toEqual(RAID_CLASS_UPGRADE_KINDS.pt.map((k) => `up-${k}`));
  });
  it('片付けると物・字・点滅が残らない', () => {
    const m = mount(FLEET, { points: RICH });
    m.select(dockAt(m, 2));
    m.press();
    m.select(trackAt(m, 'bb', 0));
    m.press();
    m.view.destroy();
    expect(m.scene.objects.filter((o) => !o.destroyed).map((o) => `${o.kind} ${o.name} ${o.tex}`)).toEqual([]);
    expect(m.scene.buttons.every((b) => b.destroyed)).toBe(true);
    expect(labelsOf(m.scene).filter((l) => !l.dead).length).toBe(1); // 説明の列の見出し（シーンの物）だけ
    expect(m.scene.tweens.alive(true)).toBe(0);
  });
});

describe('置き方（論理幅 1,280〜1,584 の 8 刻み）', () => {
  it('押せる所は 64 px 以上で重ならない・画面の内・桟橋の右はドックの左・強化の札 5 枚の右は主ボタンの左・道の一番長い艦は札の内', () => {
    const longest = Math.max(...RAID_TIER_IDS.map((t) => getEnemyRecord(gameData, raidTierRecordId(getRaidRules(gameData), t)).length_m));
    for (let W = 1280; W <= 1584; W += 8) {
      const rects = [portBasinRect(W), ...[0, 1, 2, 3].map((i) => portDockRect(i, W)), ...BARS.map((i) => portBarRect(i, W)), portActionRect(W), ...[0, 1, 2, 3, 4].map((k) => portPathRect(k, W))];
      rects.forEach((a, i) => {
        expect(a.h, `${W} ${i}`).toBeGreaterThanOrEqual(64);
        expect(a.x >= 24 && a.x + a.w <= W - 23.9 && a.y + a.h <= 712, `${W} ${i}`).toBe(true);
        for (const b of rects.slice(i + 1)) expect(a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01 && a.y < b.y + b.h && b.y < a.y + a.h, `${W} ${i}`).toBe(false);
      });
      const g = portGeo(W);
      expect(PORT_DOCK.bow + longest * g.k, `${W}`).toBeLessThanOrEqual(g.basinW - 8); // 渠の内
      expect(longest * portPathShipK(W), `${W}`).toBeLessThanOrEqual(portPathRect(0, W).w - 20);
      expect(portBarRect(0, W).y + PORT_BAR.h).toBeLessThan(portPathRect(0, W).y);
      for (let s = 1; s <= PORT_BERTHS; s++) {
        for (let b = 0; b < 3; b++) {
          const at = portBoatAt(s, b, W);
          const [x0, x1] = [Math.min(at.x, at.x + at.dir * at.len), Math.max(at.x, at.x + at.dir * at.len)];
          expect(x0 > g.px0 + 20 && x1 < g.px0 + g.ptW - 28, `${W} ${s}`).toBe(true); // 番号にかからない
        }
      }
    }
  });
});
