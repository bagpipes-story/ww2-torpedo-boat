// v0.10.2: ストアのタブ「艇の装備」「殴り込みの味方」（config/store-layout-config・ui/store-entries・scenes/store-scene）と編成の画面の「味方を足す」（config/raid-menu-config）・
// 結果の板のストアの行（ui/raid-lines の raidStoreLineJa）を論理幅 1,280〜1,584 の 8 刻みの全部で確かめる。艇の装備のタブの中身は v0.9.2 と同じ（札・状態・主ボタン）。
// menu-config・game-config は DOM を読むので import しない（DOM の側の値はソースを読んで結ぶ＝tests/store-layout と同じ）。
// v0.10.3（ユーザーの決め U-A9）: 味方のタブは 8 品（3 番艦と駆逐艦の補強 2 つ）＝76 px の 4 段（下の段に補強）。
// v0.10.3 IP1（第 5〜8 隊で 12 品）: 札は種類ごとに次の品 1 枚（隊・駆逐艦・補強 2 つの 4 枚＝96 px の 2 段。core/raid-allies の raidAllyCards）。
// v0.13.1 IP3-4: 殴り込みのタブは 隊の札 1 枚・強化の行 10 枚（艦級 5 × 鎖 2。左の列の艦級のタブで 2 行ずつ見せる）・ドック 4 つの 15 枚（置き方は config/store-raid-config）。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import { getRaidAllyCatalogue } from '../src/config/raid-store-data';
import { RAID_END_LINE_GAP, RAID_END_LINE_PX, RAID_END_PANEL_TOP_Y, RAID_END_PANEL_W, RAID_END_TITLE_PX } from '../src/config/raid-hud-config';
import {
  RAID_MENU_LOADOUT_DEFAULT_SUB_JA, RAID_MENU_LOADOUT_PX, RAID_MENU_LOADOUT_SUB_MAX_PX, RAID_MENU_LOADOUT_SUB_PX, RAID_MENU_STORE_JA, RAID_MENU_STORE_PX, RAID_MENU_STORE_SUB_PX, TITLE_RAID_RECT,
  raidMenuForceRects, raidMenuLoadoutRect, raidMenuSortieRect, raidMenuStoreRect,
} from '../src/config/raid-menu-config';
import { getStoreCatalogue } from '../src/config/store-data';
import {
  STORE_ALLY_HAVE_JA, STORE_ALLY_LEAD_JA, STORE_BACK_RAID_JA, STORE_BACK_PX, STORE_CARD_STATE_PX, STORE_CARD_SUB_PX, STORE_CARD_TITLE_PX, STORE_DESC_GAP, STORE_DESC_LINE_GAP, STORE_DESC_PX, STORE_DESC_WRAP,
  STORE_HINT_JA, STORE_HINT_PX, STORE_LEAD_JA, STORE_LEAD_PX, STORE_LEAD_TABBED_JA, STORE_LEAD_TABS_Y, STORE_MARGIN, TITLE_STORE_RECT, STORE_TAB_ALLY_JA, STORE_TAB_GEAR_JA, STORE_TAB_PX, STORE_TAB_SELECTED_SUB_JA, STORE_TAB_SUB_JA, STORE_TAB_SUB_PX,
  STORE_TITLE_JA, STORE_TITLE_X, STORE_WALLET_PX, storeBackRect, storeCardRect, storeDockRect, storeGridBottom, storeGridLeft, storeTabRect, storeWalletAnchor, type Rect,
} from '../src/config/store-layout-config';
import { storeRaidBottom, storeRaidChipRect, storeRaidRowRect, storeRaidSquadRect } from '../src/config/store-raid-config';
import { raidUpgradeBase, raidUpgradeValue } from '../src/config/raid-class-upgrades';
import { getRaidRules } from '../src/config/raid-data';
import { emptyStoreState, type StoreState } from '../src/core/store';
import {
  DOCK_BASIN_W, DOCK_CAISSON_W, DOCK_CHANNEL_W, DOCK_CLASS_JA, DOCK_CLASS_PX, DOCK_DEPLOYED_JA, DOCK_EMPTY_JA, DOCK_STATE_PX, DOCK_TEXT_DX, DOCK_TEXT_PAD_R,
} from '../src/config/store-dock-config';
import { storeAllyHintJa, storeEntriesOf, storeEntryAction, storeEntryState } from '../src/ui/store-entries';
import { storeCardState, storeCardSubJa, walletJa } from '../src/ui/store-texts';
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
const LINE_H = 1.25;
const overlap = (a: Rect, b: Rect): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
/** Phaser の advanced wrap の行の数（空白で切った 1 つずつを詰める。1 つが幅を超える時は字で切る＝見積もりの幅で） */
function phaserWrapLines(text: string, px: number, width: number): number {
  let lines = 1;
  let cur = 0;
  const space = textWidthPx(' ', px);
  for (const run of text.split(' ')) {
    const w = textWidthPx(run, px);
    if (cur > 0 && cur + space + w <= width) cur += space + w;
    else if (cur === 0 && w <= width) cur = w;
    else {
      lines += cur > 0 ? 1 : 0;
      cur = w;
      while (cur > width) {
        lines++;
        cur -= width;
      }
    }
  }
  return lines;
}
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

