// ストアの殴り込みのタブの左の列（v0.13.1 IP3-4。ユーザーの決め U-A22・U-A23・ストアの UI の改修）: 置き方（config/store-raid-config）・字の幅（日本語は縮めず・英語は 0.8 倍まで縮めて 16 px 以上）・
// 日本語と英語の数の並び・強化の行の札の中身（ui/store-track-entries＝段・届いたか・効く艦のドック）・配線（ui/store-raid-panel・store-track-row・scenes/store-scene）。
// Phaser を読む module は import しない（ソースを読んで結ぶ）。幅は Menlo の 0.602 em の見積もり（tests/pt-ui-kit の textWidthPx）。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import { getRaidRules } from '../src/config/raid-data';
import { getRaidAllyCatalogue } from '../src/config/raid-store-data';
import { DOCK_CLASS_JA, DOCK_EMPTY_JA } from '../src/config/store-dock-config';
import {
  STORE_ACTION_PX, STORE_DESC_PX, STORE_DESC_WRAP, STORE_GRID_COL_W, STORE_LEAD_PX, STORE_LEAD_TABS_Y, STORE_ALLY_LEAD_JA, STORE_MARGIN, STORE_TITLE_X, storeActionRect, storeDockRect, storeGridLeft, storeWalletAnchor, type Rect,
} from '../src/config/store-layout-config';
import {
  STORE_RAID_CHIP_GAP, STORE_RAID_CHIP_H, STORE_RAID_CHIP_PAD_X, STORE_RAID_CHIP_PX, STORE_RAID_CHIP_SUB_PX, STORE_RAID_CHIP_W, STORE_RAID_DOT_STROKE, STORE_RAID_HEADER_DX, STORE_RAID_HEADER_PX, STORE_RAID_HEADER_W, STORE_RAID_HEADER_Y,
  STORE_RAID_LOCKED_JA, STORE_RAID_MAX_JA, STORE_RAID_PIPS, STORE_RAID_PIP_DX, STORE_RAID_PIP_PITCH, STORE_RAID_PIP_SIZE, STORE_RAID_ROW_DELTA_DY, STORE_RAID_ROW_NAME_DY, STORE_RAID_ROW_PAD_X, STORE_RAID_ROW_STATE_PX,
  STORE_RAID_ROW_STATE_W, STORE_RAID_ROW_TEXT_W, STORE_RAID_SPENT_DY, STORE_RAID_SPENT_PX, STORE_RAID_SPENT_RISE, storeRaidAfterJa, storeRaidBottom, storeRaidChipRect, storeRaidChipSubJa, storeRaidDotRect, storeRaidHeaderJa,
  storeRaidPageRect, storeRaidRowRect, storeRaidSpentJa, storeRaidSquadRect, storeTrackGotoJa, storeTrackNeedsJa,
} from '../src/config/store-raid-config';
import { RAID_UPGRADE_LEVELS_MAX, raidTierReached } from '../src/core/raid-allies';
import { raidDocksOfStore } from '../src/core/raid-docks';
import { RAID_TIER_IDS, type RaidTierId } from '../src/core/raid-refit';
import { SeededRng } from '../src/core/rng';
import { emptyStoreState, type StoreState } from '../src/core/store';
import { raidTierDocks, raidTierPathDock, raidUpgradeTracks } from '../src/core/raid-upgrade-tracks';
import { STORE_RAID_EN } from '../src/i18n/en/store-raid';
import { STORE_EN } from '../src/i18n/en/store';
import { setLang } from '../src/i18n/lang';
import {
  storeDockArtTiers, storeDockGhostTier, storeDockSwitchAction, storeDockSwitchFx, storeEntriesOf, storeEntryAction, storeEntryBuyable, storeEntryState, storeRefitAction,
} from '../src/ui/store-entries';
import { storeDockSwitchActionEn, storeEntriesOfEn, storeEntryActionEn, storeEntryStateEn } from '../src/ui/store-entries-en';
import { storeRaidChipSummary } from '../src/ui/store-track-entries';
import { DOCK_EN } from '../src/i18n/en/store';
import { RAID_MENU_EN } from '../src/i18n/en/raid';
import { DOCK_CLASS_FULL_JA, DOCK_NEXT_JA, DOCK_ROLE_JA, DOCK_WHERE_JA, dockFitsWhereJa, dockSwitchSubJa, dockSwitchTitleJa } from '../src/config/store-dock-config';
import { textWidthPx } from './pt-ui-kit';

const src = (f: string): string => readFileSync(join(__dirname, '..', 'src', f), 'utf8');
const ALLIES = getRaidAllyCatalogue(gameData).allies;
const RULES = getRaidRules(gameData);
const WIDTHS: number[] = [];
for (let w = 1280; w <= 1584; w += 8) WIDTHS.push(w);
const overlap = (a: Rect, b: Rect): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const ALLOWED = /^[\x20-\x7e·×—→←−✓°\u00a0\n]*$/;
const digits = (s: string): string[] => s.match(/\d+/g) ?? [];
const MIN_SCALE = Number(/EN_FIT_MIN_SCALE = ([\d.]+);/.exec(src('config/lang-config.ts'))![1]);
const MENU_PAD_X = Number(/MENU_PAD_X = (\d+);/.exec(src('config/menu-config.ts'))![1]);
const MENU_SUB_PX = Number(/MENU_SUB_PX = (\d+);/.exec(src('config/menu-config.ts'))![1]);
const MENU_TWO_LINE_DY = Number(/MENU_TWO_LINE_DY = (\d+);/.exec(src('config/menu-config.ts'))![1]);
/** 英語の縮め（fitTextEn）: 幅 w に入れた時の字の大きさ（入らなければ 0） */
function fitPx(s: string, px: number, w: number): number {
  const tw = textWidthPx(s, px);
  if (tw <= w) return px;
  return w / tw >= MIN_SCALE ? (px * w) / tw : 0;
}
const DD = ['raid_destroyer_1', 'raid_destroyer_2', 'raid_destroyer_3', 'raid_destroyer_4'];
/** 4 つのドックをみな艦級 t にした持ち物（駆逐艦 → 軽巡 → 重巡 → 戦艦か水上機母艦の道） */
function allDocks(t: RaidTierId): string[] {
  const path: Record<RaidTierId, string[]> = { dd: [], cl: ['cl'], ca: ['cl', 'ca'], bb: ['cl', 'ca', 'bb'], av: ['cl', 'ca', 'av'] };
  return [...DD, ...[1, 2, 3, 4].flatMap((d) => path[t].map((x) => `raid_dock_${d}_${x}`))];
}

