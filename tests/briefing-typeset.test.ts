// 出撃準備の文の組み直し（v0.13.5。ui/briefing-typeset・ui/briefing-wrap）: core/briefing の 6 行の字は 1 字も落ちず・増えず、画面の置き場（目的・成功・計器・敵の表・危険・一言の行）に分かれる。
// 13 任務 × 難易度 × 史実モード × 4 夜 × 見越し点の 4 つの状態 × 日本語と英語（tests/briefing-en-kit）。
import { describe, expect, it } from 'vitest';
import { getBriefingRecord } from '../src/config/briefing-data';
import { gameData } from '../src/config/game-data';
import type { BriefingRow } from '../src/core/briefing';
import { bareGroup, briefClauses, briefItems, briefTail, briefView, dirsOf, figureOf, moonGlyphOf, noteKindOf } from '../src/ui/briefing-typeset';
import { fitLines, wrapLines } from '../src/ui/briefing-wrap';
import { titleEm } from '../src/ui/title-layout';
import { RAID_EVENT_ID } from '../src/core/sortie';
import { briefingCasesEn } from './briefing-en-kit';
import { inkOf, shownText } from './briefing-layout-kit';

const cases = briefingCasesEn();
/** 字の多重集合（区切り「・ · 、 , ／ /」・括弧・空白を除く＝置き場が区切りの代わりになる字） */
function bag(s: string): string {
  return [...inkOf(s).replace(/[・·、,／/（）():]/g, '')].sort().join('');
}

describe('6 行の字が 1 字も落ちない・増えない', () => {
  it.each(['ja', 'en'] as const)('%s: 全部の夜', (lang) => {
    for (const c of cases) {
      const rows: BriefingRow[] = lang === 'en' ? c.rows : c.ja.rows;
      const v = briefView(rows);
      expect(bag(shownText(v)), `${c.id} hard ${c.hard} hist ${c.historical} seed ${c.seed} aim ${c.sorties}`).toBe(bag(rows.map((r) => r.text).join('')));
      expect(v.labels).toEqual(rows.map((r) => r.label));
    }
  });

  it('13 任務の全部で時計と燃料は計器に読める・魚雷は魚雷が主の任務だけ・距離の棒は jp_03 のほか 3 本（見える・静音・巡航の順。jp_02 は動く船体と航跡）', () => {
    for (const c of cases) {
      for (const rows of [c.rows, c.ja.rows]) {
        const v = briefView(rows);
        expect(v.clock && v.fuel, c.id).toBeTruthy();
        expect(v.weapon !== null, c.id).toBe(['us_01', 'us_02', 'us_04', 'us_05', 'us_06', 'jp_06'].includes(c.id));
        expect(v.bars.map((b) => b.kind), c.id).toEqual(c.id === 'jp_03' ? [] : ['see', 'quiet', 'cruise']);
        expect(v.skyLines.length > 0, c.id).toBe(c.id === 'jp_03');
        expect(v.from !== '', c.id).toBe(true);
        for (const b of v.bars) expect(b.m, c.id).toBeGreaterThan(0);
      }
      // 日本語と英語で同じ棒・同じ向き
      const [a, b] = [briefView(c.rows), briefView(c.ja.rows)];
      expect(a.bars.map((q) => [q.m, q.kind]), c.id).toEqual(b.bars.map((q) => [q.m, q.kind]));
      expect(dirsOf(a.from).sort(), c.id).toEqual(dirsOf(b.from).sort());
    }
  });

  it('敵の行と危険の項目は、記録の id と同じ数・同じ並び（艦影と印は id で選ぶ）', () => {
    for (const c of cases) {
      for (const rows of [c.rows, c.ja.rows]) {
        const v = briefView(rows);
        expect(v.enemy.length, c.id).toBe(c.enemyIds.length);
        expect(v.hazards.length, c.id).toBe(c.hazardIds.filter((h) => h !== RAID_EVENT_ID).length);
      }
    }
  });

  it('形に読めない句は消えずに一言の行へ（時計・燃料・武器のどれでも）', () => {
    const rows = cases[0]!.ja.rows.map((r) => ({ ...r }));
    rows[5]!.text = '夜明けの無い夜 ・ 燃料は満載 ・ 40mm 砲だけ ・ おまけの句';
    const v = briefView(rows);
    expect([v.clock, v.fuel, v.weapon]).toEqual([null, null, null]);
    expect(v.notes.slice(-4)).toEqual(['夜明けの無い夜', '燃料は満載', '40mm 砲だけ', 'おまけの句']);
    rows[2]!.text = '新月 ・ 何も見えない';
    expect(briefView(rows).skyLines).toEqual(['何も見えない']);
  });
});

