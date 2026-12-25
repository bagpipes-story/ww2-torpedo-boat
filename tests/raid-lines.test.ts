// 殴り込みモード（v0.10.1 S1a）の戦闘の HUD の文（ui/raid-lines）・出撃の値の読み（systems/raid-start）・戦闘の絵と HUD のファイルの作法（毎フレームの口で確保しない・世界へ書かない）。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RAID_DOCTRINE_AUTO, RAID_DOCTRINE_DECOY_STEALTH, RAID_DOCTRINE_ENVELOP, RAID_ROLE_DECOY, RAID_ROLE_STEALTH } from '../src/core/raid-data';
import {
  RAID_EV_ALLY_SUNK, RAID_EV_ALLY_TORPEDOED, RAID_EV_AUTO, RAID_EV_BOARD, RAID_EV_ENEMY_TORPEDO, RAID_EV_BOAT_SUNK, RAID_EV_DOCTRINE, RAID_EV_ESCORT_DUD, RAID_EV_ESCORT_HIT, RAID_EV_ESCORT_SUNK, RAID_EV_FLAG_DUD, RAID_EV_FLAG_HIT, RAID_EV_FLAG_SUNK,
  RAID_EV_DAWN_RUSH, RAID_EV_LAUNCH, RAID_EV_MANUAL, RAID_EV_SHOT_DOWN,
} from '../src/core/raid-events';
import { RAID_END_DAWN, RAID_END_SPENT, RAID_END_WIN, RAID_END_WIPED, RAID_PH_APPROACH, RAID_PH_ATTACK, RAID_PH_GONE, RAID_PH_LOST, RAID_PH_WITHDRAW } from '../src/core/raid-types';
import { RAID_END_LINE_PX, RAID_END_PANEL_W, RAID_END_TITLE_PX, RAID_LINE_PX } from '../src/config/raid-hud-config';
import { raidStartChecked } from '../src/systems/raid-start';
import {
  RAID_DOCTRINE_JA, RAID_TONE_BAD, RAID_TONE_GOOD, RAID_TONE_INFO, raidClockJa, raidEndLinesJa, raidEndTitleJa, raidEventJa, raidEventTone, raidSpeedLineJa, raidSquadLineJa, raidTopLineJa,
} from '../src/ui/raid-lines';
import { textWidthPx } from './pt-ui-kit';
import { RAID_RULES } from './raid-kit';

/** 上中央の 2〜4 行目が使える幅（論理幅 1280 で右端の技能の縦一列 W − 112 の手前 8 px まで・左右対称）と、夜の終わりの板の中の幅 */
const LINE_MAX_PX = 2 * (1280 - 112 - 8 - 640);
const PANEL_INNER_PX = RAID_END_PANEL_W - 2 * 24;