afterEach(() => setLang('ja'));

describe('置き方（論理幅 1,280〜1,584 の 8 刻み）', () => {
  it('艦級のタブ 5 つは左の列の幅にちょうど・隊の札・タブ・見出し・2 行・ドックが重ならない・頁の枠は見出しと 2 行を囲みタブの下端から・2 行の下端 448・下端 452', () => {
    expect(5 * STORE_RAID_CHIP_W + 4 * STORE_RAID_CHIP_GAP).toBe(STORE_GRID_COL_W);
    expect(RAID_TIER_IDS.length).toBe(5);
    expect(storeRaidRowRect(1, 1280).y + storeRaidRowRect(1, 1280).h).toBe(448);
    expect(storeRaidBottom(4)).toBe(452);
    expect(storeRaidBottom(0)).toBe(448);
    for (const w of WIDTHS) {
      const L = storeGridLeft(w);
      const chips = [0, 1, 2, 3, 4].map((k) => storeRaidChipRect(k, w));
      expect(chips[0]!.x, `${w}`).toBe(L);
      expect(chips[4]!.x + chips[4]!.w, `${w}`).toBe(L + STORE_GRID_COL_W);
      const sq = storeRaidSquadRect(w);
      const rows = [storeRaidRowRect(0, w), storeRaidRowRect(1, w)];
      const header: Rect = { x: L + STORE_RAID_HEADER_DX, y: STORE_RAID_HEADER_Y - STORE_RAID_HEADER_PX * 0.625, w: STORE_RAID_HEADER_W, h: STORE_RAID_HEADER_PX * 1.25 };
      const left = [sq, ...chips, header, ...rows];
      for (let a = 0; a < left.length; a++) {
        for (let b = a + 1; b < left.length; b++) expect(overlap(left[a]!, left[b]!), `${w} ${a} ${b}`).toBe(false);
        for (let d = 0; d < 4; d++) expect(overlap(left[a]!, storeDockRect(d, w)), `${w} ${a} dock ${d}`).toBe(false);
      }
      // IP3-4b: 頁の枠はタブの下端から・見出しと 2 行を囲む・隊の札とドックと画面の縁にかからない・下端はドックの下端（説明の場所は今のまま）
      const page = storeRaidPageRect(w);
      expect(page.y, `${w}`).toBe(chips[0]!.y + STORE_RAID_CHIP_H);
      for (const a of [header, ...rows]) expect(a.x >= page.x && a.x + a.w <= page.x + page.w && a.y >= page.y && a.y + a.h <= page.y + page.h, `${w}`).toBe(true);
      for (const a of [sq, ...chips]) expect(overlap(a, page), `${w}`).toBe(false);
      for (let d = 0; d < 4; d++) expect(overlap(page, storeDockRect(d, w)), `${w} ${d}`).toBe(false);
      expect(page.x, `${w}`).toBeGreaterThanOrEqual(STORE_MARGIN / 2);
      expect(page.y + page.h, `${w}`).toBeLessThanOrEqual(storeRaidBottom(4));
      // 交換できる点: タブの右上の角（タブの内の右端・縁の線を入れて隊の札にかからない・題の字の箱〔Text の高さ＝大きさの 1.2 倍。中心はタブの中心 − 2 行の間〕の上端から 2 px 以上・隣のタブにかからない）。
      // IP3-4c: 前は字の上端を「中心 − 大きさの半分」と見て、幅いっぱいの題（水上機母艦・Destroyer）の字の箱に 2 px かかっていた
      chips.forEach((c, k) => {
        const dot = storeRaidDotRect(k, w);
        const titleTop = c.y + c.h / 2 - MENU_TWO_LINE_DY - (1.2 * STORE_RAID_CHIP_PX) / 2;
        expect(dot.x >= c.x && dot.x + dot.w <= c.x + c.w, `${w} ${k}`).toBe(true);
        expect(dot.y - STORE_RAID_DOT_STROKE / 2, `${w} ${k}`).toBeGreaterThan(sq.y + sq.h);
        expect(dot.y + dot.h + 2, `${w} ${k}`).toBeLessThanOrEqual(titleTop);
        chips.forEach((o, j) => j !== k && expect(overlap(dot, o), `${w} ${k} ${j}`).toBe(false));
      });
      for (let d = 0; d < 4; d++) expect(storeDockRect(d, w).x + storeDockRect(d, w).w, `${w}`).toBeLessThanOrEqual(w - STORE_MARGIN);
    }
  });
  it('行の中: 題と今 → 次は段の印の左・状態は段の印の右・段の印は 5 つまで（段の上限と同じ）・題と 2 行目は行の内', () => {
    expect(STORE_RAID_PIPS).toBe(RAID_UPGRADE_LEVELS_MAX);
    const r = storeRaidRowRect(0, 1280);
    const pipsEnd = STORE_RAID_PIP_DX + (STORE_RAID_PIPS - 1) * STORE_RAID_PIP_PITCH + STORE_RAID_PIP_SIZE;
    expect(STORE_RAID_ROW_PAD_X + STORE_RAID_ROW_TEXT_W).toBeLessThan(STORE_RAID_PIP_DX);
    expect(r.w - STORE_RAID_ROW_PAD_X - STORE_RAID_ROW_STATE_W).toBeGreaterThan(pipsEnd);
    expect(STORE_RAID_PIP_PITCH).toBeGreaterThan(STORE_RAID_PIP_SIZE);
    expect(STORE_RAID_ROW_NAME_DY).toBeGreaterThanOrEqual(4);
    expect(STORE_RAID_ROW_DELTA_DY).toBeLessThanOrEqual(r.h - 4);
    expect(STORE_RAID_ROW_PAD_X).toBe(MENU_PAD_X); // 隊の札（MenuButton）の字と揃う
  });
  it('見出し（IP3-4b: 艦の絵はやめた）は頁の上端と 2 行の間・財布の下の一言（−N 点・→ N 点）は一言の行の右・タブとドックの上・財布の字の下端の近く', () => {
    const page = storeRaidPageRect(1280);
    expect(STORE_RAID_HEADER_Y - STORE_RAID_HEADER_PX * 0.625).toBeGreaterThan(page.y);
    expect(STORE_RAID_HEADER_Y + STORE_RAID_HEADER_PX * 0.625).toBeLessThan(storeRaidRowRect(0, 1280).y);
    for (const w of [1280, 1584]) {
      const wa = storeWalletAnchor(w);
      const y = wa.y + STORE_RAID_SPENT_DY;
      const big = 9_999_999;
      const f = big.toLocaleString('en-US');
      for (const s of [storeRaidSpentJa(f), storeRaidAfterJa(f), STORE_RAID_EN.spent(big, f), STORE_RAID_EN.after(big, f)]) {
        expect(s).toMatch(/9,999,999/);
        expect(wa.x - textWidthPx(s, STORE_RAID_SPENT_PX), `${w} ${s}`).toBeGreaterThan(STORE_TITLE_X + Math.max(textWidthPx(STORE_ALLY_LEAD_JA, STORE_LEAD_PX), textWidthPx(STORE_EN.allyLead, STORE_LEAD_PX)) + 8);
      }
      expect(y + STORE_RAID_SPENT_PX * 0.625, `${w}`).toBeLessThan(storeRaidSquadRect(w).y);
      expect(y - STORE_RAID_SPENT_RISE - STORE_RAID_SPENT_PX * 0.625, `${w}`).toBeGreaterThan(wa.y); // 昇っても財布の字の中心より下
      expect(STORE_LEAD_TABS_Y).toBeLessThan(y + STORE_RAID_SPENT_PX); // 一言の行と同じ高さ＝横で避ける（上の検査）
    }
  });
});

