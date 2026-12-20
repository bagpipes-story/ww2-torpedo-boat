// ストアと殴り込みの英語（v0.11.0 S6）: 殴り込みの戦闘の HUD（2〜4 行目・右下の速さ・出来事）・夜の終わりの板・編成の画面・端の印とボタン・ストアの画面（札・状態・主ボタン・説明・一言）。
// 英語の組み立てが日本語と同じ分かれで同じ色（調子・主ボタンの act と押せるか）を返し、英語の字だけで、数が日本語と同じ順か（分かれの取り違えの網）、置き場に収まるか
// （縮める物は 0.8 倍まで・16 px 以上。幅は Menlo の 0.602 em の見積もり＝tests/pt-ui-kit の textWidthPx）、data の名が表に全部あるか、呼ぶ側が言語で分けているかを見る。
// menu-config・game-config・ui-config は DOM を読むので import しない（値はソースを読んで結ぶ）。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import { getRaidRules } from '../src/config/raid-data';
import { R_SKILL, SKILL_FONT_PX } from '../src/config/hud-layout-config';
import { RAID_END_LINE_PX, RAID_END_PANEL_W, RAID_END_TITLE_PX, RAID_LINE_PX, RAID_SPEED_LINE_EM, RAID_SPEED_PX } from '../src/config/raid-hud-config';
import {
  RAID_MENU_ARROW_PX, RAID_MENU_BACK_PX, RAID_MENU_CARD_PAD_X, RAID_MENU_DOCTRINE_DESC_PX, RAID_MENU_DOCTRINE_PX, RAID_MENU_FORCE_CARD_W, RAID_MENU_FORCE_PX, RAID_MENU_LABEL_PX, RAID_MENU_LEAD_PX,
  RAID_MENU_LOADOUT_PX, RAID_MENU_LOADOUT_SUB_PX, RAID_MENU_LOADOUT_W, RAID_MENU_SORTIE_PX, RAID_MENU_STAGE_STATE_PX, RAID_MENU_STAGE_SUB_PX, RAID_MENU_STAGE_TITLE_PX, RAID_MENU_STORE_PX, RAID_MENU_STORE_SUB_PX,
  RAID_MENU_TITLE_PX, RAID_MENU_TITLE_X, raidMenuBackRect, raidMenuDescWrap, raidMenuDoctrineRect, raidMenuStageRects, raidMenuStoreRect, raidMenuSortieRect,
  RAID_MENU_DOCK_PAD_X, RAID_MENU_DOCK_PX, RAID_MENU_DOCK_SUB_PX, raidMenuDockRect,
} from '../src/config/raid-menu-config';
import { getRaidAllyCatalogue } from '../src/config/raid-store-data';
import { getStoreCatalogue } from '../src/config/store-data';
import {
  STORE_ACTION_PAIR_PX, STORE_ACTION_PX, STORE_BACK_PX, STORE_CARD_STATE_PX, STORE_CARD_SUB_PX, STORE_CARD_TITLE_PX, STORE_DESC_GAP, STORE_DESC_LINE_GAP, STORE_DESC_PX, STORE_DESC_WRAP, STORE_HINT_PX, STORE_LEAD_PX, STORE_MARGIN,
  STORE_TAB_PX, STORE_TAB_SUB_PX, STORE_TITLE_PX, STORE_TITLE_X, STORE_WALLET_PX, storeBackRect, storeGridBottom, storeTabRect, storeWalletAnchor,
} from '../src/config/store-layout-config';
import { STORE_RAID_ROW_DELTA_PX, STORE_RAID_ROW_NAME_PX, STORE_RAID_ROW_STATE_PX, STORE_RAID_ROW_STATE_W, STORE_RAID_ROW_TEXT_W, storeRaidBottom } from '../src/config/store-raid-config';
import { RAID_DOCTRINE_AUTO, RAID_DOCTRINE_IDS, RAID_ROLE_ASSAULT, RAID_ROLE_DECOY, RAID_ROLE_FLANK, RAID_ROLE_STEALTH, raidStageNameJa } from '../src/core/raid-data';
import { RAID_EV_AIR_RUN_ME, RAID_EV_DOCTRINE, RAID_EV_DOCTRINE_SET, RAID_SHIP_CLASS_IDS } from '../src/core/raid-events';
import type { RaidEndNote } from '../src/core/raid-progress';
import type { RaidStoreNote } from '../src/core/raid-allies';
import { raidUpgradesOwned } from '../src/core/raid-allies';
import { RAID_END_DAWN, RAID_END_NONE, RAID_END_SPENT, RAID_END_WIN, RAID_END_WIPED, RAID_PH_APPROACH, RAID_PH_ATTACK, RAID_PH_GONE, RAID_PH_LOST, RAID_PH_ORBIT, RAID_PH_RUN_IN, RAID_PH_WITHDRAW } from '../src/core/raid-types';
import { emptyStoreState, type StoreState } from '../src/core/store';
import { SeededRng } from '../src/core/rng';
import { mpsToKt } from '../src/core/units';
import { GUN_BUTTON_EN, SKILL_LABELS_EN } from '../src/i18n/en/hud';
import { DOCK_EN, LOADOUT_EN, RAID_ALLY_EN, STORE_DESC_EN, STORE_EN, STORE_NAME_EN, STORE_SHORT_EN, TORPEDO_SHORT_EN } from '../src/i18n/en/store';
import { DOCK_BASIN_W, DOCK_CAISSON_W, DOCK_CHANNEL_W, DOCK_CLASS_PX, DOCK_STATE_PX, DOCK_TEXT_DX, DOCK_TEXT_PAD_R } from '../src/config/store-dock-config';
import * as RAID from '../src/i18n/en/raid';
import * as STORE from '../src/i18n/en/store';
import { setLang } from '../src/i18n/lang';
import { EN_TITLE } from '../src/i18n/en/title';
import { raidStageSetup } from '../src/systems/raid-setup';
import {
  RAID_TONE_INFO, raidEndLinesJa, raidEndPanelLines, raidEndTitleJa, raidEventJa, raidProgressLineJa, raidSpeedLineJa, raidSquadLineJa, raidStageJa, raidStoreLineJa, raidTopLineJa, type RaidEndCounts,
} from '../src/ui/raid-lines';
import {
  raidEndLinesEn, raidEndPanelLinesEn, raidEndTitleEn, raidEventEn, raidProgressLineEn, raidSpeedLineEn, raidSquadLineEn, raidStageEn, raidStageNameEn, raidStoreLineEn, raidTopLineEn,
} from '../src/ui/raid-lines-en';
import { RAID_DOCTRINE_DESC_JA, raidEnemyNameJa, raidEscortBattleships, raidLabelUpgrades, raidOwnedLabelJa, raidSquadsJa, raidStageStateJa, raidStageSubJa } from '../src/ui/raid-menu-texts';
import { raidOwnedLabelEn, raidSquadsEn, raidStageStateEn, raidStageSubEn } from '../src/ui/raid-menu-texts-en';
import { storeAllyHintJa, storeEntriesOf, storeEntryAction, storeEntryState, storeRefitAction, type StoreEntry } from '../src/ui/store-entries';
import { storeAllyHintEn, storeDockSwitchActionEn, storeEntriesOfEn, storeEntryActionEn, storeEntryStateEn, storeRefitActionEn } from '../src/ui/store-entries-en';
import { storeDockSwitchAction } from '../src/ui/store-entries';
import { loadoutSubEn, walletJa } from '../src/ui/store-texts';
import { walletEn } from '../src/ui/store-texts-en';
import { textWidthPx } from './pt-ui-kit';
import { RAID_RULES, RAID_SETUP, raidWorld } from './raid-kit';