describe('上中央の行の文', () => {
  it('2 行目: 面・方針（自動は今選んでいる方針）・夜明けまで（切り上げの分:秒）。伸びの面は名が無い', () => {
    expect(raidTopLineJa(1, '前衛の艦隊', RAID_DOCTRINE_AUTO, RAID_DOCTRINE_DECOY_STEALTH, 371.2)).toBe('1 面 前衛の艦隊 ・ 方針 自動（陽動＋奇襲） ・ 夜明けまで 6:12');
    expect(raidTopLineJa(3, '快速の旗艦', 3, 0, 59.01)).toBe('3 面 快速の旗艦 ・ 方針 波状攻撃 ・ 夜明けまで 1:00');
    expect(raidTopLineJa(7, '', 0, 0, -3)).toBe('7 面 ・ 方針 強襲 ・ 夜明けまで 0:00');
    expect(raidClockJa(0)).toBe('0:00');
    expect(RAID_DOCTRINE_JA).toEqual(['強襲', '陽動＋奇襲', '包囲連携', '波状攻撃', '自動']);
  });

  it('4 行目: 方針のまま（役か段）・人の操縦・乗れる隊なし', () => {
    expect(raidSquadLineJa(0, false, RAID_ROLE_STEALTH, RAID_PH_APPROACH, 3, 3, 12)).toBe('第 1 隊 自動（奇襲） ・ 艇 3/3 ・ 魚雷 12 本');
    expect(raidSquadLineJa(1, false, RAID_ROLE_DECOY, RAID_PH_ATTACK, 2, 3, 8)).toBe('第 2 隊 自動（雷撃） ・ 艇 2/3 ・ 魚雷 8 本');
    expect(raidSquadLineJa(2, false, RAID_ROLE_DECOY, RAID_PH_WITHDRAW, 1, 3, 0)).toBe('第 3 隊 自動（離脱中） ・ 艇 1/3 ・ 魚雷 0 本');
    expect(raidSquadLineJa(3, true, RAID_ROLE_DECOY, RAID_PH_APPROACH, 3, 3, 12)).toBe('第 4 隊 操縦中 ・ 艇 3/3 ・ 魚雷 12 本');
    expect(raidSquadLineJa(-1, false, 0, 0, 0, 3, 0)).toBe('乗れる隊なし');
    expect(raidSquadLineJa(0, false, 0, RAID_PH_GONE, 0, 3, 0)).toContain('離脱した');
    expect(raidSquadLineJa(0, false, 0, RAID_PH_LOST, 0, 3, 0)).toContain('全滅');
    expect(raidSpeedLineJa(38.6, 365.4)).toBe('39 kt ・ 針路 005°');
  });

  it('3 行目の出来事: 文と調子（よい・悪い・ふつう）', () => {
    const rows: [number, number, number, string, number][] = [
      [RAID_EV_FLAG_HIT, 3, 7, '旗艦に命中 3/7', RAID_TONE_GOOD],
      [RAID_EV_FLAG_DUD, 0, 0, '旗艦に命中（不発）', RAID_TONE_INFO],
      [RAID_EV_ESCORT_HIT, 2, 0, '護衛の駆逐艦に命中', RAID_TONE_GOOD],
      [RAID_EV_ESCORT_DUD, 2, 0, '護衛の駆逐艦に命中（不発）', RAID_TONE_INFO],
      [RAID_EV_ESCORT_SUNK, 0, 3, '護衛の駆逐艦を撃沈', RAID_TONE_GOOD],
      [RAID_EV_FLAG_SUNK, 0, 0, '旗艦撃沈！', RAID_TONE_GOOD],
      [RAID_EV_FLAG_SUNK, 1, 0, '弾薬庫が誘爆！ 旗艦撃沈', RAID_TONE_GOOD],
      [RAID_EV_BOAT_SUNK, 1, 2, '第 2 隊の艇が沈没（残り 2 隻）', RAID_TONE_BAD],
      [RAID_EV_ALLY_SUNK, 0, 0, '味方の駆逐艦 1 番艦が沈没', RAID_TONE_BAD],
      [RAID_EV_SHOT_DOWN, 1, 0, '魚雷が敵の銃撃で爆発', RAID_TONE_BAD],
      [RAID_EV_LAUNCH, 2, 0, '第 3 隊が雷撃', RAID_TONE_INFO],
      [RAID_EV_LAUNCH, -1, 0, '味方の駆逐艦が雷撃', RAID_TONE_INFO],
      [RAID_EV_BOARD, 0, 0, '第 1 隊に乗った（スティックか魚雷で操縦）', RAID_TONE_INFO],
      [RAID_EV_MANUAL, 3, 0, '第 4 隊を操縦', RAID_TONE_INFO],
      [RAID_EV_AUTO, 0, 0, '第 1 隊を方針に戻した', RAID_TONE_INFO],
      [RAID_EV_DOCTRINE, RAID_DOCTRINE_ENVELOP, 0, '自動: 包囲連携へ切り替え', RAID_TONE_INFO],
      [RAID_EV_DOCTRINE, RAID_DOCTRINE_DECOY_STEALTH, 0, '自動: 陽動＋奇襲へ切り替え', RAID_TONE_INFO],
      [RAID_EV_ENEMY_TORPEDO, 3, 0, '敵の駆逐艦が味方の駆逐艦へ雷撃', RAID_TONE_BAD],
      [RAID_EV_ALLY_TORPEDOED, 1, 0, '味方の駆逐艦 2 番艦に魚雷が命中', RAID_TONE_BAD],
      [RAID_EV_ALLY_TORPEDOED, 0, 1, '味方の駆逐艦 1 番艦に魚雷（不発）', RAID_TONE_BAD],
      [RAID_EV_DAWN_RUSH, 0, 0, '夜明けが近い: 待っていた隊が突撃', RAID_TONE_INFO],
    ];
    for (const [k, a, b, text, tone] of rows) {
      expect(raidEventJa(k, a, b)).toBe(text);
      expect(raidEventTone(k)).toBe(tone);
      expect(textWidthPx(text, RAID_LINE_PX)).toBeLessThanOrEqual(LINE_MAX_PX);
    }
    expect(raidEventJa(99, 0, 0)).toBe('');
  });

  it('いちばん長い 2 行目・4 行目も論理幅 1280 で右端のボタンの列に届かない', () => {
    for (const [i, name] of RAID_RULES.stages.map((s, k) => [k, s.nameJa] as const)) {
      for (let d = 0; d < RAID_DOCTRINE_JA.length; d++) {
        for (let p = 0; p < 4; p++) expect(textWidthPx(raidTopLineJa(i + 1, name, d, p, 599), RAID_LINE_PX), `${name} ${d} ${p}`).toBeLessThanOrEqual(LINE_MAX_PX);
      }
    }
    expect(textWidthPx(raidSquadLineJa(3, false, RAID_ROLE_STEALTH, RAID_PH_WITHDRAW, 3, 3, 12), RAID_LINE_PX)).toBeLessThanOrEqual(LINE_MAX_PX);
  });
});

