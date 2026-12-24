// v0.10.2: ストアのタブ「艇の装備」「殴り込みの味方」（config/store-layout-config・ui/store-entries・scenes/store-scene）と編成の画面の「味方を足す」（config/raid-menu-config）・
// 結果の板のストアの行（ui/raid-lines の raidStoreLineJa）を論理幅 1,280〜1,584 の 8 刻みの全部で確かめる。艇の装備のタブの中身は v0.9.2 と同じ（札・状態・主ボタン）。
// menu-config・game-config は DOM を読むので import しない（DOM の側の値はソースを読んで結ぶ＝tests/store-layout と同じ）。
// v0.10.3（ユーザーの決め U-A9）: 味方のタブは 8 品（3 番艦と駆逐艦の補強 2 つ）＝76 px の 4 段（下の段に補強）。
// v0.10.3 IP1（第 5〜8 隊で 12 品）: 札は種類ごとに次の品 1 枚（隊・駆逐艦・補強 2 つの 4 枚＝96 px の 2 段。core/raid-allies の raidAllyCards）。
// v0.13.1 IP3-4: 殴り込みのタブは 隊の札 1 枚・強化の行 25 枚（艦級 5 × 鎖 5。v0.13.9 の追加装備までは 10 枚）・ドック 4 つの 30 枚。
// v0.13.7: 画面の置き方は作り直した（上の段・主ボタン・説明の列は tests/store-stage、艇の装備は tests/store-layout・store-gear-view、殴り込みは tests/store-raid-view）。ここは札の中身・状態・主ボタンの決めとタブの 2 行目。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import { getRaidAllyCatalogue } from '../src/config/raid-store-data';
import { RAID_END_LINE_GAP, RAID_END_LINE_PX, RAID_END_PANEL_TOP_Y, RAID_END_PANEL_W, RAID_END_TITLE_PX } from '../src/config/raid-hud-config';
import {
  RAID_MENU_LOADOUT_DEFAULT_SUB_JA, RAID_MENU_LOADOUT_PX, RAID_MENU_LOADOUT_SUB_MAX_PX, RAID_MENU_LOADOUT_SUB_PX, RAID_MENU_STORE_JA, RAID_MENU_STORE_PX, RAID_MENU_STORE_SUB_PX,
  raidMenuForceRects, raidMenuLoadoutRect, raidMenuSortieRect, raidMenuStoreRect,
} from '../src/config/raid-menu-config';
import { getStoreCatalogue } from '../src/config/store-data';
import { STORE_BACK_JA, STORE_BACK_RAID_JA, STORE_HINT_JA, STORE_TAB_ALLY_JA, STORE_TAB_GEAR_JA, type Rect } from '../src/config/store-layout-config';
import { STAGE_BACK_PX, STAGE_TAB_PX, STAGE_TAB_SUB_PX, stageBackRect, stageTabRect, stageWalletRect } from '../src/config/store-stage-config';
import { raidUpgradeBase, raidUpgradeValue } from '../src/config/raid-class-upgrades';
import { getRaidRules } from '../src/config/raid-data';
import { emptyStoreState, type StoreState } from '../src/core/store';
import { storeAllyHintJa, storeEntriesOf, storeEntryAction, storeEntryState } from '../src/ui/store-entries';
import { storeMainAction, storeTabSubs } from '../src/ui/store-scene-parts';
import { storeCardState, walletJa } from '../src/ui/store-texts';
import { raidEndPanelLines, raidStoreLineJa } from '../src/ui/raid-lines';
import type { RaidEndNote } from '../src/core/raid-progress';
import { RAID_SETUP, raidWorld } from './raid-kit';
import { textWidthPx } from './pt-ui-kit';

const src = (f: string): string => readFileSync(join(__dirname, '..', 'src', f), 'utf8');
const numConst = (file: string, name: string): number => Number(new RegExp(`(?:export )?const ${name} = (\\d+);`).exec(src(file))![1]);
const HUD_MARGIN = numConst('config/game-config.ts', 'HUD_MARGIN');
const MENU_PAD_X = numConst('config/menu-config.ts', 'MENU_PAD_X');
const RESULT_BUTTON_H = numConst('config/menu-config.ts', 'RESULT_BUTTON_H');
const WIDTHS: number[] = [];
for (let w = 1280; w <= 1584; w += 8) WIDTHS.push(w);
const overlap = (a: Rect, b: Rect): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const GEAR = storeEntriesOf(gameData, 'gear');
const ALLY = storeEntriesOf(gameData, 'ally');
const ALLY_ALL = getRaidAllyCatalogue(gameData).allies;
const allyCards = (owned: readonly string[]) => storeEntriesOf(gameData, 'ally', owned);
/** 全部の札（隊・駆逐艦・補強の段を 1 つずつ持ち増やして、出てくる札を集める＝どの品も札になる時の中身。v0.13.0 IP1 で補強も段の鎖・v0.13.1 IP3-4 で艦級の強化の行も） */
const EVERY = ((): ReturnType<typeof allyCards> => {
  const seen = new Map<string, ReturnType<typeof allyCards>[number]>();
  const owned: string[] = [];
  for (let k = 0; k <= ALLY_ALL.length; k++) {
    const cards = allyCards(owned);
    for (const c of cards) if (!seen.has(c.id)) seen.set(c.id, c);
    for (const c of cards) if (!owned.includes(c.id)) owned.push(c.id);
  }
  return [...seen.values()];
})();
const PROGRESS = { done: 3, total: 13 };