/** 駆逐艦の上限（v0.13.0 IP2 で 4。編成の札と見出しをその数まで測る） */
const RAID_RULES_EN_DDMAX = getRaidRules(gameData).allies.destroyersMax;

const src = (f: string): string => readFileSync(join(__dirname, '..', 'src', f), 'utf8');
const numConst = (file: string, name: string): number => Number(new RegExp(`(?:export )?const ${name} = ([\\d.]+);`).exec(src(file))![1]);
const UI = 'config/ui-config.ts';
const MENU_PAD_X = numConst('config/menu-config.ts', 'MENU_PAD_X');
const MENU_SUB_PX = numConst('config/menu-config.ts', 'MENU_SUB_PX');
const RESULT_BUTTON_PX = numConst('config/menu-config.ts', 'RESULT_BUTTON_PX');
const HUD_MARGIN = numConst('config/game-config.ts', 'HUD_MARGIN');
const HUD_FONT_MARKER_PX = numConst(UI, 'HUD_FONT_MARKER_PX');
/** 英語の字（ASCII と · × — → ← − ✓ ° NBSP） */
const ALLOWED = /^[\x20-\x7e·×—→←−✓°\u00a0\n]*$/;
const digits = (s: string): string[] => s.match(/\d+/g) ?? [];
const sortedDigits = (s: string): string[] => digits(s).sort();
/** 英語の縮め（ui/menu-ui の fitTextEn・EN_FIT_MIN_SCALE 0.8）: 幅 w px に入れた時の字の大きさ（縮めても入らなければ 0＝はみ出す） */
const MIN_SCALE = numConst('config/lang-config.ts', 'EN_FIT_MIN_SCALE');
function fitPx(s: string, px: number, w: number): number {
  const tw = textWidthPx(s, px);
  if (tw <= w) return px;
  const k = w / tw;
  return k >= MIN_SCALE ? px * k : 0;
}
/** 区切りが重なっていない・知られた綴りの誤り（S4b の見直しの網と同じ） */
function clean(en: string): void {
  expect(en, en).not.toMatch(/·\s*·/);
  expect(en, en).not.toMatch(/torpedos|  /);
  expect(en, en).toMatch(ALLOWED);
}
/** Phaser の advanced wrap の行の数（空白で切った 1 つずつを詰める＝tests/store-tabs と同じ見積もり） */
function wrapLines(text: string, px: number, width: number): number {
  let lines = 0;
  for (const para of text.split('\n')) {
    let n = 1;
    let cur = 0;
    const space = textWidthPx(' ', px);
    for (const run of para.split(' ')) {
      const w = textWidthPx(run, px);
      if (cur > 0 && cur + space + w <= width) cur += space + w;
      else if (cur === 0 && w <= width) cur = w;
      else {
        n += cur > 0 ? 1 : 0;
        cur = w;
        while (cur > width) {
          n++;
          cur -= width;
        }
      }
    }
    lines += n;
  }
  return lines;
}
const pickOf = <T>(r: SeededRng, xs: readonly T[]): T => xs[Math.floor(r.next() * xs.length)]!;
const W_MIN = 1280;
const LINE_H = 1.25;

afterEach(() => setLang('ja'));

// ---------- 殴り込みの戦闘の HUD ----------

describe('殴り込みの戦闘の HUD の文（英語）', () => {
  /** 上中央の行は中央揃えで縮めない＝論理幅 1,280 の左右の余白の内 */
  const LINE_MAX = W_MIN - 2 * HUD_MARGIN;
  it('面の名: 手作りの 10 面・11〜18 面の step・19 面からの尾（Grand fleet +k）が英語で、日本語と同じ数の並び', () => {
    const H = RAID_RULES.stages.length;
    for (let n = 1; n <= H + RAID_RULES.endless.ships.steps.length + 12; n++) {
      const ja = raidStageJa(n, raidStageNameJa(RAID_RULES, n));
      const nameEn = raidStageNameEn(RAID_RULES, n);
      const en = raidStageEn(n, nameEn);
      expect(nameEn, `${n} ${ja}`).not.toBe('');
      clean(en);
      expect(digits(en), `${ja} ⇔ ${en}`).toEqual(digits(ja));
    }
    // data の名が表に全部ある（面・step・尾）
    const names = [...RAID_RULES.stages.map((s) => s.nameJa), ...RAID_RULES.endless.ships.steps.map((s) => s.nameJa), RAID_RULES.endless.ships.tailNameJa];
    expect(names.filter((n) => !RAID.RAID_EN_KEYS.stages.includes(n))).toEqual([]);
  });
  it('2 行目（面・方針・夜明けまで）と 4 行目（乗っている隊）と右下の速さ: 同じ数の並び・幅の内', () => {
    const r = new SeededRng(606);
    const H = RAID_RULES.stages.length + RAID_RULES.endless.ships.steps.length + 4;
    for (let i = 0; i < 4000; i++) {
      const stage = 1 + Math.floor(r.next() * H);
      const doctrine = Math.floor(r.next() * 5);
      const autoPick = Math.floor(r.next() * 4);
      const leftS = r.next() < 0.1 ? -5 : r.next() * 1200;
      const ja = raidTopLineJa(stage, raidStageNameJa(RAID_RULES, stage), doctrine, autoPick, leftS);
      const en = raidTopLineEn(stage, raidStageNameEn(RAID_RULES, stage), doctrine, autoPick, leftS);
      clean(en);
      expect(digits(en), `${ja} ⇔ ${en}`).toEqual(digits(ja));
      expect(textWidthPx(en, RAID_LINE_PX), en).toBeLessThanOrEqual(LINE_MAX);
      expect(en.includes('('), en).toBe(doctrine === RAID_DOCTRINE_AUTO);
      const squad = Math.floor(r.next() * 9) - 1;
      const manual = r.next() < 0.3;
      const role = pickOf(r, [RAID_ROLE_ASSAULT, RAID_ROLE_STEALTH, RAID_ROLE_DECOY, RAID_ROLE_FLANK]);
      const phase = pickOf(r, [RAID_PH_APPROACH, RAID_PH_RUN_IN, RAID_PH_ORBIT, RAID_PH_ATTACK, RAID_PH_WITHDRAW, RAID_PH_GONE, RAID_PH_LOST]);
      const active = Math.floor(r.next() * 4);
      const torps = Math.floor(r.next() * 13);
      const sja = raidSquadLineJa(squad, manual, role, phase, active, 3, torps);
      const sen = raidSquadLineEn(squad, manual, role, phase, active, 3, torps);
      clean(sen);
      expect(digits(sen), `${sja} ⇔ ${sen}`).toEqual(digits(sja));
      expect(textWidthPx(sen, RAID_LINE_PX), sen).toBeLessThanOrEqual(LINE_MAX);
      if (squad >= 0) expect(sen, sen).toContain(torps === 1 ? '1\u00a0torpedo' : `${torps}\u00a0torpedoes`);
      const kt = r.next() * 45;
      const hdg = r.next() * 720 - 360;
      const vja = raidSpeedLineJa(kt, hdg);
      const ven = raidSpeedLineEn(kt, hdg);
      clean(ven);
      expect(digits(ven), `${vja} ⇔ ${ven}`).toEqual(digits(vja));
      // 端の印が避ける右下の角の幅（いちばん長い日本語の行「39 kt ・ 針路 359°」の字の数＝RAID_SPEED_LINE_EM）の内
      expect(textWidthPx(ven, RAID_SPEED_PX), ven).toBeLessThanOrEqual(RAID_SPEED_PX * RAID_SPEED_LINE_EM);
    }
  });
  it('3 行目の出来事: どの種類も日本語と同じく出る（空なら空）・同じ数の並び・幅の内（調子は同じ関数）', () => {
    let n = 0;
    for (let kind = 0; kind <= RAID_EV_AIR_RUN_ME + 2; kind++) {
      for (let a = -1; a <= 12; a++) {
        for (const b of [0, 1, 2, 3, 4, 7, 12]) {
          if ((kind === RAID_EV_DOCTRINE || kind === RAID_EV_DOCTRINE_SET) && (a < 0 || a >= RAID_DOCTRINE_IDS.length)) continue; // 方針の番号の外（世界は出さない）
          const ja = raidEventJa(kind, a, b);
          const en = raidEventEn(kind, a, b);
          expect(en === '', `${kind} ${a} ${b} ${ja} ⇔ ${en}`).toBe(ja === '');
          if (ja === '') continue;
          n++;
          clean(en);
          expect(digits(en), `${ja} ⇔ ${en}`).toEqual(digits(ja));
          expect(textWidthPx(en, RAID_LINE_PX), en).toBeLessThanOrEqual(LINE_MAX);
          // 弾薬庫の誘爆・不発の分かれ
          expect(en.includes('Magazine'), `${ja} ⇔ ${en}`).toBe(ja.includes('弾薬庫'));
          expect(en.includes('(dud)'), `${ja} ⇔ ${en}`).toBe(ja.includes('不発'));
        }
      }
    }
    expect(n).toBeGreaterThan(1500);
    expect(RAID.RAID_ESCORT_NOUN_EN.length).toBe(RAID_SHIP_CLASS_IDS.length);
    expect(raidEventEn(RAID_EV_AIR_RUN_ME + 5, 0, 0)).toBe('');
    expect(RAID_TONE_INFO).toBe(0);
  });
});

