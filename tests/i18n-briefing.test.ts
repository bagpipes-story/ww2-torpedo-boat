// 英語の Briefing と一時停止（v0.11.0 S2）: 遊べる 13 任務の全部の夜（tests/briefing-en-kit）で、英語の字だけ・数が日本語と同じ・表に英語がある（日本語に戻らない）・
// 人物名なし・画面の高さ（史実メモの下端が出撃のボタンの上 8 px）・副題と杯と英語の題が重ならない・一時停止と装備のボタンの文が収まる、を見る。
// 字の幅は Menlo の 0.602 em（tests/pt-ui-kit の textWidthPx）、折り返しは Phaser の写し（tests/wrap-kit の phaserWrap）。行の高さは Phaser の Menlo の高さ（24 px で 29・20 px で 24＝
// 日本語の画面の実測。英語の画面の実測は scripts/headless/en-sweep の Briefing の場合）＝1.2 倍の切り上げ。menu-config は DOM を読むので値は numConst で読む。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import { hasHardVariant } from '../src/config/mission-data';
import { BRIEF_TROPHY_LABEL_PX_EN, BRIEF_TROPHY_PX, briefTrophyLayout } from '../src/config/trophy-config';
import { EN_FIT_MIN_SCALE } from '../src/config/lang-config';
import { setLang } from '../src/i18n/lang';
import { AIM_LEVELS_EN, BRIEF_EN, BRIEF_LABELS_EN, BRIEF_TROPHY_EN, ENEMIES_EN, RAID_EN, RISKS_EN } from '../src/i18n/en/briefing';
import { MISSIONS_EN } from '../src/i18n/en/data-missions';
import { PAUSE_EN } from '../src/i18n/en/pause';
import { RAID_DOCTRINE_EN } from '../src/i18n/en/raid';
import { LOADOUT_EN, STORE_SHORT_EN } from '../src/i18n/en/store';
import { EN_TITLE } from '../src/i18n/en/title';
import { dateEn } from '../src/i18n/en/format';
import { loadoutSubEn } from '../src/ui/store-texts';
import { briefingCasesEn } from './briefing-en-kit';
import { FAMOUS_BOAT_RE, PERSON_DENYLIST, PT_NUMBER_RE } from './person-denylist';
import { textWidthPx } from './pt-ui-kit';
import { phaserWrap } from './wrap-kit';

const src = (f: string): string => readFileSync(join(__dirname, '..', 'src', f), 'utf8');
const numConst = (file: string, name: string): number => Number(new RegExp(`export const ${name} = (\\d+);`).exec(src(file))![1]);
const M = 'config/menu-config.ts';
const BRIEF_X = numConst(M, 'BRIEF_X');
const BRIEF_ROW_TOP = numConst(M, 'BRIEF_ROW_TOP');
const BRIEF_ROW_GAP = numConst(M, 'BRIEF_ROW_GAP');
const BRIEF_NOTE_GAP = numConst(M, 'BRIEF_NOTE_GAP');
const BRIEF_VALUE_X = numConst(M, 'BRIEF_VALUE_X');
const BRIEF_VALUE_WRAP = numConst(M, 'BRIEF_VALUE_WRAP');
const ROW_PX = numConst(M, 'BRIEF_ROW_PX_EN');
const NOTE_PX = numConst(M, 'BRIEF_NOTE_PX_EN');
const BRIEF_TITLE_PX = numConst(M, 'BRIEF_TITLE_PX');
const BRIEF_TITLE_Y = numConst(M, 'BRIEF_TITLE_Y');
const BRIEF_SUB_PX = numConst(M, 'BRIEF_SUB_PX');
const BRIEF_SUB_BACK_GAP = numConst(M, 'BRIEF_SUB_BACK_GAP');
const BRIEF_BACK_W = numConst(M, 'BRIEF_BACK_W');
const BRIEF_BACK_PX = numConst(M, 'BRIEF_BACK_PX');
const BRIEF_SORTIE_H = numConst(M, 'BRIEF_SORTIE_H');
const BRIEF_SORTIE_PX = numConst(M, 'BRIEF_SORTIE_PX');
const MENU_PAD_X = numConst(M, 'MENU_PAD_X');
const MENU_PRIMARY_W = numConst(M, 'MENU_PRIMARY_W');
const MENU_SUB_PX = numConst(M, 'MENU_SUB_PX');
const RESULT_BUTTON_PX = numConst(M, 'RESULT_BUTTON_PX');
const PAUSE_NOTE_PX = numConst(M, 'PAUSE_NOTE_PX');
const GAME_W = 1280;
const GAME_H = 720;
const HUD_MARGIN = 24;
const BRIEF_BACK_X = GAME_W - HUD_MARGIN - BRIEF_BACK_W;
/** 史実メモの下端の上限（出撃のボタンの上端の 8 px 上＝brief-result の BRIEF_BODY_MAX_Y） */
const BODY_MAX_Y = GAME_H - HUD_MARGIN - BRIEF_SORTIE_H - 8;
/** Phaser の Menlo の行の高さ（24 px で 29・20 px で 24 の実測＝1.2 倍の切り上げ） */
const lineH = (px: number): number => Math.ceil(px * 1.2);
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

