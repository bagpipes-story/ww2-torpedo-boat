// ストアの流れ（v0.13.7。scenes/store-scene）を Phaser なしで動かす: 開いた時の札・2 回押しの交換（3 秒で取り消し）・保存できた時だけの瞬間の印・保存できなかった一言と次の押しで消えること・装着の入り切り・
// 作り直しに渡す物・タブ・戻る時だけ絵を消す・重巡のドックの 2 択と艦の入れ替え。タブの中身・上の段・主ボタンは偽物（それぞれの試験は store-gear-view・store-raid-view・store-shell）。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('phaser', async () => (await import('./store-gear-kit')).PHASER);
vi.mock('../src/config/game-config', () => ({
  GAME_HEIGHT: 720, GAME_WIDTH: 1560, RENDER_SCALE: 1, REGISTRY_KEY_DATA: 'gameData', SCENE_KEYS: { store: 'Store', title: 'Title', raidMenu: 'RaidMenu' }, DEPTH: { hud: 1000 },
}));
const log: string[] = [];
let raidOpen = true;
vi.mock('../src/systems/raid-entry', () => ({ raidIsOpen: () => raidOpen }));
vi.mock('../src/systems/sortie-loadout', () => ({ rewardProgress: () => ({ done: 6, total: 13 }) }));
vi.mock('../src/ui/store-label', () => ({ spreadLabels: () => undefined }));
vi.mock('../src/assets/store-art-queue', () => ({ dropStoreTextures: () => log.push('drop') }));
const landDrops: unknown[] = [];
vi.mock('../src/assets/mission-art', () => ({ dropMissionArt: (scene: unknown) => landDrops.push(scene) }));
class FakeView {
  static all: FakeView[] = [];
  cards = [{ rect: {} }];
  docks = [{ n: 1 }];
  raid = { chips: [] };
  last = { eng: 0 };
  shows: number[] = [];
  previews: [number, number][] = [];
  caps: boolean[] = [];
  dead = false;
  constructor(readonly host: { entries: { id: string; dock: number }[]; first: number; branch(k: 0 | 1): void; armSwitch(t: string | null): void; pick(i: number): void }) { FakeView.all.push(this); }
  show(i: number): void { this.shows.push(i); }
  preview(p: number, k: number): void { this.previews.push([p, k]); }
  scroll(): number { return 4; }
  captions(v: boolean): void { this.caps.push(v); }
  destroy(): void { this.dead = true; }
}
vi.mock('../src/ui/store-gear-view', () => ({ StoreGearView: FakeView }));
vi.mock('../src/ui/store-raid-view', () => ({ StoreRaidView: FakeView }));
vi.mock('../src/ui/store-info', () => ({ StoreInfo: class { destroy(): void {} } }));
interface ShellOpts { tab: string; tabs: boolean; points: number; back: string; note: string }
let shell: { o: ShellOpts; on: { tab(t: string): void; back(): void }; afters: (number | null)[]; notices: string[] };
vi.mock('../src/ui/store-shell', () => ({
  StoreShell: class {
    tabs = [{}, {}];
    back = {};
    constructor(_s: unknown, _w: number, o: ShellOpts, on: { tab(t: string): void; back(): void }) { shell = { o, on, afters: [], notices: [] }; }
    after(p: number | null): void { shell.afters.push(p); }
    notice(t: string): void { shell.notices.push(t); }
    destroy(): void {}
  },
}));
interface Act { title: string; sub: string; act: string; look: string }
let action: { sets: Act[]; confirms: [string, string, number][]; /** 主ボタンの帯が縮み切った時に呼ぶ物（set で止まる） */ lapse: (() => void) | null };
vi.mock('../src/ui/store-actions', () => ({
  StoreActions: class {
    constructor() { action = { sets: [], confirms: [], lapse: null }; }
    set(v: Act): void { action.sets.push(v); action.lapse = null; }
    confirm(t: string, s: string, ms: number, onLapse: () => void): void { action.confirms.push([t, s, ms]); action.lapse = onLapse; }
    destroy(): void {}
  },
}));

import { gameData } from '../src/config/game-data';
import { emptyStoreState, serializeStoreState, type StoreState } from '../src/core/store';
import { loadStoreState } from '../src/systems/store-storage';
import { KitScene, load } from './store-gear-kit';