// ---------- 夜の終わりの板 ----------

describe('殴り込みの夜の終わりの板（英語）', () => {
  const FIT_W = RAID_END_PANEL_W - 2 * numConst('ui/raid-end-panel.ts', 'PAD');
  const ends = [RAID_END_WIN, RAID_END_DAWN, RAID_END_SPENT, RAID_END_WIPED];
  it('題: 決着ごとに日本語と同じく出る・板の中へ 0.8 倍まで縮めて収まる（勝利と弾薬庫の誘爆の分かれ）', () => {
    for (const end of [RAID_END_NONE, ...ends])
      for (const mag of [false, true]) {
        const ja = raidEndTitleJa(end, mag);
        const en = raidEndTitleEn(end, mag);
        expect(en === '', `${ja} ⇔ ${en}`).toBe(ja === '');
        if (en === '') continue;
        clean(en);
        expect(en.includes('magazine'), en).toBe(ja.includes('弾薬庫'));
        expect(fitPx(en, RAID_END_TITLE_PX, FIT_W), en).toBeGreaterThanOrEqual(16);
      }
  });
  it('数の行・面の進みの行・ストアの行: 同じ数の並び・同じ行の数・板の中へ 0.8 倍まで縮めて 16 px 以上', () => {
    const r = new SeededRng(4242);
    const H = RAID_RULES.stages.length + RAID_RULES.endless.ships.steps.length + 4;
    for (let i = 0; i < 3000; i++) {
      const stage = 1 + Math.floor(r.next() * H);
      const big = (k: number): number => Math.floor(r.next() * k);
      const c: RaidEndCounts = {
        stage, stageNameJa: raidStageNameJa(RAID_RULES, stage), doctrine: big(5), autoPick: big(4), endS: r.next() * 600, flagHits: big(45), flagHitsToSink: 4 + big(40),
        fired: big(127), hits: big(70), shotDown: big(40), escortsSunk: big(16), escorts: 4 + big(12), boatsSunk: big(25), boats: 3 + big(22), alliesSunk: big(4), allies: big(4),
        air: r.next() < 0.5 ? null : { flares: big(30), bombs: big(60), bombHits: big(10), downed: big(13) },
      };
      const ja = raidEndLinesJa(c);
      const en = raidEndLinesEn(c, raidStageNameEn(RAID_RULES, stage));
      expect(en.length).toBe(ja.length);
      ja.forEach((j, k) => {
        const e = en[k]!;
        clean(e);
        expect(digits(e), `${j} ⇔ ${e}`).toEqual(digits(j));
        expect(fitPx(e, RAID_END_LINE_PX, FIT_W), e).toBeGreaterThanOrEqual(16);
      });
      const memory = r.next() < 0.5;
      const note: RaidEndNote = { won: r.next() < 0.5, stage, reached: stage + big(2), opened: r.next() < 0.5, memory, saveFailed: !memory && r.next() < 0.2 }; // 写しは書かない＝保存できないは無い
      const pja = raidProgressLineJa(note);
      const pen = raidProgressLineEn(note);
      clean(pen);
      expect(digits(pen), `${pja} ⇔ ${pen}`).toEqual(digits(pja));
      expect(pen.includes('not saved'), pen).toBe(pja.includes('保存しない'));
      expect(fitPx(pen, RAID_END_LINE_PX, FIT_W), pen).toBeGreaterThanOrEqual(16);
      // ストアの行（?debug の写しの夜は面の進みの行が「Trial (not saved)」を持つ＝ quiet。保存できない夜と支度金の夜も）
      const smem = r.next() < 0.5;
      const sn: RaidStoreNote = { credited: big(20000), granted: r.next() < 0.3 ? 3000 : 0, total: big(2_000_000), saved: smem || r.next() < 0.8, memory: smem }; // 写しは書かない＝保存できないは無い
      const quiet = sn.memory && r.next() < 0.7;
      const sja = raidStoreLineJa(sn, quiet);
      const sen = raidStoreLineEn(sn, quiet);
      clean(sen);
      expect(digits(sen), `${sja} ⇔ ${sen}`).toEqual(digits(sja));
      expect(sen.startsWith('Store +'), sen).toBe(true);
      // 支度金の夜（ストアが開いた最初の出撃）に書けない・?debug の写しの一言が重なった形は日本語でも板の外（tests/store-tabs が見るのは 1 つずつ）
      if (!(sn.granted > 0 && (!sn.saved || (sn.memory && !quiet)))) expect(fitPx(sen, RAID_END_LINE_PX, FIT_W), sen).toBeGreaterThanOrEqual(16);
    }
  });
  it('板の行の全部（世界から）: 日本語と同じ行の数・同じ数の並び（面の進みとストアの行の有無も）', () => {
    const w = raidWorld(1, 0, 'auto', 1, RAID_SETUP);
    const note: RaidEndNote = { won: true, stage: 1, reached: 2, opened: true, memory: true, saveFailed: false };
    const store: RaidStoreNote = { credited: 1530, granted: 3000, total: 12345, saved: true, memory: true };
    for (const [n, s] of [[null, null], [note, null], [note, store], [{ ...note, memory: false }, { ...store, memory: false }]] as const) {
      const ja = raidEndPanelLines(w, raidStageNameJa(RAID_RULES, 1), n, s);
      const en = raidEndPanelLinesEn(w, raidStageNameEn(RAID_RULES, 1), n, s);
      expect(en.length).toBe(ja.length);
      ja.forEach((j, k) => expect(digits(en[k]!), `${j} ⇔ ${en[k]}`).toEqual(digits(j)));
    }
    expect(raidEndPanelLinesEn(w, 'Vanguard fleet', note, store).slice(0, 2)).toEqual(['Stage 2 unlocked · Trial (not saved)', 'Store +1,530 · opening bonus +3,000 (total 12,345 pts)']);
  });
  it('ボタン（編成へ・もう一度・次の面へ）は 3 つの幅の内', () => {
    const PAD = numConst('ui/raid-end-panel.ts', 'PAD');
    const GAP = numConst('ui/raid-end-panel.ts', 'BUTTON_GAP_X');
    const bw = (RAID_END_PANEL_W - 2 * PAD - 2 * GAP) / 3;
    for (const t of [RAID.RAID_END_EN.toMenu, RAID.RAID_END_EN.retry, RAID.RAID_END_EN.next]) expect(fitPx(t, RESULT_BUTTON_PX, bw - 2 * MENU_PAD_X), t).toBeGreaterThanOrEqual(16);
  });
});

