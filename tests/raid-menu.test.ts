// 殴り込みモード（v0.10.1 S1b）の編成の画面（scenes/raid-menu-scene・config/raid-menu-config・ui/raid-menu-texts）と Title の入口（ui/title-corner・systems/raid-entry）と
// 手持ちと初めの選びの規則（core/raid-progress の raidOwnedOf・raidMenuInitial）と結果の画面の配線（scenes/raid-scene・raid-hud-scene・ui/raid-end-panel）。
// menu-config・game-config は DOM を読むので import しない（値はソースを読んで結ぶ＝tests/store-layout と同じ）。ui/raid-end-panel は計算したパスで読む。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import {
  RAID_MENU_DOCTRINE_DESC_PX, RAID_MENU_DOCTRINE_DESC_Y, RAID_MENU_DOCTRINE_LABEL_JA, RAID_MENU_DOCTRINE_LABEL_Y, RAID_MENU_DOCTRINE_PX, RAID_MENU_FORCE_LABEL_Y, RAID_MENU_FORCE_PX, RAID_MENU_LABEL_PX,
  RAID_MENU_LEAD_JA, RAID_MENU_LEAD_PX, RAID_MENU_LEAD_Y, RAID_MENU_MARGIN, RAID_MENU_STAGE_STATE_PX, RAID_MENU_STAGE_SUB_PX, RAID_MENU_STAGE_TITLE_PX,
  RAID_MENU_TITLE_X, TITLE_RAID_JA, TITLE_RAID_PX, TITLE_RAID_RECT, TITLE_RAID_RECT_ALONE, TITLE_RAID_SUB_PX, raidMenuBackRect, raidMenuDescWrap, raidMenuDoctrineRect, raidMenuForceRects, raidMenuSortieRect,
  raidMenuLoadoutRect, raidMenuStageRects, raidMenuStoreRect, type RaidMenuRect,
} from '../src/config/raid-menu-config';
import { validateRaid } from '../src/config/raid-data';
import { TITLE_STORE_RECT } from '../src/config/store-layout-config';
import { RAID_DOCTRINE_IDS } from '../src/core/raid-data';
import { RAID_PROGRESS_DEFAULT, parseRaidProgress, raidMenuInitial, raidOwnedOf, type RaidEndNote } from '../src/core/raid-progress';
import { mpsToKt } from '../src/core/units';
import { raidStageSetup } from '../src/systems/raid-setup';
import { RAID_DOCTRINE_JA, raidEndPanelLines, raidStageJa } from '../src/ui/raid-lines';
import {
  RAID_DOCTRINE_DESC_JA, raidDoctrineIndexOf, raidEnemyNameJa, raidEscortBattleships, raidOwnedLabelJa, raidSquadsJa, raidStageStateJa, raidStageSubJa, raidTitleSubJa,
} from '../src/ui/raid-menu-texts';
import { textWidthPx } from './pt-ui-kit';
import { RAID_SETUP, raidWorld } from './raid-kit';

const src = (f: string): string => readFileSync(join(__dirname, '..', 'src', f), 'utf8');
const numConst = (file: string, name: string): number => Number(new RegExp(`export const ${name} = (\\d+);`).exec(src(file))![1]);
const HUD_MARGIN = numConst('config/game-config.ts', 'HUD_MARGIN');
const TITLE_TAB_Y = numConst('config/menu-config.ts', 'TITLE_TAB_Y');
const TITLE_LOGO_PX = numConst('config/menu-config.ts', 'TITLE_LOGO_PX');
const MENU_PAD_X = numConst('config/menu-config.ts', 'MENU_PAD_X');
const HUD_FONT_DEBUG_PX = numConst('config/ui-config.ts', 'HUD_FONT_DEBUG_PX');
const LOGO = /export const TITLE_LOGO_TEXT = '([^']+)';/.exec(src('config/menu-config.ts'))![1]!;
const WIDTHS: number[] = [];
for (let w = 1280; w <= 1584; w += 8) WIDTHS.push(w);
const H = 720;
const LINE_H = 1.25;
const RULES = validateRaid(gameData);
const overlap = (a: RaidMenuRect, b: RaidMenuRect): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const inside = (r: RaidMenuRect, w: number): boolean => r.x >= HUD_MARGIN && r.x + r.w <= w - HUD_MARGIN && r.y >= 0 && r.y + r.h <= H;

