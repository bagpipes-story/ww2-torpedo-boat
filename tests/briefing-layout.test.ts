// 出撃準備の置き方（v0.13.5。ui/briefing-layout）: 13 任務 × 難易度 × 史実モード × 4 夜 × 見越し点の 4 つの状態 × 日本語と英語 × 論理幅 4 つ × 杯と装備の有り無しで、字が落ちず・はみ出さず・重ならない
// （破れの数え方は tests/briefing-layout-kit）。港内空襲の 2 択の夜（今は載せる任務が無い。道は残す）と静かな夜も全部の任務で。本当の字の幅の重なりは scripts/headless/en-sweep。
import { describe, expect, it } from 'vitest';
import { gameData, getRaidParams } from '../src/config/game-data';
import { getPrototypeMission, hasHardVariant } from '../src/config/mission-data';
import { BRF_BACK_W, BRF_BOTTOM, BRF_CONSOLE_STYLES, BRF_CTA_H, BRF_DENSITIES, BRF_M, BRF_RAIL_GAP, BRF_X } from '../src/config/briefing-layout-config';
import { getStoreCatalogue } from '../src/config/store-data';
import { BRIEF_TROPHY_HARD_JA } from '../src/config/trophy-config';
import { RAID_ALERT_JA, RAID_CALM_JA, RAID_DISPERSE, RAID_STAY, raidChoiceText, raidChoiceTextEn, raidOutcomeText, raidOutcomeTextEn, rollRaid, type RaidParams, type Sortie } from '../src/core/sortie';
import { BRIEF_LABELS_EN, BRIEF_TROPHY_EN, RAID_EN } from '../src/i18n/en/briefing';
import { briefLayout, type RaidTexts } from '../src/ui/briefing-layout';
import { torpedoesPerRow } from '../src/ui/briefing-layout-console';
import { briefingCasesEn } from './briefing-en-kit';
import { BRIEF_WIDTHS, inputOf, layoutProblems, missionLayoutJa, type LayoutCase } from './briefing-layout-kit';

const cases = briefingCasesEn();
const LANGS = ['ja', 'en'] as const;
type Lang = (typeof LANGS)[number];
type Night = (typeof cases)[number];
function caseOf(c: Night, lang: Lang, o: Partial<LayoutCase> = {}): LayoutCase {
  const en = lang === 'en';
  return { rows: en ? c.rows : c.ja.rows, title: en ? c.title : c.ja.title, note: en ? c.note : c.ja.note, noteLabel: en ? BRIEF_LABELS_EN.note : '史実', enemyIds: c.enemyIds, ...o };
}
const trophyOf = (lang: Lang): string => (lang === 'en' ? BRIEF_TROPHY_EN.hard : BRIEF_TROPHY_HARD_JA);
/** 見る夜: 同じ文の夜は 1 回（行と史実が同じなら置き方も同じ） */
const uniq = (lang: Lang, all: readonly Night[] = cases): Night[] => [...new Map(all.map((c) => [JSON.stringify([c.id, lang === 'en' ? c.rows : c.ja.rows, lang === 'en' ? c.note : c.ja.note]), c])).values()];

/** 港内空襲の値（risk_events の設計値。us_02 の艇） */
const RAID: RaidParams = getRaidParams(gameData, { ...getPrototypeMission(gameData, 'us_02'), hazards: ['harbor_fire_explosion'] })!;
function raidTexts(lang: Lang): RaidTexts {
  const s: Sortie = { ...rollRaid('us_02', 1, RAID, undefined, false, false), raid: true };
  const after = (choice: number, stayHit: boolean): string => (lang === 'en' ? raidOutcomeTextEn({ ...s, choice, stayHit }, RAID) : raidOutcomeText({ ...s, choice, stayHit }, RAID));
  const [a, b] = [RAID_DISPERSE, RAID_STAY].map((c) => (lang === 'en' ? raidChoiceTextEn(RAID, c) : raidChoiceText(RAID, c)));
  return { heads: [lang === 'en' ? RAID_EN.alert : RAID_ALERT_JA, after(RAID_DISPERSE, false), after(RAID_STAY, false), after(RAID_STAY, true)], titles: [a!.title, b!.title], subs: [a!.detail, b!.detail] };
}

