// 達成の表示（v0.9.0 IP2。ユーザーの言葉 2026-11-27「各シナリオとも、終了時、終了後にクリアしたのかどうかがよくわかりません。」）と史実モードのカスタムの印（IP1）:
// - Title の行の印の文の規則（ui/achieved-texts）と 2 段への分け方・置き方（遊べる 13 任務の本当の行 × 全部の形 × 論理幅 1,280〜1,584 で題・副題・状態「出撃準備 →」に重ならない）
// - Result の見出しの頭の語（任務達成／任務未達）と「達成の条件: …」の文（13 任務 × ハード。Briefing の「成功」と同じ文・食い違う us_02・jp_06 だけ achieve_ja）
// - 配線（ソース）: 見出しの色・未達の 1 行・Title の印とタブの数・HUD の「［史実・カスタム］」・達成の形のビット・?debug&achieved
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  RESULT_ACHIEVED_JA,
  RESULT_NOT_ACHIEVED_JA,
  TITLE_ACHIEVED_JA,
  titleTabAchievedJa,
} from '../src/config/achieved-config';
import { getBriefingRecord, missionAchieveJa } from '../src/config/briefing-data';
import { getMenuEntries, playableMissionIds } from '../src/config/campaign-data';
import { gameData } from '../src/config/game-data';
import { hasHardVariant } from '../src/config/mission-data';
import { HUD_CUSTOM_BADGE_JA, HUD_HIST_CUSTOM_BADGE_JA, RESULT_CUSTOM_TAG_JA } from '../src/config/store-layout-config';
import { BIT_HARD_HIST_DEFAULT, MASK_HIST_DEFAULT, achievedVariantBit } from '../src/core/achieved-record';
import { sortieAchieved } from '../src/core/store';
import { achievedMarkJa, titleMark } from '../src/ui/achieved-texts';
import { REASON_LABEL, RESULT_HISTORICAL_TAG_JA, resultConditionJa, resultHeadingJa } from '../src/ui/result-heading';
import { resultCustomTagJa } from '../src/ui/store-texts';
import { textWidthPx } from './pt-ui-kit';

const src = (f: string): string => readFileSync(join(__dirname, '..', 'src', f), 'utf8');
const bit = (hard: boolean, historical: boolean, custom: boolean): number => achievedVariantBit({ hard, historical, custom });
const P = bit(false, false, false), H = bit(true, false, false), S = bit(false, true, false), HS = bit(true, true, false);
const C = bit(false, false, true), HC = bit(true, false, true), SC = bit(false, true, true), HSC = bit(true, true, true);

describe('Title の行の印の文（achievedMarkJa。v0.9.0 IP3 で 1 つに）', () => {
  it('どの形で達成しても「✓ 達成」だけ（ハード・史実・カスタムの札は付けない）。達成していなければ \'\'', () => {
    expect(achievedMarkJa(0)).toBe('');
    for (let m = 1; m <= 255; m++) expect(achievedMarkJa(m), String(m)).toBe('✓ 達成');
    for (const bad of [256, 1.5, -1, NaN]) expect(achievedMarkJa(bad), String(bad)).toBe('');
    expect(TITLE_ACHIEVED_JA).toBe('✓ 達成');
    expect(titleTabAchievedJa('選択中', 3, 7)).toBe('選択中 ・ 達成 3/7');
    expect(titleTabAchievedJa('タップで切替', 0, 6)).toBe('タップで切替 ・ 達成 0/6');
  });
  it('IP2 の札の語と 2 段の分け方は消えた（死んだ語を残さない）', () => {
    const cfg = src('config/achieved-config.ts');
    for (const k of ['TITLE_ACHIEVED_HARD_JA', 'TITLE_ACHIEVED_HISTORICAL_JA', 'TITLE_ACHIEVED_CUSTOM_JA', 'TITLE_ACHIEVED_SEP_JA']) expect(cfg).not.toContain(k);
    expect(src('ui/achieved-texts.ts')).not.toContain('achievedMarkPiecesJa');
    expect(src('core/achieved-record.ts')).not.toContain('achievedMarkOf');
  });
});

