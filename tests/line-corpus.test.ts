// 命令の板と上の 1 行の文（v0.13.20。ui/line-desk・line-split）: 本物の行の関数の全部（tests/line-corpus-kit。日本語と英語）から出た文で、どの切れ端も消えない・する事が大きい字になる・切れた記号が残らない・置き場に入る。
import { describe, expect, it, vi } from 'vitest';
import { HOME_COLOR_TEXT, HUD_COLOR_WARN } from '../src/config/hud-text-config';
import { HUD_COLOR_KPI } from '../src/config/result-text-config';
import { PLATE, TOP_LINE } from '../src/config/hud-sea-config';
import { createDeskOut, deskOf, saidPiece, type DeskOut } from '../src/ui/line-desk';
import { LINE_NONE } from '../src/ui/line-level';
import { actRank, isWarning, linePieces, textEm, twoRows } from '../src/ui/line-split';
import * as M from '../src/ui/mission-mode';
import { missionCorpus, type CorpusLine } from './line-corpus-kit';

vi.mock('phaser', () => ({ default: {} }));

const inkOf = (c: string): number => (c === HUD_COLOR_WARN ? 2 : c === HUD_COLOR_KPI ? 1 : c === HOME_COLOR_TEXT ? 3 : 0);
const flat = (s: string): string => [...s.replace(/[\s ・·—（）()]/g, '')].sort().join('');
const desk = (l: CorpusLine): DeskOut => {
  const o = createDeskOut();
  deskOf({ mode: l.mode, ink: inkOf(l.color), danger: l.danger, text: l.text }, o);
  return o;
};
/** いつも（危ない間）手を動かす行のモード */
const HANDS = [M.MISSION_PT_PASS, M.MISSION_BOW_ON, M.MISSION_STORM_WARN, M.MISSION_PLANE, M.MISSION_ENGINE_FINAL];
/** 束に出ているべきモード（49 のうち、知らせだけの 2 つを除く） */
const MODES = Array.from({ length: 50 }, (_, i) => i).filter((m) => m !== 14 && m !== 6);

describe.each(['ja', 'en'] as const)('本物の 2 行目の文（%s）', (lang) => {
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
      const want = linePieces(l.text).filter((s) => !saidPiece(l.mode, s)).join('').replace(/(帰投せよ|[Rr]eturn home|[Gg]o home)\s+[\d,]+\s?m/g, '$1');
      expect(flat(o.act + o.why + o.line), `${l.mode} ${l.text} → [${o.act}] (${o.why}) ${o.line}`).toBe(flat(want));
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
      const rows = textEm(o.line) * TOP_LINE.px > room ? twoRows(o.line).split('\n') : [o.line];
      expect(rows.length).toBeLessThanOrEqual(2);
      for (const r of rows) expect(Math.min(1, room / Math.max(1, textEm(r) * TOP_LINE.px)) * TOP_LINE.px, o.line).toBeGreaterThanOrEqual(16);
      expect(o.kind === LINE_NONE).toBe(o.line === '');
    }
  });
});