describe('全部の夜が収まる', () => {
  it.each(LANGS)('%s: 杯と装備の有り無し × 4 つの幅', (lang) => {
    let n = 0;
    for (const c of uniq(lang)) {
      for (const W of BRIEF_WIDTHS) {
        for (const o of [{}, { trophy: trophyOf(lang), loadout: true }]) {
          const q = inputOf(caseOf(c, lang, o));
          expect(layoutProblems(briefLayout(W, q), q), `${c.id} hard ${c.hard} hist ${c.historical} seed ${c.seed} aim ${c.sorties}/${c.enabled} W ${W} ${JSON.stringify(o)}`).toEqual([]);
          n++;
        }
      }
    }
    expect(n).toBeGreaterThan(1000);
  });

  it.each(LANGS)('%s: ストアの品を全部積んだ夜（カスタム。燃料「42.5 gal」・魚雷 6 本＝計器の一番広い夜）', (lang) => {
    const all = uniq(lang, briefingCasesEn(getStoreCatalogue(gameData).items.map((i) => i.id)));
    expect(new Set(all.map((c) => c.id)).size).toBeGreaterThanOrEqual(7);
    for (const c of all) {
      for (const W of BRIEF_WIDTHS) {
        const q = inputOf(caseOf(c, lang, { loadout: true }));
        const l = briefLayout(W, q);
        expect(layoutProblems(l, q), `${c.id} hard ${c.hard} hist ${c.historical} seed ${c.seed} aim ${c.sorties}/${c.enabled} W ${W}`).toEqual([]);
      }
    }
  });

  it.each(LANGS)('%s: 港内空襲の 2 択の夜（警報の札が海図の所に入る）と、静かな夜（一言の行の最後に 1 項目）', (lang) => {
    const raid = raidTexts(lang);
    for (const c of cases.filter((q) => q.seed === 1 && q.sorties === 0)) {
      for (const W of BRIEF_WIDTHS) {
        const a = inputOf(caseOf(c, lang, { raid }));
        const l = briefLayout(W, a);
        expect(layoutProblems(l, a), `raid ${c.id} ${W}`).toEqual([]);
        expect([l.rail.chart, l.rail.raid !== null], c.id).toEqual([null, true]);
        const b = inputOf(caseOf(c, lang, { calm: lang === 'en' ? RAID_EN.calm : RAID_CALM_JA, trophy: trophyOf(lang) }));
        expect(layoutProblems(briefLayout(W, b), b), `calm ${c.id} ${W}`).toEqual([]);
      }
    }
  });

  it('2 択の札は、警報と選んだ後の答えのどれが入っても同じ高さ（選んでも何も動かない）', () => {
    for (const lang of LANGS) {
      const raid = raidTexts(lang);
      const one = briefLayout(1280, inputOf(caseOf(cases[0]!, lang, { raid }))).rail.raid!;
      expect(one.headH).toBeGreaterThanOrEqual(one.headLh);
      expect([one.a.h, one.a.w]).toEqual([one.b.h, one.b.w]);
      expect(one.a.y).toBe(one.headY + one.headH + 10);
      expect(one.subs.join('')).toContain('HP\u00a0−'); // 「HP −20」は割らない
    }
  });
});