describe('任務の札と中身の印（titleMark。v0.13.3 から札の ✓ と、選んだ任務の「✓ 達成」か金の杯の文）', () => {
  it('達成していない任務は文も杯も無し', () => {
    for (const hv of [true, false]) expect(titleMark(0, hv)).toEqual({ text: '', trophy: false });
  });
  it('杯は頑張った証の形だけ（IP4: ハードの違いのある任務はハード × 史実 × デフォルト・jp_02／jp_05 は史実 × デフォルト）。13 任務 × 全部の形', () => {
    let cases = 0;
    for (const campaign of ['us_pt', 'jp_hard']) {
      for (const e of getMenuEntries(gameData, campaign).entries) {
        const hv = hasHardVariant(gameData, e.id);
        for (let m = 1; m <= 255; m++) {
          cases++;
          expect(titleMark(m, hv), `${e.id} ${m}`).toEqual({ text: '✓ 達成', trophy: (m & (hv ? BIT_HARD_HIST_DEFAULT : MASK_HIST_DEFAULT)) !== 0 });
        }
      }
    }
    expect(cases).toBe(13 * 255);
    expect(titleMark(HS, true).trophy).toBe(true);
    expect(titleMark(S | P, true).trophy).toBe(false); // IP4: ハードの違いのある任務はノーマルの史実だけでは出ない
    expect(titleMark(S | P, false).trophy).toBe(true);
    expect(titleMark(HSC | P, true).trophy).toBe(false); // ハードの史実でもカスタム
    expect(titleMark(SC | HC | C | P | H, false).trophy).toBe(false);
  });
});

describe('Result の見出しの頭の語と達成の条件', () => {
  it('達成は「任務達成 — 」、未達は「任務未達 — 」（理由・夜明けの尾・ハード・史実・カスタムの印は同じ。順は ハード → 史実 → カスタム）', () => {
    expect([RESULT_ACHIEVED_JA, RESULT_NOT_ACHIEVED_JA]).toEqual(['任務達成', '任務未達']);
    for (const reason of Object.keys(REASON_LABEL) as (keyof typeof REASON_LABEL)[]) {
      const a = resultHeadingJa(true, reason, 12, true, true);
      const b = resultHeadingJa(false, reason, 12, true, true);
      expect(a).toBe(`任務達成 — ${REASON_LABEL[reason]}（夜明け後 12 秒）（ハード）${RESULT_HISTORICAL_TAG_JA}`);
      expect(b).toBe(a.replace('任務達成', '任務未達'));
    }
    const custom = { custom: { items: ['fuel_tank'] } };
    expect(resultHeadingJa(true, 'returned', NaN, true, true) + resultCustomTagJa(custom)).toBe('任務達成 — 帰投した（ハード）（史実）（カスタム）');
    expect(resultHeadingJa(false, 'returned', NaN, false, true) + resultCustomTagJa(custom)).toBe('任務未達 — 帰投した（史実）（カスタム）');
    expect(resultHeadingJa(false, 'returned', NaN, false, true) + resultCustomTagJa({})).toBe('任務未達 — 帰投した（史実）'); // 史実モードのデフォルトは今の印のまま
  });
  it('達成の規則は 1 つ（core/store の sortieAchieved）: 目的を果たして帰投。帰投だけ・目的だけ（沈んだ）は未達', () => {
    expect(sortieAchieved({ returned: true, objectiveDone: true })).toBe(true);
    expect(sortieAchieved({ returned: true, objectiveDone: false })).toBe(false);
    expect(sortieAchieved({ returned: false, objectiveDone: true })).toBe(false);
  });
  it('達成の条件の文: Briefing の「成功」の文（ハードの文があればそれ）と同じ 1 つの出どころ（v0.9.0 IP3 で us_02・jp_06 の success を達成の条件に）。13 任務 × ハードで空でなく 1 行に収まる', () => {
    const ids = [...playableMissionIds(gameData, 'us_pt'), ...playableMissionIds(gameData, 'jp_hard')];
    expect(ids).toHaveLength(13);
    for (const id of ids) {
      for (const hard of hasHardVariant(gameData, id) ? [false, true] : [false]) {
        const t = missionAchieveJa(gameData, id, hard);
        expect(t.length, `${id} ${hard}`).toBeGreaterThan(0);
        expect(t, `${id} ${hard}`).toBe(getBriefingRecord(gameData, id, hard).success);
        // 20 px の 1 行（論理幅 1,280 − 左右 24）に縮めずに収まる
        expect(textWidthPx(resultConditionJa(t), 20), `${id} ${hard}`).toBeLessThanOrEqual(1280 - 2 * 24);
      }
    }
    expect(missionAchieveJa(gameData, 'us_02')).toBe('駆逐艦を撃沈して帰投（ハードは2隻とも）。敵艦隊がいなくなれば帰投は不要');
    expect(missionAchieveJa(gameData, 'us_02', true)).toBe('駆逐艦を撃沈して帰投（ハードは2隻とも）。敵艦隊がいなくなれば帰投は不要');
    expect(missionAchieveJa(gameData, 'jp_06')).toBe('米駆逐艦を1隻撃沈して帰投。ハードは2隻のうち1隻で達成');
    expect(missionAchieveJa(gameData, 'jp_06', true)).toBe('米駆逐艦を1隻撃沈して帰投。ハードは2隻のうち1隻で達成');
    expect((gameData.missionsSeed.missions as readonly Record<string, unknown>[]).filter((m) => m['achieve_ja'] !== undefined)).toEqual([]); // IP2 の鍵は外した
    expect(src('config/briefing-data.ts')).not.toContain("m['achieve_ja']");
    expect(missionAchieveJa(gameData, 'jp_01', true)).toBe('大発3隻とも浜に届けて帰投。1隻でも失えば達成の点は無い');
    expect(missionAchieveJa(gameData, 'nope')).toBe('');
    expect(resultConditionJa('生還')).toBe('達成の条件: 生還');
    expect(resultConditionJa('')).toBe('');
  });
});

