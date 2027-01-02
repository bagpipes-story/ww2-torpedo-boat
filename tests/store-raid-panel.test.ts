// ストアの殴り込みのタブの強化と艦級（v0.13.1 IP3-4。ユーザーの決め U-A22・U-A23。v0.13.8 で母港の画面に）の札の中身と字: 日本語と英語の数の並び・字が母港の置き方（config/store-port-config）に収まる
// （日本語は縮めず・英語は 16 px 以上）・強化の札の中身（ui/store-track-entries＝段・届いたか・効く艦のドック）・交換できるか・まだの艦級へ進むドック・替える主ボタン。押した時の動きは tests/store-raid-view、
// 交換の瞬間は tests/store-raid-fx、画面全体の字の重なりは tests/store-stage。
// Phaser を読む module は import しない。幅は Menlo の 0.602 em の見積もり（tests/pt-ui-kit の textWidthPx）。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import { getRaidAllyCatalogue } from '../src/config/raid-store-data';
import { DOCK_CLASS_JA, DOCK_EMPTY_JA, dockSwitchSubJa, dockSwitchTitleJa } from '../src/config/store-dock-config';
import { PORT_BAR, PORT_BARS, PORT_PATH, portBarRect, portGeo, portPathRect, portWide } from '../src/config/store-port-config';
import { STORE_RAID_LOCKED_JA, STORE_RAID_MAX_JA, STORE_RAID_PIPS, STORE_TRACK_JA, STORE_TRACK_WORDS_JA, storeRaidAfterJa, storeRaidChipSubJa, storeRaidHeaderJa, storeRaidSpentJa, storeTrackGotoJa, storeTrackLines, storeTrackNeedsJa } from '../src/config/store-raid-config';
import { STAGE_ACTION, STAGE_INFO, STAGE_WALLET, stageActionRect, stageWalletRect } from '../src/config/store-stage-config';
import { RAID_ALLY_EFFECT_KINDS, RAID_TIER_UPGRADE_KINDS, RAID_UPGRADE_LEVELS_MAX, raidTierReached, type RaidAllyEffectKind } from '../src/core/raid-allies';
import { raidDocksOfStore } from '../src/core/raid-docks';
import { RAID_TIER_IDS, type RaidTierId } from '../src/core/raid-refit';
import { raidTierDocks, raidTierPathDock, raidUpgradeTracks } from '../src/core/raid-upgrade-tracks';
import { SeededRng } from '../src/core/rng';
import { emptyStoreState, type StoreState } from '../src/core/store';
import { DOCK_EN } from '../src/i18n/en/store';
import { STORE_RAID_EN } from '../src/i18n/en/store-raid';
import { setLang } from '../src/i18n/lang';
import {
  storeDockSwitchAction, storeDockSwitchFx, storeEntriesOf, storeEntryAction, storeEntryBuyable, storeEntryState, storeRefitAction,
} from '../src/ui/store-entries';
import { storeDockSwitchActionEn, storeEntriesOfEn, storeEntryActionEn, storeEntryStateEn } from '../src/ui/store-entries-en';
import { storePathTitle, storeTrackLine, storeTrackViewOf, trackLinePx } from '../src/ui/store-raid-parts';
import { storeRaidChipSummary } from '../src/ui/store-track-entries';
import { textWidthPx } from './pt-ui-kit';

const src = (f: string): string => readFileSync(join(__dirname, '..', 'src', f), 'utf8');
const ALLIES = getRaidAllyCatalogue(gameData).allies;
const ALLOWED = /^[\x20-\x7e·×—→←−✓°\u00a0\n]*$/;
const digits = (s: string): string[] => s.match(/\d+/g) ?? [];
/** 幅 w に入れた時の字の大きさ */
const fitPx = (s: string, px: number, w: number): number => Math.min(px, (px * w) / textWidthPx(s, px));
/** 狭い画面と、大きい字に替わる幅と、広い画面 */
const WIDTHS = [1280, 1400, 1472, 1480, 1560, 1584];
/** 主ボタンの中の幅（見た目ごとの字の大きさは STAGE_ACTION） */
const ACTION_W = stageActionRect(1280).w - 20;
afterEach(() => setLang('ja'));