describe('Title の入口（config/raid-menu-config・ui/title-corner）', () => {
  it('ストアの右に同じ 200 × 80（間 12）・ストアが無ければストアの場所・タブの上・ロゴとビルド番号から 24 px 以上・字が収まる', () => {
    expect([TITLE_RAID_RECT.x, TITLE_RAID_RECT.y, TITLE_RAID_RECT.w, TITLE_RAID_RECT.h]).toEqual([TITLE_STORE_RECT.x + TITLE_STORE_RECT.w + 12, TITLE_STORE_RECT.y, TITLE_STORE_RECT.w, TITLE_STORE_RECT.h]);
    expect([TITLE_RAID_RECT_ALONE.x, TITLE_RAID_RECT_ALONE.y]).toEqual([TITLE_STORE_RECT.x, TITLE_STORE_RECT.y]);
    expect(RAID_MENU_MARGIN).toBe(HUD_MARGIN);
    const labels = ['claude/v0.10.1-raid-play@5ba2969', 'claude/v0.10.2-store-ally@0000000'];
    for (const w of WIDTHS) {
      const r = TITLE_RAID_RECT;
      expect(r.y + r.h, `${w}`).toBeLessThan(TITLE_TAB_Y);
      expect(w / 2 - textWidthPx(LOGO, TITLE_LOGO_PX) / 2 - (r.x + r.w), `${w}`).toBeGreaterThanOrEqual(24);
      for (const l of labels) expect(w / 2 - textWidthPx(l, HUD_FONT_DEBUG_PX) / 2 - (r.x + r.w), `${w} ${l}`).toBeGreaterThanOrEqual(24);
    }
    expect(TITLE_RAID_JA).toBe('殴り込み');
    expect(textWidthPx(TITLE_RAID_JA, TITLE_RAID_PX)).toBeLessThanOrEqual(TITLE_RAID_RECT.w - 2 * MENU_PAD_X);
    expect(textWidthPx(raidTitleSubJa(99), TITLE_RAID_SUB_PX)).toBeLessThanOrEqual(TITLE_RAID_RECT.w - 2 * MENU_PAD_X); // 100 面からは余白に少しかかる（ボタンの 200 px の内）
  });
  it('配線（ソース）: 開いている端末だけ（13 任務の達成＝ストアと同じ条件か ?debug&raidopen）・編成の画面へは {}・Title は作った入口を SHUTDOWN で壊す', () => {
    const corner = src('ui/title-corner.ts');
    expect(corner).toContain('  if (raidIsOpen(data)) {\n    const r = storeOpen ? TITLE_RAID_RECT : TITLE_RAID_RECT_ALONE;\n');
    expect(corner).toContain('() => go(SCENE_KEYS.raidMenu, {}))');
    expect(src('systems/raid-entry.ts')).toContain('  return DEBUG_RAID_OPEN || storedStoreStatus(data).open;\n');
    expect(src('config/phaser-config.ts')).toMatch(/scene: \[[^\]]*RaidMenuScene\]/);
  });
});