describe('英語の Briefing の置き方（v0.11.0 S2。20 px の行・18 px の史実メモ）', () => {
  it('史実メモの下端が出撃のボタンの上 8 px より上（1 字狭い幅でも＝ヘッドレスの折り返しは見積もりより約 1% 広い）', () => {
    for (const c of cases) {
      for (const W of [BRIEF_VALUE_WRAP, BRIEF_VALUE_WRAP - ROW_PX]) {
        let y = BRIEF_ROW_TOP;
        for (const r of c.rows) y += phaserWrap(r.text, ROW_PX, W).length * lineH(ROW_PX) + BRIEF_ROW_GAP;
        y += BRIEF_NOTE_GAP + phaserWrap(c.note, NOTE_PX, W).length * lineH(NOTE_PX);
        expect(y, `${c.id} hard ${c.hard} hist ${c.historical} seed ${c.seed} aim ${c.sorties}/${c.enabled} W ${W}`).toBeLessThanOrEqual(BODY_MAX_Y);
      }
    }
  });

  it('ラベルは値の列の手前に入る', () => {
    for (const c of cases) for (const r of c.rows) expect(BRIEF_X + textWidthPx(r.label, ROW_PX) + 8, r.label).toBeLessThanOrEqual(BRIEF_VALUE_X);
  });

  it('副題は 0.8 倍までの縮めで「← Missions」の手前に入る（日付は長い形・ハード・史実モード。ハードの違いの無い任務は Hard (same as Normal)）', () => {
    for (const id of Object.keys(MISSIONS_EN)) {
      const m = (gameData.missionsSeed.missions as readonly Record<string, unknown>[]).find((x) => x['id'] === id)!;
      const sub = `${dateEn(m['date'] as string, 'long')} · ${MISSIONS_EN[id]!.place}${hasHardVariant(gameData, id) ? BRIEF_EN.hard : BRIEF_EN.hardSame}${BRIEF_EN.historical}`;
      expect(textWidthPx(sub, BRIEF_SUB_PX) * EN_FIT_MIN_SCALE, id).toBeLessThanOrEqual(BRIEF_BACK_X - BRIEF_SUB_BACK_GAP - BRIEF_X);
    }
  });

  it('金の杯は一番長い英語の題の右に 16 px 以上空けて入る', () => {
    const longest = Math.max(...Object.values(MISSIONS_EN).map((e) => textWidthPx(e.title, BRIEF_TITLE_PX)));
    for (const hard of [false, true]) {
      const label = hard ? BRIEF_TROPHY_EN.hard : BRIEF_TROPHY_EN.plain;
      const l = briefTrophyLayout(BRIEF_BACK_X, BRIEF_TITLE_Y, BRIEF_TITLE_PX, hard, label, BRIEF_TROPHY_LABEL_PX_EN);
      expect(l.left - (BRIEF_X + longest), `hard ${hard}`).toBeGreaterThanOrEqual(16);
      expect(l.iconX + BRIEF_TROPHY_PX, `hard ${hard}`).toBeLessThanOrEqual(l.labelX);
    }
  });

  it('ボタンの英語は縮めずに入る（出撃・2 択の後・← Missions）', () => {
    expect(textWidthPx(BRIEF_EN.sortie, BRIEF_SORTIE_PX)).toBeLessThanOrEqual(MENU_PRIMARY_W - 2 * MENU_PAD_X);
    expect(textWidthPx(BRIEF_EN.sortieWait, MENU_SUB_PX)).toBeLessThanOrEqual(MENU_PRIMARY_W - 2 * MENU_PAD_X);
    expect(textWidthPx(BRIEF_EN.back, BRIEF_BACK_PX)).toBeLessThanOrEqual(BRIEF_BACK_W - 2 * MENU_PAD_X);
  });

  it('装備の切り替えの英語（題・2 行目は全部の品でも 336 px の内）', () => {
    const W = numConst('config/store-layout-config.ts', 'BRIEF_LOADOUT_W');
    const PX = numConst('config/store-layout-config.ts', 'BRIEF_LOADOUT_PX');
    const SUB_PX = numConst('config/store-layout-config.ts', 'BRIEF_LOADOUT_SUB_PX');
    const SUB_MAX = numConst('config/store-layout-config.ts', 'BRIEF_LOADOUT_SUB_MAX_PX');
    for (const t of [LOADOUT_EN.defaultTitle, LOADOUT_EN.customTitle]) expect(textWidthPx(t, PX), t).toBeLessThanOrEqual(W - 2 * MENU_PAD_X);
    expect(textWidthPx(LOADOUT_EN.defaultSub, SUB_PX)).toBeLessThanOrEqual(SUB_MAX);
    const names = Object.values(STORE_SHORT_EN);
    for (let n = 1; n <= names.length; n++) {
      const s = loadoutSubEn(names.slice(0, n));
      expect(textWidthPx(s, SUB_PX), s).toBeLessThanOrEqual(SUB_MAX);
      expect(s).toMatch(ALLOWED);
    }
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
