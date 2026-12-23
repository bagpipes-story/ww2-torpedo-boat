// 英語の Briefing と一時停止（v0.11.0 S2）: 遊べる 13 任務の全部の夜（tests/briefing-en-kit）で、英語の字だけ・数が日本語と同じ・表に英語がある（日本語に戻らない）・
// 人物名なし・頭の行と札と題と杯が重ならない・一時停止と装備のボタンの文が収まる、を見る（6 行と史実の収まりは tests/briefing-layout が全部の夜で見る。v0.13.5）。
// 字の幅は Menlo の 0.602 em（tests/pt-ui-kit の textWidthPx）。英語の画面の実測は scripts/headless/en-sweep の Briefing の場合。menu-config は DOM を読むので値は numConst で読む。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import { hasHardVariant } from '../src/config/mission-data';
import {
  BRF_BACK_PAD, BRF_BACK_PX, BRF_BACK_W, BRF_CTA_PX, BRF_CTA_WAIT_PX, BRF_HEAD_GAP, BRF_LABEL_PX, BRF_LOADOUT_PX, BRF_LOADOUT_SUB_PX, BRF_M, BRF_MIN_PX, BRF_RAIL_MIN, BRF_TAG_GAP, BRF_TAG_PAD, BRF_X,
} from '../src/config/briefing-layout-config';
import { EN_FIT_MIN_SCALE } from '../src/config/lang-config';
import { setLang } from '../src/i18n/lang';
import { AIM_LEVELS_EN, BRIEF_EN, BRIEF_LABELS_EN, BRIEF_TROPHY_EN, CHART_EN, ENEMIES_EN, RAID_EN, RISKS_EN } from '../src/i18n/en/briefing';
import { MISSIONS_EN } from '../src/i18n/en/data-missions';
import { MARKER_EN } from '../src/i18n/en/hud';
import { PAUSE_EN } from '../src/i18n/en/pause';
import { RAID_DOCTRINE_EN } from '../src/i18n/en/raid';
import { LOADOUT_EN, STORE_SHORT_EN } from '../src/i18n/en/store';
import { EN_TITLE } from '../src/i18n/en/title';
import { dateEn } from '../src/i18n/en/format';
import { loadoutSubEn } from '../src/ui/store-texts';
import { briefingCasesEn } from './briefing-en-kit';
import { FAMOUS_BOAT_RE, PERSON_DENYLIST, PT_NUMBER_RE } from './person-denylist';
import { textWidthPx } from './pt-ui-kit';

const src = (f: string): string => readFileSync(join(__dirname, '..', 'src', f), 'utf8');
const numConst = (file: string, name: string): number => Number(new RegExp(`export const ${name} = (\\d+);`).exec(src(file))![1]);
const M = 'config/menu-config.ts';
const MENU_PAD_X = numConst(M, 'MENU_PAD_X');
const MENU_PRIMARY_W = numConst(M, 'MENU_PRIMARY_W');
const MENU_SUB_PX = numConst(M, 'MENU_SUB_PX');
const RESULT_BUTTON_PX = numConst(M, 'RESULT_BUTTON_PX');
const PAUSE_NOTE_PX = numConst(M, 'PAUSE_NOTE_PX');
const GAME_W = 1280;
const HUD_MARGIN = 24;
/** 英語の字（ASCII と · × — → ← − ✓ ° NBSP。← − は日本語の画面と同じ「← 任務一覧」「HP −20」の字） */
const ALLOWED = /^[\x20-\x7e·×—→←−✓°\u00a0]*$/;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/**
 * 文の中の数（3 桁ごとの , を落とした値）。言い換えを同じ数にそろえる: 英語の月の名は月の数・時刻「06:33」「22:30」は時と分（:00 は時だけ）、日本語の「22時半」は 22 と 30・
 * 「第二」「第三」は 2・3。0 と 1 は数えない（英語は「one」「a single」「a」と言う）
 */
function numbers(s: string, en: boolean): number[] {
  let t = s;
  if (en) t = t.replace(/\b(\d{1,2}):(\d{2})\b/g, (_, h: string, m: string) => (m === '00' ? h : `${h} ${m}`));
  else t = t.replace(/(\d+)時半/g, '$1 30').replace(/第二/g, ' 2 ').replace(/第三/g, ' 3 ');
  const out = [...t.matchAll(/\d+(?:[.,]\d+)*/g)].map((m) => Number(m[0].replace(/,/g, '')));
  if (en) MONTHS.forEach((name, i) => { if (s.includes(name)) out.push(i + 1); });
  return out.filter((n) => n > 1).sort((a, b) => a - b);
}
const uniq = (a: number[]): number[] => [...new Set(a)];

const cases = briefingCasesEn();
afterEach(() => setLang('ja'));