// ---------- 編成の画面 ----------

describe('殴り込みの編成の画面（英語）', () => {
  it('面の札: 1〜30 面の題と 2 行目と右が英語・同じ数の並び・札の中（2 行目は 16 px 以上に縮めて）', () => {
    const rects = raidMenuStageRects(W_MIN);
    const inner = rects.card.w - 2 * RAID_MENU_CARD_PAD_X;
    for (let n = 1; n <= 30; n++) {
      const sg = raidStageSetup(gameData, RAID_RULES, n);
      const flag = sg.kits[0]!;
      const kt = mpsToKt(sg.fleetSpeedMps);
      const bb = raidEscortBattleships(sg);
      const ja = raidStageSubJa(raidEnemyNameJa(gameData, flag.enemyId), flag.hitsToSink, sg.kits.length - 1, kt, sg.durationS, bb);
      const en = raidStageSubEn(flag.enemyId, flag.hitsToSink, sg.kits.length - 1, kt, sg.durationS, bb);
      clean(en);
      expect(digits(en), `${n}: ${ja} ⇔ ${en}`).toEqual(digits(ja));
      expect(en, en).not.toContain('warship'); // 旗艦の型が表にある
      expect(fitPx(en, RAID_MENU_STAGE_SUB_PX, inner), `${n}: ${en}`).toBeGreaterThanOrEqual(16);
      const title = raidStageEn(n, raidStageNameEn(RAID_RULES, n));
      for (const reached of [n, n + 1]) {
        const st = raidStageStateEn(n, reached);
        expect(st === RAID.RAID_MENU_EN.won).toBe(raidStageStateJa(n, reached) === '勝利済み');
        expect(textWidthPx(title, RAID_MENU_STAGE_TITLE_PX) + 24 + textWidthPx(st, RAID_MENU_STAGE_STATE_PX), title).toBeLessThanOrEqual(inner);
      }
    }
  });
  it('全体方針: 名はボタンの中・説明は 2 行まで（日本語と同じ数）', () => {
    expect(RAID.RAID_DOCTRINE_DESC_EN.length).toBe(RAID_DOCTRINE_IDS.length);
    RAID_DOCTRINE_DESC_JA.forEach((ja, i) => {
      const en = RAID.RAID_DOCTRINE_DESC_EN[i]!;
      clean(en);
      expect(sortedDigits(en), `${ja} ⇔ ${en}`).toEqual(sortedDigits(ja));
      expect(wrapLines(en, RAID_MENU_DOCTRINE_DESC_PX, raidMenuDescWrap(W_MIN)), en).toBeLessThanOrEqual(2);
      const r = raidMenuDoctrineRect(i, RAID_DOCTRINE_IDS.length, W_MIN);
      const name = RAID.RAID_DOCTRINE_EN[i]!;
      // MenuButton は中（左右の余白の内）へ 0.8 倍まで縮める。それでも入らなければ四角の内（一時停止の段と同じ名＝v0.11.0 S2）
      expect(textWidthPx(name, RAID_MENU_DOCTRINE_PX) * Math.max(MIN_SCALE, Math.min(1, (r.w - 2 * MENU_PAD_X) / textWidthPx(name, RAID_MENU_DOCTRINE_PX))), name).toBeLessThanOrEqual(r.w);
    });
  });
  it('編成の札・見出し・ボタン: 同じ数の並び・枠の中', () => {
    const allies = getRaidAllyCatalogue(gameData).allies;
    // 編成の画面が出すのは鎖ごとに一番上の段だけ（core/raid-allies の raidUpgradesOwned。v0.13.0 IP1 の応急修理 Lv1〜5）
    // v0.13.1 IP3: 見出しに出すのは駆逐艦の段の補強だけ（raidLabelUpgrades。艦級の補強は出撃には入る）
    const sets = [[], raidUpgradesOwned(['raid_dd_far'], allies), raidUpgradesOwned(['raid_destroyer_1', 'raid_dd_far', 'raid_dd_repair', 'raid_dd_repair_2', 'raid_dd_repair_3'], allies), raidUpgradesOwned(allies.map((a) => a.id), allies)].map(raidLabelUpgrades);
    expect(sets[3]!.map((x) => x.id)).toEqual(['raid_dd_far', 'raid_dd_repair_5']);
    for (let s = 1; s <= 8; s++)
      for (let d = 0; d <= RAID_RULES_EN_DDMAX; d++)
        for (const u of sets) {
          const ja = raidOwnedLabelJa(s, d, u.map((x) => x.shortJa));
          const en = raidOwnedLabelEn(s, d, u.map((x) => x.id));
          clean(en);
          expect(digits(en), `${ja} ⇔ ${en}`).toEqual(digits(ja));
          expect(en.includes('upgrades'), en).toBe(ja.includes('補強'));
          expect(RAID_MENU_TITLE_X + textWidthPx(en, RAID_MENU_LABEL_PX), en).toBeLessThanOrEqual(W_MIN - RAID_MENU_TITLE_X);
        }
    for (let s = 1; s <= 8; s++) {
      const en = raidSquadsEn(s, 3);
      clean(en);
      expect(digits(en)).toEqual(digits(raidSquadsJa(s, 3)));
      expect(fitPx(en, RAID_MENU_FORCE_PX, RAID_MENU_FORCE_CARD_W - 2 * RAID_MENU_CARD_PAD_X), en).toBeGreaterThanOrEqual(16);
    }
    const M = RAID.RAID_MENU_EN;
    // v0.13.1 S1: ドックの入り切り（題 24 px・2 行目 18 px）は縮めずに余白の内
    const dockInner = raidMenuDockRect(0, RAID_RULES_EN_DDMAX).w - 2 * RAID_MENU_DOCK_PAD_X;
    for (const t of [M.dockClass.dd, M.dockEmpty]) expect(textWidthPx(t, RAID_MENU_DOCK_PX), t).toBeLessThanOrEqual(dockInner);
    for (let k = 1; k <= RAID_RULES_EN_DDMAX; k++) {
      clean(M.dockSub(k));
      expect(textWidthPx(M.dockSub(k), RAID_MENU_DOCK_SUB_PX)).toBeLessThanOrEqual(dockInner);
    }
    for (let w = W_MIN; w <= 1584; w += 8) {
      expect(RAID_MENU_TITLE_X + textWidthPx(M.lead, RAID_MENU_LEAD_PX), `${w}`).toBeLessThan(raidMenuBackRect(w).x - 24); // 右上の「← Title」にかからない
      expect(RAID_MENU_TITLE_X + textWidthPx(M.title, RAID_MENU_TITLE_PX)).toBeLessThan(raidMenuBackRect(w).x - 24);
    }
    expect(textWidthPx(M.back, RAID_MENU_BACK_PX)).toBeLessThanOrEqual(raidMenuBackRect(W_MIN).w - 2 * MENU_PAD_X);
    expect(textWidthPx(M.sortie, RAID_MENU_SORTIE_PX)).toBeLessThanOrEqual(raidMenuSortieRect(W_MIN).w - 2 * MENU_PAD_X);
    expect(textWidthPx(M.addAllies, RAID_MENU_STORE_PX)).toBeLessThanOrEqual(raidMenuStoreRect(W_MIN).w - 2 * MENU_PAD_X);
    expect(textWidthPx(walletEn(1_234_567), RAID_MENU_STORE_SUB_PX)).toBeLessThanOrEqual(raidMenuStoreRect(W_MIN).w - 2 * MENU_PAD_X);
    expect(textWidthPx(M.doctrineLabel, RAID_MENU_LABEL_PX)).toBeLessThanOrEqual(raidMenuDescWrap(W_MIN));
    // 「装備: カスタム」の 2 行目（殴り込みで効く 3 品の短い名）とデフォルトの 2 行目
    const sub = loadoutSubEn(['engine_tuned', 'smoke_large', 'torp_mk13'].map((id) => STORE_SHORT_EN[id]!), RAID_MENU_LOADOUT_W - 64, RAID_MENU_LOADOUT_SUB_PX);
    expect(sub).toBe('Engine · Big smoke · Mk 13');
    for (const t of [LOADOUT_EN.defaultSub, sub]) expect(textWidthPx(t, RAID_MENU_LOADOUT_SUB_PX)).toBeLessThanOrEqual(RAID_MENU_LOADOUT_W - 2 * MENU_PAD_X);
    for (const t of [LOADOUT_EN.customTitle, LOADOUT_EN.defaultTitle]) expect(textWidthPx(t, RAID_MENU_LOADOUT_PX)).toBeLessThanOrEqual(RAID_MENU_LOADOUT_W - 2 * MENU_PAD_X);
    expect(RAID_MENU_ARROW_PX).toBeGreaterThan(0);
  });
});

