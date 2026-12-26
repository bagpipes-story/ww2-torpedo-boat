// 殴り込みモード（v0.10.1 S1b）の編成の画面の文と配線（scenes/raid-menu-scene・ui/raid-menu-texts。v0.13.11 で作り直した置き方と図は tests/raid-menu-view）と Title の入口（ui/title-corner・systems/raid-entry）と
// 手持ちと初めの選びの規則（core/raid-progress の raidOwnedOf・raidMenuInitial）と結果の画面の配線（scenes/raid-scene・raid-hud-scene・ui/raid-end-panel）。
// menu-config・game-config は DOM を読むので import しない（値はソースを読んで結ぶ＝tests/store-layout と同じ）。ui/raid-end-panel は計算したパスで読む。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import { validateRaid } from '../src/config/raid-data';
import { RAID_DOCTRINE_IDS } from '../src/core/raid-data';
import { RAID_PROGRESS_DEFAULT, parseRaidProgress, raidMenuInitial, raidOwnedOf, type RaidEndNote } from '../src/core/raid-progress';
import { raidStageSetup } from '../src/systems/raid-setup';
import { raidEndPanelLines } from '../src/ui/raid-lines';
import {
  RAID_DOCTRINE_DESC_JA, raidDoctrineIndexOf, raidEnemyNameJa, raidEscortCounts, raidEscortsJa, raidTitleSubJa, raidUpgradeTailJa,
} from '../src/ui/raid-menu-texts';
import { RAID_SETUP, raidWorld } from './raid-kit';

const src = (f: string): string => readFileSync(join(__dirname, '..', 'src', f), 'utf8');
const RULES = validateRaid(gameData);

describe('Title の「殴り込み」の入口（ui/title-corner。置き場と字の収まりは tests/title-layout）', () => {
  it('配線（ソース）: 開いている端末だけ（13 任務の達成＝ストアと同じ条件か ?debug&raidopen）・編成の画面へは {}・Title は作った入口を SHUTDOWN で壊す', () => {
    const corner = src('ui/title-corner.ts');
    expect(corner).toContain('  const raidOpen = raidIsOpen(data);\n');
    expect(corner).toContain('() => go(SCENE_KEYS.raidMenu, {}))');
    expect(src('systems/raid-entry.ts')).toContain('  return DEBUG_RAID_OPEN || storedStoreStatus(data).open;\n');
    expect(src('config/phaser-config.ts')).toMatch(/scene: \[[^\]]*RaidMenuScene\]/);
  });
});

describe('編成の画面の文（ui/raid-menu-texts）', () => {
  it('護衛の艦種ごとの数・補強の尾・Title の 2 行目・艦の名・方針の説明の並び', () => {
    const at = (n: number) => raidStageSetup(gameData, RULES, n);
    expect([1, 3, 6, 10, 18].map((n) => raidEscortsJa(at(n)))).toEqual(['駆逐艦 4', raidEscortsJa(at(3)), '戦艦 1・軽巡 1・駆逐艦 6', '戦艦 2・重巡 2・軽巡 1・駆逐艦 4・水上機母艦 1', '戦艦 5・重巡 5・駆逐艦 4・水上機母艦 1']);
    for (let n = 1; n <= 20; n++) expect(raidEscortCounts(at(n)).reduce((a, x) => a + x.n, 0), `${n} 面`).toBe(at(n).kits.length - 1);
    expect([raidUpgradeTailJa([], 0), raidUpgradeTailJa([], 2), raidUpgradeTailJa(['遠距離雷撃', '応急修理'], 0), raidUpgradeTailJa(['応急修理 Lv5'], 3)]).toEqual(['', ' ・ 補強 2', ' ・ 遠距離雷撃・応急修理', ' ・ 応急修理 Lv5 ほか 3']);
    expect(raidTitleSubJa(3)).toBe('届いた面 3 面');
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
