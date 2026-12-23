// Result の文書（v0.13.6。ui/result-doc・ui/result-view-data）: 今の関数が組んだ行を区切りで切るだけ＝つなぐと元の行（1 字も足さない・落とさない）・升の和は得点の合計・
// v0.13.5 までの Result が出していた行はどれも表の面か戦闘記録に出る。13 任務 × 帰投・喪失 × 日英 × ハード・史実・カスタム × 全部の終わりの理由と、一番行の多い夜。
import { afterEach, describe, expect, it } from 'vitest';
import { missionAchieveEn, missionAchieveJa } from '../src/config/briefing-data';
import { playableMissionIds } from '../src/config/campaign-data';
import { gameData, getScoringParams } from '../src/config/game-data';
import { hasHardVariant } from '../src/config/mission-data';
import { getStoreCatalogue, storeItemById } from '../src/config/store-data';
import { rewardResultJa } from '../src/config/trophy-config';
import { computeScore } from '../src/core/scoring';
import { sortieAchieved } from '../src/core/store';
import { setLang } from '../src/i18n/lang';
import { missionScoreInput } from '../src/systems/mission-score';
import type { MissionResult } from '../src/ui/mission-result';
import { resultBodyLines } from '../src/ui/result-body';
import { resultBodyLinesEn } from '../src/ui/result-body-en';
import { bare, joinHead, joinPoints, splitBody, splitGauge, splitHead, splitPoints, splitScore, splitStatus } from '../src/ui/result-doc';
import { REASON_LABEL, resultConditionEn, resultConditionJa } from '../src/ui/result-heading';
import { resultColumn, resultStoreLines } from '../src/ui/result-layout';
import { resultLog } from '../src/ui/result-log-layout';
import { resultHeadLineJa, resultPointsLineJa, resultScoreLineJa, resultTailRowsJa } from '../src/ui/result-lines';
import { resultHeadLineEn, resultPointsLineEn, resultScoreLineEn, resultTailRowsEn } from '../src/ui/result-lines-en';
import { resultTrophyEn, resultTrophyJa } from '../src/ui/result-trophy';
import { buildResultDoc, type ResultDoc } from '../src/ui/result-view-data';
import { rewardResultEn } from '../src/ui/store-texts';
import { jaWidthPx } from '../src/ui/evac-text';
import { NIGHT_IDS, NIGHT_MODES, busiest, marked, night, resultTailLinesEn, resultTailLinesJa } from './result-nights-kit';

afterEach(() => setLang('ja'));
const m = (text: string, px: number): number => jaWidthPx(text, px);
const REASONS = Object.keys(REASON_LABEL) as MissionResult['reason'][];

/** v0.13.5 の scenes/result-scene の create が上から並べた行（同じ関数・同じ順） */
function oldLines(r: MissionResult, en: boolean): { head: string; cond: string; trophy: string; body: string[]; score: string; points: string; reward: string; tail: string[]; seed: string } {
  const id = r.sortie.missionId;
  const hasHard = hasHardVariant(gameData, id);
  const hardV = r.sortie.hard && hasHard;
  const ach = sortieAchieved(r);
  const sp = getScoringParams(gameData);
  const score = computeScore(missionScoreInput(r), sp);
  const rewards = r.store?.rewards ?? [];
  return {
    head: en ? resultHeadLineEn(r, ach, hardV) : resultHeadLineJa(r, ach, hardV),
    cond: ach ? '' : en ? resultConditionEn(missionAchieveEn(gameData, id, hardV)) : resultConditionJa(missionAchieveJa(gameData, id, hardV)),
    trophy: en ? resultTrophyEn(ach, r.sortie, hasHard) : resultTrophyJa(ach, r.sortie, hasHard),
    body: (en ? resultBodyLinesEn(r, hardV) : resultBodyLines(r, hardV)).map((l) => l.text),
    score: en ? resultScoreLineEn(r, score) : resultScoreLineJa(r, score),
    points: en ? resultPointsLineEn(r, score, sp) : resultPointsLineJa(r, score, sp),
    reward: rewards.length === 0 ? '' : en ? rewardResultEn(rewards) : rewardResultJa(rewards.map((x) => storeItemById(getStoreCatalogue(gameData), x)?.nameJa ?? x)),
    tail: en ? resultTailLinesEn(r, score, sp) : resultTailLinesJa(r, score, sp),
    seed: `seed ${r.seed}`,
  };
}