describe('字（日本語は縮めずに・英語は 16 px 以上・数の並びは同じ）', () => {
  const dockSets: number[][] = [[], [1], [2, 3], [1, 2, 3, 4]];
  it('改装の道の札: 艦級の名と強化の段（点を足しても）が 1 行に収まる・数は同じ', () => {
    for (const W of WIDTHS) {
      const room = portPathRect(0, W).w - 24;
      for (const t of RAID_TIER_IDS) {
        const n = raidUpgradeTracks([], ALLIES, 0).filter((x) => x.cls === t).reduce((a, x) => a + x.chain.length, 0); // 艦級の段の合計（v0.13.9: 15〜19）
        // 点（交換できる強化）が付くのは、まだ最大でない艦級だけ
        for (const [sub, dot] of [[storeRaidChipSubJa(n, n), 4], [storeRaidChipSubJa(n - 1, n), 20], [STORE_RAID_LOCKED_JA, 4], [DOCK_EMPTY_JA, 4]] as const) expect(fitPx(DOCK_CLASS_JA[t], PORT_PATH.namePx, room - dot - textWidthPx(sub, PORT_PATH.levelPx)), `${W} ${t} ${sub}`).toBeGreaterThanOrEqual(W >= 1400 ? PORT_PATH.namePx : 18); // 一番狭い画面の「水上機母艦 強化 18/19」だけ 18.7 px に縮む
        setLang('en');
        for (const [sub, dot] of [[STORE_RAID_EN.chipSub(n, n), 4], [STORE_RAID_EN.chipSub(n - 1, n), 20], [STORE_RAID_EN.locked, 4], [DOCK_EN.empty, 4]] as const) {
          const name = storePathTitle(t, W, room + 24, sub, dot > 4);
          expect([DOCK_EN.cls[t], STORE_RAID_EN.cls[t]]).toContain(name);
          if (W >= 1560) expect(name, sub).toBe(DOCK_EN.cls[t]); // 広い画面は長い名
          expect(name).toMatch(ALLOWED);
          expect(fitPx(name, PORT_PATH.namePx, room - dot - textWidthPx(sub, PORT_PATH.levelPx)), `${W} ${name} ${sub}`).toBeGreaterThanOrEqual(16);
        }
        setLang('ja');
      }
    }
    for (let levels = 1; levels <= PORT_BARS * RAID_UPGRADE_LEVELS_MAX; levels++) for (let level = 0; level <= levels; level++) expect(digits(STORE_RAID_EN.chipSub(level, levels))).toEqual(digits(storeRaidChipSubJa(level, levels)));
  });
  it('見出し（説明の列の 1 行目。届いた・届いていない・ドックの並び）', () => {
    const w = portGeo(1280).colW;
    for (const t of RAID_TIER_IDS) {
      for (const open of [true, false]) {
        for (const d of dockSets) {
          const ja = storeRaidHeaderJa(t, open, d);
          const en = STORE_RAID_EN.header(t, open, d);
          expect(textWidthPx(ja, STAGE_INFO.metaPx), ja).toBeLessThanOrEqual(w);
          expect(en, en).toMatch(ALLOWED);
          expect(fitPx(en, STAGE_INFO.metaPx, w), en).toBeGreaterThanOrEqual(16);
          expect(digits(en), `${ja} ⇔ ${en}`).toEqual(digits(ja));
        }
      }
    }
    expect(storeRaidHeaderJa('cl', true, [2, 3])).toBe('クリーブランド級 ・ ドック 2・3');
    expect(storeRaidHeaderJa('bb', false, [])).toBe('ノースカロライナ級 ・ 戦艦へ改装で開く');
    expect(storeRaidHeaderJa('ca', true, [])).toBe('バルチモア級 ・ ドックにいない');
    expect(STORE_RAID_EN.header('cl', true, [2])).toBe('Cleveland class · Dock 2');
  });
  it('強化の札: 名（点があっても）と値の行と値段の帯が札に収まる（どの段でも・日本語と英語。日本語の名は縮めず、値の行は入る形がいつもある）', () => {
    expect(STORE_RAID_PIPS).toBe(RAID_UPGRADE_LEVELS_MAX);
    expect(PORT_BARS).toBe(5);
    const owned = ALLIES.map((a) => a.id);
    const steps = [0, 0.3, 0.6, 1].map((u) => owned.filter((_, i) => i < u * owned.length));
    // 鎖の段ごと（段が上がると数の桁が替わる）
    for (let k = 1; k <= 5; k++) steps.push(owned.filter((id) => !/_(\d)$/.test(id) || Number(id.slice(-1)) <= k));
    for (const W of WIDTHS) {
      const w01 = portWide(W) ? 1 : 0;
      const w = portBarRect(0, W).w;
      for (const lang of ['ja', 'en'] as const) {
        setLang(lang);
        for (const own of steps) {
          const st: StoreState = { ...emptyStoreState(), owned: own, points: 999_999 };
          for (const e of (lang === 'ja' ? storeEntriesOf : storeEntriesOfEn)(gameData, 'ally', own).filter((x) => x.track)) {
            const v = storeTrackViewOf(st, e);
            const why = `${W} ${v.name} ${v.lines[0]}`;
            if (lang === 'en') for (const s of [v.name, ...v.lines, v.price]) expect(s, why).toMatch(ALLOWED);
            const px = fitPx(v.name, PORT_BAR.namePx[w01], w - PORT_BAR.namePad - PORT_BAR.dotRoom);
            expect(px, why).toBeGreaterThanOrEqual(lang === 'ja' ? PORT_BAR.namePx[w01] : 16);
            const room = w - PORT_BAR.valuePad;
            const line = storeTrackLine(v.lines, PORT_BAR.valuePx[w01], room);
            expect(trackLinePx(line, PORT_BAR.valuePx[w01]), why).toBeLessThanOrEqual(room);
            if (W >= 1560) expect(line, why).toBe(v.lines[0]); // 広い画面は名も単位も出る
            expect(textWidthPx(v.price, PORT_BAR.strongPx), why).toBeLessThanOrEqual(w - 36);
          }
        }
      }
    }
  });
  it('値の行の候補: （広い札の長い名 今→次 単位 ／）名 今→次 単位 ／ 名 今→次 ／ 今→次 単位 ／ 今→次。みな持っていれば今の値・買うまで無い働きは次の値だけ・日本語と英語で数の並びが同じ', () => {
    expect(storeTrackLines(['散布 ', ' m'], '160', '136')).toEqual(['散布 160→136 m', '散布 160→136', '160→136 m', '160→136']);
    expect(storeTrackLines(['散布 ', ' %', '友軍の散布 '], '100', '90')).toEqual(['友軍の散布 100→90 %', '散布 100→90 %', '散布 100→90', '100→90 %', '100→90']);
    expect(storeTrackLines(['散布 ', ' m'], '96', null)[0]).toBe('散布 96 m');
    expect(storeTrackLines(['探知 ', ' m'], null, '800')[0]).toBe('探知 800 m');
    for (const k of RAID_ALLY_EFFECT_KINDS) {
      const ja = storeTrackLines(STORE_TRACK_WORDS_JA[k].card, '12', '34');
      const en = storeTrackLines(STORE_RAID_EN.words[k].card, '12', '34');
      expect(en.slice(-4).map(digits), k).toEqual(ja.slice(-4).map(digits));
      for (const x of [ja, en]) expect(digits(x[0]!), k).toEqual(digits(x[x.length - 4]!)); // 広い札の長い名（片方の言語だけでもよい）も同じ数
      for (const s of [...en, ...STORE_RAID_EN.words[k].stat, STORE_RAID_EN.card[k], STORE_RAID_EN.track[k]]) expect(s, k).toMatch(ALLOWED);
      expect(STORE_TRACK_JA[k].length).toBeGreaterThan(0);
      expect([STORE_RAID_EN.words[k].stat[1] === '', STORE_RAID_EN.card[k].length <= 14], k).toEqual([expect.any(Boolean), true]);
    }
    // 名はどれも違う（同じ艦級に同じ名の札が並ばない）
    for (const t of RAID_TIER_IDS) for (const name of [(k: RaidAllyEffectKind) => STORE_TRACK_JA[k], (k: RaidAllyEffectKind) => STORE_RAID_EN.card[k], (k: RaidAllyEffectKind) => STORE_RAID_EN.track[k]]) expect(new Set(RAID_TIER_UPGRADE_KINDS[t].map(name)).size, t).toBe(5);
  });
  it('まだの艦級の主ボタン（「第 N ドックへ」と 2 行目）・財布の「−N 点」「→ N 点」', () => {
    for (const t of RAID_TIER_IDS) {
      expect(textWidthPx(storeTrackNeedsJa(t), STAGE_ACTION.glassSubPx), t).toBeLessThanOrEqual(ACTION_W);
      expect(STORE_RAID_EN.needs(t)).toMatch(ALLOWED);
      expect(fitPx(STORE_RAID_EN.needs(t), STAGE_ACTION.glassSubPx, ACTION_W), t).toBeGreaterThanOrEqual(16);
      expect(digits(STORE_RAID_EN.needs(t))).toEqual(digits(storeTrackNeedsJa(t)));
    }
    expect(storeTrackNeedsJa('dd')).toBe('先に第 1 ドックを配備');
    expect(storeTrackNeedsJa('av')).toBe('先に水上機母艦へ改装');
    const f = (9_999_999).toLocaleString('en-US');
    for (const x of [storeRaidSpentJa(f), storeRaidAfterJa(f), STORE_RAID_EN.spent(9_999_999, f), STORE_RAID_EN.after(9_999_999, f)]) expect(textWidthPx(x, STAGE_WALLET.afterPx), x).toBeLessThanOrEqual(stageWalletRect(1280).w - 2 * STAGE_WALLET.padR);
    for (const x of [STORE_RAID_EN.max, STORE_RAID_EN.spent(1, '1'), STORE_RAID_EN.after(12345, '12,345')]) expect(x).toMatch(ALLOWED);
  });
});