interface StoreScene { init(d: unknown): void; create(): void; select(i: number): void; onAction(k?: 0 | 1): void; entries: { id: string; dock: number }[]; selected: number; swapTier: string | null; cards: unknown[]; docks: unknown[]; tab: string; backKey: string }
const { StoreScene: Scene } = await load<{ StoreScene: new () => StoreScene }>('scenes', 'store-scene.ts');

const ls = { map: new Map<string, string>(), full: false };
beforeEach(() => {
  ls.map.clear();
  ls.full = false;
  raidOpen = true;
  vi.stubGlobal('localStorage', { getItem: (k: string) => ls.map.get(k) ?? null, setItem: (k: string, v: string) => { if (ls.full) throw new Error('full'); ls.map.set(k, v); }, removeItem: (k: string) => ls.map.delete(k) });
});
afterEach(() => { vi.unstubAllGlobals(); FakeView.all = []; log.length = 0; });

interface Run { s: StoreScene; kit: KitScene; restarts: Record<string, unknown>[]; starts: [string, unknown][]; view: () => FakeView; again: () => void }
function open(state: Partial<StoreState>, init: object = {}): Run {
  ls.map.set('night-hunters.store', serializeStoreState({ ...emptyStoreState(), ...state }));
  const kit = new KitScene();
  kit.registry.set('gameData', gameData);
  const s = new Scene();
  const r: Run = { s, kit, restarts: [], starts: [], view: () => FakeView.all[FakeView.all.length - 1]!, again: () => { kit.events.emit('shutdown'); s.init(r.restarts[r.restarts.length - 1]); s.create(); } };
  const cam = { setZoom: () => cam, centerOn: () => cam, setBackgroundColor: () => cam };
  Object.assign(s, { registry: kit.registry, events: kit.events, time: kit.time, cameras: { main: cam }, scene: { restart: (d: Record<string, unknown>) => r.restarts.push(d), start: (k: string, d: unknown) => r.starts.push([k, d]) } });
  s.init(init);
  s.create();
  return r;
}
const id = (r: Run, i = r.s.selected): string => r.s.entries[i]!.id;
const at = (r: Run, x: string): number => r.s.entries.findIndex((e) => e.id === x);

describe('開いた時と戻る時', () => {
  it('開いた時に、前の任務の陸と礁と砲台の絵を下ろす（GPU に 約 20 MB。v0.13.17）', () => {
    landDrops.length = 0;
    const r = open({});
    expect(landDrops).toEqual([r.s]);
  });
  it('選ぶ札が無ければ 今交換できる一番多くの任務で効く品（無ければ次の目標）・渡されればその札。道具が読む口（cards・docks・tabs・back）はタブの中身と上の段の物', () => {
    const r = open({ points: 5000, owned: ['fuel_tank'] });
    expect([id(r), r.view().shows, r.view().previews]).toEqual(['smoke_large', [r.s.selected], [[-1, 0]]]); // 37mm（3,000 点）は 1 任務だけ
    expect(action.sets.at(-1)).toMatchObject({ title: '交換する', act: 'buy', look: 'gold' });
    expect([r.s.cards, r.s.docks]).toEqual([r.view().cards, r.view().docks]);
    expect(shell.o).toMatchObject({ tab: 'gear', tabs: true, points: 5000, back: '← 任務一覧', note: '点と装備はこの端末のこのアプリだけに保存（Safari とホーム画面のアプリは別）' });
    expect(id(open({}, { selected: 3 }))).toBe('torp_rack6');
    expect(id(open({}, { selected: 99 }))).toBe('fuel_tank');
  });
  it('殴り込みが閉じていればタブは無く艇の装備だけ。編成の画面から来れば右上は「← 編成」で、{} を渡して戻る', () => {
    raidOpen = false;
    open({}, { tab: 'ally' });
    expect(shell.o).toMatchObject({ tab: 'gear', tabs: false });
    raidOpen = true;
    const r = open({}, { tab: 'ally', back: 'RaidMenu' });
    expect(shell.o).toMatchObject({ tab: 'ally', back: '← 編成' });
    shell.on.back();
    shell.on.back();
    expect(r.starts).toEqual([['RaidMenu', {}]]);
    r.kit.events.emit('shutdown');
    expect([log, r.view().dead]).toEqual([['drop'], true]); // 出る時だけ絵を消す
  });
  it('タブの切り替え: 選ぶ札は渡さない（開いた時の決め）・戻り先は残す・絵は消さない・二度押しても 1 回', () => {
    const r = open({}, { back: 'RaidMenu' });
    shell.on.tab('gear');
    expect(r.restarts).toEqual([]);
    shell.on.tab('ally');
    shell.on.tab('ally');
    expect(r.restarts).toEqual([{ tab: 'ally', back: 'RaidMenu' }]);
    r.again();
    expect([r.s.tab, log]).toEqual(['ally', []]);
  });
});