// ---------- 端の印・ボタン・旗艦の札 ----------

describe('殴り込みの端の印・右のボタン（英語）', () => {
  it('端の印のラベル（いちばん長い「Flagship 9900 m」）は並べ直しの間の下限の内・［切替］の丸の文字は丸の中', () => {
    const sep = numConst('config/raid-hud-config.ts', 'RAID_MARKER_SEP_PX');
    for (const l of [`${RAID.RAID_MARK_EN.flagship} 9900 m`, `${RAID.RAID_MARK_EN.squad(8)} 9900 m`]) expect(textWidthPx(l, HUD_FONT_MARKER_PX), l).toBeLessThanOrEqual(sep + 30);
    expect(textWidthPx(`${RAID.RAID_MARK_EN.squad(8)} 9900 m`, HUD_FONT_MARKER_PX)).toBeLessThanOrEqual(textWidthPx('第8隊 9900 m', HUD_FONT_MARKER_PX));
    const chord = (r: number, dy: number): number => 2 * Math.sqrt(Math.max(0, r * r - dy * dy));
    const fits = (label: string, px: number, r: number): void => {
      const lines = label.split('\n');
      const h = Math.ceil(px * 1.2);
      lines.forEach((l, i) => {
        const dy = Math.abs((i - (lines.length - 1) / 2) * h) + px / 2;
        expect(textWidthPx(l, px), `${JSON.stringify(label)} r ${r}`).toBeLessThanOrEqual(chord(r, dy));
      });
    };
    for (let k = 1; k <= 8; k++) fits(RAID.RAID_MARK_EN.switchTo(k), SKILL_FONT_PX, R_SKILL);
    fits(RAID.RAID_MARK_EN.switchAuto, SKILL_FONT_PX, R_SKILL);
    for (const l of [RAID.RAID_MARK_EN.switchTo(8), RAID.RAID_MARK_EN.switchAuto, RAID.RAID_MARK_EN.flagship]) clean(l);
    expect([SKILL_LABELS_EN.smoke, SKILL_LABELS_EN.lookout, SKILL_LABELS_EN.switch, GUN_BUTTON_EN].every((l) => ALLOWED.test(l))).toBe(true);
  });
});

// ---------- ストアの画面 ----------