/** 折り返しが落とす字（行の終わりの空白と区切り）を除いた字の並び */
const letters = (s: string): string => s.replace(/[\s\u00a0・·／]/g, '');
/** 置いた後の戦闘記録の行（折った行をつなぐ） */
function shownInLog(d: ResultDoc, W: number): string[] {
  const l = resultLog(W, d, m);
  return [...l.night, ...l.record].map((r) => letters(r.lines.join(''))).concat(l.bands.map((b) => letters(`${b.band.band}: ${b.band.tonight}${b.band.career}`)));
}

function check(r: MissionResult, en: boolean, label: string): ResultDoc {
  setLang(en ? 'en' : 'ja');
  const d = buildResultDoc(r, gameData);
  const o = oldLines(r, en);
  const sep = en ? ' · ' : ' ・ ';
  // 切った物をつなぐと元の行
  expect(joinHead(d.head), label).toBe(o.head);
  expect(d.headLine, label).toBe(o.head);
  expect(joinPoints(d.points, sep), label).toBe(o.points);
  expect(`${d.scoreLabel} ${d.total}${d.store ? sep : ''}${d.store}`, label).toBe(o.score);
  expect((d.state ? `${d.state}   ` : '') + d.boat.text, label).toBe(o.tail[0]);
  // 升の和が合計（数え上げが作り物でない）
  expect(d.points.reduce((a, p) => a + p.value, 0), label).toBe(d.total);
  // 達成・未達の語・条件・杯・ご褒美・種はそのまま表の面に
  expect(d.head.word.length, label).toBeGreaterThan(3);
  expect(d.head.reason, label).not.toBe('');
  expect([d.cond, d.trophy, d.reward, d.seed], label).toEqual([o.cond, o.trophy, o.reward, o.seed]);
  // 本文と得点の後の行は、どれも戦闘記録に 1 回ずつ（文の置き方の後の字の並びで比べる）
  for (const W of [1280, 1560]) {
    const shown = shownInLog(d, W);
    const want = [...o.body.map(letters), ...o.tail.slice(1).map(letters), letters(d.boat.text), ...(d.state ? [letters(d.state)] : [])];
    expect([...shown].sort(), label).toEqual([...want].sort());
  }
  return d;
}