describe('英語の Briefing の文（v0.11.0 S2）', () => {
  it('全部の夜を組んだ（13 任務 × 難易度 × 史実モード × 4 夜 × 見越し点の 4 つの状態）', () => {
    expect(new Set(cases.map((c) => c.id)).size).toBe(13);
    expect(cases.length).toBe(192 * 4);
  });

  it('英語の字だけ（漢字・かなが残らない＝表に無い文が日本語に戻っていない）', () => {
    for (const c of cases) {
      const all = [c.title, c.place, c.note, ...c.rows.flatMap((r) => [r.label, r.text])];
      for (const t of all) expect(t, `${c.id} ${c.hard} ${c.historical} ${c.seed}`).toMatch(ALLOWED);
    }
  });

  it('表に全部の任務の目的・成功・史実メモがあり、ハードの文と月の言い換えも日本語のある任務だけにある', () => {
    const seed = JSON.parse(JSON.stringify(gameData.missionsSeed.missions)) as Record<string, unknown>[];
    for (const c of cases) {
      const e = MISSIONS_EN[c.id]!;
      expect(e.objective && e.success && e.note, c.id).toBeTruthy();
      const m = seed.find((x) => x['id'] === c.id)!;
      const hard = (m['v0_1_prototype'] as Record<string, unknown>)['hard'] as Record<string, unknown> | undefined;
      expect(e.hard !== undefined, `${c.id} hard`).toBe(hard?.['objective_ja'] !== undefined);
      expect(e.moonLabel !== undefined, `${c.id} moon`).toBe(m['moon_label_ja'] !== undefined);
    }
    for (const id of Object.keys(ENEMIES_EN)) expect(ENEMIES_EN[id], id).toMatch(ALLOWED);
    for (const id of Object.keys(RISKS_EN)) expect(RISKS_EN[id], id).toMatch(ALLOWED);
  });

  it('英語の表の文は全部が英語の字だけ（Briefing の副題とボタン・杯・装備・品の短い名・見越し点の段・方針の名・港内空襲の 2 択）', () => {
    const all: string[] = [...Object.values(BRIEF_EN), ...Object.values(BRIEF_TROPHY_EN), LOADOUT_EN.defaultTitle, LOADOUT_EN.customTitle, LOADOUT_EN.defaultSub, LOADOUT_EN.more(3)];
    all.push(...Object.values(STORE_SHORT_EN), ...Object.values(AIM_LEVELS_EN), ...RAID_DOCTRINE_EN, ...Object.values(BRIEF_LABELS_EN));
    all.push(RAID_EN.alert, RAID_EN.calm, RAID_EN.disperseTitle, RAID_EN.stayTitle, RAID_EN.disperseDetail(60), RAID_EN.stayDetail(30, 20, true), RAID_EN.dispersed(60), RAID_EN.stayNoHit, RAID_EN.stayHitFire(20), RAID_EN.stayHit(20));
    for (const t of all) expect(t, t).toMatch(ALLOWED);
  });

  it('数が日本語と同じ（月・敵・危険・条件の行は数の並びまで、目的・成功・史実メモは数の集まり）', () => {
    for (const c of cases) {
      const tag = `${c.id} ${c.hard} ${c.historical} ${c.seed} aim ${c.sorties}${c.enabled ? "" : " off"}`;
      for (let i = 2; i < 6; i++) expect(numbers(c.rows[i]!.text, true), `${tag} row ${i}`).toEqual(numbers(c.ja.rows[i]!.text, false));
      // 成功の尾（帰投地点の方角）・目的は表の文
      for (let i = 0; i < 2; i++) expect(uniq(numbers(c.rows[i]!.text, true)), `${tag} row ${i}`).toEqual(uniq(numbers(c.ja.rows[i]!.text, false)));
      expect(uniq(numbers(c.note, true)), `${tag} note`).toEqual(uniq(numbers(c.ja.note, false)));
    }
  });

  it('人物名と有名な艇の番号を出さない（CLAUDE.md §11）', () => {
    for (const c of cases) {
      const all = [c.title, c.note, ...c.rows.map((r) => r.text)].join(' ');
      for (const name of PERSON_DENYLIST) expect(all.includes(name), `${c.id} ${name}`).toBe(false);
      expect(FAMOUS_BOAT_RE.test(all), c.id).toBe(false);
      if (!PT_NUMBER_RE.test([c.ja.note, ...c.ja.rows.map((r) => r.text)].join(' '))) expect(PT_NUMBER_RE.test(all), `${c.id} PT 番号`).toBe(false);
    }
  });
});