describe('ストアの画面（英語）', () => {
  const GEAR_JA = storeEntriesOf(gameData, 'gear');
  const GEAR_EN = storeEntriesOfEn(gameData, 'gear');
  const ALLY_ALL = getRaidAllyCatalogue(gameData).allies;
  /** 味方の札の全部（隊と駆逐艦を 1 つずつ持ち増やして出てくる札＝tests/store-tabs の EVERY と同じ集め方）。日本語と英語の組 */
  const everyAlly = (): [StoreEntry, StoreEntry][] => {
    const seen = new Map<string, [StoreEntry, StoreEntry]>();
    // v0.13.1 S2: 重巡のドックの最終段は戦艦か水上機母艦のどちらか 1 つ＝主ボタンで持ち増やす道と 2 つ目のボタン（水上機母艦）で持ち増やす道の 2 回
    for (const useAlt of [false, true]) {
      const owned: string[] = [];
      for (let k = 0; k <= ALLY_ALL.length; k++) {
        const ja = storeEntriesOf(gameData, 'ally', owned);
        const en = storeEntriesOfEn(gameData, 'ally', owned);
        ja.forEach((c, i) => { if (!seen.has(c.id)) seen.set(c.id, [c, en[i]!]); });
        for (const c of ja) {
          const id = useAlt && c.alt ? c.alt.id : c.id;
          if (!owned.includes(id)) owned.push(id); // v0.13.0 IP1: 補強も段の鎖なので全部の札を持ち増やす
        }
      }
    }
    return [...seen.values()];
  };
  const ALLY = everyAlly();
  const PROGRESS = { done: 3, total: 13 };
  const inner = 597 - 2 * MENU_PAD_X;

  it('data の名と説明が表に全部ある（艇の装備 9 品・殴り込みの味方 17 品・魚雷の名）', () => {
    const items = getStoreCatalogue(gameData).items;
    expect(items.filter((it) => !(it.id in STORE_NAME_EN) || !(it.id in STORE_DESC_EN)).map((it) => it.id)).toEqual([]);
    expect(ALLY_ALL.filter((a) => !(a.id in RAID_ALLY_EN)).map((a) => a.id)).toEqual([]);
    for (const it of items) if (it.effect.kind === 'mission_torpedo') expect(TORPEDO_SHORT_EN[it.effect.torpedoId], it.id).toBeDefined();
    // v0.13.1 IP3-4: 艦級の強化の段も全部が強化の行の札になる
    expect(ALLY.map(([j]) => j.id).sort()).toEqual(ALLY_ALL.map((a) => a.id).sort());
  });
  it('札（艇の装備と味方）: 同じ id・値段・並び。名・2 行目・説明・効く任務が英語で、数は日本語と同じ（説明は日本語の数を全部含む）', () => {
    expect(GEAR_EN.map((e) => [e.id, e.price])).toEqual(GEAR_JA.map((e) => [e.id, e.price]));
    for (const [ja, en] of [...GEAR_JA.map((j, i) => [j, GEAR_EN[i]!] as const), ...ALLY]) {
      for (const t of [en.nameJa, en.subJa, en.descJa, en.whereJa, en.requiresNameJa]) clean(t);
      expect(digits(en.subJa), `${ja.subJa} ⇔ ${en.subJa}`).toEqual(digits(ja.subJa));
      expect(digits(en.whereJa), `${ja.whereJa} ⇔ ${en.whereJa}`).toEqual(digits(ja.whereJa));
      expect(digits(en.nameJa), `${ja.nameJa} ⇔ ${en.nameJa}`).toEqual(digits(ja.nameJa));
      // 説明: 日本語の数（九三式などの漢数字は数えない）を全部含む
      const left = [...sortedDigits(en.descJa)];
      for (const d of sortedDigits(ja.descJa)) {
        const k = left.indexOf(d);
        expect(k, `${ja.id}: ${d} が無い ${en.descJa}`).toBeGreaterThanOrEqual(0);
        left.splice(k, 1);
      }
      expect(en.descJa.length, ja.id).toBeGreaterThan(20);
      expect(en.requiresNameJa === '').toBe(ja.requiresNameJa === '');
    }
  });
  it('札の題・2 行目と右の状態（どの状態でも）: MenuButton の縮め（0.8 倍まで）で 16 px 以上', () => {
    for (const [, en] of [...GEAR_EN.map((e) => [null, e] as const), ...ALLY]) {
      if (en.dock > 0 || en.track) continue; // ドックの行と強化の行は下の試験
      const states = en.item
        ? [STORE_EN.equipped, STORE_EN.unequipped, en.item.reward ? '13/13' : STORE_EN.price(en.price, en.price.toLocaleString('en-US'))]
        : [STORE_EN.have, STORE_EN.after(en.requiresNameJa), STORE_EN.price(en.price, en.price.toLocaleString('en-US'))];
      for (const s of states) {
        const stateW = textWidthPx(s, STORE_CARD_STATE_PX);
        expect(stateW, s).toBeLessThanOrEqual(inner);
        const left = inner - stateW - 16;
        expect(fitPx(en.nameJa, STORE_CARD_TITLE_PX, left), `${en.id} ${en.nameJa} | ${s}`).toBeGreaterThanOrEqual(16);
        expect(fitPx(en.subJa, STORE_CARD_SUB_PX, left), `${en.id} ${en.subJa} | ${s}`).toBeGreaterThanOrEqual(16);
      }
    }
  });
  it('v0.13.1 IP3-4: 強化の行の字（題 22 px・今 → 次 18 px・右の状態 22 px）は 0.8 倍までの縮めで 16 px 以上（状態はどの状態でも）', () => {
    for (const [ja, en] of ALLY.filter(([j]) => j.track !== null)) {
      expect(fitPx(en.nameJa, STORE_RAID_ROW_NAME_PX, STORE_RAID_ROW_TEXT_W), en.nameJa).toBeGreaterThanOrEqual(16);
      expect(fitPx(en.subJa, STORE_RAID_ROW_DELTA_PX, STORE_RAID_ROW_TEXT_W), en.subJa).toBeGreaterThanOrEqual(16);
      expect(textWidthPx(ja.nameJa, STORE_RAID_ROW_NAME_PX), ja.nameJa).toBeLessThanOrEqual(STORE_RAID_ROW_TEXT_W);
      expect(textWidthPx(ja.subJa, STORE_RAID_ROW_DELTA_PX), ja.subJa).toBeLessThanOrEqual(STORE_RAID_ROW_TEXT_W);
      for (const s of [STORE_EN.have, STORE_EN.after(en.requiresNameJa), STORE_EN.price(en.price, en.price.toLocaleString('en-US')), 'Locked']) {
        clean(s);
        expect(fitPx(s, STORE_RAID_ROW_STATE_PX, STORE_RAID_ROW_STATE_W), `${en.id} ${s}`).toBeGreaterThanOrEqual(16);
      }
      for (const s of ['持っている', `${ja.requiresNameJa}の後`, `${ja.price.toLocaleString('en-US')} 点`, '未到達']) expect(textWidthPx(s, STORE_RAID_ROW_STATE_PX), `${ja.id} ${s}`).toBeLessThanOrEqual(STORE_RAID_ROW_STATE_W);
    }
  });
  it('v0.13.1 S1: ドックの行の字（艦の級・空き・配備済み・値段・Dock N の後）は岸壁の字の幅（173 px）に 0.8 倍までの縮めで 16 px 以上・数はドックの番号', () => {
    const textW = 597 - (DOCK_CHANNEL_W + DOCK_CAISSON_W + DOCK_BASIN_W + DOCK_TEXT_DX + DOCK_TEXT_PAD_R);
    for (const c of [DOCK_EN.cls.dd, DOCK_EN.empty]) {
      clean(c);
      expect(fitPx(c, DOCK_CLASS_PX, textW), c).toBeGreaterThanOrEqual(16);
    }
    for (const [ja, en] of ALLY.filter(([j]) => j.dock > 0)) {
      expect(en.nameJa).toBe(DOCK_EN.name(ja.dock));
      for (const s of [DOCK_EN.deployed, STORE_EN.after(en.requiresNameJa), STORE_EN.price(en.price, en.price.toLocaleString('en-US'))]) {
        clean(s);
        expect(fitPx(s, DOCK_STATE_PX, textW), `${en.id} ${s}`).toBeGreaterThanOrEqual(16);
      }
    }
    for (const t of [DOCK_EN.deploy, DOCK_EN.confirm, DOCK_EN.deployed]) expect(fitPx(t, STORE_ACTION_PX, 320 - 2 * MENU_PAD_X), t).toBeGreaterThanOrEqual(16);
    for (const t of [DOCK_EN.ownedSub, DOCK_EN.deployFirst('Dock 3')]) expect(textWidthPx(t, 18), t).toBeLessThanOrEqual(320 - 2 * MENU_PAD_X);
  });
  it('説明（3 行まで）と効く任務・使う所（1 行）が左下の一言（2 行・折り返さない）の上', () => {
    const hints: [string, string, number][] = [[STORE_EN.hint, '', GEAR_EN.length], [storeAllyHintEn(gameData), storeAllyHintJa(gameData), 4]];
    for (const [hint, ja, n] of hints) {
      clean(hint);
      if (ja !== '') expect(digits(hint), `${ja} ⇔ ${hint}`).toEqual(digits(ja));
      expect(hint.split('\n').length).toBe(2);
      for (const l of hint.split('\n')) expect(textWidthPx(l, STORE_HINT_PX), l).toBeLessThanOrEqual(STORE_DESC_WRAP);
      const hintTop = 720 - STORE_MARGIN - 2 * STORE_HINT_PX * LINE_H;
      // v0.13.1 S1: 味方は札 3 枚とドック 4 つの下（配備したドックの説明＝船体のいちばん長い数も）
      const entries = n === 4 ? [...ALLY.map(([, e]) => e), ...storeEntriesOfEn(gameData, 'ally', ALLY_ALL.map((a) => a.id)).filter((e) => e.dock > 0)] : GEAR_EN;
      for (const e of entries) {
        const lines = wrapLines(e.descJa, STORE_DESC_PX, STORE_DESC_WRAP);
        // v0.13.1 S2: ドックの説明は今の艦の値と働き＋次の改装の行（5 行まで。下端は左下の一言の上＝下の bottom の検査）
        expect(lines, `${e.id} ${e.descJa}`).toBeLessThanOrEqual(e.dock > 0 ? 5 : 3);
        expect(textWidthPx(e.whereJa, STORE_DESC_PX), e.whereJa).toBeLessThanOrEqual(STORE_DESC_WRAP);
        const top = n === 4 ? storeRaidBottom(4) : storeGridBottom(n);
        const bottom = top + STORE_DESC_GAP + lines * STORE_DESC_PX * LINE_H + STORE_DESC_LINE_GAP + STORE_DESC_PX * LINE_H;
        expect(bottom, e.id).toBeLessThan(hintTop);
      }
    }
    expect(wrapLines(STORE_EN.saveFailed, STORE_DESC_PX, STORE_DESC_WRAP)).toBeLessThanOrEqual(2);
  });
  it('状態と主ボタン: 日本語と同じ調子・同じ act と押せるか・同じ数の並び・主ボタンの中（乱数の持ち物と点）', () => {
    const r = new SeededRng(77);
    const ids = [...getStoreCatalogue(gameData).items.map((x) => x.id), ...ALLY_ALL.map((a) => a.id)];
    const action = { x: 0, w: 320 };
    for (let i = 0; i < 3000; i++) {
      const owned = ids.filter(() => r.next() < 0.35);
      const s: StoreState = { ...emptyStoreState(), points: Math.floor(r.next() * 60000), owned, off: owned.filter(() => r.next() < 0.4) };
      const progress = { done: Math.floor(r.next() * 14), total: 13 };
      const tab = r.next() < 0.5 ? 'gear' : 'ally';
      const ja = storeEntriesOf(gameData, tab, owned);
      const en = storeEntriesOfEn(gameData, tab, owned);
      ja.forEach((j, k) => {
        const e = en[k]!;
        const sj = storeEntryState(s, j, progress);
        const se = storeEntryStateEn(s, e, progress);
        expect(se.tone).toBe(sj.tone);
        clean(se.text);
        expect(digits(se.text), `${sj.text} ⇔ ${se.text}`).toEqual(digits(sj.text));
        const aj = storeEntryAction(s, j, progress);
        const ae = storeEntryActionEn(s, e, progress);
        expect([ae.act, ae.enabled]).toEqual([aj.act, aj.enabled]);
        for (const t of [ae.title, ae.sub]) clean(t);
        expect(digits(ae.sub), `${aj.sub} ⇔ ${ae.sub}`).toEqual(digits(aj.sub));
        // v0.13.1 S2: 重巡のドックは主ボタンが 2 つ（戦艦へ・水上機母艦へ。題 26 px）
        const titlePx = e.alt ? STORE_ACTION_PAIR_PX : STORE_ACTION_PX;
        expect(fitPx(ae.title, titlePx, action.w - 2 * MENU_PAD_X), ae.title).toBeGreaterThanOrEqual(16);
        expect(fitPx(ae.sub, MENU_SUB_PX, action.w - 2 * MENU_PAD_X), ae.sub).toBeGreaterThanOrEqual(16);
        if (e.alt && j.alt) {
          const bj = storeRefitAction(s, j.alt);
          const be = storeRefitActionEn(s, e.alt);
          expect([be.act, be.enabled]).toEqual([bj.act, bj.enabled]);
          for (const t of [be.title, be.sub]) clean(t);
          expect(digits(be.sub), `${bj.sub} ⇔ ${be.sub}`).toEqual(digits(bj.sub));
          expect(fitPx(be.title, STORE_ACTION_PAIR_PX, action.w - 2 * MENU_PAD_X), be.title).toBeGreaterThanOrEqual(16);
          expect(fitPx(be.sub, MENU_SUB_PX, action.w - 2 * MENU_PAD_X), be.sub).toBeGreaterThanOrEqual(16);
        }
      });
    }
    for (const t of [STORE_EN.confirm, STORE_EN.buy, STORE_EN.equip, STORE_EN.unequip, STORE_EN.owned, STORE_EN.rewardAction]) expect(fitPx(t, STORE_ACTION_PX, 320 - 2 * MENU_PAD_X), t).toBeGreaterThanOrEqual(16);
    const conf = STORE_EN.confirmSub(37500, '37,500');
    expect(digits(conf)).toEqual(digits('37,500 点 ・ もう一度押す'));
    expect(fitPx(conf, MENU_SUB_PX, 320 - 2 * MENU_PAD_X), conf).toBeGreaterThanOrEqual(16);
  });
  it('題・一言・タブ・財布・右上の戻る: 論理幅の全部で重ならない', () => {
    for (let w = W_MIN; w <= 1584; w += 8) {
      for (const lead of [STORE_EN.lead, STORE_EN.leadTabbed, STORE_EN.allyLead]) expect(STORE_TITLE_X + textWidthPx(lead, STORE_LEAD_PX), `${w} ${lead}`).toBeLessThan(storeBackRect(w).x - 24);
      const wa = storeWalletAnchor(w);
      expect(wa.x - textWidthPx(walletEn(1_234_567), STORE_WALLET_PX) - (storeTabRect(1).x + storeTabRect(1).w), `${w}`).toBeGreaterThanOrEqual(24);
    }
    expect(digits(walletEn(12345))).toEqual(digits(walletJa(12345)));
    expect(walletEn(1)).toBe('1 pt');
    for (const t of [STORE_EN.tabGear, STORE_EN.tabAlly]) expect(fitPx(t, STORE_TAB_PX, 200 - 2 * MENU_PAD_X), t).toBeGreaterThanOrEqual(16);
    for (const t of [EN_TITLE.tabSub, EN_TITLE.tabSelected]) expect(fitPx(t, STORE_TAB_SUB_PX, 200 - 2 * MENU_PAD_X), t).toBeGreaterThanOrEqual(16);
    expect(textWidthPx(STORE_EN.title, STORE_TITLE_PX)).toBeLessThan(400);
    for (const t of [STORE_EN.back, STORE_EN.backRaid]) expect(textWidthPx(t, STORE_BACK_PX), t).toBeLessThanOrEqual(240 - 2 * MENU_PAD_X);
  });
});

