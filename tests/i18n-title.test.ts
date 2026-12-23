// v0.11.0 S1（英語版の Title）: 英語の文が漢字・かなを持たず、ボタンと行に収まる（縮めても 0.8 倍以上・字は 16 px 以上＝CLAUDE.md §2「言語（英語版）」）。
// 幅は Menlo の見積もり（半角 0.602 em・それ以外 1 em＝tests/pt-ui-kit の textWidthPx）。日本語の Title は今の文のまま（tests/i18n-literals・画面の A/B）。
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import { getCampaigns, getMenuEntries } from '../src/config/campaign-data';
import { LANG_BUTTON_PAD_X, LANG_BUTTON_SUB_PX, LANG_BUTTON_TITLE_PX } from '../src/config/lang-config';
import { TITLE_RAID_PX, TITLE_RAID_SUB_PX } from '../src/config/raid-menu-config';
import { TITLE_STORE_PX, TITLE_STORE_SUB_PX } from '../src/config/store-layout-config';
import * as T from '../src/config/title-layout-config';
import { TITLE_HINT_PX } from '../src/config/title-hint-config';
import { setLang } from '../src/i18n/lang';
import { CAMPAIGNS_EN, MISSIONS_EN } from '../src/i18n/en/data-missions';
import { EN_TITLE } from '../src/i18n/en/title';
import { titleHintLines, titleLayout } from '../src/ui/title-layout';
import { textWidthPx } from './pt-ui-kit';

/** 英語の字: ASCII と · × — → ✓ ° NBSP だけ */
const EN_CHARS = /^[\x20-\x7e·×—→←−✓° ]*$/;
const FLOOR_PX = 16;

beforeEach(() => setLang('en'));
afterEach(() => setLang('ja'));