describe('交換（2 回押し）', () => {
  it('1 回目は確かめ（主ボタンの帯・財布の → N 点・重ねた品の明滅）だけ・帯が縮み切れば元へ（待つ時計は帯だけ）・別の札を選べば取り消し', () => {
    const r = open({ points: 5000 }, { selected: 0 });
    r.s.onAction();
    expect(action.confirms).toEqual([['本当に交換', '3,000 点 ・ もう一度押す', 3000]]);
    expect([shell.afters, r.view().previews.at(-1)]).toEqual([[2000], [3000, 0]]);
    r.kit.run(60_000);
    expect(shell.afters).toEqual([2000]); // シーンは別の時計を持たない
    action.lapse!();
    expect([shell.afters, r.view().previews.at(-1), loadStoreState(gameData).owned]).toEqual([[2000, null], [-1, 0], []]);
    r.s.onAction(); // 帯が空になった後の押しは 1 回目から＝交換しない
    expect([action.confirms.length, loadStoreState(gameData).owned]).toEqual([2, []]);
    r.s.select(4);
    expect(shell.afters).toEqual([2000, null, 2000, null]);
    r.s.onAction();
    expect(action.confirms).toHaveLength(3); // 選び替えた札はまた 1 回目から
    expect(r.restarts).toEqual([]);
  });
  it('2 回目で交換して保存し、瞬間の印を置いて作り直す: 札・帯の位置・種類の前の札はそのまま・一言なし。3 度目の押しは効かない', () => {
    const r = open({ points: 5000 }, { selected: 0 });
    r.s.onAction();
    r.s.onAction();
    r.s.onAction();
    expect(loadStoreState(gameData)).toMatchObject({ points: 2000, owned: ['fuel_tank'] });
    expect(r.kit.registry.get('store-gear-fx')).toEqual({ id: 'fuel_tank', price: 3000 });
    expect(r.kit.registry.get('store-raid-fx')).toBeUndefined();
    expect(r.restarts).toEqual([{ selected: 0, notice: '', tab: 'gear', back: 'Title', first: 4, cat: { eng: 0 }, branch: 0 }]);
    r.again();
    expect([shell.o.points, r.view().host.first, shell.notices, shell.afters, log]).toEqual([2000, 4, [], [], []]); // 作り直した画面は財布の一言に触らない（「−N 点」を消さない）・絵は残す
    expect(action.sets.at(-1)).toMatchObject({ title: '外す', act: 'toggle', look: 'glass' });
  });
  it('保存できなければ印を置かず、一言を出して艇の下の一言を隠す。次に押すと消える', () => {
    const r = open({ points: 5000 }, { selected: 0 });
    ls.full = true;
    r.s.onAction();
    r.s.onAction();
    expect(r.kit.registry.get('store-gear-fx')).toBeUndefined();
    expect(r.restarts[0]).toMatchObject({ notice: '保存できなかった（プライベートブラウズ・容量）。交換していない' });
    r.again();
    expect([shell.notices, r.view().caps]).toEqual([['保存できなかった（プライベートブラウズ・容量）。交換していない'], [false]]);
    r.s.select(1);
    expect([shell.notices.at(-1), r.view().caps]).toEqual(['', [false, true]]);
  });
  it('足りない品・まだのご褒美は何もしない。装着の入り切りは 1 回押し（印の値段は 0）', () => {
    const r = open({ points: 100, owned: ['fuel_tank'] }, { selected: 3 });
    r.s.onAction();
    r.s.select(at(r, 'crew_veteran'));
    expect(action.sets.at(-1)).toMatchObject({ look: 'reward' });
    r.s.onAction();
    expect([r.restarts, action.confirms]).toEqual([[], []]);
    r.s.select(0);
    r.s.onAction();
    expect([loadStoreState(gameData).off, r.kit.registry.get('store-gear-fx'), r.restarts.length]).toEqual([['fuel_tank'], { id: 'fuel_tank', price: 0 }, 1]);
  });
});

