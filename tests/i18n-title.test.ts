// v0.11.0 S1（英語版の Title）: 英語の文が漢字・かなを持たず、ボタンと行に収まる（縮めても 0.8 倍以上・字は 16 px 以上＝CLAUDE.md §2「言語（英語版）」）。
// 幅は Menlo の見積もり（半角 0.602 em・それ以外 1 em＝tests/pt-ui-kit の textWidthPx）。日本語の Title は今の文のまま（tests/i18n-literals・画面の A/B）。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import { getCampaigns, getMenuEntries } from '../src/config/campaign-data';
import { TITLE_ACHIEVED_GAP, TITLE_ACHIEVED_PAD_X, TITLE_ACHIEVED_PX, TITLE_TROPHY_GAP, TITLE_TROPHY_PX } from '../src/config/achieved-config';
import { EN_FIT_MIN_SCALE, LANG_BUTTON_PAD_X, LANG_BUTTON_SUB_PX, LANG_BUTTON_TITLE_PX, LANG_BUTTON_W } from '../src/config/lang-config';
import { TITLE_GRID_COL_W, TITLE_ROW_STATUS_PX, TITLE_SOUND_PX, TITLE_SOUND_SUB_PX, TITLE_SOUND_W } from '../src/config/title-layout-config';
import { TITLE_HINT_PX } from '../src/config/title-hint-config';
import { setLang } from '../src/i18n/lang';
import { CAMPAIGNS_EN, MISSIONS_EN } from '../src/i18n/en/data-missions';
import { EN_TITLE } from '../src/i18n/en/title';
import { titleRowLook, TITLE_GRID_W } from '../src/ui/title-grid';
import { textWidthPx } from './pt-ui-kit';

const src = (f: string): string => readFileSync(join(__dirname, '..', 'src', f), 'utf8');
const numConst = (file: string, name: string): number => Number(new RegExp(`export const ${name} = (\\d+);`).exec(src(file))![1]);
const MENU_PAD_X = numConst('config/menu-config.ts', 'MENU_PAD_X');
const MENU_SUB_PX = numConst('config/menu-config.ts', 'MENU_SUB_PX');
const TITLE_TAB_W = numConst('config/menu-config.ts', 'TITLE_TAB_W');
const TITLE_TAB_PX = numConst('config/menu-config.ts', 'TITLE_TAB_PX');
const TITLE_DIFF_W = numConst('config/menu-config.ts', 'TITLE_DIFF_W');
const TITLE_DIFF_PX = numConst('config/menu-config.ts', 'TITLE_DIFF_PX');
const TITLE_STORE_PX = numConst('config/store-layout-config.ts', 'TITLE_STORE_PX');
const TITLE_STORE_SUB_PX = numConst('config/store-layout-config.ts', 'TITLE_STORE_SUB_PX');
const TITLE_RAID_PX = numConst('config/raid-menu-config.ts', 'TITLE_RAID_PX');
const TITLE_RAID_SUB_PX = numConst('config/raid-menu-config.ts', 'TITLE_RAID_SUB_PX');
/** 英語の字: ASCII と · × — → ✓ ° NBSP だけ */
const EN_CHARS = /^[\x20-\x7e·×—→←−✓° ]*$/;
const FLOOR_PX = 16;

/** 文が w px の中に収まるか（縮める倍率が下限以上で、縮めた字が 16 px 以上） */
function fits(text: string, px: number, w: number): { scale: number; eff: number } {
  const scale = Math.min(1, w / textWidthPx(text, px));
  return { scale, eff: px * scale };
}
function expectFits(text: string, px: number, w: number): void {
  const f = fits(text, px, w);
  expect(EN_CHARS.test(text), `英語の字だけ: ${text}`).toBe(true);
  expect(f.scale, `${text}（${px} px・幅 ${w}）`).toBeGreaterThanOrEqual(EN_FIT_MIN_SCALE);
  expect(f.eff, `${text}（縮めて ${f.eff.toFixed(1)} px）`).toBeGreaterThanOrEqual(FLOOR_PX);
}

beforeEach(() => setLang('en'));
afterEach(() => setLang('ja'));