describe('夜の終わりの板の文', () => {
  it('題（勝ち・夜明け・撃ち尽くし・全滅）と数の行。いちばん長い行も板の中', () => {
    expect([RAID_END_WIN, RAID_END_DAWN, RAID_END_SPENT, RAID_END_WIPED].map((e) => raidEndTitleJa(e, false))).toEqual(['勝利 — 旗艦撃沈', '夜明け — 旗艦を逃した', '魚雷を撃ち尽くした — 旗艦は健在', '全滅']);
    expect(raidEndTitleJa(RAID_END_WIN, true)).toBe('勝利 — 旗艦撃沈（弾薬庫の誘爆）');
    const lines = raidEndLinesJa({ stage: 5, stageNameJa: '決戦の本隊', doctrine: RAID_DOCTRINE_AUTO, autoPick: RAID_DOCTRINE_DECOY_STEALTH, endS: 419.5, flagHits: 11, flagHitsToSink: 12, fired: 68, hits: 14, shotDown: 23, escortsSunk: 6, escorts: 6, boatsSunk: 12, boats: 12, alliesSunk: 2, allies: 2 });
    expect(lines).toEqual([
      '旗艦への命中 11/12',
      '撃った魚雷 68 本 ・ 命中 14 本 ・ 敵の銃撃で爆発 23 本',
      '撃沈した護衛 6/6 隻',
      '沈んだ艇 12/12 隻 ・ 味方の駆逐艦 2/2 隻',
      '5 面 決戦の本隊 ・ 方針 自動（陽動＋奇襲） ・ 7:00',
    ]);
    for (const l of lines) expect(textWidthPx(l, RAID_END_LINE_PX), l).toBeLessThanOrEqual(PANEL_INNER_PX);
    for (const e of [RAID_END_WIN, RAID_END_DAWN, RAID_END_SPENT, RAID_END_WIPED]) expect(textWidthPx(raidEndTitleJa(e, true), RAID_END_TITLE_PX)).toBeLessThanOrEqual(PANEL_INNER_PX);
    // 味方の駆逐艦の無い夜は行に出さない
    expect(raidEndLinesJa({ stage: 1, stageNameJa: '前衛の艦隊', doctrine: 0, autoPick: 0, endS: 49, flagHits: 0, flagHitsToSink: 7, fired: 0, hits: 0, shotDown: 0, escortsSunk: 0, escorts: 4, boatsSunk: 3, boats: 3, alliesSunk: 0, allies: 0 })[3]).toBe('沈んだ艇 3/3 隻');
  });
});

describe('出撃の値の読み（systems/raid-start）', () => {
  it('隊・駆逐艦は data の上限の内（NaN は全戦力）・方針は data の語でなければ自動・面と seed は整数', () => {
    const r = RAID_RULES;
    const none = { gear: [], upgrades: [] };
    const all = Array.from({ length: r.allies.destroyersMax }, (_, i) => i + 1);
    expect(raidStartChecked(r, 2, NaN, NaN, null, 7, false)).toEqual({ stage: 2, squads: r.player.squadsMax, destroyers: r.allies.destroyersMax, doctrine: 'auto', seed: 7, reseed: false, ...none, docks: all, tiers: all.map(() => 0) });
    expect(raidStartChecked(r, NaN, 9, 5, 'waves', 1.5, true)).toEqual({ stage: 1, squads: r.player.squadsMax, destroyers: r.allies.destroyersMax, doctrine: 'waves', seed: 1, reseed: true, ...none, docks: all, tiers: all.map(() => 0) });
    expect(raidStartChecked(r, 6, 0, 0, 'nope', 0, false)).toEqual({ stage: 6, squads: 1, destroyers: 0, doctrine: 'auto', seed: 0, reseed: false, ...none, docks: [], tiers: [] });
    expect(raidStartChecked(r, 1, 2, 1, 'decoy_stealth', 3, true)).toEqual({ stage: 1, squads: 2, destroyers: 1, doctrine: 'decoy_stealth', seed: 3, reseed: true, ...none, docks: [1], tiers: [0] }); // v0.13.1 S2: 段（ドックの段を渡さなければみな駆逐艦）
    // v0.13.1 S1: 選んだドックは 1〜destroyers_max の整数だけを重ならず昇順に（駆逐艦の数はその数＝渡した数は読まない）
    expect(raidStartChecked(r, 1, 2, 4, 'auto', 3, true, [], [], [4, 2, 2, 0, 9, 1.5])).toMatchObject({ destroyers: 2, docks: [2, 4] });
    expect(raidStartChecked(r, 1, 2, 4, 'auto', 3, true, [], [], [])).toMatchObject({ destroyers: 0, docks: [] });
    // v0.10.3: 装備と補強の id は重なりを落として引き継ぐ（効く物だけにするのは scenes/raid-scene）
    expect(raidStartChecked(r, 1, 1, 0, 'auto', 3, true, ['engine_tuned', 'engine_tuned', 'x'], ['raid_dd_far'])).toMatchObject({ gear: ['engine_tuned', 'x'], upgrades: ['raid_dd_far'] });
  });
});

