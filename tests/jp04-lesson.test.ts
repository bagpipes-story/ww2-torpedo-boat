// jp_04 の教え「輸送船から離れて戦え」（v0.6.9 S4a。spec-v069 R12）: 目的（missions_seed の objective・hard の objective_ja）と「条件」の句（core/briefing の landingBriefingJa。
// S7 から briefingNumbers の landingJa を briefingRows が条件の行に足す）が同じ句で言う。行の数と収まりは v0.13.5 の出撃準備の置き方（tests/briefing-layout-kit。前は 24 px・1,056 px の 2 行と 3 行）で見る。
import { describe, expect, it } from 'vitest';
import { getBriefingRecord, enemyNameJa, riskLabelJa } from '../src/config/briefing-data';
import { gameData } from '../src/config/game-data';
import { LANDING_FIGHT_AWAY_JA, LANDING_RING_WAIT_JA, briefingRows, landingBriefingJa } from '../src/core/briefing';
import { briefingNumbers, buildWorldSetup } from '../src/systems/world-setup';
import { BRIEF_WIDTHS, layoutProblems, missionLayoutJa } from './briefing-layout-kit';

type Rec = Record<string, unknown>;
const M = (gameData.missionsSeed.missions as unknown as Rec[]).find((m) => m['id'] === 'jp_04')!;
const HARD = (M['v0_1_prototype'] as Rec)['hard'] as Rec;

describe('R12 の教え「輸送船から離れて戦え」', () => {
  it('目的（ノーマル・ハード）と条件の句が同じ句を含む', () => {
    expect(LANDING_FIGHT_AWAY_JA).toBe('輸送船から離れて戦え');
    for (const obj of [String(M['objective']), String(HARD['objective_ja'])]) expect(obj).toContain(`${LANDING_FIGHT_AWAY_JA}。生きて帰れ`);
    expect(landingBriefingJa(140, 2)).toBe('帰投の輪で待てる ・ 揚陸 140 秒（被雷 2 で沈む。輸送船から離れて戦え。米PTの魚雷も自艇の下を抜ける）'); // S7: 「魚雷 2 本で沈む」→「被雷 2 で沈む」（下の余白の検査）
    expect(LANDING_RING_WAIT_JA).toBe('帰投の輪で待てる'); // R14 A5: 揚陸の決着の前に輪に入っても終わらない（HUD の輪の中の行・燃料少の後ろと同じ事）
    expect(landingBriefingJa(139.6, 1)).toContain('揚陸 140 秒（被雷 1 で沈む。');
  });
  it('目的は半角スペースを含まず（数と単位の間はノーブレークスペース＝「900 m」で折れない）、出撃準備で 24 px 以上・4 行の内', () => {
    for (const [obj, hard] of [[String(M['objective']), false], [String(HARD['objective_ja']), true]] as const) {
      expect(obj).not.toContain(' ');
      expect(getBriefingRecord(gameData, 'jp_04', hard).objective).toBe(obj);
      for (const W of BRIEF_WIDTHS) {
        const { l, q } = missionLayoutJa('jp_04', hard, W);
        expect(layoutProblems(l, q), `${hard} ${W}`).toEqual([]);
        expect(l.left.goal.px, `${hard} ${W}`).toBeGreaterThanOrEqual(24);
        expect(l.left.goal.lines.length, `${hard} ${W}`).toBeLessThanOrEqual(4);
        expect(l.left.goal.lines.some((t) => t.includes('900\u00a0m')), `${hard} ${W}`).toBe(true);
      }
    }
  });
  it('条件の行（S7: briefingNumbers の landingJa を briefingRows が最後に「 ・」＋ノーブレークスペースで足す）。画面では「帰投の輪で待てる」と「揚陸 110 秒（…）」が一言の行の別々の項目で、一言の行は 2 行の内', () => {
    for (const hard of [false, true]) {
      const s = buildWorldSetup(gameData, 'jp_04', { hard });
      const rec = { ...getBriefingRecord(gameData, 'jp_04', hard), hazardIds: s.hazardsTonight, absentHazardIds: s.absentHazards };
      const n = briefingNumbers(s);
      const L = s.landing!.params;
      expect(n.landingJa).toBe(landingBriefingJa(L.unloadS, L.hitsToSink));
      const line = briefingRows(rec, n, (e) => enemyNameJa(gameData, e), (h) => riskLabelJa(gameData, h))[5]!.text;
      const tail = ` ・ ${landingBriefingJa(L.unloadS, L.hitsToSink)}`;
      expect(line.endsWith(tail), line).toBe(true);
      const { landingJa: _omit, ...without } = n;
      const now = briefingRows(rec, without, (e) => enemyNameJa(gameData, e), (h) => riskLabelJa(gameData, h))[5]!.text;
      expect(now + tail).toBe(line);
      for (const W of BRIEF_WIDTHS) {
        const { l } = missionLayoutJa('jp_04', hard, W, '');
        const notes = l.console.notes;
        const texts = notes.map((c) => c.text);
        expect(texts, `${hard} ${W}`).toContain(LANDING_RING_WAIT_JA); // R14 A5 の帰投の句は 1 つの項目
        expect(texts.some((t) => t.replace(/\u00a0/g, ' ').startsWith('揚陸 110 秒（被雷 2 で沈む。')), `${hard} ${W}`).toBe(true);
        expect(new Set(notes.map((c) => c.y)).size, `${hard} ${W}`).toBeLessThanOrEqual(2);
      }
    }
  });
});

describe('Briefing の史実メモ（S7。v0.13.5 から計器の下）', () => {
  it('ノーマル・ハードとも半角スペースを含まず（「米PT 2隻」「約900 m」はノーブレークスペース＝語で折れて短い行を作らない）、どの幅でも 17 px 以上で 3 行の内', () => {
    for (const hard of [false, true]) {
      const note = String(hard ? HARD['note_ja'] : M['briefing_note_ja']);
      expect(note).not.toContain(' ');
      expect(getBriefingRecord(gameData, 'jp_04', hard).noteJa).toBe(note);
      for (const W of BRIEF_WIDTHS) {
        const h = missionLayoutJa('jp_04', hard, W).l.console.history;
        expect([h.px >= 17, h.lines.length <= 3], `${hard} ${W}`).toEqual([true, true]);
      }
    }
  });
});