describe('編成の画面の置き方（config/raid-menu-config）', () => {
  it('論理幅 1,280〜1,584 の全部: 物はみな画面の内・互いに重ならず・字の段は物と重ならない', () => {
    for (const w of WIDTHS) {
      const s = raidMenuStageRects(w);
      const f0 = raidMenuForceRects(0);
      const f1 = raidMenuForceRects(1);
      const n = RAID_DOCTRINE_IDS.length;
      // v0.10.2 の「味方を足す」・v0.10.3 の左下の「装備」（どちらもストアが開いている端末だけ）も重ならない
      const rects: RaidMenuRect[] = [
        raidMenuBackRect(w), s.prev, s.card, s.next, ...Array.from({ length: n }, (_, i) => raidMenuDoctrineRect(i, n, w)), f0.prev, f0.card, f0.next, f1.prev, f1.card, f1.next, raidMenuSortieRect(w),
        raidMenuStoreRect(w), raidMenuLoadoutRect(w),
      ];
      for (const [i, r] of rects.entries()) {
        expect(inside(r, w), `${w} ${i}`).toBe(true);
        for (let j = i + 1; j < rects.length; j++) expect(overlap(r, rects[j]!), `${w} ${i}×${j}`).toBe(false);
      }
      // 字の段（見出し・説明）は物と重ならない: 説明は 2 行まで（v0.10.2 の左下の一言は v0.10.3 でやめた＝そこに「装備」）
      const text = (y: number, px: number, lines: number, width: number): RaidMenuRect => ({ x: RAID_MENU_TITLE_X, y, w: width, h: px * LINE_H * lines });
      const descLines = Math.max(...RAID_DOCTRINE_DESC_JA.map((d) => Math.ceil(textWidthPx(d, RAID_MENU_DOCTRINE_DESC_PX) / raidMenuDescWrap(w))));
      expect(descLines, `${w}`).toBeLessThanOrEqual(2);
      const texts = [
        text(RAID_MENU_LEAD_Y, RAID_MENU_LEAD_PX, 1, textWidthPx(RAID_MENU_LEAD_JA, RAID_MENU_LEAD_PX)),
        text(RAID_MENU_DOCTRINE_LABEL_Y, RAID_MENU_LABEL_PX, 1, textWidthPx(RAID_MENU_DOCTRINE_LABEL_JA, RAID_MENU_LABEL_PX)),
        text(RAID_MENU_DOCTRINE_DESC_Y, RAID_MENU_DOCTRINE_DESC_PX, descLines, raidMenuDescWrap(w)),
        // いちばん長い見出し＝全部の味方と補強 2 つ（v0.10.3）
        text(RAID_MENU_FORCE_LABEL_Y, RAID_MENU_LABEL_PX, 1, textWidthPx(raidOwnedLabelJa(RULES.player.squadsMax, RULES.allies.destroyersMax, ['遠距離雷撃', '応急修理']), RAID_MENU_LABEL_PX)),
      ];
      for (const [i, t] of texts.entries()) for (const [j, r] of rects.entries()) expect(overlap(t, r), `${w} 字 ${i}×物 ${j}`).toBe(false);
    }
  });
  it('札とボタンの字が収まる（いちばん狭い 1,280）: 面の札（題と右の状態・2 行目）・方針の 5 つ・隊と駆逐艦の札', () => {
    const w = 1280;
    const card = raidMenuStageRects(w).card;
    // v0.10.4 S0: 手作りの 10 面と伸びの面（護衛に戦艦がいる面は「（戦艦 N）」が付く）
    for (let n = 1; n <= 13; n++) {
      const sg = raidStageSetup(gameData, RULES, n);
      const flag = sg.kits[0]!;
      const title = raidStageJa(n, RULES.stages[n - 1]?.nameJa ?? '');
      const sub = raidStageSubJa(raidEnemyNameJa(gameData, flag.enemyId), flag.hitsToSink, sg.kits.length - 1, mpsToKt(sg.fleetSpeedMps), sg.durationS, raidEscortBattleships(sg));
      expect(textWidthPx(title, RAID_MENU_STAGE_TITLE_PX) + textWidthPx('勝利済み', RAID_MENU_STAGE_STATE_PX) + 3 * 24, `${n} 面`).toBeLessThanOrEqual(card.w);
      expect(textWidthPx(sub, RAID_MENU_STAGE_SUB_PX) + 2 * 24, `${n} 面 ${sub}`).toBeLessThanOrEqual(card.w);
    }
    const n = RAID_DOCTRINE_IDS.length;
    for (let i = 0; i < n; i++) expect(textWidthPx(RAID_DOCTRINE_JA[i]!, RAID_MENU_DOCTRINE_PX), RAID_DOCTRINE_JA[i]).toBeLessThanOrEqual(raidMenuDoctrineRect(i, n, w).w - 16);
    const fc = raidMenuForceRects(0).card;
    expect(textWidthPx(raidSquadsJa(RULES.player.squadsMax, RULES.player.boatsPerSquad), RAID_MENU_FORCE_PX)).toBeLessThanOrEqual(fc.w - 2 * 24);
    // 駆逐艦の札は v0.13.1 S1 からドックの入り切り（tests/raid-docks）
    expect(RAID_MENU_TITLE_X + textWidthPx(RAID_MENU_LEAD_JA, RAID_MENU_LEAD_PX)).toBeLessThan(raidMenuBackRect(w).x - 24);
  });
});

