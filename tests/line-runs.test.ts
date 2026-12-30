// 上の 2 行の字の組み方（ui/line-runs。v0.13.20）: 札・語・数・危ない切れ端の分け方と、W 1280 で 16 px 以上に収める置き方。
import { describe, expect, it } from 'vitest';
import { TXT_AMBER, TXT_BLUE, TXT_IVORY, TXT_SOFT } from '../src/config/hud-ink-config';
import { TOP_LINE } from '../src/config/hud-sea-config';
import { LINE_EVENT, LINE_GUIDE, TONE_BAD, TONE_HOME, TONE_PLAIN, TONE_SLOW } from '../src/ui/line-level';
import { RICH_GAP, infoRuns, layoutRuns, runsText, taskRuns, type Measure } from '../src/ui/line-runs';
import { textWidthPx } from './pt-ui-kit';
import { TOP_LINE_ROOM_PX } from './top-line-kit';

const measure: Measure = (t, px) => textWidthPx(t, px);
const info = (s: string, tone = TONE_PLAIN, kind = LINE_GUIDE): ReturnType<typeof infoRuns> => infoRuns(s, TOP_LINE.px, kind, tone);
const LONG_JA = '大発が岸へ逃げる ・ 上陸まで 5 秒 ・ 沿岸砲の射界の中 ・ 浅瀬 250 m 減速';
const LONG_EN = 'Barge running for shore · 5 s to landing · Shore-gun arc · Shoal 250 m, slow';

describe('［任務］の行', () => {
  it('札（括弧も）・語・数・注に分ける。英語の札も同じ', () => {
    const ja = taskRuns('［任務］残存 18/18（6 隻で達成） ・ 隠れた 15', 20, 16, 'base', 'bright');
    expect(ja.map((r) => r.text)).toEqual(['［任務］', '残存 ', '18/18', '（6 隻で達成）', '隠れた ', '15']);
    expect(ja.map((r) => r.bold)).toEqual([false, false, true, false, false, true]);
    expect(ja.map((r) => r.color)).toEqual(['base', 'base', 'bright', 'base', 'base', 'bright']);
    expect(ja[3]!.a).toBeLessThan(ja[1]!.a);
    const en = taskRuns('[Mission] Kills 2/3 · Landed 1 · 3 left', 20, 16, 'base', 'bright');
    expect([en[0]!.text, en[0]!.px, en.filter((r) => r.bold).map((r) => r.text)]).toEqual(['[Mission]', 16, ['2/3', '1', '3']]);
  });
});

describe('知らせの行', () => {
  it('危ない切れ端が先頭に琥珀・ほかは柔らかい白（出来事は象牙色）。悪い知らせは「！」の切れ端が琥珀', () => {
    const r = info('射程まで 420 m ・ 沿岸砲！');
    expect(r.map((x) => [x.text, x.color])).toEqual([['沿岸砲！', TXT_AMBER], ['射程まで 420 m', TXT_SOFT]]);
    expect(info('敵機 4 機 接近', TONE_PLAIN, LINE_EVENT)[0]!.color).toBe(TXT_IVORY);
    expect(info('空襲！ 敵機 4 機 ・ 帰投を急げ', TONE_BAD).map((x) => x.color)).toEqual([TXT_AMBER, TXT_SOFT, TXT_SOFT]);
    expect(info('僚艇が遅れている ・ 減速して待て', TONE_BAD).map((x) => x.color)).toEqual([TXT_AMBER, TXT_SOFT]);
    expect(info('敵機 1200 m ・ 18 kt 以下に減速！', TONE_SLOW)[1]!.color).toBe(TXT_AMBER);
    expect(new Set(info('帰投せよ ・ 沿岸砲！', TONE_HOME).map((x) => x.color))).toEqual(new Set([TXT_BLUE]));
  });
  it('区切りは間 14 px ずつの細い線・「！」の後は間だけ。出している文は元の区切りで読める', () => {
    const r = info('爆弾投下！ 沿岸砲の射界 ・ 浅瀬 150 m 減速');
    expect(r.map((x) => [x.gap, x.rule])).toEqual([[0, false], [RICH_GAP.rule * 2 + 1, true], [RICH_GAP.rule * 2 + 1, true]]);
    expect(info('空襲！ 敵機 4 機')[1]).toMatchObject({ gap: RICH_GAP.bang, rule: false });
    expect(runsText(info('空襲！ 敵機 4 機 ・ 帰投を急げ'), ' ・ ')).toBe('空襲！ 敵機 4 機 ・ 帰投を急げ');
  });
});

describe('置き方', () => {
  it('入れば 1 段の等倍。少しだけ長い行は縮めて 1 段、もっと長ければ幅の近い 2 段（W 1280・札 3 列で 16 px 以上）', () => {
    for (const s of [LONG_JA, LONG_EN]) {
      const runs = info(s);
      const wide = layoutRuns(runs, 2000, measure, true);
      expect([wide.rows.length, wide.px]).toEqual([1, TOP_LINE.px]);
      expect(layoutRuns(runs, wide.w * 0.9, measure, true).rows.length).toBe(1);
      const lay = layoutRuns(runs, wide.w * 0.7, measure, true);
      expect(lay.rows.length).toBe(2);
      expect(Math.abs(lay.rows[0]!.w - lay.rows[1]!.w)).toBeLessThan(200);
      const narrow = layoutRuns(runs, TOP_LINE_ROOM_PX, measure, true);
      expect(narrow.w).toBeLessThanOrEqual(TOP_LINE_ROOM_PX + 0.5);
      expect(narrow.px).toBeGreaterThanOrEqual(16);
    }
  });
  it('切るのは切れ目だけ・2 段目の頭に線も間も付かない・札は 16 px より縮まない', () => {
    const lay = layoutRuns(info(LONG_JA), 420, measure, true);
    expect(lay.rows[1]!.runs[0]).toMatchObject({ x: 0, gap: 0 });
    const task = layoutRuns(taskRuns('［任務］乗せている 19/20 ・ 渡した 60/40 ・ 帰投で達成 ・ 海に 60', 20, 16, 'a', 'b'), 560, measure);
    expect(task.rows).toHaveLength(1);
    expect(task.w).toBeLessThanOrEqual(560.5);
    expect(task.rows[0]!.runs[0]!.px).toBe(16);
  });
});