describe('タブ（左上。Title の「ストア」「殴り込み」と同じ所）', () => {
  it('論理幅の全部: Title の左上の 2 つと同じ枠・上端中央のビルド番号から 24 px 以上・「← 任務一覧」と財布と重ならない・一言はタブの下で格子の上・字は枠に収まる', () => {
    const tabs = [storeTabRect(0), storeTabRect(1)];
    expect(tabs.map((r) => [r.x, r.y, r.w, r.h])).toEqual([[24, 20, 200, 80], [236, 20, 200, 80]]);
    expect(tabs).toEqual([TITLE_STORE_RECT, TITLE_RAID_RECT]);
    const label = 'claude/v0.10.2-raid-store@1234567'; // いちばん長いこの版のビルド番号（ブランチ@7 桁）
    const HUD_FONT_DEBUG_PX = numConst('config/ui-config.ts', 'HUD_FONT_DEBUG_PX');
    for (const w of WIDTHS) {
      const labelLeft = w / 2 - textWidthPx(label, HUD_FONT_DEBUG_PX) / 2;
      expect(labelLeft - (tabs[1]!.x + tabs[1]!.w), `${w}`).toBeGreaterThanOrEqual(24);
      const wa = storeWalletAnchor(w);
      const walletLeft = wa.x - textWidthPx(walletJa(999_999), STORE_WALLET_PX);
      expect(walletLeft - (tabs[1]!.x + tabs[1]!.w), `${w}`).toBeGreaterThanOrEqual(24);
      for (const t of tabs) expect(overlap(t, storeBackRect(w)), `${w}`).toBe(false);
      expect(STORE_LEAD_TABS_Y, `${w}`).toBeGreaterThanOrEqual(tabs[0]!.y + tabs[0]!.h + 8);
      expect(STORE_LEAD_TABS_Y + STORE_LEAD_PX * LINE_H, `${w}`).toBeLessThanOrEqual(storeCardRect(0, 9, w).y);
      for (const lead of [STORE_LEAD_JA, STORE_LEAD_TABBED_JA, STORE_ALLY_LEAD_JA]) expect(STORE_TITLE_X + textWidthPx(lead, STORE_LEAD_PX), `${w} ${lead}`).toBeLessThan(storeBackRect(w).x - 24);
    }
    for (const t of [STORE_TAB_GEAR_JA, STORE_TAB_ALLY_JA]) expect(textWidthPx(t, STORE_TAB_PX), t).toBeLessThanOrEqual(200 - 2 * MENU_PAD_X);
    for (const s of [STORE_TAB_SUB_JA, STORE_TAB_SELECTED_SUB_JA]) expect(textWidthPx(s, STORE_TAB_SUB_PX), s).toBeLessThanOrEqual(200 - 2 * MENU_PAD_X);
    expect([STORE_LEAD_TABBED_JA, STORE_ALLY_LEAD_JA].every((s) => s.startsWith(`${STORE_TITLE_JA} ・ `))).toBe(true); // 題の代わり
    expect(textWidthPx(STORE_BACK_RAID_JA, STORE_BACK_PX)).toBeLessThanOrEqual(240 - 2 * MENU_PAD_X);
  });
});