/** コメントを除いた source */
const code = (f: string): string => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
/** update・step・tick・refresh で始まる名前のメソッドの本体（tests/art-rules と同じ取り出し方に refresh を足した） */
function hotBodies(src: string): string[] {
  const out: string[] = [];
  const re = /\b(update\w*|step\w*|tick\w*|refresh\w*|frame)\s*\([^)]*\)\s*(?::\s*[\w<>[\]|. ]+)?\s*\{/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    let depth = 1;
    let i = re.lastIndex;
    for (; i < src.length && depth > 0; i++) {
      if (src[i] === '{') depth++;
      else if (src[i] === '}') depth--;
    }
    out.push(src.slice(re.lastIndex, i - 1));
  }
  return out;
}

describe('戦闘の絵と HUD のファイルの作法（CLAUDE.md §7・tests/art-rules と同じ）', () => {
  const FILES = [
    'src/systems/raid-art.ts', 'src/systems/raid-ships-view.ts', 'src/systems/raid-boats-view.ts', 'src/systems/raid-torpedo-view.ts', 'src/systems/raid-mg-view.ts', 'src/systems/raid-battle.ts',
    'src/systems/raid-star-view.ts', 'src/systems/raid-sonar-view.ts', 'src/systems/raid-vt-puffs.ts', // v0.13.9: 友軍艦の追加装備の絵
    'src/scenes/raid-scene.ts', 'src/scenes/raid-hud-scene.ts', 'src/ui/raid-hud.ts', 'src/ui/raid-panel.ts', 'src/ui/raid-markers.ts',
  ];
  it.each(FILES)('%s: 毎フレームの口の本体で new・.map(・.filter(・オブジェクトのリテラル・tween を作らない。Math.random を使わない。300 行以下', (f) => {
    const s = code(f);
    const bodies = hotBodies(s);
    expect(bodies.length, f).toBeGreaterThan(0);
    for (const b of bodies) {
      expect(b, f).not.toMatch(/\bnew\s/);
      expect(b, f).not.toMatch(/\.(map|filter|slice|concat)\(/);
      expect(b, f).not.toMatch(/tweens\.add|\.tween\(/);
      expect(b, f).not.toMatch(/\{\s*\w+\s*:/);
    }
    expect(s).not.toMatch(/Math\.random/);
    expect(readFileSync(f, 'utf8').split('\n').length).toBeLessThanOrEqual(301);
  });
  // raid-battle は入力の消費で隊の操縦の値を書く持ち主・raid-scene は自分のカメラの見え方（RaidCamView の headingDeg）を書く（世界の状態ではない）ので除く
  it.each(FILES.filter((f) => !f.endsWith('raid-battle.ts') && !f.endsWith('raid-scene.ts')))('%s: 絵と HUD は世界の状態へ代入しない（書くのは systems/raid-battle の入力の消費だけ）', (f) => {
    const s = code(f);
    expect(s).not.toMatch(/\.state\.\w+\s*[-+*/]?=(?!=)/);
    expect(s).not.toMatch(/\.(speedMps|headingDeg|hp|phase|fireLeftS|flashLeftS|sinking|afloat|manual|torpedoesLeft|salvoLeft)\s*[-+*/]?=(?!=)/);
    expect(s).not.toMatch(/\b(state|boat|ship|lead|leader)\.(x|y)\s*[-+*/]?=(?!=)/);
  });
});
