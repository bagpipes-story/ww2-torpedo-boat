// 命令の板と上の 1 行の文（v0.13.20。ui/line-desk・line-split）: 本物の行の関数の全部（tests/line-corpus-kit。日本語と英語）から出た文で、どの切れ端も消えない・する事が大きい字になる・切れた記号が残らない・置き場に入る。
import { describe, expect, it, vi } from 'vitest';
import { HOME_COLOR_TEXT, HUD_COLOR_WARN } from '../src/config/hud-text-config';
import { HUD_COLOR_KPI } from '../src/config/result-text-config';
import { TXT_AMBER } from '../src/config/hud-ink-config';
import { PLATE, TOP_LINE } from '../src/config/hud-sea-config';
import type { ReconTelemetry } from '../src/core/boat-telemetry';
import { RECON_PENDING, RECON_SENT, RECON_TRACKING } from '../src/core/recon-report';
import { MINE_ACT_EN } from '../src/i18n/en/hud-orders';
import { setLang, type Lang } from '../src/i18n/lang';
import { MINE_ACT_JA, createDeskOut, deskOf, reconNote, saidPiece, type DeskOut } from '../src/ui/line-desk';
import { LINE_NONE, TONE_BAD } from '../src/ui/line-level';
import { infoRuns, layoutRuns } from '../src/ui/line-runs';
import { reconStandingEn } from '../src/ui/recon-lines-en';
import { reconStandingJa } from '../src/ui/recon-texts';
import { actRank, isAlarm, isWarning, linePieces, textEm } from '../src/ui/line-split';
import * as M from '../src/ui/mission-mode';
import { missionCorpus, type CorpusLine } from './line-corpus-kit';
import { textWidthPx } from './pt-ui-kit';

vi.mock('phaser', () => ({ default: {} }));

const inkOf = (c: string): number => (c === HUD_COLOR_WARN ? 2 : c === HUD_COLOR_KPI ? 1 : c === HOME_COLOR_TEXT ? 3 : 0);
const flat = (s: string): string => [...s.replace(/[\s ・·—（）()]/g, '')].sort().join('');
const deskIn = (lang: Lang) => (l: CorpusLine, badge = true): DeskOut => {
  const o = createDeskOut();
  setLang(lang);
  deskOf({ mode: l.mode, ink: inkOf(l.color), danger: l.danger, text: l.text, badge }, o);
  setLang('ja');
  return o;
};
/** いつも（危ない間）手を動かす行のモード。夜の水上機の「減速！」は、機が近くて見つかっていない間だけ（danger） */
const HANDS = [M.MISSION_PT_PASS, M.MISSION_BOW_ON, M.MISSION_STORM_WARN, M.MISSION_ENGINE_FINAL];
const HOME_M = /(帰投せよ|[Rr]eturn home|[Gg]o home)\s+[\d,]+\s?m/g;
/** 束に出ているべきモード（49 のうち、知らせだけの 2 つを除く） */
const MODES = Array.from({ length: 50 }, (_, i) => i).filter((m) => m !== 14 && m !== 6);