describe('殴り込みの味方のタブ（67 品。v0.13.1 IP3-4 から 隊の札 1 枚 ＋ 強化の行 10 枚＝艦級 5 × 鎖 2 ＋ ドック 4 つ＝駆逐艦 1〜4 番艦）', () => {
  const TRACKS = ['raid_dd_far', 'raid_dd_repair', 'raid_cl_rapid', 'raid_cl_repair', 'raid_ca_shell', 'raid_ca_repair', 'raid_bb_radar', 'raid_bb_repair', 'raid_av_cats', 'raid_av_repair'];
  const top = (id: string): string => ALLY_ALL.filter((a) => a.id === id || a.id.startsWith(`${id}_`)).pop()!.id;
  it('札は 隊 → 強化の行 10 本（艦級の順・特別の強化 → 応急修理。鎖の次の段・みな持っていれば最後の段）→ 第 1〜4 ドックの 15 枚。左の列に隊の札・艦級のタブ・強化の 2 行・右の列にドック・下端 452', () => {
    const DOCKS = ['raid_destroyer_1', 'raid_destroyer_2', 'raid_destroyer_3', 'raid_destroyer_4'];
    expect(ALLY.map((e) => e.id)).toEqual(['raid_squad_2', ...TRACKS, ...DOCKS]);
    expect(ALLY.map((e) => e.dock)).toEqual([...Array<number>(11).fill(0), 1, 2, 3, 4]);
    expect(ALLY.map((e) => (e.track ? `${e.track.tier}${e.track.slot}` : ''))).toEqual(['', 'dd0', 'dd1', 'cl0', 'cl1', 'ca0', 'ca1', 'bb0', 'bb1', 'av0', 'av1', '', '', '', '']);
    // v0.13.1 S2: 配備したドックの札の品は次の改装（駆逐艦 → 軽巡）・みな持っていれば持っている最終段（表の後ろの水上機母艦）
    expect(allyCards(['raid_squad_2', 'raid_squad_3', 'raid_squad_4', 'raid_destroyer_1']).map((e) => e.id)).toEqual(['raid_squad_5', ...TRACKS, 'raid_dock_1_cl', ...DOCKS.slice(1)]);
    expect(allyCards(ALLY_ALL.map((a) => a.id)).map((e) => e.id)).toEqual(['raid_squad_8', ...TRACKS.map(top), 'raid_dock_1_av', 'raid_dock_2_av', 'raid_dock_3_av', 'raid_dock_4_av']);
    // 応急修理は Lv の鎖（v0.13.0 IP1）: 札は次の段・みな持っていれば Lv5
    expect(allyCards(['raid_destroyer_1', 'raid_dd_repair']).map((e) => e.id)[2]).toBe('raid_dd_repair_2');
    expect(allyCards(['raid_destroyer_1', 'raid_dd_repair', 'raid_dd_repair_2', 'raid_dd_repair_3', 'raid_dd_repair_4']).map((e) => e.id)[2]).toBe('raid_dd_repair_5');
    expect(allyCards(['raid_squad_3']).map((e) => e.id)[0]).toBe('raid_squad_2'); // 鎖の順で最初に持っていない品
    const sq = storeRaidSquadRect(1280);
    expect([sq.x, sq.y, sq.w, sq.h]).toEqual([31, 140, 597, 64]);
    expect([0, 1, 2, 3, 4].map((k) => [storeRaidChipRect(k, 1280).x, storeRaidChipRect(k, 1280).y, storeRaidChipRect(k, 1280).w, storeRaidChipRect(k, 1280).h])).toEqual([[31, 212, 113, 68], [152, 212, 113, 68], [273, 212, 113, 68], [394, 212, 113, 68], [515, 212, 113, 68]]); // IP3-4b: 60 → 68 px
    expect([0, 1].map((s) => [storeRaidRowRect(s, 1280).x, storeRaidRowRect(s, 1280).y, storeRaidRowRect(s, 1280).h])).toEqual([[31, 312, 64], [31, 384, 64]]);
    expect([0, 1, 2, 3].map((d) => [storeDockRect(d, 1280).x, storeDockRect(d, 1280).y, storeDockRect(d, 1280).w, storeDockRect(d, 1280).h])).toEqual([[652, 140, 597, 72], [652, 220, 597, 72], [652, 300, 597, 72], [652, 380, 597, 72]]);
    expect(storeRaidBottom(4)).toBe(452);
    for (const w of WIDTHS) {
      const d = storeDockRect(3, w);
      expect(d.x + d.w, `${w}`).toBeLessThanOrEqual(w - STORE_MARGIN);
      expect(storeRaidSquadRect(w).x, `${w}`).toBe(storeGridLeft(w));
      const left = [storeRaidSquadRect(w), ...[0, 1, 2, 3, 4].map((k) => storeRaidChipRect(k, w)), storeRaidRowRect(0, w), storeRaidRowRect(1, w)];
      for (const a of left) for (let j = 0; j < 4; j++) expect(overlap(a, storeDockRect(j, w)), `${w} ${j}`).toBe(false);
      for (let a = 0; a < left.length; a++) for (let b = a + 1; b < left.length; b++) expect(overlap(left[a]!, left[b]!), `${w} ${a} ${b}`).toBe(false);
    }
  });
  it('説明（3 行まで）と使う所が左下の一言（2 行）の上・一言は折り返さない（17 品の全部）', () => {
    const hint = storeAllyHintJa(gameData);
    expect(hint).toBe('殴り込みの夜も点が貯まる（命中 100・護衛の撃沈 300・勝利 1,000）\n点と味方はこの端末のこのアプリだけに保存（Safari とホーム画面のアプリは別）');
    for (const l of hint.split('\n')) expect(textWidthPx(l, STORE_HINT_PX), l).toBeLessThanOrEqual(STORE_DESC_WRAP);
    expect(hint.split('\n')[1]).toBe(STORE_HINT_JA.split('\n')[1]!.replace('点と装備は', '点と味方は')); // 保存の場所の制約は艇の装備のタブと同じ語
    const hintTop = 720 - STORE_MARGIN - 2 * STORE_HINT_PX * LINE_H;
    // v0.13.1 S2: 重巡のドックの水上機母艦は主ボタンの 2 つ目（alt）＝札の品の id には出ない。v0.13.1 IP3-4: 艦級の強化の段も全部（強化の行）
    expect([...new Set([...EVERY.map((e) => e.id), ...EVERY.flatMap((e) => (e.alt ? [e.alt.id] : []))])].sort()).toEqual(ALLY_ALL.map((a) => a.id).sort());
    for (const e of EVERY) {
      const lines = e.descJa.split('\n').reduce((n, para) => n + phaserWrapLines(para, STORE_DESC_PX, STORE_DESC_WRAP), 0); // ドックは今の艦の行＋次の改装の行（v0.13.1 S2）
      expect(lines, e.id).toBeLessThanOrEqual(e.dock > 0 ? 5 : 3);
      const bottom = storeRaidBottom(4) + STORE_DESC_GAP + lines * STORE_DESC_PX * LINE_H + STORE_DESC_LINE_GAP + STORE_DESC_PX * LINE_H;
      expect(bottom, e.id).toBeLessThan(hintTop);
      expect(textWidthPx(e.whereJa, STORE_DESC_PX), e.id).toBeLessThanOrEqual(STORE_DESC_WRAP);
      // Phaser の折り返しは空白の所だけ（CJK の長い続きは次の行へ送られて前の行が短く残る）＝空白で切った 1 つずつが 1 行（832 px）に収まる
      for (const run of e.descJa.split(/[ \n]/)) expect(textWidthPx(run, STORE_DESC_PX), `${e.id} ${run}`).toBeLessThanOrEqual(STORE_DESC_WRAP);
    }
  });
  it('札の 2 行目は data から（隊「魚雷艇 3 隻 ・ N 隊まで出せる」・強化の行は今 → 次の段の値。ドックは 2 行目を持たない）。隊の札の題・2 行目と右の状態（いちばん長い物）が余白の内', () => {
    const sub = new Map(EVERY.map((e) => [e.id, e.subJa]));
    for (let k = 2; k <= 8; k++) expect(sub.get(`raid_squad_${k}`), `${k}`).toBe(`魚雷艇 3 隻 ・ ${k} 隊まで出せる`);
    for (let k = 1; k <= 4; k++) expect(sub.get(`raid_destroyer_${k}`), `${k}`).toBe('');
    // 何も持たない端末の強化の行（今の値は買っていない夜の値＝data の記録。次の段の値は出撃の写しと同じ raidUpgradeValue）
    const R = getRaidRules(gameData);
    const al = (id: string) => ALLY_ALL.find((a) => a.id === id)!;
    const v = (id: string): number => raidUpgradeValue(gameData, R, al(id));
    const b = (id: string): string => f(raidUpgradeBase(gameData, R, al(id)));
    const f = (n: number): string => n.toLocaleString('en-US');
    expect(ALLY.slice(1, 11).map((e) => e.subJa)).toEqual([
      `雷撃 ${b('raid_dd_far')} → ${f(v('raid_dd_far'))} m`, `船体 ${b('raid_dd_repair')} → ${f(v('raid_dd_repair'))}`, `毎分 ${b('raid_cl_rapid')} → ${v('raid_cl_rapid')} 発/門`, `船体 ${b('raid_cl_repair')} → ${f(v('raid_cl_repair'))}`,
      `威力 ${b('raid_ca_shell')} → ${v('raid_ca_shell')}`, `船体 ${b('raid_ca_repair')} → ${f(v('raid_ca_repair'))}`, `散布 ${b('raid_bb_radar')} → ${v('raid_bb_radar')} m`, `船体 ${b('raid_bb_repair')} → ${f(v('raid_bb_repair'))}`,
      `搭載 ${b('raid_av_cats')} → ${v('raid_av_cats')} 機`, `船体 ${b('raid_av_repair')} → ${f(v('raid_av_repair'))}`,
    ]);
    expect(b('raid_dd_far')).toBe(f(R.allies.litTorpedoRangeM)); // 今の値は買っていない夜の値（raid.json・enemies.json の記録）
    expect(ALLY[1]!.subJa).toBe('雷撃 3,300 → 3,800 m');
    expect(ALLY[2]!.subJa).toBe('船体 300 → 450');
    // 段の並び（説明の 2 行目）と「最大」
    const ladder = (head: string): string => ALLY_ALL.filter((a) => a.id === head || a.id.startsWith(`${head}_`)).map((a) => f(v(a.id))).join('／');
    const dockWhere = '使う所: 殴り込み（編成の画面でドックを選んで出す）';
    expect(ALLY.map((e) => e.whereJa)).toEqual([
      '使う所: 殴り込み（編成の画面の隊の数）', '効く艦: いまは無い ・ 段: 3,800 m', `効く艦: いまは無い ・ 段: ${ladder('raid_dd_repair')}`, `効く艦: いまは無い ・ 段: 毎分 ${ladder('raid_cl_rapid')} 発/門`,
      `効く艦: いまは無い ・ 段: ${ladder('raid_cl_repair')}`, `効く艦: いまは無い ・ 段: ${ladder('raid_ca_shell')}`, `効く艦: いまは無い ・ 段: ${ladder('raid_ca_repair')}`, `効く艦: いまは無い ・ 段: ${ladder('raid_bb_radar')} m`,
      `効く艦: いまは無い ・ 段: ${ladder('raid_bb_repair')}`, `効く艦: いまは無い ・ 段: ${ladder('raid_av_cats')} 機`, `効く艦: いまは無い ・ 段: ${ladder('raid_av_repair')}`, dockWhere, dockWhere, dockWhere, dockWhere,
    ]);
    const all = allyCards(ALLY_ALL.map((a) => a.id));
    expect(all[2]!.subJa).toBe(`船体 ${f(v('raid_dd_repair_5'))}（最大）`);
    expect(all[3]!.subJa).toBe(`毎分 ${v('raid_cl_rapid_3')} 発/門（最大）`);
    expect(all[3]!.whereJa.startsWith('効く艦: いまは無い ・ ')).toBe(true); // 全部の改装を持つと軽巡はみな先へ進んだ（届いた艦級は開いたまま）
    expect(all[9]!.whereJa.startsWith('効く艦: ドック 1・2・3・4 ・ ')).toBe(true); // 持っている一番上の段＝表の後ろの水上機母艦
    const inner = 597 - 2 * MENU_PAD_X;
    for (const e of EVERY.filter((x) => x.dock === 0 && x.track === null)) {
      const states = [`${e.price.toLocaleString('en-US')} 点`, STORE_ALLY_HAVE_JA, `${e.requiresNameJa}の後`];
      for (const s of states) {
        expect(textWidthPx(e.nameJa, STORE_CARD_TITLE_PX) + 24 + textWidthPx(s, STORE_CARD_STATE_PX), `${e.id} ${s}`).toBeLessThanOrEqual(inner);
        expect(textWidthPx(e.subJa, STORE_CARD_SUB_PX) + 24 + textWidthPx(s, STORE_CARD_STATE_PX), `${e.id} ${s}`).toBeLessThanOrEqual(inner);
      }
    }
  });
  it('状態と主ボタン: 持っている＝「持っている」「交換済み」（押せない）・前の品がまだ＝「第 2 隊の後」「先に第 2 隊を交換」（押せない）・足りない＝「あと N 点」・足りる＝交換する', () => {
    const e = (id: string) => EVERY.find((x) => x.id === id)!;
    const s0: StoreState = { ...emptyStoreState(), points: 10000 };
    expect(storeEntryState(s0, e('raid_squad_2'), PROGRESS)).toEqual({ text: '7,500 点', tone: 'price' });
    expect(storeEntryAction(s0, e('raid_squad_2'), PROGRESS)).toEqual({ title: '交換する', sub: '7,500 点', enabled: true, act: 'buy' });
    expect(storeEntryState(s0, e('raid_squad_3'), PROGRESS)).toEqual({ text: '第 2 隊の後', tone: 'short' }); // 札には出ない（次の品だけ）が、状態の規則は同じ
    expect(storeEntryAction(s0, e('raid_squad_3'), PROGRESS)).toEqual({ title: '交換する', sub: '先に第 2 隊を交換', enabled: false, act: 'none' });
    expect(storeEntryState(s0, e('raid_destroyer_1'), PROGRESS)).toEqual({ text: '12,500 点', tone: 'poor' }); // IP3-4b: 足りない値段は赤（poor）
    expect(storeEntryAction(s0, e('raid_destroyer_1'), PROGRESS)).toEqual({ title: '配備する', sub: 'あと 2,500 点', enabled: false, act: 'none' }); // v0.13.1 S1: ドックは配備する
    expect(storeEntryState(s0, e('raid_destroyer_2'), PROGRESS)).toEqual({ text: '第 1 ドックの後', tone: 'short' });
    expect(storeEntryAction(s0, e('raid_destroyer_2'), PROGRESS)).toEqual({ title: '配備する', sub: '先に第 1 ドックを配備', enabled: false, act: 'none' });
    const sD: StoreState = { ...s0, owned: ['raid_destroyer_1'] };
    expect(storeEntryState(sD, e('raid_destroyer_1'), PROGRESS)).toEqual({ text: '配備済み', tone: 'on' });
    expect(storeEntryAction(sD, e('raid_destroyer_1'), PROGRESS)).toEqual({ title: '配備済み', sub: '編成の画面で選べる', enabled: false, act: 'none' });
    const s1: StoreState = { ...s0, owned: ['raid_squad_2'] };
    expect(storeEntryState(s1, e('raid_squad_2'), PROGRESS)).toEqual({ text: '持っている', tone: 'on' });
    expect(storeEntryAction(s1, e('raid_squad_2'), PROGRESS)).toEqual({ title: '交換済み', sub: '編成の画面で選べる', enabled: false, act: 'none' });
    expect(storeEntryState(s1, e('raid_squad_3'), PROGRESS)).toEqual({ text: '10,500 点', tone: 'poor' }); // v0.13.0 IP1: 12,500 → 10,500
    // 応急修理 Lv2 は Lv1 の後（v0.13.0 IP1）
    const sLv: StoreState = { ...s0, owned: ['raid_destroyer_1'] };
    expect(storeEntryState(sLv, e('raid_dd_repair_2'), PROGRESS)).toEqual({ text: 'Lv1 の後', tone: 'short' }); // 前の段は短く（札の右に収まる）
    expect(storeEntryAction(sLv, e('raid_dd_repair_2'), PROGRESS)).toEqual({ title: '交換する', sub: '先にLv1 を交換', enabled: false, act: 'none' });
    // 隊を全部持てば隊の札は第 8 隊の「持っている」
    const all: StoreState = { ...s0, owned: ALLY_ALL.filter((a) => a.kind === 'squad').map((a) => a.id) };
    const top = storeEntriesOf(gameData, 'ally', all.owned)[0]!;
    expect([top.id, storeEntryState(all, top, PROGRESS).text, storeEntryAction(all, top, PROGRESS).title]).toEqual(['raid_squad_8', '持っている', '交換済み']);
    expect(storeEntryState({ ...s0, points: 40000, owned: all.owned.filter((id) => id !== 'raid_squad_8') }, e('raid_squad_8'), PROGRESS)).toEqual({ text: '25,500 点', tone: 'price' }); // v0.13.0 IP1: 37,500 → 25,500
    // 補強（v0.10.3）: 第 1 ドック（駆逐艦 1 番艦＝v0.13.1 S1 からドックの名）の後・交換済みは「持っていればいつも効く」（編成の画面で選ぶ物ではない）
    expect(storeEntryState(s0, e('raid_dd_far'), PROGRESS)).toEqual({ text: '第 1 ドックの後', tone: 'short' });
    // IP3-4b: まだ届いていない艦級の行の主ボタンはその艦級へ進むドックを選ぶ（駆逐艦は第 1 ドック）
    expect(storeEntryAction(s0, e('raid_dd_repair'), PROGRESS)).toEqual({ title: '第 1 ドックへ', sub: '先に第 1 ドックを配備', enabled: true, act: 'goto', dock: 1 });
    const s2: StoreState = { ...s0, owned: ['raid_destroyer_1', 'raid_dd_far'] };
    const rep = allyCards(s2.owned)[2]!; // v0.13.1 IP3-4: 強化の行はその持ち物で組んだ札（届いた艦級の印）
    expect([rep.id, storeEntryState({ ...s2, points: rep.price }, rep, PROGRESS)]).toEqual(['raid_dd_repair', { text: `${rep.price.toLocaleString('en-US')} 点`, tone: 'price' }]);
    expect(storeEntryAction(s2, e('raid_dd_far'), PROGRESS)).toEqual({ title: '交換済み', sub: '持っていればいつも効く', enabled: false, act: 'none' });
    expect(storeEntryState(s2, e('raid_destroyer_3'), PROGRESS)).toEqual({ text: '第 2 ドックの後', tone: 'short' });
    // v0.13.1 IP3-4: 艦級の強化の行。届いていない艦級は値段を灰で（IP3-4b）・主ボタンは「第 N ドックへ」（その艦級へ進むドック）・2 行目は「先に軽巡へ改装」。届けば値段で交換する
    const f = (n: number): string => n.toLocaleString('en-US');
    const cl0 = allyCards([])[3]!;
    expect(cl0.id).toBe('raid_cl_rapid');
    expect(storeEntryState({ ...s0, points: 999_999 }, cl0, PROGRESS)).toEqual({ text: `${f(cl0.price)} 点`, tone: 'short' });
    expect(storeEntryAction({ ...s0, points: 999_999 }, cl0, PROGRESS)).toEqual({ title: '第 1 ドックへ', sub: '先に軽巡へ改装', enabled: true, act: 'goto', dock: 1 });
    expect([5, 7, 9].map((k) => storeEntryAction(s0, allyCards([])[k]!, PROGRESS).sub)).toEqual(['先に重巡へ改装', '先に戦艦へ改装', '先に水上機母艦へ改装']);
    const reached = ['raid_destroyer_1', 'raid_dock_1_cl'];
    const cl1 = allyCards(reached)[3]!;
    expect([cl1.id, cl1.track!.open, cl1.track!.docks]).toEqual(['raid_cl_rapid', true, [1]]);
    const sCl: StoreState = { ...s0, points: cl1.price, owned: reached };
    expect(storeEntryState(sCl, cl1, PROGRESS)).toEqual({ text: `${f(cl1.price)} 点`, tone: 'price' });
    expect(storeEntryAction(sCl, cl1, PROGRESS)).toEqual({ title: '交換する', sub: `${f(cl1.price)} 点`, enabled: true, act: 'buy' });
    expect(storeEntryAction({ ...sCl, points: cl1.price - 1 }, cl1, PROGRESS)).toEqual({ title: '交換する', sub: 'あと 1 点', enabled: false, act: 'none' });
    // 届いた艦級は改装の先へ進んでも開いたまま（第 1 ドックが重巡へ進んだ後も軽巡の行は交換できる・効く艦は無い）
    const past = allyCards([...reached, 'raid_dock_1_ca'])[3]!;
    expect([past.track!.open, past.track!.docks, storeEntryState({ ...sCl, owned: [...reached, 'raid_dock_1_ca'] }, past, PROGRESS).tone]).toEqual([true, [], 'price']);
    // 段を買うと次の段の札（同じ行）・みな持っていれば金の「最大」（IP3-4b）と「交換済み」
    const lv = allyCards([...reached, 'raid_cl_repair'])[4]!;
    expect([lv.id, lv.track!.level, lv.requiresNameJa]).toEqual(['raid_cl_repair_2', 1, 'Lv1 ']);
    const maxed = allyCards(ALLY_ALL.map((a) => a.id))[4]!;
    const sAll: StoreState = { ...s0, owned: ALLY_ALL.map((a) => a.id) };
    expect([maxed.track!.level, storeEntryState(sAll, maxed, PROGRESS).text, storeEntryAction(sAll, maxed, PROGRESS)]).toEqual([maxed.track!.levels, '最大', { title: '交換済み', sub: '持っていればいつも効く', enabled: false, act: 'none' }]);
  });
  it('v0.13.1 S1: ドックの行の字（艦の級・未配備・配備済み・値段・第 N ドックの後）は岸壁の字の幅（173 px）に・配備したドックの説明（いちばん大きい船体）も 3 行の内で一言の上', () => {
    const textW = 597 - (DOCK_CHANNEL_W + DOCK_CAISSON_W + DOCK_BASIN_W + DOCK_TEXT_DX + DOCK_TEXT_PAD_R);
    expect(textW).toBe(173);
    for (const c of [DOCK_CLASS_JA.dd, DOCK_EMPTY_JA]) expect(textWidthPx(c, DOCK_CLASS_PX), c).toBeLessThanOrEqual(textW);
    const docks = ALLY.filter((e) => e.dock > 0);
    for (const d of docks) {
      for (const st of [DOCK_DEPLOYED_JA, `${d.price.toLocaleString('en-US')} 点`, `${d.requiresNameJa}の後`]) expect(textWidthPx(st, DOCK_STATE_PX), `${d.id} ${st}`).toBeLessThanOrEqual(textW);
    }
    // 配備したドック（応急修理 Lv5 の船体 1,050＝いちばん長い数）と、v0.13.1 S2 の改装の段（軽巡・重巡・戦艦・水上機母艦）。説明は今の艦の行＋次の改装の行（改行）
    const owned = ALLY_ALL.filter((a) => a.kind !== 'refit').map((a) => a.id);
    const refitted = [...owned, 'raid_dock_1_cl', 'raid_dock_2_cl', 'raid_dock_2_ca', 'raid_dock_3_cl', 'raid_dock_3_ca', 'raid_dock_3_bb', 'raid_dock_4_cl', 'raid_dock_4_ca', 'raid_dock_4_av'];
    const hintTop = 720 - STORE_MARGIN - 2 * STORE_HINT_PX * LINE_H;
    const linesOf = (t: string): number => t.split('\n').reduce((n, para) => n + phaserWrapLines(para, STORE_DESC_PX, STORE_DESC_WRAP), 0);
    for (const d of storeEntriesOf(gameData, 'ally', owned).filter((e) => e.dock > 0)) expect(d.descJa).toContain(`第 ${d.dock} ドック ・ 駆逐艦（フレッチャー級）: 魚雷 10 本・船体 1,050。`);
    for (const d of [...storeEntriesOf(gameData, 'ally', owned), ...storeEntriesOf(gameData, 'ally', refitted)].filter((e) => e.dock > 0)) {
      const lines = linesOf(d.descJa);
      expect(lines, d.id).toBeLessThanOrEqual(5);
      expect(storeRaidBottom(4) + STORE_DESC_GAP + lines * STORE_DESC_PX * LINE_H + STORE_DESC_LINE_GAP + STORE_DESC_PX * LINE_H, d.id).toBeLessThan(hintTop);
      for (const run of d.descJa.split(/[ \n]/)) expect(textWidthPx(run, STORE_DESC_PX), `${d.id} ${run}`).toBeLessThanOrEqual(STORE_DESC_WRAP);
    }
    // 艦の級・改装の状態の字も岸壁の字の幅に
    for (const c of Object.values(DOCK_CLASS_JA)) expect(textWidthPx(c, DOCK_CLASS_PX), c).toBeLessThanOrEqual(textW);
    for (const st of ['改装済み', '改装 20,000 点']) expect(textWidthPx(st, DOCK_STATE_PX), st).toBeLessThanOrEqual(textW);
    // 何も持たない端末の船体は記録の 300
    expect(storeEntriesOf(gameData, 'ally', ['raid_destroyer_1']).find((e) => e.dock === 1)!.descJa).toContain('船体 300。');
  });
});