describe('編成の画面の文（ui/raid-menu-texts）', () => {
  it('面の札・状態・隊と駆逐艦・手持ち・Title の 2 行目・艦の名・方針の説明の並び', () => {
    expect(raidStageSubJa('戦艦（扶桑型）', 8, 4, 12, 420)).toBe('旗艦 戦艦（扶桑型）・魚雷 8 本で沈む ・ 護衛 4 隻 ・ 12 kt ・ 夜明けまで 7:00');
    // v0.10.4 S0: 護衛に戦艦がいる面
    expect(raidStageSubJa('戦艦（大和型）', 20, 11, 14, 420, 2)).toBe('旗艦 戦艦（大和型）・魚雷 20 本で沈む ・ 護衛 11 隻（戦艦 2） ・ 14 kt ・ 夜明けまで 7:00');
    expect([1, 5, 6, 7, 8, 9, 10].map((n) => raidEscortBattleships(raidStageSetup(gameData, RULES, n)))).toEqual([0, 0, 1, 1, 0, 1, 2]);
    expect([raidStageStateJa(1, 2), raidStageStateJa(2, 2)]).toEqual(['勝利済み', '未勝利']);
    expect([raidSquadsJa(2, 3), raidOwnedLabelJa(1, 0), raidTitleSubJa(3)]).toEqual(['2 隊（6 隻）', '編成（手持ち: 隊 1・駆逐艦 0 隻）', '届いた面 3 面']); // v0.13.1 S1: 駆逐艦の数の札はドックの入り切りへ
    expect(raidOwnedLabelJa(4, 3, ['遠距離雷撃', '応急修理'])).toBe('編成（手持ち: 隊 4・駆逐艦 3 隻 ・ 補強: 遠距離雷撃・応急修理）'); // v0.10.3
    expect(raidOwnedLabelJa(8, 4, [], true)).toBe('編成（手持ち: 隊 8・友軍艦 4 隻）'); // v0.13.1 S2: 改装した艦がいる
    expect(raidEnemyNameJa(gameData, 'ijn_battleship_fuso')).toBe('戦艦（扶桑型）');
    expect(raidEnemyNameJa(gameData, 'no_such_ship')).toBe('no_such_ship');
    expect(RAID_DOCTRINE_DESC_JA.length).toBe(RAID_DOCTRINE_IDS.length);
    expect(RAID_DOCTRINE_IDS.map(raidDoctrineIndexOf)).toEqual([0, 1, 2, 3, 4]);
    expect(raidDoctrineIndexOf('nope')).toBe(4);
  });
});

