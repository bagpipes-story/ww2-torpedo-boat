// ストアの殴り込みのタブの左の列（v0.13.1 IP3-4。ユーザーの決め U-A22・U-A23・ストアの UI の改修）: 置き方（config/store-raid-config）・字の幅（日本語は縮めず・英語は 0.8 倍まで縮めて 16 px 以上）・
// 日本語と英語の数の並び・強化の行の札の中身（ui/store-track-entries＝段・届いたか・効く艦のドック）・配線（ui/store-raid-panel・store-track-row・scenes/store-scene）。
// Phaser を読む module は import しない（ソースを読んで結ぶ）。幅は Menlo の 0.602 em の見積もり（tests/pt-ui-kit の textWidthPx）。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import { raidTierRecordId } from '../src/config/raid-class-upgrades';
import { getRaidRules } from '../src/config/raid-data';
import { getRaidAllyCatalogue } from '../src/config/raid-store-data';
import { DOCK_CLASS_JA, DOCK_EMPTY_JA, DOCK_TEXT_PAD_R } from '../src/config/store-dock-config';
import { STORE_DESC_PX, STORE_DESC_WRAP, STORE_GRID_COL_W, STORE_MARGIN, storeDockRect, storeGridLeft, type Rect } from '../src/config/store-layout-config';
import {
  STORE_RAID_CHIP_GAP, STORE_RAID_CHIP_H, STORE_RAID_CHIP_PAD_X, STORE_RAID_CHIP_PX, STORE_RAID_CHIP_SUB_PX, STORE_RAID_CHIP_W, STORE_RAID_HEADER_DX, STORE_RAID_HEADER_PX, STORE_RAID_HEADER_W, STORE_RAID_HEADER_Y,
  STORE_RAID_LINE_H, STORE_RAID_LINE_Y, STORE_RAID_LOCKED_JA, STORE_RAID_MARK_DX, STORE_RAID_MARK_DY, STORE_RAID_MARK_W, STORE_RAID_PIPS, STORE_RAID_PIP_DX, STORE_RAID_PIP_PITCH, STORE_RAID_PIP_SIZE,
  STORE_RAID_ROW_DELTA_DY, STORE_RAID_ROW_NAME_DY, STORE_RAID_ROW_PAD_X, STORE_RAID_ROW_STATE_W, STORE_RAID_ROW_TEXT_W, STORE_RAID_SIL_DX, STORE_RAID_SIL_PX_PER_M, storeRaidBottom, storeRaidChipRect, storeRaidChipSubJa,
  storeRaidHeaderJa, storeRaidRowRect, storeRaidSquadRect, storeTrackNeedsJa,
} from '../src/config/store-raid-config';
import { RAID_UPGRADE_LEVELS_MAX, raidTierReached } from '../src/core/raid-allies';
import { raidDocksOfStore } from '../src/core/raid-docks';
import { RAID_TIER_IDS, type RaidTierId } from '../src/core/raid-refit';
import { SeededRng } from '../src/core/rng';
import { raidTierDocks, raidUpgradeTracks } from '../src/core/raid-upgrade-tracks';
import { STORE_RAID_EN } from '../src/i18n/en/store-raid';
import { setLang } from '../src/i18n/lang';
import { storeEntriesOf } from '../src/ui/store-entries';
import { storeEntriesOfEn } from '../src/ui/store-entries-en';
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
  it('艦級のタブ 5 つは左の列の幅にちょうど・隊の札・タブ・線・見出し・2 行・ドックが重ならない・2 行の下端 448・下端 452', () => {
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
      const line: Rect = { x: L, y: STORE_RAID_LINE_Y, w: STORE_RAID_CHIP_W, h: STORE_RAID_LINE_H };
      const header: Rect = { x: L, y: STORE_RAID_HEADER_Y - STORE_RAID_HEADER_PX * 0.625, w: STORE_GRID_COL_W, h: STORE_RAID_HEADER_PX * 1.25 };
      const left = [sq, ...chips, line, header, ...rows];
      for (let a = 0; a < left.length; a++) {
        for (let b = a + 1; b < left.length; b++) expect(overlap(left[a]!, left[b]!), `${w} ${a} ${b}`).toBe(false);
        for (let d = 0; d < 4; d++) expect(overlap(left[a]!, storeDockRect(d, w)), `${w} ${a} dock ${d}`).toBe(false);
      }
      expect(chips[0]!.y + STORE_RAID_CHIP_H, `${w}`).toBeLessThanOrEqual(STORE_RAID_LINE_Y);
      // ドックの印: ドックの四角の内・岸壁の字の右端（右の余白 DOCK_TEXT_PAD_R）より右
      for (let d = 0; d < 4; d++) {
        const r = storeDockRect(d, w);
        const m: Rect = { x: r.x + STORE_RAID_MARK_DX, y: r.y + STORE_RAID_MARK_DY, w: STORE_RAID_MARK_W, h: r.h - 2 * STORE_RAID_MARK_DY };
        expect(m.x, `${w} ${d}`).toBeGreaterThan(r.x + r.w - DOCK_TEXT_PAD_R);
        expect(m.x + m.w, `${w} ${d}`).toBeLessThanOrEqual(r.x + r.w);
        expect(m.y >= r.y && m.y + m.h <= r.y + r.h, `${w} ${d}`).toBe(true);
        expect(r.x + r.w, `${w}`).toBeLessThanOrEqual(w - STORE_MARGIN);
      }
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
  it('見出しの艦の絵（0.5 px/m・艦首を左）: どの艦級も左の列の内で見出しの字の左・タブの下の線と 2 行の間', () => {
    for (const t of RAID_TIER_IDS) {
      const rec = (gameData.enemies.enemies as readonly Record<string, unknown>[]).find((e) => e['id'] === raidTierRecordId(RULES, t))!;
      const len = (rec['length_m'] as number) * STORE_RAID_SIL_PX_PER_M;
      const beam = (rec['beam_m'] as number) * STORE_RAID_SIL_PX_PER_M;
      expect(STORE_RAID_SIL_DX - len / 2, t).toBeGreaterThanOrEqual(0);
      expect(STORE_RAID_SIL_DX + len / 2, t).toBeLessThanOrEqual(STORE_RAID_HEADER_DX - 8);
      expect(STORE_RAID_HEADER_Y - beam / 2, t).toBeGreaterThan(STORE_RAID_LINE_Y + STORE_RAID_LINE_H);
      expect(STORE_RAID_HEADER_Y + beam / 2, t).toBeLessThan(storeRaidRowRect(0, 1280).y);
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
    expect(panel.match(/setText\(/g)?.length).toBe(1);
    expect(row).toContain('    if (t.text === s) return;\n    t.setText(s);');
    expect(row.match(/setText\(/g)?.length).toBe(1);
    expect(row).toContain('      if (code === this.pipCode[j]) continue;');
    // 日本語の字は isEn() ? 英語 : 日本語 の日本語の側（R2・R11 は tests/i18n-literals）
    expect(panel).toContain('const sub = isEn() ? (open ? STORE_RAID_EN.chipSub(level, levels) : STORE_RAID_EN.locked) : open ? storeRaidChipSubJa(level, levels) : t === \'dd\' ? DOCK_EMPTY_JA : STORE_RAID_LOCKED_JA;');
    expect(panel).toContain('this.headers.push(isEn() ? STORE_RAID_EN.header(t, open, where) : storeRaidHeaderJa(t, open, where));');
  });
  it('ストアの画面: 殴り込みのタブだけ左の列を作り、品の順の選べる物に強化の行とドックの代わりを入れる（select と主ボタンと 2 回押しは今のまま）', () => {
    const s = src('scenes/store-scene.ts');
    expect(s).toContain('    if (ally) this.raid = new StoreRaidPanel(this, data, GAME_WIDTH, this.entries, (i) => this.select(i));\n');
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