describe('タブ（左上。v0.13.7 から 2 行目は今の点で交換できる数か、持っている数）', () => {
  it('論理幅の全部: 上端中央のビルド番号・財布・「← 任務一覧」と重ならず、字は枠の余白 8 の内', () => {
    const label = 'main@1234567'; // 出荷の版のビルド番号（長い枝の名は ui/store-shell が縮める）
    const HUD_FONT_DEBUG_PX = numConst('config/ui-config.ts', 'HUD_FONT_DEBUG_PX');
    for (const w of WIDTHS) {
      const tabs = [stageTabRect(0, w), stageTabRect(1, w)];
      const half = textWidthPx(label, HUD_FONT_DEBUG_PX) / 2;
      expect(w / 2 - half - (tabs[1]!.x + tabs[1]!.w), `${w}`).toBeGreaterThanOrEqual(24);
      expect(stageWalletRect(w).x - (w / 2 + half), `${w}`).toBeGreaterThanOrEqual(24);
      const all = [...tabs, stageWalletRect(w), stageBackRect(w)];
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) expect(overlap(all[i]!, all[j]!), `${w} ${i} ${j}`).toBe(false);
      for (const t of [STORE_TAB_GEAR_JA, STORE_TAB_ALLY_JA]) expect(textWidthPx(t, STAGE_TAB_PX), `${w} ${t}`).toBeLessThanOrEqual(tabs[0]!.w - 16);
      for (const t of ['交換できる 99', '持っている 30/30', '8 隊 ・ 4 隻']) expect(textWidthPx(t, STAGE_TAB_SUB_PX), `${w} ${t}`).toBeLessThanOrEqual(tabs[0]!.w - 16);
      for (const t of [STORE_BACK_JA, STORE_BACK_RAID_JA]) expect(textWidthPx(t, STAGE_BACK_PX), `${w} ${t}`).toBeLessThanOrEqual(stageBackRect(w).w - 20);
    }
  });
  it('2 行目: 交換できる物があれば数（琥珀）・無ければ 持っている n/品の数 と 隊・隻。殴り込みが閉じていれば空', () => {
    const at = (s: StoreState) => storeTabSubs(gameData, s, storeEntriesOf(gameData, 'gear', s.owned, s.off), storeEntriesOf(gameData, 'ally', s.owned, s.off));
    const items = getStoreCatalogue(gameData).items;
    const can = (points: number, owned: readonly string[]): number => items.filter((i) => !i.reward && !owned.includes(i.id) && i.price <= points).length;
    expect(at({ ...emptyStoreState(), points: 0 })).toEqual({ subs: [`持っている 0/${items.length}`, '1 隊 ・ 0 隻'], hot: [false, false] });
    expect(at({ ...emptyStoreState(), points: 3000 })).toEqual({ subs: [`交換できる ${can(3000, [])}`, '1 隊 ・ 0 隻'], hot: [true, false] }); // 燃料と 37mm（3,000 点ずつ）
    const s: StoreState = { ...emptyStoreState(), points: 12_500, owned: ['fuel_tank', 'raid_squad_2', 'raid_destroyer_1', 'raid_dock_1_cl'] };
    const n = storeEntriesOf(gameData, 'ally', s.owned, s.off).filter((e) => storeEntryAction(s, e, PROGRESS).act === 'buy').length;
    expect(at(s)).toEqual({ subs: [`交換できる ${can(12_500, s.owned)}`, `交換できる ${n}`], hot: [true, true] });
    expect(at({ ...s, points: 0 }).subs).toEqual([`持っている 1/${items.length}`, '2 隊 ・ 1 隻']);
    expect(storeTabSubs(gameData, s, GEAR, [])).toEqual({ subs: ['', ''], hot: [false, false] });
  });
  it('主ボタンの選び（ui/store-scene-parts）: 札のまま・替える先があれば「〜にする」・重巡のドックで水上機母艦の札を選べばその改装', () => {
    const s: StoreState = { ...emptyStoreState(), points: 35_000, owned: ['raid_destroyer_1', 'raid_dock_1_cl', 'raid_dock_1_ca'] };
    const d = storeEntriesOf(gameData, 'ally', s.owned, s.off).find((e) => e.dock === 1)!;
    expect(storeMainAction(s, d, PROGRESS, null, 0)).toMatchObject({ title: '戦艦へ改装', act: 'none', look: 'short' });
    expect(storeMainAction(s, d, PROGRESS, null, 1)).toMatchObject({ title: '水上機母艦へ改装', act: 'buy', look: 'gold' });
    expect(storeMainAction(s, d, PROGRESS, 'cl', 1)).toMatchObject({ act: 'switch', tier: 'cl', dock: 1, look: 'gold' }); // 替える先が先
    const g = GEAR.find((e) => e.id === 'fuel_tank')!;
    expect(storeMainAction(s, g, PROGRESS, 'cl', 1)).toMatchObject({ title: '交換する', act: 'buy' }); // ドックでない札は替える先も 2 択も見ない
  });
});