describe('字（日本語は縮めずに・英語は 0.8 倍まで縮めて 16 px 以上・数の並びは同じ）', () => {
  const chipInner = STORE_RAID_CHIP_W - 2 * STORE_RAID_CHIP_PAD_X;
  const dockSets: number[][] = [[], [1], [2, 3], [1, 2, 3, 4]];
  it('艦級のタブの題と 2 行目', () => {
    for (const t of RAID_TIER_IDS) {
      expect(textWidthPx(DOCK_CLASS_JA[t], STORE_RAID_CHIP_PX), t).toBeLessThanOrEqual(chipInner);
      expect(STORE_RAID_EN.cls[t], t).toMatch(ALLOWED);
      expect(fitPx(STORE_RAID_EN.cls[t], STORE_RAID_CHIP_PX, chipInner), t).toBeGreaterThanOrEqual(16);
    }
    for (const s of [DOCK_EMPTY_JA, STORE_RAID_LOCKED_JA]) expect(textWidthPx(s, STORE_RAID_CHIP_SUB_PX), s).toBeLessThanOrEqual(chipInner);
    expect(fitPx(STORE_RAID_EN.locked, STORE_RAID_CHIP_SUB_PX, chipInner)).toBe(STORE_RAID_CHIP_SUB_PX);
    for (let levels = 1; levels <= 2 * RAID_UPGRADE_LEVELS_MAX; levels++) {
      for (let level = 0; level <= levels; level++) {
        const ja = storeRaidChipSubJa(level, levels);
        const en = STORE_RAID_EN.chipSub(level, levels);
        expect(textWidthPx(ja, STORE_RAID_CHIP_SUB_PX), ja).toBeLessThanOrEqual(chipInner);
        expect(fitPx(en, STORE_RAID_CHIP_SUB_PX, chipInner), en).toBeGreaterThanOrEqual(16);
        expect(digits(en)).toEqual(digits(ja));
      }
    }
  });
  it('見出し（届いた・届いていない・ドックの並び）', () => {
    for (const t of RAID_TIER_IDS) {
      for (const open of [true, false]) {
        for (const d of dockSets) {
          const ja = storeRaidHeaderJa(t, open, d);
          const en = STORE_RAID_EN.header(t, open, d);
          expect(textWidthPx(ja, STORE_RAID_HEADER_PX), ja).toBeLessThanOrEqual(STORE_RAID_HEADER_W);
          expect(en, en).toMatch(ALLOWED);
          expect(fitPx(en, STORE_RAID_HEADER_PX, STORE_RAID_HEADER_W), en).toBeGreaterThanOrEqual(16);
          expect(digits(en), `${ja} ⇔ ${en}`).toEqual(digits(ja));
        }
      }
    }
    expect(storeRaidHeaderJa('cl', true, [2, 3])).toBe('クリーブランド級 ・ ドック 2・3');
    expect(storeRaidHeaderJa('bb', false, [])).toBe('ノースカロライナ級 ・ 戦艦へ改装で開く');
    expect(storeRaidHeaderJa('ca', true, [])).toBe('バルチモア級 ・ ドックにいない');
    expect(STORE_RAID_EN.header('cl', true, [2])).toBe('Cleveland class · Dock 2');
  });
  it('説明の 2 行目（効く艦と段の並び）は 1 行（832 px）・主ボタンの 2 行目（まだの艦級）は主ボタンの中', () => {
    for (const t of RAID_TIER_IDS) {
      const owned = allDocks(t);
      const ja = storeEntriesOf(gameData, 'ally', owned).filter((e) => e.track);
      const en = storeEntriesOfEn(gameData, 'ally', owned).filter((e) => e.track);
      for (const [k, e] of ja.entries()) {
        expect(textWidthPx(e.whereJa, STORE_DESC_PX), e.whereJa).toBeLessThanOrEqual(STORE_DESC_WRAP);
        expect(textWidthPx(en[k]!.whereJa, STORE_DESC_PX), en[k]!.whereJa).toBeLessThanOrEqual(STORE_DESC_WRAP);
        if (e.track!.tier === t && t !== 'dd') expect(e.whereJa.startsWith('効く艦: ドック 1・2・3・4 ・ 段: '), e.whereJa).toBe(true);
      }
    }
    const action = 320 - 2 * MENU_PAD_X;
    for (const t of RAID_TIER_IDS) {
      expect(textWidthPx(storeTrackNeedsJa(t), MENU_SUB_PX), t).toBeLessThanOrEqual(action);
      expect(STORE_RAID_EN.needs(t)).toMatch(ALLOWED);
      expect(fitPx(STORE_RAID_EN.needs(t), MENU_SUB_PX, action), t).toBeGreaterThanOrEqual(16);
      expect(digits(STORE_RAID_EN.needs(t))).toEqual(digits(storeTrackNeedsJa(t)));
    }
    expect(storeTrackNeedsJa('dd')).toBe('先に第 1 ドックを配備');
    expect(storeTrackNeedsJa('av')).toBe('先に水上機母艦へ改装');
  });
});

