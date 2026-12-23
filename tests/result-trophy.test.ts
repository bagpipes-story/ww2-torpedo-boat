// Result の杯（v0.9.0 IP5。ユーザーの言葉 2026-11-28「「ハード・史実・装備デフォルトで達成」と表示されるようにしてください。（任務終了時の画面も同じ）」）:
// - core/achieved-record の sortieTrophy: 8 つの形 × ハードの違いの有無 × 達成／未達。杯はハードの違いのある任務はハード・史実・デフォルトだけ、無い任務（jp_02・jp_05）は史実・デフォルト（ハードでも）
// - ui/result-trophy の文は Briefing と同じ・置き方（v0.13.6 から理由の下の札）・幅（左の列の内）・配線（ソース）
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { briefTrophyJa } from '../src/config/trophy-config';
import { RESULT_UI as U } from '../src/config/result-layout-config';
import { BRIEF_TROPHY_EN } from '../src/i18n/en/briefing';
import { setLang } from '../src/i18n/lang';
import { jaWidthPx } from '../src/ui/evac-text';
import { resultColumn } from '../src/ui/result-layout';
import { buildResultDoc } from '../src/ui/result-view-data';
import { gameData } from '../src/config/game-data';
import { hasHardVariant } from '../src/config/mission-data';
import { getStoreCatalogue } from '../src/config/store-data';
import { sortieTrophy } from '../src/core/achieved-record';
import { textWidthPx } from './pt-ui-kit';
import { marked, night } from './result-nights-kit';

const src = (f: string): string => readFileSync(join(__dirname, '..', 'src', f), 'utf8');

describe('sortieTrophy（この出撃の形が頑張った証か）', () => {
  it('8 つの形 × ハードの違いの有無: 達成した出撃だけ。ハードの違いのある任務はハード・史実・デフォルトだけ、無い任務は史実・デフォルト（ハードも）', () => {
    for (const hardVariant of [true, false])
      for (const hard of [false, true])
        for (const historical of [false, true])
          for (const custom of [false, true]) {
            const want = historical && !custom && (hard || !hardVariant);
            const tag = `hv=${hardVariant} hard=${hard} hist=${historical} custom=${custom}`;
            expect(sortieTrophy(true, { hard, historical, custom }, hardVariant), tag).toEqual(want ? { hard: hardVariant } : null);
            expect(sortieTrophy(false, { hard, historical, custom }, hardVariant), tag).toBeNull();
          }
  });
  it('13 任務: jp_02・jp_05 だけハードの違いが無い（語は「史実・装備デフォルトで達成」）', () => {
    const ids = getStoreCatalogue(gameData).openMissionIds;
    expect(ids.length).toBe(13);
    expect(ids.filter((id) => !hasHardVariant(gameData, id))).toEqual(['jp_02', 'jp_05']);
    for (const id of ids) {
      const t = sortieTrophy(true, { hard: true, historical: true, custom: false }, hasHardVariant(gameData, id))!;
      expect(briefTrophyJa(t.hard), id).toBe(id === 'jp_02' || id === 'jp_05' ? '史実・装備デフォルトで達成' : 'ハード・史実・装備デフォルトで達成');
    }
  });
});

describe('Result の杯の置き方（ui/result-layout。v0.13.6）', () => {
  it('達成の夜は理由の下に杯の札（杯 48 px と文 22 px）: 列の幅の内・下の行と重ならない。未達の夜には場所も取らない', () => {
    for (const en of [false, true]) for (const id of ['us_02', 'us_07', 'jp_02', 'jp_05']) {
      setLang(en ? 'en' : 'ja');
      const r = Object.assign(marked(night(id, 'ret'), true, true, false), { returned: true, objectiveDone: true, reason: 'returned' });
      const d = buildResultDoc(r, gameData);
      expect(d.trophy, id).toBe(en ? (id === 'jp_02' || id === 'jp_05' ? BRIEF_TROPHY_EN.plain : BRIEF_TROPHY_EN.hard) : briefTrophyJa(id !== 'jp_02' && id !== 'jp_05'));
      const c = resultColumn(d, jaWidthPx);
      expect(c.trophyY).toBeGreaterThan(c.reason[c.reason.length - 1]!.y + c.reasonPx);
      expect(c.lines[0]!.y).toBeGreaterThanOrEqual(c.trophyY + U.TROPHY_H);
      expect(textWidthPx(d.trophy, U.TROPHY_PX) + 76).toBeLessThanOrEqual(U.COL);
      const lost = buildResultDoc(night(id, 'lost'), gameData);
      expect([lost.trophy, resultColumn(lost, jaWidthPx).trophyY], id).toEqual(['', 0]);
    }
    setLang('ja');
  });
});

describe('配線（ソース）', () => {
  it('Result: 文は ui/result-view-data（英語は Briefing と同じ語）・杯の絵は達成の文がある時だけ 1 つ。300 行以内', () => {
    expect(src('ui/result-view-data.ts')).toContain('trophy: isEn() ? resultTrophyEn(achieved, r.sortie, hasHard) : resultTrophyJa(achieved, r.sortie, hasHard),'); // v0.11.0 S3b: 英語は Briefing と同じ語
    const f = src('ui/result-front.ts');
    expect(f.indexOf('this.cup = addTrophyImage(')).toBeGreaterThan(f.indexOf('if (d.trophy) {'));
    expect(f.match(/addTrophyImage\(/g)?.length).toBe(1);
    expect(src('ui/result-trophy.ts')).toContain('return t ? briefTrophyJa(t.hard) : \'\';');
    for (const x of ['scenes/result-scene.ts', 'ui/result-front.ts', 'ui/result-view-data.ts']) expect(src(x).split('\n').length, x).toBeLessThanOrEqual(301);
  });
});