describe('強化の行の札の中身（ui/store-track-entries）', () => {
  const tracksOf = (owned: readonly string[]) => storeEntriesOf(gameData, 'ally', owned).filter((e) => e.track !== null);
  it('何も持たない・駆逐艦だけ・軽巡へ届いた・全部持つ: 段・段の数・届いたか・効く艦のドック', () => {
    const empty = tracksOf([]);
    expect(empty.map((e) => [e.track!.level, e.track!.open, e.track!.docks.length])).toEqual(empty.map((_, i) => [0, i >= 25, 0])); // 後ろの 5 枚は魚雷艇（v0.14.0。tests/store-raid-pt-view）
    expect(empty.map((e) => e.track!.levels)).toEqual(raidUpgradeTracks([], ALLIES, 0).map((t) => t.chain.length));
    const dd = tracksOf(['raid_destroyer_1', 'raid_destroyer_2']);
    expect(dd.map((e) => e.track!.open)).toEqual(Array.from({ length: 30 }, (_, i) => i < 5 || i >= 25));
    expect(dd[0]!.track!.docks).toEqual([1, 2]);
    const cl = tracksOf(['raid_destroyer_1', 'raid_destroyer_2', 'raid_dock_2_cl', 'raid_cl_repair']);
    expect([cl[5]!.track!.open, cl[6]!.track!.level, cl[6]!.id, cl[5]!.track!.docks, cl[0]!.track!.docks]).toEqual([true, 1, 'raid_cl_repair_2', [2], [1]]);
    // 今の値と次の段の値の字（買うまで無い働きは null・みな持っていれば次が null）
    expect([dd[2]!.id, dd[2]!.track!.now, dd[2]!.track!.next]).toEqual(['raid_dd_sonar', null, '800']);
    expect([dd[4]!.id, dd[4]!.track!.now, dd[4]!.track!.next]).toEqual(['raid_dd_warhead', '1', '1.5']);
    const all = tracksOf(ALLIES.map((a) => a.id));
    expect(all.every((e) => e.track!.open && e.track!.level === e.track!.levels && e.track!.next === null && e.track!.now !== null)).toBe(true);
    expect(all.map((e) => e.id)).toEqual(raidUpgradeTracks(ALLIES.map((a) => a.id), ALLIES, 0).map((t) => t.chain[t.chain.length - 1]!.id));
  });
  it('乱数の持ち物（500）: 段・届いたか・ドックは規則（raidUpgradeTracks・raidTierReached・raidTierDocks）と同じ・英語の札も同じ並びと値段', () => {
    const r = new SeededRng(41);
    const ids = ALLIES.map((a) => a.id);
    for (let i = 0; i < 500; i++) {
      const owned = ids.filter(() => r.next() < 0.4);
      const ja = tracksOf(owned);
      const en = storeEntriesOfEn(gameData, 'ally', owned).filter((e) => e.track !== null);
      const tr = raidUpgradeTracks(owned, ALLIES, 0);
      const docks = raidDocksOfStore(owned, ALLIES);
      expect(ja.length).toBe(tr.length);
      ja.forEach((e, k) => {
        const t = tr[k]!;
        expect([e.id, e.track!.cls, e.track!.slot, e.track!.level, e.track!.open]).toEqual([(t.next ?? t.chain[t.chain.length - 1]!).id, t.cls, t.slot, t.level, t.cls === 'pt' || raidTierReached(owned, ALLIES, t.cls)]);
        expect(e.track!.docks).toEqual(t.cls === 'pt' ? [] : raidTierDocks(docks, t.cls));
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
  it('足りない値段は poor・前の品の後とまだの艦級は short（灰）・みな持っている鎖は max（金の「最大」）。英語も同じ色', () => {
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
    const bb = storeEntriesOf(gameData, 'ally', early).find((e) => e.track?.cls === 'bb')!;
    expect([bb.track!.open, bb.track!.via]).toEqual([false, 2]);
    expect(storeEntryAction(S(early, 0), bb, { done: 0, total: 0 })).toEqual({ title: storeTrackGotoJa(2), sub: storeTrackNeedsJa('bb'), enabled: true, act: 'goto', dock: 2 });
    expect(storeTrackGotoJa(2)).toBe('第 2 ドックへ');
    expect(STORE_RAID_EN.goto(2)).toBe('Go to Dock 2');
    for (let n = 1; n <= 4; n++) {
      expect(textWidthPx(storeTrackGotoJa(n), STAGE_ACTION.glassPx), `${n}`).toBeLessThanOrEqual(ACTION_W);
      expect(textWidthPx(STORE_RAID_EN.goto(n), STAGE_ACTION.glassPx), `${n}`).toBeLessThanOrEqual(ACTION_W);
      expect(STORE_RAID_EN.goto(n)).toMatch(ALLOWED);
    }
  });
});

describe('配線（ソース。振る舞いは tests/store-raid-view・store-raid-fx）', () => {
  const FILES = ['store-raid-view', 'store-raid-panel', 'store-raid-parts', 'store-basin', 'store-dock', 'store-path', 'store-path-model', 'store-pic', 'store-track-row', 'store-actions'].map((f) => `ui/${f}.ts`);
  it('母港の画面は update を持たない・DOM と乱数と音の口を読まない・300 行まで。字を替える所は StoreLabel だけ（毎フレームの setText なし）', () => {
    for (const f of [...FILES, 'assets/store-path-paint.ts', 'config/store-raid-config.ts', 'config/store-dock-config.ts', 'scenes/raid-menu-scene.ts']) {
      const s = src(f);
      expect(s.split('\n').length - 1, f).toBeLessThanOrEqual(300);
      expect(s, f).not.toMatch(/Math\.random/);
    }
    for (const f of FILES) {
      const s = src(f);
      expect(s, f).not.toMatch(/\n  (?:override )?update\(|events\.on\(/);
      expect(s, f).not.toMatch(/document\.|window\.|sfxUi|sfx-/);
      expect(s, f).not.toMatch(/\.setText\(/);
      // onUpdate（tween の毎フレーム）の中で物を作らない
      for (const m of s.matchAll(/onUpdate: \(\) => (\{[^}]*\}|[^,}]*)/g)) expect(m[1], f).not.toMatch(/\bnew |\.map\(|\.filter\(|\[|=>/);
    }
  });
  it('ストアの画面: まだの艦級の goto は進むドックを選ぶ・買うのは味方の品なら purchaseStoreAlly・入れ替えは 1 回押しで保存して作り直す', () => {
    const s = src('scenes/store-scene.ts');
    expect(s).toContain('const i = this.entries.findIndex((x) => x.dock === v.dock);\n      this.select(i);');
    expect(s).toContain('const r = e.ally ? purchaseStoreAlly(data, id) : purchaseStoreItem(data, id);');
    expect(s).toContain("if (v.act === 'switch') {\n      const r = switchStoreDock(data, e.dock, v.tier!);");
    expect(s).toContain('selected: this.selected'); // 交換の後も同じ札を選ぶ
  });
});

describe('ドックの艦を替える（v0.13.1 IP4-1）の札と主ボタン', () => {
  const OWN = ['raid_destroyer_1', 'raid_dock_1_cl', 'raid_dock_1_ca', 'raid_dock_1_bb', 'raid_destroyer_2'];
  const OFF = ['raid_dock_1_ca', 'raid_dock_1_bb']; // 第 1 ドックは戦艦まで持って軽巡で出る
  it('絵は出撃する艦（fit）・状態と主ボタンは持っている一番上（ship）・替えられる艦の並び（fits）は日本語と英語で同じ', () => {
    const st: StoreState = { ...emptyStoreState(), owned: OWN, off: OFF, points: 0 };
    const ja = storeEntriesOf(gameData, 'ally', OWN, OFF).filter((e) => e.dock > 0);
    const en = storeEntriesOfEn(gameData, 'ally', OWN, OFF).filter((e) => e.dock > 0);
    const [d1, d2] = [ja[0]!, ja[1]!];
    expect([d1.ship, d1.fit, d1.fits]).toEqual(['bb', 'cl', ['dd', 'cl', 'ca', 'bb']]);
    expect(d2.fits).toEqual(['dd']); // 駆逐艦だけ＝替える先は無い
    expect(en.slice(0, 2).map((e) => [e.ship, e.fit, e.fits])).toEqual([d1, d2].map((e) => [e.ship, e.fit, e.fits]));
    expect(storeEntryState(st, d1, { done: 0, total: 0 }).text).toBe('改装済み');
    expect(storeEntryAction(st, d1, { done: 0, total: 0 }).act).toBe('none');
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
        const rows = es.filter((e) => e.track?.cls === t);
        expect(sums[k]!.level).toBe(rows.reduce((a, e) => a + e.track!.level, 0));
        expect(sums[k]!.levels).toBe(rows.reduce((a, e) => a + e.track!.levels, 0));
        expect(sums[k]!.open).toBe(raidTierReached(owned, ALLIES, t));
        expect(sums[k]!.buy).toBe(rows.some((e) => storeEntryBuyable(st, e)));
        expect(sums[k]!.where).toEqual(raidTierDocks(docks, t));
        expect(sums[k]!.where).toEqual(docks.filter((d) => d.fit === t).map((d) => d.n));
      });
    }
  });
  it('字の幅: 替える主ボタン（日本語は縮めず・英語は 16 px 以上）。替えられる艦は改装の道の札「無料で替える」', () => {
    for (const t of RAID_TIER_IDS) {
      expect(textWidthPx(dockSwitchTitleJa(DOCK_CLASS_JA[t]), STAGE_ACTION.titlePx), t).toBeLessThanOrEqual(ACTION_W);
      expect(fitPx(`Use ${STORE_RAID_EN.cls[t]}`, STAGE_ACTION.titlePx, ACTION_W), t).toBeGreaterThanOrEqual(16);
    }
    for (let n = 1; n <= 4; n++) {
      for (const x of [dockSwitchSubJa(n), DOCK_EN.switchSub(n)]) expect(textWidthPx(x, STAGE_ACTION.subPx), x).toBeLessThanOrEqual(ACTION_W);
      expect(DOCK_EN.switchSub(n)).toMatch(ALLOWED);
    }
  });
});