describe('手持ちと初めの選び（core/raid-progress）', () => {
  it('手持ち: 何も買っていなければ data の 1 隊・駆逐艦 0。?debug&raidown は data の上限の内・v0.10.2 から買った味方（bought）を数える（?debug&raidown の項目はそちらが勝つ）', () => {
    expect(RULES.player.squadsStart).toBe(1);
    const none = { squads: 1, destroyers: 0 };
    expect(raidOwnedOf(RULES, [NaN, NaN], none)).toEqual({ squads: 1, destroyers: 0 });
    expect(raidOwnedOf(RULES, [4, 2], none)).toEqual({ squads: 4, destroyers: 2 });
    expect(raidOwnedOf(RULES, [9, 9], none)).toEqual({ squads: RULES.player.squadsMax, destroyers: RULES.allies.destroyersMax });
    expect(raidOwnedOf(RULES, [0, NaN], none)).toEqual({ squads: 1, destroyers: 0 });
    expect(raidOwnedOf(RULES, [NaN, NaN], { squads: 3, destroyers: 1 })).toEqual({ squads: 3, destroyers: 1 });
    expect(raidOwnedOf(RULES, [2, NaN], { squads: 3, destroyers: 1 })).toEqual({ squads: 2, destroyers: 1 });
  });
  it('初めの選び: 出撃したことが無ければ手持ちの全部・あれば前の数を手持ちの内へ・面は届いた面の内・方針は enabled の語（無ければ自動）', () => {
    const own = { squads: 4, destroyers: 2 };
    const en = RULES.doctrines.enabled;
    expect(raidMenuInitial(RAID_PROGRESS_DEFAULT, own, en)).toEqual({ stage: 1, doctrine: 'auto', squads: 4, docks: 0b11 });
    const p = { reached: 3, stage: 3, doctrine: 'envelop', squads: 2, docks: 0b1, chosen: true, ownedSquads: 4, ownedDestroyers: 2, loadout: 'custom' as const };
    expect(raidMenuInitial(p, own, en)).toEqual({ stage: 3, doctrine: 'envelop', squads: 2, docks: 0b1 });
    expect(raidMenuInitial({ ...p, squads: 4, docks: 0b11 }, { squads: 1, destroyers: 0 }, en)).toEqual({ stage: 3, doctrine: 'envelop', squads: 1, docks: 0 });
    // v0.13.1 S1: 選んだドックは番号で覚える（第 2 ドックだけを選んでいれば第 2 ドックだけ）
    expect(raidMenuInitial({ ...p, docks: 0b10 }, own, en).docks).toBe(0b10);
    expect(raidMenuInitial({ ...p, doctrine: 'nope' }, own, en).doctrine).toBe('auto');
    expect(raidMenuInitial({ ...p, doctrine: 'waves' }, own, ['assault', 'envelop']).doctrine).toBe('assault');
  });
  it('v0.10.2: 前の出撃でその時の手持ちの全部を選んでいた項目は、買い足した後は今の手持ちの全部（買った味方がすぐ入る）・少なく選んでいた項目は前の数のまま', () => {
    const en = RULES.doctrines.enabled;
    const all = { ...RAID_PROGRESS_DEFAULT, chosen: true, squads: 1, docks: 0, ownedSquads: 1, ownedDestroyers: 0 };  // v0.10.3 から loadout も持つ（既定の custom）
    expect(raidMenuInitial(all, { squads: 2, destroyers: 1 }, en)).toMatchObject({ squads: 2, docks: 0b1 });
    const fewer = { ...RAID_PROGRESS_DEFAULT, chosen: true, squads: 1, docks: 0b1, ownedSquads: 2, ownedDestroyers: 1 };
    expect(raidMenuInitial(fewer, { squads: 3, destroyers: 2 }, en)).toMatchObject({ squads: 1, docks: 0b11 });
    // 少なく選んでいたドック（v0.13.1 S1）: 前に選んだドックのうち今配備しているもの
    const some = { ...RAID_PROGRESS_DEFAULT, chosen: true, docks: 0b101, ownedSquads: 1, ownedDestroyers: 3 };
    expect(raidMenuInitial(some, { squads: 1, destroyers: 4 }, en).docks).toBe(0b101);
    // v0.10.1 の保存（ownedSquads・ownedDestroyers が無い＝その頃は 1 隊・駆逐艦 0 しか持てなかった）は既定の 1・0 と読む＝全部を選んでいた
    expect(raidMenuInitial(parseRaidProgress(JSON.stringify({ v: 1, reached: 1, stage: 1, doctrine: 'auto', squads: 1, destroyers: 0, chosen: true })), { squads: 3, destroyers: 1 }, en)).toMatchObject({ squads: 3, docks: 0b1 });
    // v0.13.0 の保存（docks が無い・destroyers 2 を手持ち 3 のうち選んでいた）は第 1・第 2 ドック
    expect(raidMenuInitial(parseRaidProgress(JSON.stringify({ v: 1, reached: 1, squads: 1, destroyers: 2, chosen: true, ownedSquads: 1, ownedDestroyers: 3 })), { squads: 1, destroyers: 4 }, en).docks).toBe(0b11);
  });
});