describe('殴り込みの味方のタブ（111 品。v0.13.1 IP3-4 から 隊の札 1 枚 ＋ 強化の札 ＋ ドック 4 つ＝駆逐艦 1〜4 番艦。v0.13.9 で強化は 25 枚＝艦級 5 × 鎖 5）', () => {
  const TRACKS = [
    'raid_dd_far', 'raid_dd_repair', 'raid_dd_sonar', 'raid_dd_cic', 'raid_dd_warhead', 'raid_cl_rapid', 'raid_cl_repair', 'raid_cl_flashless', 'raid_cl_star', 'raid_cl_reach', 'raid_ca_shell', 'raid_ca_repair', 'raid_ca_ready', 'raid_ca_pump',
    'raid_ca_vt', 'raid_bb_radar', 'raid_bb_repair', 'raid_bb_tds', 'raid_bb_battery', 'raid_bb_power', 'raid_av_cats', 'raid_av_repair', 'raid_av_radar', 'raid_av_call', 'raid_av_bomb',
  ];
  /** 艦級 k（駆逐艦から）の強化 s の札の番号（0 番は隊） */
  const T = (k: number, s: number): number => 1 + 5 * k + s;
  const top = (id: string): string => ALLY_ALL.filter((a) => a.id === id || a.id.startsWith(`${id}_`)).pop()!.id;
  it('札は 隊 → 強化の札 25 枚（艦級の順・特別の強化 → 応急修理 → 追加装備 3 つ。鎖の次の段・みな持っていれば最後の段）→ 第 1〜4 ドックの 30 枚', () => {
    const DOCKS = ['raid_destroyer_1', 'raid_destroyer_2', 'raid_destroyer_3', 'raid_destroyer_4'];
    expect(ALLY.map((e) => e.id)).toEqual(['raid_squad_2', ...TRACKS, ...DOCKS]);
    expect(ALLY.map((e) => e.dock)).toEqual([...Array<number>(26).fill(0), 1, 2, 3, 4]);
    expect(ALLY.map((e) => (e.track ? `${e.track.tier}${e.track.slot}` : ''))).toEqual(['', ...['dd', 'cl', 'ca', 'bb', 'av'].flatMap((t) => [0, 1, 2, 3, 4].map((s) => `${t}${s}`)), '', '', '', '']);
    // v0.13.1 S2: 配備したドックの札の品は次の改装（駆逐艦 → 軽巡）・みな持っていれば持っている最終段（表の後ろの水上機母艦）
    expect(allyCards(['raid_squad_2', 'raid_squad_3', 'raid_squad_4', 'raid_destroyer_1']).map((e) => e.id)).toEqual(['raid_squad_5', ...TRACKS, 'raid_dock_1_cl', ...DOCKS.slice(1)]);
    expect(allyCards(ALLY_ALL.map((a) => a.id)).map((e) => e.id)).toEqual(['raid_squad_8', ...TRACKS.map(top), 'raid_dock_1_av', 'raid_dock_2_av', 'raid_dock_3_av', 'raid_dock_4_av']);
    // 応急修理は Lv の鎖（v0.13.0 IP1）: 札は次の段・みな持っていれば Lv5
    expect(allyCards(['raid_destroyer_1', 'raid_dd_repair']).map((e) => e.id)[2]).toBe('raid_dd_repair_2');
    expect(allyCards(['raid_destroyer_1', 'raid_dd_repair', 'raid_dd_repair_2', 'raid_dd_repair_3', 'raid_dd_repair_4']).map((e) => e.id)[2]).toBe('raid_dd_repair_5');
    expect(allyCards(['raid_squad_3']).map((e) => e.id)[0]).toBe('raid_squad_2'); // 鎖の順で最初に持っていない品
  });
  it('一言（1 行目は点の貯まり方・2 行目は保存の場所＝艇の装備のタブと同じ語）・札の集まりは 111 品の全部', () => {
    const hint = storeAllyHintJa(gameData);
    expect(hint).toBe('殴り込みの夜も点が貯まる（命中 100・護衛の撃沈 300・勝利 1,000）\n点と味方はこの端末のこのアプリだけに保存（Safari とホーム画面のアプリは別）');
    expect(hint.split('\n')[1]).toBe(STORE_HINT_JA.split('\n')[1]!.replace('点と装備は', '点と味方は'));
    // 重巡のドックの水上機母艦は 2 択のもう一方（alt）＝札の品の id には出ない
    expect([...new Set([...EVERY.map((e) => e.id), ...EVERY.flatMap((e) => (e.alt ? [e.alt.id] : []))])].sort()).toEqual(ALLY_ALL.map((a) => a.id).sort());
  });
  it('強化の行の 2 行目は data から（今 → 次の段の値）。隊とドックは持たない（v0.13.7 から数の升）', () => {
    const sub = new Map(EVERY.map((e) => [e.id, e.subJa]));
    for (let k = 2; k <= 8; k++) expect(sub.get(`raid_squad_${k}`), `${k}`).toBe('');
    for (let k = 1; k <= 4; k++) expect(sub.get(`raid_destroyer_${k}`), `${k}`).toBe('');
    // 何も持たない端末の強化の行（今の値は買っていない夜の値＝data の記録。次の段の値は出撃の写しと同じ raidUpgradeValue）
    const R = getRaidRules(gameData);
    const al = (id: string) => ALLY_ALL.find((a) => a.id === id)!;
    const v = (id: string): number => raidUpgradeValue(gameData, R, al(id));
    const b = (id: string): string => f(raidUpgradeBase(gameData, R, al(id))!);
    const f = (n: number): string => n.toLocaleString('en-US');
    expect([0, 1, 2, 3, 4].flatMap((k) => [ALLY[T(k, 0)]!.subJa, ALLY[T(k, 1)]!.subJa])).toEqual([
      `雷撃 ${b('raid_dd_far')}→${f(v('raid_dd_far'))} m`, `船体 ${b('raid_dd_repair')}→${f(v('raid_dd_repair'))}`, `毎分 ${b('raid_cl_rapid')}→${v('raid_cl_rapid')} 発/門`, `船体 ${b('raid_cl_repair')}→${f(v('raid_cl_repair'))}`,
      `威力 ${b('raid_ca_shell')}→${v('raid_ca_shell')}`, `船体 ${b('raid_ca_repair')}→${f(v('raid_ca_repair'))}`, `散布 ${b('raid_bb_radar')}→${v('raid_bb_radar')} m`, `船体 ${b('raid_bb_repair')}→${f(v('raid_bb_repair'))}`,
      `搭載 ${b('raid_av_cats')}→${v('raid_av_cats')} 機`, `船体 ${b('raid_av_repair')}→${f(v('raid_av_repair'))}`,
    ]);
    expect(b('raid_dd_far')).toBe(f(R.allies.litTorpedoRangeM)); // 今の値は買っていない夜の値（raid.json・enemies.json の記録）
    expect(ALLY[T(0, 0)]!.subJa).toBe('雷撃 3,300→3,800 m');
    expect(ALLY[T(0, 1)]!.subJa).toBe('船体 300→450');
    // v0.13.9 の追加装備 15 品（買うまで無い働きは次の値だけ）
    expect([0, 1, 2, 3, 4].flatMap((k) => [2, 3, 4].map((s) => ALLY[T(k, s)]!.subJa))).toEqual([
      '探知 800 m', '散布 160→136 m', '1 本＝1→1.5 本ぶん', '被弾 100→90 %', '友軍の散布 100→90 %', '射程 5,000→5,400 m', '毎分 10→13 発/門', '回復 8 %/分', '対空 2,500 m', '耐雷 3→4 本', '別の的へ 2 基', '大破でも砲 40→52 %', '発進 20→17 秒', '旗艦照明 100 秒ごと', '威力 100→150',
    ]);
    // 使う所は隊だけ（強化の段の並びと効く艦のドック・ドックの替え方は升と札で見せる）
    expect(ALLY.map((e) => e.whereJa)).toEqual(['使う所: 殴り込み（編成の画面の隊の数）', ...Array<string>(29).fill('')]);
    const all = allyCards(ALLY_ALL.map((a) => a.id));
    expect(all[T(0, 1)]!.subJa).toBe(`船体 ${f(v('raid_dd_repair_5'))}`); // 「最大」は値段の帯
    expect(all[T(1, 0)]!.subJa).toBe(`毎分 ${v('raid_cl_rapid_3')} 発/門`);
    expect(all[T(1, 0)]!.track!.docks).toEqual([]); // 全部の改装を持つと軽巡はみな先へ進んだ（届いた艦級は開いたまま）
    expect(all[T(4, 0)]!.track!.docks).toEqual([1, 2, 3, 4]); // 持っている一番上の段＝表の後ろの水上機母艦
  });
  it('状態と主ボタン: 持っている＝「交換済み」（押せない）・前の品がまだ＝「第 2 隊の後」「先に第 2 隊を交換」（押せない）・足りない＝「あと N 点」・足りる＝交換する', () => {
    const e = (id: string) => EVERY.find((x) => x.id === id)!;
    const s0: StoreState = { ...emptyStoreState(), points: 10000 };
    expect(storeEntryState(s0, e('raid_squad_2'), PROGRESS)).toEqual({ text: '7,500 点', tone: 'price' });
    expect(storeEntryAction(s0, e('raid_squad_2'), PROGRESS)).toEqual({ title: '交換する', sub: '7,500 点', enabled: true, act: 'buy' });
    expect(storeEntryState(s0, e('raid_squad_3'), PROGRESS)).toEqual({ text: '第 2 隊の後', tone: 'short' }); // 札には出ない（次の品だけ）が、状態の規則は同じ
    expect(storeEntryAction(s0, e('raid_squad_3'), PROGRESS)).toEqual({ title: '交換する', sub: '先に第 2 隊を交換', enabled: false, act: 'none' });
    expect(storeEntryState(s0, e('raid_destroyer_1'), PROGRESS)).toEqual({ text: '12,500 点', tone: 'poor' }); // 足りない値段（v0.13.7 から灰と割合の帯）
    expect(storeEntryAction(s0, e('raid_destroyer_1'), PROGRESS)).toEqual({ title: '配備する', sub: 'あと 2,500 点', enabled: false, act: 'none' }); // v0.13.1 S1: ドックは配備する
    expect(storeEntryState(s0, e('raid_destroyer_2'), PROGRESS)).toEqual({ text: '第 1 ドックの後', tone: 'short' });
    expect(storeEntryAction(s0, e('raid_destroyer_2'), PROGRESS)).toEqual({ title: '配備する', sub: '先に第 1 ドックを配備', enabled: false, act: 'none' });
    const sD: StoreState = { ...s0, owned: ['raid_destroyer_1'] };
    expect(storeEntryState(sD, e('raid_destroyer_1'), PROGRESS)).toEqual({ text: '配備済み', tone: 'on' });
    expect(storeEntryAction(sD, e('raid_destroyer_1'), PROGRESS)).toEqual({ title: '配備済み', sub: '編成の画面で選べる', enabled: false, act: 'none' });
    const s1: StoreState = { ...s0, owned: ['raid_squad_2'] };
    expect(storeEntryState(s1, e('raid_squad_2'), PROGRESS)).toEqual({ text: '交換済み', tone: 'on' });
    expect(storeEntryAction(s1, e('raid_squad_2'), PROGRESS)).toEqual({ title: '交換済み', sub: '編成の画面で選べる', enabled: false, act: 'none' });
    expect(storeEntryState(s1, e('raid_squad_3'), PROGRESS)).toEqual({ text: '10,500 点', tone: 'poor' }); // v0.13.0 IP1: 12,500 → 10,500
    // 応急修理 Lv2 は Lv1 の後（v0.13.0 IP1）
    const sLv: StoreState = { ...s0, owned: ['raid_destroyer_1'] };
    expect(storeEntryState(sLv, e('raid_dd_repair_2'), PROGRESS)).toEqual({ text: 'Lv1 の後', tone: 'short' }); // 前の段は短く（札の右に収まる）
    expect(storeEntryAction(sLv, e('raid_dd_repair_2'), PROGRESS)).toEqual({ title: '交換する', sub: '先にLv1 を交換', enabled: false, act: 'none' });
    // 隊を全部持てば隊の札は第 8 隊の「交換済み」
    const all: StoreState = { ...s0, owned: ALLY_ALL.filter((a) => a.kind === 'squad').map((a) => a.id) };
    const top = storeEntriesOf(gameData, 'ally', all.owned)[0]!;
    expect([top.id, storeEntryState(all, top, PROGRESS).text, storeEntryAction(all, top, PROGRESS).title]).toEqual(['raid_squad_8', '交換済み', '交換済み']);
    expect(storeEntryState({ ...s0, points: 40000, owned: all.owned.filter((id) => id !== 'raid_squad_8') }, e('raid_squad_8'), PROGRESS)).toEqual({ text: '25,500 点', tone: 'price' }); // v0.13.0 IP1: 37,500 → 25,500
    // 補強（v0.10.3）: 第 1 ドック（駆逐艦 1 番艦＝v0.13.1 S1 からドックの名）の後・交換済みは「持っていればいつも効く」（編成の画面で選ぶ物ではない）
    expect(storeEntryState(s0, e('raid_dd_far'), PROGRESS)).toEqual({ text: '第 1 ドックの後', tone: 'short' });
    // IP3-4b: まだ届いていない艦級の行の主ボタンはその艦級へ進むドックを選ぶ（駆逐艦は第 1 ドック）
    expect(storeEntryAction(s0, e('raid_dd_repair'), PROGRESS)).toEqual({ title: '第 1 ドックへ', sub: '先に第 1 ドックを配備', enabled: true, act: 'goto', dock: 1 });
    const s2: StoreState = { ...s0, owned: ['raid_destroyer_1', 'raid_dd_far'] };
    const rep = allyCards(s2.owned)[T(0, 1)]!; // v0.13.1 IP3-4: 強化の行はその持ち物で組んだ札（届いた艦級の印）
    expect([rep.id, storeEntryState({ ...s2, points: rep.price }, rep, PROGRESS)]).toEqual(['raid_dd_repair', { text: `${rep.price.toLocaleString('en-US')} 点`, tone: 'price' }]);
    expect(storeEntryAction(s2, e('raid_dd_far'), PROGRESS)).toEqual({ title: '交換済み', sub: '持っていればいつも効く', enabled: false, act: 'none' });
    expect(storeEntryState(s2, e('raid_destroyer_3'), PROGRESS)).toEqual({ text: '第 2 ドックの後', tone: 'short' });
    // v0.13.1 IP3-4: 艦級の強化の行。届いていない艦級は値段を灰で（IP3-4b）・主ボタンは「第 N ドックへ」（その艦級へ進むドック）・2 行目は「先に軽巡へ改装」。届けば値段で交換する
    const f = (n: number): string => n.toLocaleString('en-US');
    const cl0 = allyCards([])[T(1, 0)]!;
    expect(cl0.id).toBe('raid_cl_rapid');
    expect(storeEntryState({ ...s0, points: 999_999 }, cl0, PROGRESS)).toEqual({ text: `${f(cl0.price)} 点`, tone: 'short' });
    expect(storeEntryAction({ ...s0, points: 999_999 }, cl0, PROGRESS)).toEqual({ title: '第 1 ドックへ', sub: '先に軽巡へ改装', enabled: true, act: 'goto', dock: 1 });
    expect([2, 3, 4].map((k) => T(k, 0)).map((k) => storeEntryAction(s0, allyCards([])[k]!, PROGRESS).sub)).toEqual(['先に重巡へ改装', '先に戦艦へ改装', '先に水上機母艦へ改装']);
    const reached = ['raid_destroyer_1', 'raid_dock_1_cl'];
    const cl1 = allyCards(reached)[T(1, 0)]!;
    expect([cl1.id, cl1.track!.open, cl1.track!.docks]).toEqual(['raid_cl_rapid', true, [1]]);
    const sCl: StoreState = { ...s0, points: cl1.price, owned: reached };
    expect(storeEntryState(sCl, cl1, PROGRESS)).toEqual({ text: `${f(cl1.price)} 点`, tone: 'price' });
    expect(storeEntryAction(sCl, cl1, PROGRESS)).toEqual({ title: '交換する', sub: `${f(cl1.price)} 点`, enabled: true, act: 'buy' });
    expect(storeEntryAction({ ...sCl, points: cl1.price - 1 }, cl1, PROGRESS)).toEqual({ title: '交換する', sub: 'あと 1 点', enabled: false, act: 'none' });
    // 届いた艦級は改装の先へ進んでも開いたまま（第 1 ドックが重巡へ進んだ後も軽巡の行は交換できる・効く艦は無い）
    const past = allyCards([...reached, 'raid_dock_1_ca'])[T(1, 0)]!;
    expect([past.track!.open, past.track!.docks, storeEntryState({ ...sCl, owned: [...reached, 'raid_dock_1_ca'] }, past, PROGRESS).tone]).toEqual([true, [], 'price']);
    // 段を買うと次の段の札（同じ行）・みな持っていれば金の「最大」（IP3-4b）と「交換済み」
    const lv = allyCards([...reached, 'raid_cl_repair'])[T(1, 1)]!;
    expect([lv.id, lv.track!.level, lv.requiresNameJa]).toEqual(['raid_cl_repair_2', 1, 'Lv1 ']);
    const maxed = allyCards(ALLY_ALL.map((a) => a.id))[T(1, 1)]!;
    const sAll: StoreState = { ...s0, owned: ALLY_ALL.map((a) => a.id) };
    expect([maxed.track!.level, storeEntryState(sAll, maxed, PROGRESS).text, storeEntryAction(sAll, maxed, PROGRESS)]).toEqual([maxed.track!.levels, '最大', { title: '交換済み', sub: '持っていればいつも効く', enabled: false, act: 'none' }]);
  });
  it('ドックの説明は未配備の駆逐艦の品だけ（配備した艦の数と働きは説明の列＝tests/store-raid-info）', () => {
    const owned = ['raid_destroyer_1', 'raid_destroyer_2'];
    const d = storeEntriesOf(gameData, 'ally', owned).filter((e) => e.dock > 0);
    expect(d.map((e) => e.descJa === '')).toEqual([true, true, false, false]);
    expect(d[2]!.descJa).toBe(ALLY_ALL.find((a) => a.id === 'raid_destroyer_3')!.descJa);
  });
});