describe.each(['ja', 'en'] as const)('本物の 2 行目の文（%s）', (lang) => {
  const desk = deskIn(lang);
  const got = missionCorpus(lang, 2500);
  it('束は 45 を超えるモードを通り、組み立てが落ちない', async () => {
    const c = await got;
    expect(c.skipped).toBe(0);
    expect(MODES.filter((m) => !c.modes.has(m)).length, `無いモード ${MODES.filter((m) => !c.modes.has(m)).join(',')}`).toBeLessThanOrEqual(4);
    expect(c.lines.length).toBeGreaterThan(4000);
  });
  it('どの切れ端も消えない（ほかの計器がもう出している物だけ外す）', async () => {
    for (const l of (await got).lines) {
      const o = desk(l);
      const want = linePieces(l.text).filter((s) => !saidPiece(l.mode, s)).map((s) => reconNote(l.mode, s)).join('').replace(HOME_M, '$1');
      const alone = /(?:^| [・·] )(\d+ 番機|Plane \d+)(?= [・·] |$)/; // 何番機かは、板のわけの横に入らなければ言わない
      const no = o.act !== '' && !alone.test(o.why) ? linePieces(l.text).find((s) => /^\d+ 番機$|^Plane \d+$/.test(s)) ?? '' : '';
      // 機雷の板だけは、知らせの頭（機雷！）の代わりにする事を言う
      const act = o.act === (lang === 'ja' ? MINE_ACT_JA : MINE_ACT_EN) ? linePieces(l.text)[0]! : o.act;
      if (act !== o.act) expect(act).toBe(lang === 'ja' ? '機雷！' : 'Mine!');
      expect(flat(act + o.why + o.line), `${l.mode} ${l.text} → [${o.act}] (${o.why}) ${o.line}`).toBe(flat(no === '' ? want : want.replace(no, '')));
    }
  });
  it('帰投の印が縁に出ていない間は「帰投せよ」の距離も残り、薄くしない。出ている間は印だけが距離を言う', async () => {
    const calls = (await got).lines.filter((l) => l.text.search(HOME_M) >= 0);
    expect(calls.length).toBeGreaterThan(5);
    for (const l of calls) {
      const off = desk(l, false);
      expect([off.bright, (off.why + off.line).search(HOME_M) >= 0], l.text).toEqual([true, true]);
      const on = desk(l);
      expect([on.bright, (on.why + on.line).search(HOME_M) >= 0], l.text).toEqual([false, false]);
    }
  });
  it('する事を言う切れ端があれば、それが板の大きい字', async () => {
    for (const l of (await got).lines) {
      const o = desk(l);
      const best = Math.min(9, ...linePieces(l.text).filter((s) => !saidPiece(l.mode, s)).map(actRank));
      if (o.act !== '' && best < 9) expect(actRank(o.act), `${l.text} → ${o.act}`).toBeLessThanOrEqual(isWarning(o.act) ? 2 : best);
      const hands = l.color === HUD_COLOR_WARN && (HANDS.includes(l.mode) || (l.danger && l.mode !== M.MISSION_EVAC));
      if (hands) expect(o.act, l.text).not.toBe('');
      if (l.danger && o.act !== '') expect(o.red || !/爆弾|Bomb away/.test(l.text), l.text).toBe(true);
    }
  });
  it('何番機かは、わけ（爆撃進路）と一緒に板にある＝上の 1 行に 1 つだけ残らない', async () => {
    let n = 0;
    for (const l of (await got).lines) {
      const o = desk(l);
      if (o.act === '' || !/\d+ 番機|Plane \d+/.test(o.why + o.line)) continue;
      n++;
      expect(linePieces(o.line).filter((s) => /^\d+ 番機$|^Plane \d+$/.test(s)), `${l.text} → [${o.act}] (${o.why}) ${o.line}`).toEqual([]);
    }
    expect(n).toBeGreaterThan(20);
  });
  it('切れた記号・ひとりの括弧が残らない', async () => {
    for (const l of (await got).lines) {
      const o = desk(l);
      for (const s of [o.act, o.why, o.line]) {
        expect(s, l.text).not.toMatch(/^[\s・·—]|[\s・·—]$|・\s*・|·\s*·/);
        expect((s.match(/[（(]/g) ?? []).length, `${l.text} → ${s}`).toBe((s.match(/[）)]/g) ?? []).length);
      }
    }
  });
  it('板の大きい字は 28 px・小さい字と上の 1 行は 16 px を下回らない（W 1280・札 3 列）', async () => {
    const plate = PLATE.maxW - PLATE.padX * 2;
    const room = 1280 - TOP_LINE.right - (440 + TOP_LINE.left);
    for (const l of (await got).lines) {
      const o = desk(l);
      expect(Math.min(1, plate / Math.max(1, textEm(o.act) * PLATE.actPx)) * PLATE.actPx, o.act).toBeGreaterThanOrEqual(28);
      expect(Math.min(1, plate / Math.max(1, textEm(o.why) * PLATE.whyPx)) * PLATE.whyPx, o.why).toBeGreaterThanOrEqual(16);
      expect(o.kind === LINE_NONE).toBe(o.line === '');
      if (o.line === '') continue;
      const lay = layoutRuns(infoRuns(o.line, TOP_LINE.px, o.kind, o.tone), room, (t, px) => textWidthPx(t, px), true);
      expect(lay.rows.length).toBeLessThanOrEqual(2);
      expect(lay.w, o.line).toBeLessThanOrEqual(room + 0.5);
      expect(lay.px, o.line).toBeGreaterThanOrEqual(16);
    }
  });
  it('上の 1 行は危ない切れ端が先頭・字は 1 つも変わらない', async () => {
    for (const l of (await got).lines) {
      const o = desk(l);
      if (o.line === '') continue;
      const runs = infoRuns(o.line, TOP_LINE.px, o.kind, o.tone);
      expect(flat(runs.map((r) => r.text).join(''))).toBe(flat(o.line));
      const alarms = runs.map((r) => isAlarm(r.text));
      expect(alarms.lastIndexOf(true), o.line).toBe(alarms.filter(Boolean).length - 1);
      if (o.tone === TONE_BAD) expect(runs.some((r) => r.color === TXT_AMBER), o.line).toBe(true); // 悪い知らせは、どれか 1 つは琥珀
    }
  });
});

describe('報告の任務（us_05）の上の 1 行は、［任務］の行が言っている事を言わない', () => {
  const r = (over: Partial<ReconTelemetry>): ReconTelemetry => ({ stage: 0, radioBroken: false, identifyJa: '戦艦', relayJa: '隣の分隊', ...over }) as ReconTelemetry;
  const line = (lang: Lang, over: Partial<ReconTelemetry>): string => {
    setLang(lang);
    const o = createDeskOut();
    const x = r(over);
    deskOf({ mode: M.MISSION_RECON, ink: x.stage === RECON_PENDING ? 2 : 0, danger: false, text: lang === 'ja' ? reconStandingJa(x) : reconStandingEn(x) }, o);
    setLang('ja');
    expect(o.act).toBe('');
    return o.line;
  };
  it('目で確かめる段はわけだけ・追う段と中継はどうするかだけ・報告が済めば帰投だけ', () => {
    expect(line('ja', {})).toBe('レーダーでは艦種が分からない');
    expect(line('en', {})).toBe("Radar can't tell types");
    expect(line('ja', { radioBroken: true })).toBe('レーダーでは艦種が分からない');
    expect([line('ja', { stage: RECON_TRACKING }), line('en', { stage: RECON_TRACKING, radioBroken: true })]).toEqual(['レーダーで追い続けよ', 'Keep it on radar']);
    expect(line('ja', { stage: RECON_PENDING, radioBroken: true })).toBe('隣の分隊（黄色い輪）で中継');
    expect([line('ja', { stage: RECON_SENT }), line('en', { stage: RECON_SENT })]).toEqual(['帰投せよ', 'Return home']);
  });
});