describe('配線（ソース）', () => {
  it('編成の画面: 静的（update を持たない）・メニューの曲・出撃は選びを覚えてから新しい夜（sortieSeed・reseed）で Raid へ・戻るは Title', () => {
    const m = src('scenes/raid-menu-scene.ts');
    expect(m).not.toMatch(/\n  (?:override )?update\(/);
    expect(m).toContain('    sfxMusic(MUSIC_CTX_MENU); //');
    const rec = m.indexOf('    recordRaidChoice(this.stage, this.doctrine, this.squads, this.docks, this.owned, this.loadout);\n');
    expect(rec).toBeGreaterThan(0);
    // v0.10.3: 装備はボタンがあってカスタムの時だけ効く品を渡す（デフォルトは []）
    expect(m.indexOf("    const gear = this.loadoutBtn && this.loadout === 'custom' ? this.gearIds : [];\n")).toBeGreaterThan(rec);
    expect(m.indexOf("const start: RaidStart = { stage: this.stage, squads: this.squads, destroyers: docks.length, doctrine: this.doctrine, seed: sortieSeed(), reseed: true, gear, upgrades: this.upgradeIds, docks, dockTiers: this.dockTiers };")).toBeGreaterThan(rec);
    expect(m).toContain('    if (start) this.go(SCENE_KEYS.raid, start);\n    else this.go(SCENE_KEYS.title, {});\n');
  });
  it('戦闘: 決着を見た最初のフレームで面の進みを 1 回だけ記録・次の面へは面 + 1・編成へは {}・reseed の出撃は新しい seed', () => {
    const r = src('scenes/raid-scene.ts');
    expect(r).toContain('    if (b.endNote === null && b.w.end !== RAID_END_NONE) b.endNote = recordRaidNight(this.raidStart.stage, b.w.end === RAID_END_WIN);\n');
    expect(r).toContain('    const seed = s.reseed ? sortieSeed() : s.seed;\n');
    expect(r).toContain('    const doctrine = RAID_DOCTRINE_IDS[this.battle.w.doctrine] ?? s.doctrine;\n'); // 今の全体方針（一時停止で替えていれば替えた方針）
    expect(r).toContain('    if (request === RAID_REQ_RETRY) this.scene.restart({ ...s, doctrine, seed });\n');
    expect(r).toContain('    else if (request === RAID_REQ_NEXT) this.scene.restart({ ...s, stage: s.stage + 1, doctrine, seed });\n');
    expect(r).toContain('    else if (request === RAID_REQ_MENU) this.scene.start(SCENE_KEYS.raidMenu, {});\n');
    expect(r).toContain('seed: DEBUG_RAID_SEED, reseed: false, gear: custom, upgrades: custom,'); // v0.13.1 S2: &tiers の段は後ろに足す // ?debug&raid の直行は同じ夜（v0.10.3: &custom の品）
    const h = src('scenes/raid-hud-scene.ts');
    expect(h).toContain('this.endPanel = new RaidEndPanel(this, b.w, this.stageNameJa, b.endNote, b.storeNote, {');
    const boot = src('scenes/boot-scene.ts');
    expect(boot).toContain('    if (DEBUG_RAID_MEMORY) enableRaidMemory(); //');
    expect(boot).toContain('    else if (DEBUG_RAID_OPEN) this.scene.start(SCENE_KEYS.title); //');
    expect(src('systems/raid-art.ts')).toContain('    sfxMusic(MUSIC_CTX_NONE); //');
  });
});

describe('結果の板の行（ui/raid-lines の raidEndPanelLines。ui/raid-end-panel が読む）', () => {
  it('面の進みの行が題のすぐ下（無ければ数の行だけ）', () => {
    const w = raidWorld(4, 2, 'auto', 1, RAID_SETUP);
    const plain = raidEndPanelLines(w, '前衛の艦隊', null);
    const note: RaidEndNote = { won: true, stage: 1, reached: 2, opened: true, memory: true, saveFailed: false };
    const withNote = raidEndPanelLines(w, '前衛の艦隊', note);
    expect(withNote.length).toBe(plain.length + 1);
    expect(withNote[0]).toBe('2 面が開いた ・ 試し（保存しない）');
    expect(withNote.slice(1)).toEqual(plain);
  });
});