describe('強化の行の札の中身（ui/store-track-entries）', () => {
  const tracksOf = (owned: readonly string[]) => storeEntriesOf(gameData, 'ally', owned).filter((e) => e.track !== null);
  it('何も持たない・駆逐艦だけ・軽巡へ届いた・全部持つ: 段・段の数・届いたか・効く艦のドック', () => {
    const empty = tracksOf([]);
    expect(empty.map((e) => [e.track!.level, e.track!.open, e.track!.docks.length])).toEqual(empty.map(() => [0, false, 0]));
    expect(empty.map((e) => e.track!.levels)).toEqual(raidUpgradeTracks([], ALLIES).map((t) => t.chain.length));
    const dd = tracksOf(['raid_destroyer_1', 'raid_destroyer_2']);
    expect(dd.map((e) => e.track!.open)).toEqual([true, true, false, false, false, false, false, false, false, false]);
    expect(dd[0]!.track!.docks).toEqual([1, 2]);
    const cl = tracksOf(['raid_destroyer_1', 'raid_destroyer_2', 'raid_dock_2_cl', 'raid_cl_repair']);
    expect([cl[2]!.track!.open, cl[3]!.track!.level, cl[3]!.id, cl[2]!.track!.docks, cl[0]!.track!.docks]).toEqual([true, 1, 'raid_cl_repair_2', [2], [1]]);
    const all = tracksOf(ALLIES.map((a) => a.id));
    expect(all.every((e) => e.track!.open && e.track!.level === e.track!.levels)).toBe(true);
    expect(all.map((e) => e.id)).toEqual(raidUpgradeTracks(ALLIES.map((a) => a.id), ALLIES).map((t) => t.chain[t.chain.length - 1]!.id));
  });
  it('乱数の持ち物（500）: 段・届いたか・ドックは規則（raidUpgradeTracks・raidTierReached・raidTierDocks）と同じ・英語の札も同じ並びと値段', () => {
    const r = new SeededRng(41);
    const ids = ALLIES.map((a) => a.id);
    for (let i = 0; i < 500; i++) {
      const owned = ids.filter(() => r.next() < 0.4);
      const ja = tracksOf(owned);
      const en = storeEntriesOfEn(gameData, 'ally', owned).filter((e) => e.track !== null);
      const tr = raidUpgradeTracks(owned, ALLIES);
      const docks = raidDocksOfStore(owned, ALLIES);
      expect(ja.length).toBe(tr.length);
      ja.forEach((e, k) => {
        const t = tr[k]!;
        expect([e.id, e.track!.tier, e.track!.slot, e.track!.level, e.track!.open]).toEqual([(t.next ?? t.chain[t.chain.length - 1]!).id, t.tier, t.slot, t.level, raidTierReached(owned, ALLIES, t.tier)]);
        expect(e.track!.docks).toEqual(raidTierDocks(docks, t.tier));
        expect([en[k]!.id, en[k]!.price, en[k]!.track]).toEqual([e.id, e.price, e.track]);
      });
    }
  });
});