describe('艇の装備のタブ（v0.9.2 と同じ中身）', () => {
  it('9 品の札・状態は v0.9.2 の関数そのまま（2 行目はご褒美の条件だけ）・主ボタン（外す ⇄ 装着する・ご褒美は押せない・交換する）', () => {
    const items = getStoreCatalogue(gameData).items;
    expect(GEAR.map((e) => e.id)).toEqual(items.map((x) => x.id));
    const s: StoreState = { ...emptyStoreState(), points: 3500, owned: ['fuel_tank', 'smoke_large'], off: ['smoke_large'] };
    for (const [i, it] of items.entries()) {
      expect([GEAR[i]!.subJa !== '', GEAR[i]!.whereJa], it.id).toEqual([it.reward, '']);
      expect(storeEntryState(s, GEAR[i]!, PROGRESS), it.id).toEqual(storeCardState(s, it, PROGRESS));
    }
    const g = (id: string) => GEAR.find((x) => x.id === id)!;
    expect(storeEntryAction(s, g('fuel_tank'), PROGRESS)).toEqual({ title: '外す', sub: '今は装着中', enabled: true, act: 'toggle' });
    expect(storeEntryAction(s, g('smoke_large'), PROGRESS)).toEqual({ title: '装着する', sub: '今は外している', enabled: true, act: 'toggle' });
    expect(storeEntryAction(s, g('crew_veteran'), PROGRESS)).toMatchObject({ enabled: false, act: 'none' });
    expect(storeEntryAction(s, g('gun_37mm'), PROGRESS)).toEqual({ title: '交換する', sub: '3,000 点', enabled: true, act: 'buy' });
    expect(storeEntryAction(s, g('radar_so'), PROGRESS)).toEqual({ title: '交換する', sub: 'あと 6,500 点', enabled: false, act: 'none' });
  });
});