describe('英語の Briefing の置き方（v0.11.0 S2。v0.13.5 で出撃準備を作り直した）', () => {
  it('頭の行（長い日付・場所・Hard・Historical mode の札）は 16 px 以上で「← Missions」の 20 px 手前に入る（ハードの違いの無い任務は Hard (same as Normal)）', () => {
    for (const id of Object.keys(MISSIONS_EN)) {
      const m = (gameData.missionsSeed.missions as readonly Record<string, unknown>[]).find((x) => x['id'] === id)!;
      const tags = [hasHardVariant(gameData, id) ? BRIEF_EN.hard : BRIEF_EN.hardSame, BRIEF_EN.historical].map((t) => t.replace(/^ \u00b7 /, ''));
      expect(tags.every((t) => t === t.trim() && !t.startsWith('·')), id).toBe(true); // 札は区切りの無い語
      const tagW = tags.reduce((a, t) => a + textWidthPx(t, BRF_LABEL_PX) + 2 * BRF_TAG_PAD + BRF_TAG_GAP, 0);
      const head = `${dateEn(m['date'] as string, 'long')} · ${MISSIONS_EN[id]!.place}`;
      const room = GAME_W - BRF_M - BRF_BACK_W - 20 - BRF_X - tagW - BRF_HEAD_GAP;
      expect(textWidthPx(head, 1) * BRF_MIN_PX, id).toBeLessThanOrEqual(room);
    }
  });

  it('ボタンの英語は縮めずに入る（出撃・2 択を待つ一言・← Missions）', () => {
    const inner = BRF_RAIL_MIN - 2 * MENU_PAD_X;
    expect(textWidthPx(BRIEF_EN.sortie, BRF_CTA_PX)).toBeLessThanOrEqual(inner);
    expect(textWidthPx(BRIEF_EN.sortieWait, BRF_CTA_WAIT_PX)).toBeLessThanOrEqual(inner);
    expect(textWidthPx(BRIEF_EN.back, BRF_BACK_PX)).toBeLessThanOrEqual(BRF_BACK_W - 2 * BRF_BACK_PAD);
  });

  it('装備の切り替えの英語（題・2 行目は全部の品でも、一番狭い柱 300 px の余白 8 の内）', () => {
    const inner = BRF_RAIL_MIN - 2 * 8;
    for (const t of [LOADOUT_EN.defaultTitle, LOADOUT_EN.customTitle]) expect(textWidthPx(t, BRF_LOADOUT_PX), t).toBeLessThanOrEqual(inner);
    expect(textWidthPx(LOADOUT_EN.defaultSub, BRF_LOADOUT_SUB_PX)).toBeLessThanOrEqual(inner);
    const names = Object.values(STORE_SHORT_EN);
    for (let n = 1; n <= names.length; n++) {
      const s = loadoutSubEn(names.slice(0, n), inner, BRF_LOADOUT_SUB_PX);
      expect(textWidthPx(s, BRF_LOADOUT_SUB_PX), s).toBeLessThanOrEqual(inner);
      expect(s).toMatch(ALLOWED);
    }
  });

  it('海図の語は英語の字だけ・帰投の語は HUD の印と同じ', () => {
    for (const t of Object.values(CHART_EN)) expect(t).toMatch(ALLOWED);
    expect(CHART_EN.home).toBe(MARKER_EN.home);
  });
});

describe('英語の一時停止（v0.11.0 S2）', () => {
  it('題の下の一言は画面の幅に入り、ボタンの文は 0.8 倍までの縮めで入る（字は 16 px 以上）', () => {
    for (const t of [PAUSE_EN.note, PAUSE_EN.raidNote]) expect(textWidthPx(t, PAUSE_NOTE_PX), t).toBeLessThanOrEqual(GAME_W - 2 * HUD_MARGIN);
    const inner = MENU_PRIMARY_W - 2 * MENU_PAD_X;
    // MenuButton（再開・音・曲）は英語だけ 0.8 倍まで縮める。長押しのボタン（やめる）は縮めない＝そのままの幅で入る
    for (const t of [PAUSE_EN.resume, EN_TITLE.soundOn, EN_TITLE.soundOff, EN_TITLE.musicOn, EN_TITLE.musicOff]) expect(textWidthPx(t, RESULT_BUTTON_PX) * EN_FIT_MIN_SCALE, t).toBeLessThanOrEqual(inner);
    for (const t of [PAUSE_EN.quit, PAUSE_EN.raidQuit]) expect(textWidthPx(t, RESULT_BUTTON_PX), t).toBeLessThanOrEqual(inner);
    for (const t of [PAUSE_EN.quitSub, PAUSE_EN.raidQuitSub]) expect(textWidthPx(t, MENU_SUB_PX), t).toBeLessThanOrEqual(inner);
    for (const t of Object.values(PAUSE_EN)) expect(t).toMatch(ALLOWED);
  });

  it('殴り込みの全体方針の段（5 つのボタンに 0.8 倍までの縮めで左右 12 px を残して入る・見出しは画面の幅）', () => {
    const PX = numConst('config/raid-hud-config.ts', 'RAID_PAUSE_DOCTRINE_PX');
    const LABEL_PX = numConst('config/raid-hud-config.ts', 'RAID_PAUSE_DOCTRINE_LABEL_PX');
    const GAP = numConst('config/raid-hud-config.ts', 'RAID_PAUSE_DOCTRINE_GAP');
    const w = (GAME_W - 2 * 64 - 4 * GAP) / 5;
    for (const t of RAID_DOCTRINE_EN) expect(textWidthPx(t, PX) * Math.max(EN_FIT_MIN_SCALE, Math.min(1, (w - 2 * MENU_PAD_X) / textWidthPx(t, PX))), t).toBeLessThanOrEqual(w - 2 * 12);
    expect(textWidthPx(PAUSE_EN.doctrineLabel, LABEL_PX)).toBeLessThanOrEqual(GAME_W - 2 * 64);
  });
});