describe('分け方の部品', () => {
  it('句は括弧の外の「 ・ 」「 · 」（後ろは空白か NBSP）、項目は括弧の外の「、」か「, 」、最後の括弧は入れ子ごと', () => {
    expect(briefClauses('新月 ・ 見える 900 m ・\u00a0レーダー（陸 ・ 海）')).toEqual(['新月', '見える 900 m', 'レーダー（陸 ・ 海）']);
    expect(briefClauses('New moon · Sight 900\u00a0m')).toEqual(['New moon', 'Sight 900\u00a0m']);
    expect(briefItems('港の空襲（予告、2 つ）、座礁')).toEqual(['港の空襲（予告、2 つ）', '座礁']);
    expect(briefItems('Storm, Harbor raid (warned, twice)')).toEqual(['Storm', 'Harbor raid (warned, twice)']);
    expect(briefTail('帰投（戦艦（2 隻）を見て）（北の輪）')).toEqual(['帰投（戦艦（2 隻）を見て）', '（北の輪）']);
    expect(briefTail('括弧で終わらない（本当）。')).toEqual(['括弧で終わらない（本当）。', '']);
    expect(bareGroup(' (home: blue ring, west)')).toBe('home: blue ring, west');
    expect(figureOf('夜明けまで 270 秒（昼の空は味方・敵は東へ退く）')).toEqual({ label: '夜明けまで', num: '270', unit: '秒', note: '（昼の空は味方・敵は東へ退く）' });
    expect(figureOf('4\u00a0torpedoes')).toEqual({ label: '', num: '4', unit: 'torpedoes', note: '' });
    expect(figureOf('機銃は艦に効かない')).toBeNull();
  });

  it('8 方位の語（長い語から）・一言の印・月の印', () => {
    expect(dirsOf('（北・東・北東から）').sort((a, b) => a - b)).toEqual([0, 45, 90]);
    expect(dirsOf('from the west and northwest').sort((a, b) => a - b)).toEqual([270, 315]);
    expect(dirsOf('南西に停泊')).toEqual([225]);
    expect(dirsOf('')).toEqual([]);
    expect(['レーダー 6000 m', 'Historical mode: no lead marker', '帰投の輪で待てる', '揚陸 110 秒', '出撃前: 異状なし', '機銃は艦に効かない', '魚雷は大発の下を抜ける', 'Torpedoes pass under barges', '機銃は輸送船に効く（魚雷でも）'].map(noteKindOf)).toEqual(['radar', 'marker', 'ring', 'unload', 'calm', 'mg', 'torp', 'torp', 'mg']);
    expect([moonGlyphOf('dark', false), moonGlyphOf('dark', true), moonGlyphOf('half', true), moonGlyphOf('day', true)]).toEqual(['dark', 'set', 'half', 'day']);
  });
});

describe('折り返し（ui/briefing-wrap）', () => {
  it('一番少ない行で、文節の切れ目を選び、数字・片仮名の語・英語の語・NBSP の組を割らない', () => {
    // 1 行目は読点で折る（字の詰まりより文の切れ目）
    expect(wrapLines('レーダーで捉え、戦艦を目で確かめて報告し、撃たれながら生きて帰れ', 20, 440)).toEqual(['レーダーで捉え、戦艦を目で確かめて報告し、', '撃たれながら生きて帰れ']);
    const goal = '東京急行の駆逐艦がビラへ向かい、揚げ終えると同じ海峡を全速で戻る。分隊の先頭の艇としてレーダーで捉えて雷撃し、進路をよけて生きて帰れ';
    for (let w = 300; w <= 700; w += 20) {
      const ls = wrapLines(goal, 24, w);
      expect(ls.join('')).toBe(goal);
      expect(ls.length).toBeLessThanOrEqual(Math.ceil((titleEm(goal) * 24) / w) + 1);
      for (const l of ls) expect(titleEm(l) * 24).toBeLessThanOrEqual(w);
      for (const l of ls.slice(1)) expect(l).not.toMatch(/^[、。ーァィゥェォッャュョっゃゅょ]/);
      expect(ls.some((l) => /レーダ$|レー$|レ$|ビ$/.test(l)), String(w)).toBe(false);
    }
    expect(wrapLines('at 4000\u00a0m from the ships', 20, 130).some((l) => l.endsWith('4000'))).toBe(false);
    expect(wrapLines('', 20, 100)).toEqual([]);
  });
  it('送り仮名・助詞・「っ」で割らない所を選び、だめなら（polish）字を 1〜2 px 小さくして折り直す。行の数は増やさない', () => {
    const goal = getBriefingRecord(gameData, 'jp_05', false).objective;
    const [a, b] = [fitLines(goal, 664, [[26, 35, 3]]), fitLines(goal, 664, [[26, 35, 3]], 0, 1, 2)];
    expect(a.lines[0]).toMatch(/航過のあと$/); // 26 px では「あと／も」でしか入らない
    expect(b.lines[0]).toMatch(/航過のあとも$/);
    expect([b.px < 26, b.px >= 24, b.lines.length, b.lh]).toEqual([true, true, a.lines.length, 35]);
    // 「戦っ／た」は、字を縮めても行が余らない幅（2 行にちょうど詰まる 1 つ）だけ
    const small = Array.from({ length: 26 }, (_, i) => fitLines('船団を護って戦った記録は見つかっていない。運べなかった荷は多い', 200 + i * 20, [[20, 26, 9]], 0, 1, 2).lines.slice(0, -1)).filter((ls) => ls.some((l) => /っ$/.test(l)));
    expect(small.length).toBeLessThanOrEqual(1);
  });
  it('字の段は収まる初めの物（最後の段は必ず使う）', () => {
    expect(fitLines('短い', 200, [[20, 26, 1], [16, 20, 2]]).px).toBe(20);
    expect(fitLines('とても長い文を狭い幅で折ると行が増える', 100, [[20, 26, 1], [16, 20, 2]]).px).toBe(16);
    expect(fitLines('', 100, [[20, 26, 1]]).h).toBe(0);
  });
});