describe('置き方の決め', () => {
  it('右の柱: 1280 で 300・1560 から 360。海図・敵の表・「出撃」は同じ幅で、下の端は 698。「← 任務一覧」は右上', () => {
    for (const W of BRIEF_WIDTHS) {
      const { l } = missionLayoutJa('us_05', true, W);
      const w = W === 1280 ? 300 : W >= 1560 ? 360 : l.rail.cta.w;
      expect([l.rail.cta.x, l.rail.cta.y, l.rail.cta.w, l.rail.cta.h]).toEqual([W - BRF_M - w, BRF_BOTTOM - BRF_CTA_H, w, BRF_CTA_H]);
      expect([l.rail.chart!.w, l.rail.enemy.box.w, l.rail.panel.y + l.rail.panel.h]).toEqual([w, w, l.rail.cta.y - BRF_RAIL_GAP]);
      expect(l.back).toEqual({ x: W - BRF_M - BRF_BACK_W, y: 16, w: BRF_BACK_W, h: 76 });
      expect(l.L).toBe(Math.round(Math.min(664, 0.475 * W)));
    }
  });
  it('日本語は 1560 で全部の任務が詰めの段 0〜3、目的は 22 px 以上（us_07 だけ 3 段目）。英語の 1280 も最後の予備の段は使わない', () => {
    for (const c of uniq('ja')) {
      const l = briefLayout(1560, inputOf(caseOf(c, 'ja', { trophy: trophyOf('ja') })));
      expect(l.left.level, c.id).toBeLessThanOrEqual(c.id === 'us_07' ? 3 : 1);
      expect(l.left.goal.px, c.id).toBeGreaterThanOrEqual(c.id === 'us_07' ? 22 : 24);
    }
    // 最後の段は予備（今の任務の夜では使わない＝英語の本文は 18 px 以上）
    for (const c of uniq('en')) expect(briefLayout(1280, inputOf(caseOf(c, 'en', { trophy: trophyOf('en'), loadout: true }))).left.level, c.id).toBeLessThan(BRF_DENSITIES.length - 1);
  });
  it('計器の字は場所があれば 18〜20 px（16〜17 px は詰まる任務だけ）。大きくするために左の列を詰めるのは、目的 26 → 24 px まで', () => {
    const small = BRF_CONSOLE_STYLES[BRF_CONSOLE_STYLES.length - 1]!;
    for (const W of [1280, 1560]) {
      const tight = new Set<string>();
      for (const c of uniq('ja', cases.filter((q) => q.sorties === 0))) {
        const l = briefLayout(W, inputOf(caseOf(c, 'ja')));
        if (l.console.style === small) tight.add(c.id);
        else expect(Math.min(l.console.notePx, l.console.history.px, l.console.style.cap + 1, l.console.style.bar + 1), `${c.id} ${W}`).toBeGreaterThanOrEqual(l.console.history.px === 17 ? 17 : 18);
      }
      expect([...tight], String(W)).toEqual(['jp_04']);
    }
    const { l } = missionLayoutJa('us_02', false, 1560);
    expect([l.console.notePx, l.console.history.px, l.console.style.cap, l.left.goal.px, l.left.level]).toEqual([20, 20, 18, 26, 0]);
  });
  it('英語の 1280 で溝が短くなる夜は「Spotted at」を 2 本の上の行に置き、3 本の差が見える長さ（130 px〜）を残す', () => {
    const c = cases.find((q) => q.id === 'us_02' && !q.hard)!;
    const { bars, style, figH } = briefLayout(1280, inputOf(caseOf(c, 'en'))).console;
    expect(bars.stacked).toBe(true);
    expect(bars.w).toBeGreaterThan(150);
    expect(bars.groupY - bars.ys[0]!).toBe(bars.ys[1]! - bars.groupY);
    expect(bars.ys[2]! + style.bar).toBeLessThanOrEqual(figH);
    expect(briefLayout(1560, inputOf(caseOf(c, 'en'))).console.bars.stacked).toBe(false);
  });
  it('装備のボタンは「出撃」のすぐ上（12 px）・同じ幅・高さ 80。出しても海図と敵の表は残る', () => {
    for (const W of BRIEF_WIDTHS) {
      const { l } = missionLayoutJa('us_04', false, W, undefined, { loadout: true });
      expect([l.rail.loadout.x, l.rail.loadout.w, l.rail.loadout.h, l.rail.cta.y - l.rail.loadout.y - l.rail.loadout.h]).toEqual([l.rail.cta.x, l.rail.cta.w, 80, 12]);
      expect(l.rail.chart).not.toBeNull();
    }
  });
  it('魚雷の印: 2 本は 1 行・4 本は 2 × 2・6 本は 3 × 2', () => {
    expect([1, 2, 3, 4, 5, 6].map(torpedoesPerRow)).toEqual([1, 2, 2, 2, 3, 3]);
  });
  it('題は左の列の頭（x 32）から・48 px まで。ハードの違いの無い任務もある（札の文は core/briefing の difficultyJa のまま）', () => {
    const { l } = missionLayoutJa('jp_05', false, 1280);
    expect(l.titlePx).toBe(48);
    expect(l.console.gauge.x).toBe(BRF_X);
    expect(hasHardVariant(gameData, 'jp_05')).toBe(false);
  });
});