describe('編成の画面の「味方を足す」と結果の板のストアの行', () => {
  it('「出撃」の左 16・同じ高さ・左下の「装備」（v0.10.3）と 24 以上離れ・編成の段と重ならない・題と 2 行目（所持 999,999 点）が余白の内', () => {
    for (const w of WIDTHS) {
      const s = raidMenuSortieRect(w);
      const b = raidMenuStoreRect(w);
      const l = raidMenuLoadoutRect(w);
      expect([b.y, b.h, s.x - (b.x + b.w), b.w], `${w}`).toEqual([s.y, s.h, 16, 280]);
      expect([l.x, l.y, l.w, l.h], `${w}`).toEqual([64, s.y, 420, s.h]);
      expect(b.x - (l.x + l.w), `${w}`).toBeGreaterThanOrEqual(24);
      for (const g of [0, 1]) for (const r of [b, l]) expect(overlap(raidMenuForceRects(g).card, r) || overlap(raidMenuForceRects(g).next, r) || overlap(raidMenuForceRects(g).prev, r), `${w} ${g}`).toBe(false);
    }
    expect(raidMenuStoreRect(1280).x - (raidMenuLoadoutRect(1280).x + raidMenuLoadoutRect(1280).w)).toBe(156);
    expect(textWidthPx(RAID_MENU_STORE_JA, RAID_MENU_STORE_PX)).toBeLessThanOrEqual(280 - 2 * MENU_PAD_X);
    expect(textWidthPx(walletJa(999_999), RAID_MENU_STORE_SUB_PX)).toBeLessThanOrEqual(280 - 2 * MENU_PAD_X);
  });
  it('ストアの行の文（任務の Result と同じ語）と、7 行の板の下端（画面の内）', () => {
    const n = { credited: 1530, granted: 0, total: 12345, saved: true, memory: false };
    expect(raidStoreLineJa(n)).toBe('ストア +1,530（計 12,345 点）');
    expect(raidStoreLineJa({ ...n, memory: true })).toBe('ストア +1,530（計 12,345 点） ・ 試し（保存しない）');
    expect(raidStoreLineJa({ ...n, saved: false })).toBe('ストア +1,530（計 12,345 点・保存できず）');
    expect(raidStoreLineJa({ ...n, granted: 3000 })).toBe('ストア +1,530 ・ 開店 +3,000（計 12,345 点）');
    expect(raidStoreLineJa({ ...n, memory: true }, true)).toBe('ストア +1,530（計 12,345 点）'); // 上の面の進みの行が「試し（保存しない）」なら 1 回だけ
    const w = raidWorld(1, 0, 'auto', 1, RAID_SETUP);
    const plain = raidEndPanelLines(w, '前衛の艦隊', null);
    const note: RaidEndNote = { won: false, stage: 1, reached: 1, opened: false, memory: true, saveFailed: false };
    expect(raidEndPanelLines(w, '前衛の艦隊', note, { ...n, memory: true })).toEqual(['届いた面 1 面（もう一度挑める） ・ 試し（保存しない）', 'ストア +1,530（計 12,345 点）', ...plain]);
    expect(raidEndPanelLines(w, '前衛の艦隊', { ...note, memory: false }, n).slice(0, 2)).toEqual(['届いた面 1 面（もう一度挑める）', 'ストア +1,530（計 12,345 点）']);
    for (const s of [raidStoreLineJa({ ...n, memory: true }), raidStoreLineJa({ ...n, saved: false, total: 999_999 }), raidStoreLineJa({ ...n, granted: 3000, total: 999_999 })]) {
      expect(textWidthPx(s, RAID_END_LINE_PX), s).toBeLessThanOrEqual(RAID_END_PANEL_W - 2 * 24);
    }
    const PAD = numConst('ui/raid-end-panel.ts', 'PAD');
    const TITLE_GAP = numConst('ui/raid-end-panel.ts', 'TITLE_GAP');
    const BUTTON_GAP_Y = numConst('ui/raid-end-panel.ts', 'BUTTON_GAP_Y');
    const linesY = RAID_END_PANEL_TOP_Y + PAD + RAID_END_TITLE_PX + TITLE_GAP;
    const bottom = (lines: number) => linesY + lines * (RAID_END_LINE_PX + RAID_END_LINE_GAP) + BUTTON_GAP_Y - RAID_END_LINE_GAP + RESULT_BUTTON_H + PAD;
    expect([bottom(6), bottom(7)]).toEqual([582, 618]);
    expect(bottom(7)).toBeLessThanOrEqual(720 - HUD_MARGIN);
  });
});