describe('英語の Title の文が収まる（v0.11.0 S1）', () => {
  it('タブ: 名と 2 行目（選択中・達成・未解放の条件）', () => {
    const inner = TITLE_TAB_W - 2 * MENU_PAD_X;
    for (const c of getCampaigns(gameData)) {
      const en = CAMPAIGNS_EN[c.id];
      expect(en, c.id).toBeDefined();
      expectFits(en!.name, TITLE_TAB_PX, inner);
    }
    expectFits(EN_TITLE.tabAchieved(EN_TITLE.tabSelected, 13, 13), MENU_SUB_PX, inner);
    expectFits(EN_TITLE.tabAchieved(EN_TITLE.tabSub, 13, 13), MENU_SUB_PX, inner);
    expectFits(EN_TITLE.campaignLockedSub(CAMPAIGNS_EN['us_pt']!.short, 2, 3), MENU_SUB_PX, inner);
  });

  it('任務の行: core/briefing が英語で作る題・2 行目・状態（全部の任務が表にある・漢字かなが無い）と右上の「✓ Cleared」', () => {
    for (const c of getCampaigns(gameData)) {
      const entries = getMenuEntries(gameData, c.id).entries;
      const look = titleRowLook(entries.length);
      const inner = TITLE_GRID_COL_W - 2 * MENU_PAD_X;
      for (const e of entries) {
        expect(MISSIONS_EN[e.id], e.id).toBeDefined();
        const statusW = textWidthPx(e.status, TITLE_ROW_STATUS_PX);
        expect(e.status).toBe(EN_TITLE.statusPlayable);
        const room = inner - statusW - 16;
        expectFits(e.title, look.titlePx, room);
        expectFits(e.sub, look.subPx, room);
        // 達成の印は題の右・状態の上に縮めずに入る（杯も）
        const titleRight = MENU_PAD_X + textWidthPx(e.title, look.titlePx) * fits(e.title, look.titlePx, room).scale;
        const maxW = TITLE_GRID_COL_W - TITLE_ACHIEVED_PAD_X - (titleRight + TITLE_ACHIEVED_GAP);
        expect(textWidthPx(EN_TITLE.achieved, TITLE_ACHIEVED_PX) + TITLE_TROPHY_GAP + TITLE_TROPHY_PX, `${e.id} の印`).toBeLessThanOrEqual(maxW);
      }
    }
  });

  it('操作の一言（格子の幅）', () => {
    expectFits(EN_TITLE.hint, TITLE_HINT_PX, TITLE_GRID_W);
    for (const h of Object.values(EN_TITLE.hintByCampaign)) expectFits(h, TITLE_HINT_PX, TITLE_GRID_W);
  });

  it('下の 3 つの切り替え（題 26 px・2 行目 18 px）', () => {
    const inner = TITLE_DIFF_W - 2 * MENU_PAD_X;
    for (const t of [EN_TITLE.diffNormal, EN_TITLE.diffHard, EN_TITLE.histTitle(true), EN_TITLE.histTitle(false), EN_TITLE.markerTitle('on'), EN_TITLE.markerTitle('off'), EN_TITLE.markerTitle('locked')]) expectFits(t, TITLE_DIFF_PX, inner);
    for (const t of [EN_TITLE.diffSub, EN_TITLE.histSub(false, 1.5, 10), EN_TITLE.histSub(true, 1.5, 10), EN_TITLE.histSub(true, 1.5, null), EN_TITLE.markerSub, EN_TITLE.markerLockedSub(1), EN_TITLE.markerLockedSub(12)]) expectFits(t, MENU_SUB_PX, inner);
  });

  it('右上の「曲」「音」・左上のストアと殴り込み・言語のボタン', () => {
    const inner = TITLE_SOUND_W - 2 * MENU_PAD_X;
    for (const t of [EN_TITLE.soundOn, EN_TITLE.soundOff, EN_TITLE.musicOn, EN_TITLE.musicOff]) expectFits(t, TITLE_SOUND_PX, inner);
    expectFits(EN_TITLE.soundSub, TITLE_SOUND_SUB_PX, inner);
    expectFits(EN_TITLE.store, TITLE_STORE_PX, inner);
    expectFits(EN_TITLE.storePoints(1234567, '1,234,567'), TITLE_STORE_SUB_PX, inner);
    expectFits(EN_TITLE.raid, TITLE_RAID_PX, inner);
    for (const n of [1, 18, 99]) expectFits(EN_TITLE.raidReached(n), TITLE_RAID_SUB_PX, inner);
    const langInner = LANG_BUTTON_W - 2 * LANG_BUTTON_PAD_X;
    expectFits('English', LANG_BUTTON_TITLE_PX, langInner);
    expectFits(EN_TITLE.langSub, LANG_BUTTON_SUB_PX, langInner);
    expect(textWidthPx('日本語', LANG_BUTTON_TITLE_PX)).toBeLessThanOrEqual(langInner);
    expect(textWidthPx('言語', LANG_BUTTON_SUB_PX)).toBeLessThanOrEqual(langInner);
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