describe('IP3-4b: 交換できる点・色・まだの艦級へ進むドック・最大・次の改装の影', () => {
  const S = (owned: readonly string[], points: number): StoreState => ({ ...emptyStoreState(), owned: [...owned], points });
  it('交換できるか（storeEntryBuyable）は主ボタンの act が buy か・重巡のドックの 2 つ目の改装が buy かと同じ（乱数の持ち物 400 × 点 3 つ）。艇の装備は false', () => {
    const r = new SeededRng(47);
    const ids = ALLIES.map((a) => a.id);
    const P = { done: 0, total: 0 };
    for (let n = 0; n < 400; n++) {
      const owned = ids.filter(() => r.next() < 0.35);
      for (const points of [0, 15_000, 999_999]) {
        const st = S(owned, points);
        for (const e of storeEntriesOf(gameData, 'ally', owned)) {
          const want = storeEntryAction(st, e, P).act === 'buy' || (e.alt !== null && storeRefitAction(st, e.alt).act === 'buy');
          expect(storeEntryBuyable(st, e), `${e.id} ${points}`).toBe(want);
        }
      }
    }
    for (const e of storeEntriesOf(gameData, 'gear')) expect(storeEntryBuyable(S([], 999_999), e)).toBe(false);
  });
  it('足りない値段は poor（赤）・前の品の後とまだの艦級は short（灰）・みな持っている鎖は max（金の「最大」）。英語も同じ色', () => {
    const P = { done: 0, total: 0 };
    const r = new SeededRng(53);
    const ids = ALLIES.map((a) => a.id);
    for (let n = 0; n < 300; n++) {
      const owned = ids.filter(() => r.next() < 0.45);
      const points = Math.floor(r.next() * 60_000);
      const st = S(owned, points);
      const ja = storeEntriesOf(gameData, 'ally', owned);
      const en = storeEntriesOfEn(gameData, 'ally', owned);
      ja.forEach((e, k) => {
        const a = storeEntryState(st, e, P);
        expect(storeEntryStateEn(st, en[k]!, P).tone, e.id).toBe(a.tone);
        if (a.tone === 'poor') expect(points, e.id).toBeLessThan(e.price);
        if (e.track && e.track.level === e.track.levels) expect([a.text, a.tone]).toEqual([STORE_RAID_MAX_JA, 'max']);
        if (e.track && !e.track.open && !owned.includes(e.id)) expect(a.tone, e.id).toBe('short');
        // 主ボタンも言語で同じ act と行き先
        const x = storeEntryAction(st, e, P);
        const y = storeEntryActionEn(st, en[k]!, P);
        expect([y.act, y.enabled, y.dock], e.id).toEqual([x.act, x.enabled, x.dock]);
        if (x.act === 'goto') expect(digits(y.title)).toEqual(digits(x.title));
      });
    }
    // 状態の字の幅（最大・値段）
    for (const s0 of [STORE_RAID_MAX_JA, '99,999 点']) expect(textWidthPx(s0, STORE_RAID_ROW_STATE_PX), s0).toBeLessThanOrEqual(STORE_RAID_ROW_STATE_W);
    expect(fitPx(STORE_RAID_EN.max, STORE_RAID_ROW_STATE_PX, STORE_RAID_ROW_STATE_W)).toBe(STORE_RAID_ROW_STATE_PX);
  });
  it('まだの艦級へ進むドック（raidTierPathDock）: 前の段の一番近い段の艦がいるドック → 配備していない最初のドック → 0。主ボタンは「第 N ドックへ」（押すとそのドックを選ぶ）', () => {
    const d = (...ship: (RaidTierId | null)[]) => ship.map((x, i) => ({ n: i + 1, ship: x }));
    expect(raidTierPathDock(d(null, null, null, null), 'dd')).toBe(1);
    expect(raidTierPathDock(d(null, null, null, null), 'bb')).toBe(1);
    expect(raidTierPathDock(d('dd', 'cl', null, null), 'bb')).toBe(2);
    expect(raidTierPathDock(d('dd', 'cl', 'ca', null), 'av')).toBe(3);
    expect(raidTierPathDock(d('bb', 'dd', 'dd', 'ca'), 'av')).toBe(4);
    expect(raidTierPathDock(d('av', 'av', 'av', 'av'), 'bb')).toBe(0); // 進めない＝主ボタンは押せないまま
    expect(raidTierPathDock(d('dd', 'dd', 'dd', 'dd'), 'cl')).toBe(1);
    // 札: 何も持たない端末の軽巡の行 → 第 1 ドックへ（配備）。駆逐艦 2 隻と軽巡 1 隻の端末の戦艦の行 → 軽巡のドック
    const early = ['raid_destroyer_1', 'raid_destroyer_2', 'raid_dock_2_cl'];
    const bb = storeEntriesOf(gameData, 'ally', early).find((e) => e.track?.tier === 'bb')!;
    expect([bb.track!.open, bb.track!.via]).toEqual([false, 2]);
    expect(storeEntryAction(S(early, 0), bb, { done: 0, total: 0 })).toEqual({ title: storeTrackGotoJa(2), sub: storeTrackNeedsJa('bb'), enabled: true, act: 'goto', dock: 2 });
    expect(storeTrackGotoJa(2)).toBe('第 2 ドックへ');
    expect(STORE_RAID_EN.goto(2)).toBe('Go to Dock 2');
    const inner = storeActionRect(1280).w - 2 * MENU_PAD_X;
    for (let n = 1; n <= 4; n++) {
      expect(textWidthPx(storeTrackGotoJa(n), STORE_ACTION_PX), `${n}`).toBeLessThanOrEqual(inner);
      expect(fitPx(STORE_RAID_EN.goto(n), STORE_ACTION_PX, inner), `${n}`).toBeGreaterThanOrEqual(16);
      expect(STORE_RAID_EN.goto(n)).toMatch(ALLOWED);
    }
    for (const s0 of [STORE_RAID_EN.max, STORE_RAID_EN.spent(1, '1'), STORE_RAID_EN.after(12345, '12,345')]) expect(s0).toMatch(ALLOWED);
  });
  it('次の改装の影の段（storeDockGhostTier）: 未配備は駆逐艦・駆逐艦 → 軽巡・軽巡 → 重巡・重巡 → 戦艦・最終段は無し。開く時に描く段は今の艦と影', () => {
    const owned = ['raid_destroyer_1', 'raid_destroyer_2', 'raid_destroyer_3', 'raid_dock_2_cl', 'raid_dock_3_cl', 'raid_dock_3_ca'];
    const docks = storeEntriesOf(gameData, 'ally', owned).filter((e) => e.dock > 0);
    expect(docks.map((e) => [e.ship, storeDockGhostTier(e)])).toEqual([['dd', 'cl'], ['cl', 'ca'], ['ca', 'bb'], [null, 'dd']]);
    expect(storeDockArtTiers(storeEntriesOf(gameData, 'ally', owned)).sort()).toEqual(['bb', 'ca', 'cl', 'dd']);
    const all = storeEntriesOf(gameData, 'ally', ALLIES.map((a) => a.id)).filter((e) => e.dock > 0);
    expect(all.map((e) => storeDockGhostTier(e))).toEqual([null, null, null, null]);
    expect(storeEntriesOf(gameData, 'ally', owned).filter((e) => e.dock === 0).map((e) => storeDockGhostTier(e)).every((t) => t === null)).toBe(true);
  });
});