describe('切る・つなぐ（ui/result-doc）', () => {
  it('見出し: 語・理由・秒の札・印。理由の中の括弧と「 — 」は切らない', () => {
    const tails = ['（カスタム）', '（史実）', '（ハード）'];
    expect(splitHead('任務達成 — 帰投した（夜明け後 5 秒）（ハード）（史実）（カスタム）', tails)).toEqual({ word: '任務達成', reason: '帰投した', when: '（夜明け後 5 秒）', marks: ['（ハード）', '（史実）', '（カスタム）'] });
    expect(splitHead('任務達成 — 敵艦隊なし（制空権下・帰投不要）', tails)).toEqual({ word: '任務達成', reason: '敵艦隊なし（制空権下・帰投不要）', when: '', marks: [] });
    expect(splitHead('Mission incomplete — Sunk by heavy seas (hull broken) (dawn +12\u00a0s) (Hard)', [' (Custom)', ' (Hist.)', ' (Hard)'])).toEqual({ word: 'Mission incomplete', reason: 'Sunk by heavy seas (hull broken)', when: ' (dawn +12\u00a0s)', marks: [' (Hard)'] });
    expect(bare('（夜明け後 ×0.9）') + bare(' (Hard)')).toBe('夜明け後 ×0.9Hard');
  });
  it('得点の項・スコア・状況・艇の様子。形の違う行でも落ちない（結果の画面が開かなくならない）', () => {
    expect(splitPoints('帰投 630（夜明け後 ×0.9） ・ 残った艇 210（7 隻 × 30）', ' ・ ')).toEqual([{ label: '帰投', value: 630, note: '（夜明け後 ×0.9）' }, { label: '残った艇', value: 210, note: '（7 隻 × 30）' }]);
    expect(splitPoints('数の無い項', ' ・ ')).toEqual([{ label: '数の無い項', value: 0, note: '' }]);
    expect(splitScore('スコア 1328 ・ ストア +1,383（計 12,410 点）')).toEqual({ label: 'スコア', store: 'ストア +1,383（計 12,410 点）' });
    expect([splitScore('Score 0'), splitScore('？')]).toEqual([{ label: 'Score', store: '' }, { label: '？', store: '' }]);
    expect(splitStatus('艦隊: 撃沈 1/7   帰投: なし   艇 HP 0 / 100   乗員 4/14   燃料 82%（初発射時 97%）   40 秒')).toEqual({ state: '艦隊: 撃沈 1/7   帰投: なし', hp: '艇 HP 0 / 100', crew: '乗員 4/14', fuel: '燃料 82%（初発射時 97%）', secs: '40 秒' });
    expect([splitGauge('艇 HP 92 / 100'), splitGauge('HP 92/100'), splitGauge('？')]).toEqual([['艇 HP', '92 / 100'], ['HP', '92/100'], ['', '？']]);
  });
  it('本文: KPI の色の行と距離帯は「くわしい記録」、ほかは「任務の経過」。点の数は 命中（不発を除く）・不発・外れ', () => {
    const b = splitBody([{ text: '命中 2', color: '#w' }, { text: '発射なし', color: undefined }, { text: '400-800yd: 2 / 3（不発 1）   通算 7/11 = 64%（目標 45〜55%）', color: undefined }, { text: '通算 = 累計', color: '#k' }, { text: 'レーダー: …', color: '#k' }], [{ band: '400-800yd', shots: 3, hits: 2, duds: 1 }], '#k', '#w');
    expect(b.night).toEqual([{ kind: 'lead', text: '命中 2', strong: true }, { kind: 'fact', text: '発射なし', strong: false }]);
    expect(b.bands).toEqual([{ band: '400-800yd', tonight: '2 / 3（不発 1）', career: '通算 7/11 = 64%（目標 45〜55%）', hits: 1, duds: 1, misses: 1, tally: [7, 11, 64, 45, 55] }]);
    expect(b.record).toEqual([{ kind: 'legend', text: '通算 = 累計' }, { kind: 'record', text: 'レーダー: …' }]);
  });
});