// ---------- 英語の表と配線 ----------

describe('英語の表（i18n/en/raid・store）と呼ぶ側', () => {
  it('書き出した値の字は英語だけ（鍵の一覧 RAID_EN_KEYS を除く）', () => {
    const walk = (v: unknown, path: string): void => {
      if (typeof v === 'string') expect(v, path).toMatch(ALLOWED);
      else if (typeof v === 'function') {
        for (const args of [[3, 4, 5, 6, 7, '1:23'], ['1,234', '5,678', '9'], [['us_01', 'us_02']], [1, 0, ['raid_dd_far']]]) {
          let out: unknown = null;
          try {
            out = (v as (...a: unknown[]) => unknown)(...args);
          } catch {
            out = null; // 型の違う引数（試しの組の外）
          }
          if (typeof out === 'string') expect(out, path).toMatch(ALLOWED);
        }
      } else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}[${i}]`));
      else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, `${path}.${k}`);
    };
    for (const [k, v] of Object.entries(RAID)) if (k !== 'RAID_EN_KEYS') walk(v, k);
    for (const [k, v] of Object.entries(STORE)) walk(v, k);
    expect(RAID.raidStageNameEnOf('知らない名')).toBe('');
    expect(RAID.raidFlagshipClassEn('x')).toBe('warship');
  });
  it('呼ぶ側が言語で分けている（文の口と日本語の側は今のまま）', () => {
    const hud = src('ui/raid-hud.ts');
    expect(hud).toContain('this.top.setText(isEn() ? raidTopLineEn(sg.n, this.stageNameEn, w.doctrine, w.autoPick, sec) : raidTopLineJa(sg.n, this.stageNameJa, w.doctrine, w.autoPick, sec));');
    expect(hud).toContain('isEn() ? raidEventEn(kind, ev.a[i]!, ev.b[i]!) : raidEventJa(kind, ev.a[i]!, ev.b[i]!)');
    expect(src('ui/raid-end-panel.ts')).toContain('isEn() ? raidEndPanelLinesEn(w, raidStageNameEn(w.setup.rules, w.setup.stage.n), note, store) : raidEndPanelLines(w, stageNameJa, note, store);');
    expect(src('ui/raid-markers.ts')).toContain("labelPrefix: isEn() ? RAID_MARK_EN.flagship : '旗艦'");
    expect(src('ui/raid-panel.ts')).toContain('pick(GUN_BUTTON_LABEL, GUN_BUTTON_EN)');
    expect(src('systems/raid-flag-label.ts')).toContain('pick(RAID_FLAG_LABEL_JA, RAID_MARK_EN.flagship)');
    const store = src('scenes/store-scene.ts');
    expect(store).toContain('return isEn() ? storeEntryActionEn(this.state, e, this.progress) : storeEntryAction(this.state, e, this.progress);'); // v0.13.1 IP4-1: 上の主ボタンは mainAction
    expect(store).toContain('if (t !== null) return isEn() ? storeDockSwitchActionEn(e, t) : storeDockSwitchAction(e, t);');
    expect(store).toContain('if (sw === null && e.alt) a.set(1, isEn() ? storeRefitActionEn(this.state, e.alt) : storeRefitAction(this.state, e.alt));');
    expect(store).toContain('const st = isEn() ? storeEntryStateEn(this.state, e, this.progress) : storeEntryState(this.state, e, this.progress);');
    const menu = src('scenes/raid-menu-scene.ts');
    expect(menu).toContain('isEn() ? raidStageEn(v, raidStageNameEn(this.rules, v)) : raidStageJa(v, raidStageNameJa(this.rules, v))');
    expect(menu).toContain('RaidMenuScene.put(this.stageCard?.sub, sub, inner);');
    // 英語の札の欄は日本語の札と同じ形（並べる側は 1 つの型）
    expect(Object.keys(storeEntriesOfEn(gameData, 'gear')[0]!).sort()).toEqual(Object.keys(storeEntriesOf(gameData, 'gear')[0]!).sort());
    expect(RAID.RAID_EN_KEYS.flagships.length).toBeGreaterThanOrEqual(5);
    expect(HUD_MARGIN).toBe(24);
  });
});

describe('ドックの艦を替える（v0.13.1 IP4-1）の英語', () => {
  const OWN = ['raid_destroyer_1', 'raid_dock_1_cl', 'raid_dock_1_ca', 'raid_dock_1_av', 'raid_destroyer_2', 'raid_dock_2_cl'];
  it('主ボタンと替えられる艦の行: 日本語と同じ数・英語の字だけ・同じ act・主ボタンの中に収まる（2 行目 18 px）', () => {
    for (const off of [[], ['raid_dock_1_av'], ['raid_dock_1_av', 'raid_dock_1_ca', 'raid_dock_1_cl', 'raid_dock_2_cl']]) {
      const ja = storeEntriesOf(gameData, 'ally', OWN, off).filter((e) => e.dock > 0);
      const en = storeEntriesOfEn(gameData, 'ally', OWN, off).filter((e) => e.dock > 0);
      ja.forEach((e, k) => {
        const f = en[k]!;
        expect([f.fit, f.fits, f.ship, f.id]).toEqual([e.fit, e.fits, e.ship, e.id]);
        clean(f.whereJa);
        clean(f.descJa);
        expect(f.whereJa).toMatch(ALLOWED);
        expect(digits(f.whereJa)).toEqual(digits(e.whereJa));
        for (const t of e.fits) {
          const a = storeDockSwitchAction(e, t);
          const b = storeDockSwitchActionEn(f, t);
          expect([b.act, b.dock, b.tier, b.enabled]).toEqual([a.act, a.dock, a.tier, a.enabled]);
          for (const x of [b.title, b.sub]) {
            expect(x).toMatch(ALLOWED);
            clean(x);
          }
          expect(digits(b.sub)).toEqual(digits(a.sub));
          expect(fitPx(b.title, 32, 320 - 2 * MENU_PAD_X), b.title).toBeGreaterThanOrEqual(16);
          expect(textWidthPx(b.sub, MENU_SUB_PX), b.sub).toBeLessThanOrEqual(320 - 2 * MENU_PAD_X);
        }
      });
    }
  });
  it('呼ぶ側: 主ボタンと替えられる艦の行は isEn() ? 英語 : 日本語（scenes/store-scene・ui/store-entries の対）', () => {
    const store = src('scenes/store-scene.ts');
    expect(store).toContain('if (t !== null) return isEn() ? storeDockSwitchActionEn(e, t) : storeDockSwitchAction(e, t);');
    expect(src('ui/store-entries-en.ts')).toContain('DOCK_EN.fitsWhere(d.fits.map((t) => RAID_MENU_EN.dockClass[t]))');
    expect(src('ui/store-dock-build.ts')).toContain('pick(DOCK_CLASS_JA[ship], DOCK_EN.cls[ship])');
  });
});