describe('配線（ソース）', () => {
  it('左の列は作る時に 1 回だけ（update なし・字は違う時だけ setText・艦級を見せる時に new しない）', () => {
    const panel = src('ui/store-raid-panel.ts');
    const row = src('ui/store-track-row.ts');
    for (const s of [panel, row]) {
      expect(s).not.toMatch(/\n  (?:override )?update\(/);
      expect(s).not.toMatch(/document\.|window\./);
    }
    const show = panel.slice(panel.indexOf('  private show(k: number): void {'), panel.indexOf('\n  }\n', panel.indexOf('  private show(k: number): void {')));
    expect(show.length).toBeGreaterThan(200);
    expect(show).not.toMatch(/\bnew |\.map\(|\.filter\(|\[\]|=> /);
    expect(show).toContain('    if (k === this.shown) return;');
    expect(show).toContain('    if (this.header.text !== h) {\n      this.header.setText(h);');
    // IP3-4b: 財布の下の一言の setText は押した時（preview）と交換の後（celebrate）だけ＝毎フレームではない
    expect(panel.match(/setText\(/g)?.length).toBe(3);
    for (const fn of ['  preview(price: number, k: 0 | 1): void {', '  private celebrate(i: number, width: number): void {']) {
      const at = panel.indexOf(fn);
      expect(at, fn).toBeGreaterThan(0);
      expect(panel.slice(at, panel.indexOf('\n  }\n', at)), fn).toContain('this.note.setText(isEn() ? STORE_RAID_EN.');
    }
    expect(row).toContain('    if (t.text === s) return;\n    t.setText(s);');
    expect(row.match(/setText\(/g)?.length).toBe(1);
    expect(row).toContain('      if (code === this.pipCode[j]) continue;');
    // 日本語の字は isEn() ? 英語 : 日本語 の日本語の側（R2・R11 は tests/i18n-literals）
    expect(panel).toContain('const sub = isEn() ? (open ? STORE_RAID_EN.chipSub(level, levels) : STORE_RAID_EN.locked) : open ? storeRaidChipSubJa(level, levels) : t === \'dd\' ? DOCK_EMPTY_JA : STORE_RAID_LOCKED_JA;');
    expect(panel).toContain('this.headers.push(isEn() ? STORE_RAID_EN.header(t, open, where) : storeRaidHeaderJa(t, open, where));');
    expect(panel).toContain("this.note.setText(isEn() ? STORE_RAID_EN.after(rest, formatPoints(rest)) : storeRaidAfterJa(formatPoints(rest))).setVisible(true);");
    expect(panel).toContain('this.note.setText(isEn() ? STORE_RAID_EN.spent(p, formatPoints(p)) : storeRaidSpentJa(formatPoints(p)))');
    // 交換の後の見せ方は registry の値段を作る時に 1 回だけ読んで消す・tween は押した時と交換の後だけ（show・applyFocus は作らない）
    expect(panel).toContain('    const price: unknown = scene.registry.get(STORE_RAID_FX_KEY);\n    const from = typeof price === \'string\' ? RAID_TIER_IDS.find((t) => t === price) : undefined;\n    if (typeof price === \'number\' || from !== undefined) {\n      scene.registry.remove(STORE_RAID_FX_KEY);'); // IP4-1: 替えた後は前の艦の級の字
    const focus = panel.slice(panel.indexOf('  private applyFocus(): void {'), panel.indexOf('\n  }\n', panel.indexOf('  private applyFocus(): void {')));
    expect(focus).not.toMatch(/\bnew |tweens|setText/);
    expect(show).not.toMatch(/tweens|ensureAllyTierTextures/);
    const dock = src('ui/store-dock.ts');
    expect(dock).toContain('  setFocus(f: number): void {\n    if (f === this.focus) return;');
    expect(dock).toContain('    if (on !== this.ghostOn) {');
    for (const s of [panel, row, dock]) expect(s).not.toMatch(/\n  (?:override )?update\(|document\.|window\./);
  });
  it('ストアの画面: 殴り込みのタブだけ左の列を作り、品の順の選べる物に強化の行とドックの代わりを入れる（select と主ボタンと 2 回押しは今のまま）', () => {
    const s = src('scenes/store-scene.ts');
    expect(s).toContain('    if (ally) this.raid = new StoreRaidPanel(this, data, GAME_WIDTH, this.entries, this.state, this.selected, (i) => this.select(i), (t) => this.armSwitch(t));\n'); // IP4-1: 艦級のタブで替える先
    // IP3-4b: 交換の後の 1 回（味方の品だけ registry に値段）・1 回目の押しと取り消しの preview・まだの艦級の goto・ドックの影の段は開く時に描く
    expect(s).toContain('    const fx = storeRaidFxPrice(r, e, price);'); // IP3-4c: 保存できた交換だけ（振る舞いは tests/store-raid-fx）
    expect(s).toContain('      this.raid?.preview(price, k);\n      return;\n');
    expect(s).toContain('    a.layout(sw === null && e.alt !== null);\n    this.raid?.preview(-1, 0);\n'); // IP4-1: 替える先があれば 1 つ
    expect(s).toContain("    if (v.act === 'goto') return this.select(this.entries.findIndex((x) => x.dock === v.dock));");
    expect(s).toContain('this.dockPanel = addStoreDockPanel(this, data, GAME_WIDTH, nDocks, storeDockArtTiers(this.entries));'); // IP4-1: ui/store-dock-build へ移した
    expect(s).toContain('        this.picks.push(this.raid ? this.raid.dockPick(row, e) : row);\n');
    expect(s).toContain('      if (e.track && this.raid) {\n        this.picks.push(this.raid.trackPick(i, e, st.text, TONE_COLOR[st.tone]));\n        return;\n      }\n');
    expect(s).toContain('      const r = ally ? storeRaidSquadRect(GAME_WIDTH) : storeCardRect(i, n, GAME_WIDTH);\n');
    expect(s).toContain('    const bottom = ally ? storeRaidBottom(nDocks) : storeGridBottom(n);\n');
    expect(s).toContain('      this.raid?.destroy();\n      this.raid = undefined;\n');
    expect(s).toContain('    this.picks.forEach((c, k) => c.setSelected(k === i));\n');
    expect(s).toContain('    const r = e.ally ? purchaseStoreAlly(data, id) : purchaseStoreItem(data, id);\n');
    expect(s).toContain('this.scene.restart({ selected: this.selected, notice, tab: this.tab, back: this.backKey } satisfies StoreInit);'); // 交換の後も同じ行を選ぶ
    expect(s.split('\n').length).toBeLessThanOrEqual(301);
  });
});

describe('ドックの艦を替える（v0.13.1 IP4-1）の札と主ボタン', () => {
  const OWN = ['raid_destroyer_1', 'raid_dock_1_cl', 'raid_dock_1_ca', 'raid_dock_1_bb', 'raid_destroyer_2'];
  const OFF = ['raid_dock_1_ca', 'raid_dock_1_bb']; // 第 1 ドックは戦艦まで持って軽巡で出る
  it('説明の 1 行目と絵は出撃する艦（fit）・状態と主ボタンと次の改装の行は持っている一番上（ship）・替えられる艦が 2 つ以上なら 2 行目はその並び', () => {
    const st: StoreState = { ...emptyStoreState(), owned: OWN, off: OFF, points: 0 };
    const ja = storeEntriesOf(gameData, 'ally', OWN, OFF).filter((e) => e.dock > 0);
    const en = storeEntriesOfEn(gameData, 'ally', OWN, OFF).filter((e) => e.dock > 0);
    const [d1, d2] = [ja[0]!, ja[1]!];
    expect([d1.ship, d1.fit, d1.fits]).toEqual(['bb', 'cl', ['dd', 'cl', 'ca', 'bb']]);
    expect(d1.descJa).toContain(`${DOCK_CLASS_FULL_JA.cl}: 6 インチ砲`);
    expect(d1.descJa).toContain(DOCK_ROLE_JA.cl);
    expect(d1.descJa).toContain(DOCK_NEXT_JA.bb); // 最終段（これ以上の改装は無い）
    expect(d1.whereJa).toBe(dockFitsWhereJa(['駆逐艦', '軽巡', '重巡', '戦艦']));
    expect(d1.whereJa).toBe('左の艦級のタブで替える（無料）: 駆逐艦 ・ 軽巡 ・ 重巡 ・ 戦艦');
    expect(en[0]!.whereJa).toBe('Swap via class tabs (free): DD · CL · CA · BB'); // 編成の画面と同じ艦級の字
    expect(en[0]!.descJa).toContain(`${DOCK_EN.clsFull.cl}: 6-inch guns`);
    expect([d2.fits, d2.whereJa, en[1]!.whereJa]).toEqual([['dd'], DOCK_WHERE_JA, DOCK_EN.where]); // 駆逐艦だけ＝今までの行
    expect(storeEntryState(st, d1, { done: 0, total: 0 }).text).toBe('改装済み');
    expect(storeEntryAction(st, d1, { done: 0, total: 0 }).act).toBe('none');
    expect(storeDockArtTiers(storeEntriesOf(gameData, 'ally', OWN, OFF)).sort()).toEqual(['bb', 'ca', 'cl', 'dd']);
    // off を渡さなければ前の版と同じ（fit＝ship）
    expect(storeEntriesOf(gameData, 'ally', OWN).filter((e) => e.dock > 0).map((e) => [e.ship, e.fit])).toEqual([['bb', 'bb'], ['dd', 'dd'], [null, null], [null, null]]);
  });
  it('替える主ボタン: 「駆逐艦にする」・「第 1 ドック ・ 無料」・押せる・act switch（英語も同じ act と dock・tier）。見せ方は保存できた時だけ前の艦の級', () => {
    const d1 = storeEntriesOf(gameData, 'ally', OWN, OFF).find((e) => e.dock === 1)!;
    const d1en = storeEntriesOfEn(gameData, 'ally', OWN, OFF).find((e) => e.dock === 1)!;
    for (const t of d1.fits) {
      const a = storeDockSwitchAction(d1, t);
      const b = storeDockSwitchActionEn(d1en, t);
      expect(a).toEqual({ title: dockSwitchTitleJa(DOCK_CLASS_JA[t]), sub: dockSwitchSubJa(1), enabled: true, act: 'switch', dock: 1, tier: t });
      expect([b.act, b.dock, b.tier, b.enabled]).toEqual(['switch', 1, t, true]);
      expect(b.title).toBe(`Use ${STORE_RAID_EN.cls[t]}`);
    }
    expect(storeDockSwitchAction(d1, 'dd').title).toBe('駆逐艦にする');
    expect(storeDockSwitchAction(d1, 'dd').sub).toBe('第 1 ドック ・ 無料');
    expect(storeDockSwitchActionEn(d1en, 'dd').sub).toBe('Dock 1 · free');
    expect(storeDockSwitchFx({ ok: true, saved: true }, 'ca')).toBe('ca');
    expect(storeDockSwitchFx({ ok: true, saved: false }, 'ca')).toBeNull();
    expect(storeDockSwitchFx({ ok: false }, 'ca')).toBeNull();
  });
  it('艦級のタブの数（storeRaidChipSummary）は強化の行の和と同じ・効く艦のドックは出撃する艦（乱数の持ち物 200）', () => {
    const r = new SeededRng(83);
    const ids = ALLIES.map((a) => a.id);
    for (let n = 0; n < 200; n++) {
      const owned = ids.filter(() => r.next() < 0.5);
      const off = owned.filter((x) => x.startsWith('raid_dock_') && r.next() < 0.5);
      const st: StoreState = { ...emptyStoreState(), owned, off, points: Math.floor(r.next() * 60_000) };
      const es = storeEntriesOf(gameData, 'ally', owned, off);
      const sums = storeRaidChipSummary(es, (e) => storeEntryBuyable(st, e));
      const docks = raidDocksOfStore(owned, ALLIES, off);
      RAID_TIER_IDS.forEach((t, k) => {
        const rows = es.filter((e) => e.track?.tier === t);
        expect(sums[k]!.level).toBe(rows.reduce((a, e) => a + e.track!.level, 0));
        expect(sums[k]!.levels).toBe(rows.reduce((a, e) => a + e.track!.levels, 0));
        expect(sums[k]!.open).toBe(raidTierReached(owned, ALLIES, t));
        expect(sums[k]!.buy).toBe(rows.some((e) => storeEntryBuyable(st, e)));
        expect(sums[k]!.where).toEqual(raidTierDocks(docks, t));
        expect(sums[k]!.where).toEqual(docks.filter((d) => d.fit === t).map((d) => d.n));
      });
    }
  });
  it('字の幅: 主ボタン（日本語は縮めず・英語は 16 px 以上）と替えられる艦の行（説明の幅の内）', () => {
    const inner = storeActionRect(1280).w - 2 * MENU_PAD_X;
    for (const t of RAID_TIER_IDS) {
      expect(textWidthPx(dockSwitchTitleJa(DOCK_CLASS_JA[t]), STORE_ACTION_PX), t).toBeLessThanOrEqual(inner);
      expect(fitPx(`Use ${STORE_RAID_EN.cls[t]}`, STORE_ACTION_PX, inner), t).toBeGreaterThanOrEqual(16);
    }
    for (let n = 1; n <= 4; n++) {
      expect(textWidthPx(dockSwitchSubJa(n), MENU_SUB_PX)).toBeLessThanOrEqual(inner);
      expect(textWidthPx(DOCK_EN.switchSub(n), MENU_SUB_PX)).toBeLessThanOrEqual(inner);
      expect(DOCK_EN.switchSub(n)).toMatch(ALLOWED);
    }
    for (const fin of ['bb', 'av'] as const) {
      const fits: RaidTierId[] = ['dd', 'cl', 'ca', fin];
      expect(textWidthPx(dockFitsWhereJa(fits.map((t) => DOCK_CLASS_JA[t])), STORE_DESC_PX), fin).toBeLessThanOrEqual(STORE_DESC_WRAP);
      const e = DOCK_EN.fitsWhere(fits.map((t) => RAID_MENU_EN.dockClass[t]));
      expect(textWidthPx(e, STORE_DESC_PX), e).toBeLessThanOrEqual(STORE_DESC_WRAP);
      expect(e).toMatch(ALLOWED);
    }
  });
  it('配線（ソース）: 艦級のタブで替える先・主ボタンの switch は 1 回押しで保存して作り直す・ドックは ui/store-dock-build', () => {
    const p = src('ui/store-raid-panel.ts');
    expect(p).toContain('    if (e?.fits.includes(t)) {\n      this.swap = t === e.fit ? null : t;');
    expect(p).toContain('dock?.setGhost(this.swap === null && !(on && k === 1), on);');
    expect(p).toContain('if (e.dock > 0) this.dockShip[e.dock - 1] = e.fit;');
    const s = src('scenes/store-scene.ts');
    expect(s).toContain("    if (v.act === 'switch') {\n      const r = switchStoreDock(data, e.dock, v.tier!);");
    expect(s).toContain('    this.selected = i;\n    this.swapTier = null;\n');
    expect(src('ui/store-dock-build.ts')).toContain('  const ship = e.fit;\n');
    for (const f of ['scenes/store-scene.ts', 'ui/store-raid-panel.ts', 'scenes/raid-menu-scene.ts']) expect(src(f).split('\n').length - 1, f).toBeLessThanOrEqual(300);
  });
});