describe('13 任務の文書（ui/result-view-data）', () => {
  it('材料は 13 任務の帰投と喪失', () => {
    expect([...NIGHT_IDS].sort()).toEqual([...playableMissionIds(gameData, 'us_pt'), ...playableMissionIds(gameData, 'jp_hard')].sort());
  });
  it('帰投・喪失 × 日英 × ハード・史実・カスタムの 8 つの形: つなぐと元の行・升の和 = 合計・どの行も表の面か戦闘記録に出る', () => {
    let n = 0;
    for (const id of NIGHT_IDS) for (const mode of NIGHT_MODES) for (const en of [false, true]) for (let k = 0; k < 8; k++) {
      const d = check(marked(night(id, mode), (k & 1) > 0, (k & 2) > 0, (k & 4) > 0), en, `${id} ${mode} ${en ? 'en' : 'ja'} ${k}`);
      expect(d.head.marks.length).toBe((hasHardVariant(gameData, id) ? k & 1 : 0) + ((k & 2) >> 1) + ((k & 4) >> 2));
      n++;
    }
    expect(n).toBe(13 * 2 * 2 * 8);
  });
  it('全部の終わりの理由（14）× 夜明けの前と後 × 達成と未達でも同じ', () => {
    for (const id of NIGHT_IDS) for (const en of [false, true]) for (const reason of REASONS) for (const after of [false, true]) {
      const returned = reason === 'returned' || reason === 'cleared';
      const r = Object.assign(night(id, returned ? 'ret' : 'lost'), { reason, returned, objectiveDone: after });
      Object.assign(r.dawn, { reached: after, caughtOutside: after, daylightS: after ? 12 : 0 });
      const d = check(r, en, `${id} ${reason} ${after} ${en}`);
      expect(d.achieved, `${id} ${reason}`).toBe(sortieAchieved(r));
      expect(d.near === '', `${id} ${reason}`).toBe(returned || r.evac !== undefined);
    }
  });
  it('一番行の多い夜（日英・帰投と喪失の材料から）でも同じ', () => {
    for (const id of NIGHT_IDS) for (const mode of NIGHT_MODES) for (const en of [false, true]) check(busiest(id, mode, en), en, `${id} ${mode} ${en} busiest`);
  });
  it('得点の後の行の種類（絵と色）は日英で同じ並び。来なかった行だけ quiet', () => {
    const sp = getScoringParams(gameData);
    for (const id of NIGHT_IDS) for (const mode of NIGHT_MODES) for (const big of [false, true]) {
      const r = big ? busiest(id, mode, false) : night(id, mode);
      const score = computeScore(missionScoreInput(r), sp);
      const ja = resultTailRowsJa(r, score, sp);
      const en = resultTailRowsEn(r, score, sp);
      expect(ja.map((l) => [l.kind, l.quiet === true]), id).toEqual(en.map((l) => [l.kind, l.quiet === true]));
      expect(ja[0]!.kind).toBe('status');
      for (const l of ja) if (l.quiet) expect(l.text).toMatch(/来ず$|入らず$/);
      if (r.friendlyEnabled) expect(ja.find((l) => l.kind === 'friendly')!.quiet === true, id).toBe(r.friendlyPhase === 0);
    }
  });
  it('表の面: 達成は条件なし・未達は杯なし。頭の行・艦の行・帰投地点まで は戦闘記録にもある。ストアの行を折っても字は落ちない', () => {
    for (const id of NIGHT_IDS) for (const en of [false, true]) for (const mode of NIGHT_MODES) {
      setLang(en ? 'en' : 'ja');
      const d = buildResultDoc(mode === 'ret' ? marked(night(id, mode), true, true, false) : busiest(id, mode, en), gameData);
      expect(d.achieved ? d.cond : d.trophy, id).toBe('');
      expect(d.night[0]!.text).toBe(d.lead);
      const column = resultColumn(d, m);
      expect(letters(column.reason.map((x) => x.text).join(''))).toBe(letters(d.head.reason));
      const front = letters(column.lines.map((l) => l.text).join(''));
      if (column.dropped === 0) expect(front, id).toBe(letters(d.cond + d.lead + d.state + d.near));
      expect(letters(resultStoreLines(d.store, m).lines.join('')), id).toBe(letters(d.store));
    }
  });
  it('艇の様子: 全員無事は帰投した夜だけ・燃料は % まで・乗員の数は材料のまま', () => {
    for (const id of NIGHT_IDS) for (const mode of NIGHT_MODES) {
      const r = night(id, mode);
      const g = buildResultDoc(r, gameData).gauge;
      expect(g.safe, `${id} ${mode}`).toBe(r.returned && !r.evac && r.crewAlive === r.crewTotal);
      expect([g.hpText, g.crewText, g.fuelText], id).toEqual([`${Math.ceil(r.hpLeft)} / ${r.hpMax}`, `${r.crewAlive}/${r.crewTotal}`, `${r.fuelLeftPct}%`]);
      expect([g.hpLabel, g.crewLabel, g.fuelLabel]).toEqual(['艇 HP', '乗員', '燃料']);
    }
  });
});