describe('配線（ソース）', () => {
  it('ストア（v0.13.7 の流れは tests/store-gear-view・store-raid-view が動かす）: 味方は別の交換・戻り先が編成の画面なら {} で戻る・作り直しは init を明示・update を持たず音も import しない', () => {
    const s = src('scenes/store-scene.ts');
    expect(s).toContain('    const tabs = raidIsOpen(data); //');
    expect(s).toContain('    if (!tabs) this.tab = \'gear\';\n');
    expect(s).toContain('    const r = e.ally ? purchaseStoreAlly(data, id) : purchaseStoreItem(data, id);\n');
    expect(s).toContain('    if (this.backKey === SCENE_KEYS.raidMenu) this.scene.start(SCENE_KEYS.raidMenu, {});\n    else this.scene.start(SCENE_KEYS.title);\n');
    expect(s).toContain('this.scene.restart({ tab: t, back: this.backKey } satisfies StoreInit);'); // タブ: 選ぶ札は開いた時の決め（core/store-next の openingEntry）
    expect(s.match(/satisfies StoreInit/g)).toHaveLength(2);
    expect(s).not.toMatch(/\n  (?:override )?update\(/);
    expect(s).not.toMatch(/from '[^']*sfx-|\.setText\(|\badd\.(?:text|image|rectangle|graphics)\(/); // 物は描かない・音を鳴らさない
    expect(s.split('\n').length).toBeLessThanOrEqual(261);
  });
  it('編成の画面: 「味方を足す」はストアが開いている時だけ・味方のタブで開き戻り先は編成の画面。戦闘: 決着の最初のフレームで夜の点を 1 回。Boot: 殴り込みの試しは財布も写し', () => {
    const m = src('scenes/raid-menu-scene.ts');
    expect(m).toContain('    if (storeIsOpen(this.data0)) {\n');
    expect(m).toContain("() => this.go(SCENE_KEYS.store, { tab: 'ally', back: SCENE_KEYS.raidMenu })");
    expect(m).toContain('    this.owned = raidOwned(this.data0, this.rules);\n');
    const r = src('scenes/raid-scene.ts');
    expect(r).toContain('    if (b.storeNote === null && b.w.end !== RAID_END_NONE) b.storeNote = recordStoreRaid(this.data0, raidNightCountsOf(b.w));\n');
    const boot = src('scenes/boot-scene.ts');
    expect(boot).toContain('    validateRaidAllies(gameData); //');
    expect(boot.indexOf('    if (DEBUG_RAID_MEMORY && !storeMemoryOn()) enableStoreMemory(gameData, null); //')).toBeGreaterThan(boot.indexOf('    debugStoreMemory(gameData); //'));
    // 味方の表は任務の世界に入らない: custom-loadout・store-data は味方の表を読まない
    for (const f of ['config/custom-loadout.ts', 'config/store-data.ts', 'systems/sortie-loadout.ts']) expect(src(f), f).not.toContain('raid-store-data');
    expect(getRaidAllyCatalogue(gameData).allies.length).toBe(111); // v0.13.0 IP1: 応急修理 Lv2〜5・IP2: 駆逐艦 4 番艦・v0.13.1 S2: 改装 16 品・v0.13.1 IP3: 艦級の補強 34 品・v0.13.9: 追加装備 44 品
  });
});