describe('英語の Title の文が収まる（v0.11.0 S1）', () => {
  /** いちばん狭い 1,280 の置き場（どのボタンも縮めて 16 px 以上＝tests/title-layout と同じ下限。字は英語の字だけ） */
  const L = titleLayout(1280, 7);
  const ok = (text: string, px: number, w: number): void => {
    expect(EN_CHARS.test(text), `英語の字だけ: ${text}`).toBe(true);
    expect(Math.min(px, (px * w) / textWidthPx(text, px)), `${text}（${px} px・幅 ${Math.round(w)}）`).toBeGreaterThanOrEqual(FLOOR_PX - 1e-6);
  };
  const pad = T.TITLE_SMALL_PAD_X;

  it('タブ: 名と 2 行目（選択中・達成・未解放の条件）', () => {
    const inner = L.tabs[0]!.w - 2 * T.TITLE_TAB_PAD_X;
    for (const c of getCampaigns(gameData)) {
      expect(CAMPAIGNS_EN[c.id], c.id).toBeDefined();
      ok(CAMPAIGNS_EN[c.id]!.name, T.TITLE_TAB_PX, inner);
    }
    for (const t of [EN_TITLE.tabAchieved(EN_TITLE.tabSelected, 7, 7), EN_TITLE.tabAchieved(EN_TITLE.tabSub, 6, 6), EN_TITLE.campaignLockedSub(CAMPAIGNS_EN['us_pt']!.short, 2, 3)]) ok(t, T.TITLE_TAB_SUB_PX, inner);
  });

  it('任務の中身: core/briefing が英語で作る題・日付・場所・種類（全部の任務が表にある・漢字かなが無い）', () => {
    for (const c of getCampaigns(gameData)) {
      const es = getMenuEntries(gameData, c.id).entries;
      es.forEach((e, i) => {
        expect(MISSIONS_EN[e.id], e.id).toBeDefined();
        ok(e.title, T.TITLE_INFO_TITLE_PX, T.TITLE_INFO_W);
        ok(e.place, T.TITLE_INFO_PLACE_PX, T.TITLE_INFO_W);
        ok(EN_TITLE.meta(i + 1, es.length, e.type, e.date), T.TITLE_INFO_META_PX, T.TITLE_INFO_W + 20);
        expect(EN_TITLE.meta(i + 1, es.length, e.type, e.date)).not.toContain('_'); // 種類の語が表にある
      });
    }
    for (const t of [EN_TITLE.condLabel, EN_TITLE.next, EN_TITLE.cta, EN_TITLE.achieved]) expect(EN_CHARS.test(t), t).toBe(true);
    ok(EN_TITLE.cta, T.TITLE_CTA_PX, L.cta.w - 64);
  });

  it('操作の一言（区切りの所で 2 行まで）', () => {
    for (const h of [EN_TITLE.hint, ...Object.values(EN_TITLE.hintByCampaign)]) for (const l of titleHintLines(h, TITLE_HINT_PX, T.TITLE_HINT_W)) ok(l, TITLE_HINT_PX, T.TITLE_HINT_W);
  });

  it('切り替え 3 つ', () => {
    const inner = L.toggles[0].w - 2 * T.TITLE_TOGGLE_PAD_X;
    for (const t of [EN_TITLE.diffNormal, EN_TITLE.diffHard, EN_TITLE.histTitle(true), EN_TITLE.histTitle(false), EN_TITLE.markerTitle('on'), EN_TITLE.markerTitle('off'), EN_TITLE.markerTitle('locked')]) ok(t, T.TITLE_TOGGLE_PX, inner);
    for (const t of [EN_TITLE.diffSub, EN_TITLE.histSub(false, 1.5, 10), EN_TITLE.histSub(true, 1.5, 10), EN_TITLE.histSub(true, 1.5, null), EN_TITLE.markerSub, EN_TITLE.markerLockedSub(1), EN_TITLE.markerLockedSub(12)]) ok(t, T.TITLE_TOGGLE_SUB_PX, inner);
  });

  it('右上の「曲」「音」「言語」とストア・殴り込み', () => {
    for (const t of [EN_TITLE.musicOn, EN_TITLE.musicOff]) ok(t, T.TITLE_SOUND_PX, L.music.w - 2 * pad);
    for (const t of [EN_TITLE.soundOn, EN_TITLE.soundOff]) ok(t, T.TITLE_SOUND_PX, L.sound.w - 2 * pad);
    ok(EN_TITLE.soundSub, T.TITLE_SOUND_SUB_PX, L.sound.w - 2 * pad);
    const door = L.doors(2)[0]!.w - 2 * pad;
    ok(EN_TITLE.store, TITLE_STORE_PX, door);
    ok(EN_TITLE.storePoints(1234567, '1,234,567'), TITLE_STORE_SUB_PX, door);
    ok(EN_TITLE.raid, TITLE_RAID_PX, door);
    for (const n of [1, 18, 99]) ok(EN_TITLE.raidReached(n), TITLE_RAID_SUB_PX, door);
    ok('English', LANG_BUTTON_TITLE_PX, L.lang.w - 2 * LANG_BUTTON_PAD_X);
    ok(EN_TITLE.langSub, LANG_BUTTON_SUB_PX, L.lang.w - 2 * LANG_BUTTON_PAD_X);
  });

  it('英語の表の字は英語の字だけ（任務の名・場所・キャンペーン）', () => {
    for (const [id, m] of Object.entries(MISSIONS_EN)) for (const v of [m.title, m.place, m.placeShort]) expect(EN_CHARS.test(v), `${id}: ${v}`).toBe(true);
    for (const [id, c] of Object.entries(CAMPAIGNS_EN)) for (const v of [c.name, c.short]) expect(EN_CHARS.test(v), `${id}: ${v}`).toBe(true);
  });
});

describe('任務の行の日付の検査はどちらの言語でも（v0.11.0 S1 の見直し）', () => {
  it('英語でも日付の書式違いは例外', () => {
    const bad = structuredClone(gameData);
    const m = (bad.missionsSeed.missions as Record<string, unknown>[]).find((x) => x['id'] === 'us_01')!;
    m['date'] = '1942/03/11';
    expect(() => getMenuEntries(bad, 'us_pt')).toThrow();
  });
});

describe('日本語の Title の行は今のまま（v0.11.0 S1）', () => {
  it('日本語では core/briefing の行は今の文（英語の表を読まない）', () => {
    setLang('ja');
    const e = getMenuEntries(gameData, 'us_pt').entries[0]!;
    expect(e.status).toBe('出撃準備 →');
    expect(e.sub).toContain('年');
  });
});