describe('配線（ソース）', () => {
  it('Result: 判定の語・線・金のボタンは達成で分け、未達だけ達成の条件の 1 行（v0.13.6: 達成は金・未達は赤。戦闘記録の見出しは今までの青と警告の色）', () => {
    const vd = src('ui/result-view-data.ts');
    expect(vd).toContain('const achieved = sortieAchieved(r);');
    expect(vd).toContain("cond: achieved ? '' : isEn() ? resultConditionEn(missionAchieveEn(base, id, hardV)) : resultConditionJa(missionAchieveJa(base, id, hardV)),"); // v0.11.0 S3b: 英語は Briefing の Success の文
    expect(src('ui/result-log.ts')).toContain('d.headLine, 24, d.achieved ? HOME_COLOR_TEXT : HUD_COLOR_WARN,');
    expect(src('ui/result-front.ts')).toContain("K.word[d.achieved ? 'achieved' : 'unmet']");
    const rs = src('scenes/result-scene.ts');
    expect(rs).toContain('skin: doc.achieved ? TITLE_SKIN_GOLD : TITLE_SKIN_GLASS'); // 任務一覧
    expect(rs).toContain('skin: doc.achieved ? TITLE_SKIN_GLASS : TITLE_SKIN_GOLD'); // もう一度
    expect(src('ui/rescue-result.ts')).toContain('return resultHeadingJa(sortieAchieved(m), m.reason,');
    expect(rs.split('\n').length).toBeLessThanOrEqual(301);
  });
  it('Title: 行ごとに印（達成していなければ何も作らない）・開いているタブの 2 行目に達成の数。記録は保存 ＋ ?debug&achieved（保存は変えない）', () => {
    const ts = src('scenes/title-scene.ts');
    expect(ts).toContain('this.achieved = shownAchievedRecord(data);');
    expect(ts).toContain('{ mask: (id) => this.achieved.get(id) ?? 0, hardVariant: (id) => hasHardVariant(data, id), next: titleNextIndex(ids, done) }');
    expect(ts).toContain('titleTabAchievedJa(c.id === selected.id ? TITLE_TAB_SELECTED_SUB_JA : TITLE_TAB_SUB_JA, achievedCount(this.achieved, own), own.length)');
    expect(ts.split('\n').length).toBeLessThanOrEqual(301);
    const tc = src('ui/title-cards.ts');
    expect(tc).toContain("if (m.text !== '') {");
    expect(tc).toContain('if (m.trophy) addTrophyImage(');
    const sl = src('systems/sortie-loadout.ts');
    expect(sl).toContain('if (dbg !== null) for (const d of dbg) for (const id of d.id === DEBUG_CUSTOM_ALL ? getStoreCatalogue(data).openMissionIds : [d.id]) addAchieved(rec, id, d.bit);');
    expect(src('config/debug-achieved.ts')).toContain("new URLSearchParams(window.location.search).get('achieved')");
  });
  it('達成の形: ハードはハードの違いのある任務だけ・史実モード・カスタム（任務の終わりの 1 回。Mission の endMission は変えない）', () => {
    const sl = src('systems/sortie-loadout.ts');
    expect(sl).toContain('const bit = achievedVariantBit({ hard: s.hard && hasHardVariant(base, s.missionId), historical: s.historical, custom: s.custom !== undefined });');
    expect(sl).toContain('recordStoreSortie(base, s.missionId, sortieAchieved(result), missionStorePoints(result, base), bit);');
    const ms = src('scenes/mission-scene.ts');
    expect(ms).toContain('recordSortieStore(result, base);');
    expect(ms).toContain('if (w.destroyers && !this.sortie.historical && !this.sortie.custom && recordsHitKpi(base, this.sortie.missionId)) result.kpi = recordKpi(base, result.shots);'); // KPI は史実・カスタムを数えないまま
    expect(ms.split('\n').length).toBeLessThanOrEqual(301);
  });
  it('HUD の印: 史実モードのカスタムは 1 つの文「［史実・カスタム］」。史実だけ・カスタムだけは今の文', () => {
    expect([HUD_HIST_CUSTOM_BADGE_JA, HUD_CUSTOM_BADGE_JA]).toEqual(['［史実・カスタム］', '［カスタム］']);
    expect(src('config/ui-config.ts')).toContain("export const HUD_HIST_BADGE_JA = '［史実］';");
    const hs = src('scenes/hud-scene.ts');
    // v0.11.0 S3a: 英語は pick で i18n/en/hud の HUD_BADGE_EN（日本語の側は同じ定数）
    expect(hs).toContain('if (this.historical) this.add.text(HUD_HIST_BADGE_X, HUD_MARGIN, this.sortie?.custom ? pick(HUD_HIST_CUSTOM_BADGE_JA, HUD_BADGE_EN.histCustom) : pick(HUD_HIST_BADGE_JA, HUD_BADGE_EN.hist), hudTextStyle(HUD_FONT_DEBUG_PX, HUD_COLOR_KPI))');
    expect(hs).toContain('else if (this.sortie?.custom) this.add.text(HUD_HIST_BADGE_X, HUD_MARGIN, pick(HUD_CUSTOM_BADGE_JA, HUD_BADGE_EN.custom), hudTextStyle(HUD_FONT_DEBUG_PX, HOME_COLOR_TEXT))');
  });
  it('史実モードはデフォルトに固定、の規則は無い（IP1）', () => {
    const cl = src('config/custom-loadout.ts');
    expect(cl).toContain('if (!c) return base;');
    expect(cl).not.toContain('sortie.historical');
    expect(src('systems/sortie-loadout.ts')).not.toContain('!historical');
    expect(src('core/store.ts')).toContain('return o.open && !o.raid && o.effectiveItems > 0;');
    expect(src('config/store-layout-config.ts')).not.toContain('史実モードはデフォルトのまま');
  });
});