describe('艇の装備のタブ（v0.9.2 と同じ中身）', () => {
  it('9 品の札・状態は v0.9.2 の関数そのまま・主ボタン（外す ⇄ 装着する・ご褒美は押せない・交換する）', () => {
    const items = getStoreCatalogue(gameData).items;
    expect(GEAR.map((e) => e.id)).toEqual(items.map((x) => x.id));
    const s: StoreState = { ...emptyStoreState(), points: 3500, owned: ['fuel_tank', 'smoke_large'], off: ['smoke_large'] };
    for (const [i, it] of items.entries()) {
      expect(GEAR[i]!.subJa, it.id).toBe(storeCardSubJa(gameData, it));
      expect(storeEntryState(s, GEAR[i]!, PROGRESS), it.id).toEqual(storeCardState(s, it, PROGRESS));
    }
    const g = (id: string) => GEAR.find((x) => x.id === id)!;
    expect(storeEntryAction(s, g('fuel_tank'), PROGRESS)).toEqual({ title: '外す', sub: '今は装着中', enabled: true, act: 'toggle' });
    expect(storeEntryAction(s, g('smoke_large'), PROGRESS)).toEqual({ title: '装着する', sub: '今は外している', enabled: true, act: 'toggle' });
    expect(storeEntryAction(s, g('crew_veteran'), PROGRESS)).toMatchObject({ enabled: false, act: 'none' });
    expect(storeEntryAction(s, g('gun_37mm'), PROGRESS)).toEqual({ title: '交換する', sub: '3,000 点', enabled: true, act: 'buy' });
    expect(storeEntryAction(s, g('radar_so'), PROGRESS)).toEqual({ title: '交換する', sub: 'あと 6,500 点', enabled: false, act: 'none' });
    expect(g('torp_mk13').whereJa).toBe('効く任務: us_02・us_04');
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
  it('ストア: タブは殴り込みが開いている時だけ・味方は別の交換・戻り先が編成の画面なら {} で戻る・タブの切り替えと作り直しは init を明示', () => {
    const s = src('scenes/store-scene.ts');
    expect(s).toContain('    const tabbed = raidIsOpen(data); //');
    expect(s).toContain('    if (!tabbed) this.add.text(STORE_TITLE_X, STORE_TITLE_Y, pick(STORE_TITLE_JA, STORE_EN.title),'); // タブのある時は題の代わりに一言の頭（v0.11.0 S6: 英語は今の言語で）
    expect(s).toContain('    if (!tabbed) this.tab = \'gear\';\n');
    expect(s).toContain('    const r = e.ally ? purchaseStoreAlly(data, id) : purchaseStoreItem(data, id);\n'); // v0.13.1 S2: id は札の品か 2 つ目の主ボタン（水上機母艦）の品
    expect(s).toContain('    this.state = loadStoreState(data);\n    this.entries = isEn() ? storeEntriesOfEn(data, this.tab, this.state.owned, this.state.off) : storeEntriesOf(data, this.tab, this.state.owned, this.state.off);'); // IP4-1: ドックの艦は off から // v0.10.3 IP1: 味方は種類ごとに次の品（交換の後の組み直しで替わる）
    expect(s).toContain('    if (this.backKey === SCENE_KEYS.raidMenu) this.scene.start(SCENE_KEYS.raidMenu, {});\n    else this.scene.start(SCENE_KEYS.title);\n');
    expect(s).toContain('this.scene.restart({ selected: 0, notice: \'\', tab: t, back: this.backKey } satisfies StoreInit);');
    expect(s).toContain('this.scene.restart({ selected: this.selected, notice, tab: this.tab, back: this.backKey } satisfies StoreInit);');
    expect(s).not.toMatch(/\n  (?:override )?update\(/);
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
    expect(getRaidAllyCatalogue(gameData).allies.length).toBe(67); // v0.13.0 IP1: 応急修理 Lv2〜5・IP2: 駆逐艦 4 番艦・v0.13.1 S2: 改装 16 品・v0.13.1 IP3: 艦級の補強 34 品
  });
});