describe('入り切りと入れ替えも、保存できなければ一言', () => {
  it('外す・駆逐艦にする が書けなければ「前のまま」と出し、付いた瞬間の印を置かない', () => {
    const NOTE = '保存できなかった（プライベートブラウズ・容量）。前のまま';
    const g = open({ points: 100, owned: ['fuel_tank'] }, { selected: 0 });
    ls.full = true;
    g.s.onAction();
    expect([g.kit.registry.get('store-gear-fx'), g.restarts[0]!['notice'], loadStoreState(gameData).off]).toEqual([undefined, NOTE, []]);
    ls.full = false;
    const r = open({ owned: ['raid_destroyer_1', 'raid_dock_1_cl'] }, { tab: 'ally' });
    r.s.select(r.s.entries.findIndex((e) => e.dock === 1));
    r.view().host.armSwitch('dd');
    ls.full = true;
    r.s.onAction();
    expect([r.kit.registry.get('store-raid-fx'), r.restarts[0]!['notice']]).toEqual([undefined, NOTE]);
  });
});

describe('殴り込みのタブの流れ', () => {
  const CA = ['raid_destroyer_1', 'raid_dock_1_cl', 'raid_dock_1_ca'];
  it('重巡のドック: 2 択は主ボタン 1 つと branch（0 戦艦・1 水上機母艦）。選んだ方を交換する', () => {
    const r = open({ points: 35_000, owned: CA }, { tab: 'ally' });
    const d = r.s.entries.findIndex((e) => e.dock === 1);
    r.s.select(d);
    r.view().host.branch(0);
    expect(action.sets.at(-1)).toMatchObject({ title: '戦艦へ改装', look: 'short' });
    r.view().host.branch(1);
    expect([action.sets.at(-1)!.title, r.view().previews.at(-1)]).toEqual(['水上機母艦へ改装', [-1, 1]]);
    r.s.onAction();
    expect(action.confirms[0]).toEqual(['本当に水上機母艦へ改装', '後で替えられない ・ もう一度押す', 3000]); // 艦の名と、替えられない事
    r.view().host.branch(0);
    r.s.onAction();
    expect([shell.afters, r.restarts]).toEqual([[5000, null], []]); // 戦艦は足りない
    r.view().host.branch(1);
    r.s.onAction();
    r.s.onAction();
    expect(loadStoreState(gameData)).toMatchObject({ points: 5000, owned: [...CA, 'raid_dock_1_av'] });
    expect(r.kit.registry.get('store-raid-fx')).toEqual({ price: 30_000, from: 'ca' });
    expect(r.restarts[0]).toMatchObject({ selected: d, tab: 'ally', branch: 0 });
  });
  it('重巡のドックを選んだ時・タブを開いた時の 2 択: 戦艦の点が足りず水上機母艦には足りる間（30,000〜41,999 点）だけ水上機母艦。替える先を取り消した時も同じ', () => {
    for (const [points, title, look, k] of [[29_999, '戦艦へ改装', 'short', 0], [30_000, '水上機母艦へ改装', 'gold', 1], [41_999, '水上機母艦へ改装', 'gold', 1], [42_000, '戦艦へ改装', 'gold', 0]] as const) {
      const r = open({ points, owned: CA }, { tab: 'ally' });
      if (points > 29_999) expect([id(r), action.sets.at(-1)!.title], `${points} 開いた時`).toEqual(['raid_dock_1_bb', title]);
      r.s.select(0);
      r.s.select(at(r, 'raid_dock_1_bb'));
      expect([action.sets.at(-1), r.view().previews.at(-1)], `${points}`).toMatchObject([{ title, look }, [-1, k]]);
      r.view().host.armSwitch('dd');
      r.view().host.armSwitch(null);
      expect(action.sets.at(-1)!.title, `${points} 取り消し`).toBe(title);
      r.view().host.branch(0); // 戦艦の札を押せば戦艦
      expect(action.sets.at(-1)!.title).toBe('戦艦へ改装');
      r.view().host.branch(k);
      r.s.onAction();
      r.s.onAction();
      expect(loadStoreState(gameData).owned.slice(3), `${points}`).toEqual(points < 30_000 ? [] : [k === 1 ? 'raid_dock_1_av' : 'raid_dock_1_bb']);
    }
  });
  it('水上機母艦の強化から「第 N ドックへ」で重巡のドックへ来れば、主ボタンは水上機母艦へ改装（戦艦を出さない）。戦艦の強化からは戦艦', () => {
    const own = [...CA, 'raid_destroyer_2', 'raid_dock_2_cl'];
    for (const [track, branch, title] of [['raid_av_cats', 1, '水上機母艦へ改装'], ['raid_bb_radar', 0, '戦艦へ改装']] as const) {
      const r = open({ points: 200_000, owned: own }, { tab: 'ally' });
      r.s.select(r.s.entries.findIndex((e) => e.dock === 2)); // 前に見ていたのは軽巡のドック
      r.s.select(at(r, track));
      expect(action.sets.at(-1), track).toMatchObject({ title: '第 1 ドックへ', act: 'goto' });
      r.s.onAction();
      expect([r.s.entries[r.s.selected]!.dock, action.sets.at(-1)!.title, r.view().previews.at(-1)], track).toEqual([1, title, [-1, branch]]);
      r.s.onAction();
      r.s.onAction();
      expect(loadStoreState(gameData).owned.at(-1), track).toBe(branch === 1 ? 'raid_dock_1_av' : 'raid_dock_1_bb');
    }
    // 点に依らず来た艦級の方（水上機母艦だけ足りる点で戦艦の強化から来ても、水上機母艦を出さない）
    for (const [track, title] of [['raid_av_cats', '水上機母艦へ改装'], ['raid_bb_radar', '戦艦へ改装']] as const) for (const points of [0, 35_000]) {
      const r = open({ points, owned: own }, { tab: 'ally' });
      r.s.select(at(r, track));
      r.s.onAction();
      expect(action.sets.at(-1)!.title, `${track} ${points}`).toBe(title);
    }
    // 重巡でないドックへ来た時は、そのドックの次の改装のまま
    const r = open({ points: 200_000, owned: ['raid_destroyer_1', 'raid_dock_1_cl'] }, { tab: 'ally' });
    r.s.select(at(r, 'raid_av_cats'));
    r.s.onAction();
    expect(action.sets.at(-1)!.title).toBe('重巡へ改装');
  });
  it('保存できなかった改装は選んでいた 2 択のまま戻る', () => {
    const r = open({ points: 35_000, owned: CA }, { tab: 'ally' });
    r.s.select(r.s.entries.findIndex((e) => e.dock === 1));
    r.view().host.branch(1);
    ls.full = true;
    r.s.onAction();
    r.s.onAction();
    expect(r.restarts[0]).toMatchObject({ branch: 1 });
    r.again();
    expect([action.sets.at(-1)!.title, r.view().previews.at(-1), shell.notices.length]).toEqual(['水上機母艦へ改装', [-1, 1], 1]);
  });
  it('持っている艦級へ替えるのは 1 回押し・無料。取り消しは null', () => {
    const r = open({ points: 0, owned: CA }, { tab: 'ally' });
    r.s.select(r.s.entries.findIndex((e) => e.dock === 1));
    r.view().host.armSwitch('dd');
    expect([r.s.swapTier, action.sets.at(-1)]).toMatchObject(['dd', { title: '駆逐艦にする', act: 'switch', look: 'gold' }]);
    r.view().host.armSwitch(null);
    expect([r.s.swapTier, action.sets.at(-1)!.title]).toEqual([null, '戦艦へ改装']);
    r.view().host.armSwitch('dd');
    r.s.onAction();
    expect([loadStoreState(gameData).off, r.kit.registry.get('store-raid-fx'), r.restarts.length]).toEqual([['raid_dock_1_cl', 'raid_dock_1_ca'], 'ca', 1]);
  });
  it('まだ届いていない艦級の強化は、その艦級へ進むドックを選ぶ', () => {
    const r = open({ points: 99_999 }, { tab: 'ally' });
    r.s.select(at(r, 'raid_cl_rapid'));
    r.s.onAction();
    expect(r.s.entries[r.s.selected]!.dock).toBe(1);
  });
});
