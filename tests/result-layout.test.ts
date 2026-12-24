// Result の置き方（v0.13.6。ui/result-layout・ui/result-log-layout・ui/result-wrap）: 13 任務 × 帰投・喪失 × 日英 × 写したままの夜・印を全部付けた夜・一番行の多い夜 × 幅 1280・1560・1584 で、
// 表の面も戦闘記録も重ならず・はみ出さず・字は 16 px 以上。幅は見積もり（半角 0.602 em・全角 1 em）。本物の字の幅では scripts/headless/en-sweep と brief-result が見る。
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import { RESULT_SAFE_JA, RESULT_UI as U } from '../src/config/result-layout-config';
import { RESULT_SCREEN_EN } from '../src/i18n/en/result';
import { setLang } from '../src/i18n/lang';
import { jaWidthPx } from '../src/ui/evac-text';
import { bare } from '../src/ui/result-doc';
import { REASON_LABEL } from '../src/ui/result-heading';
import { resultButtons, resultColumn, resultStoreLines, resultStrip } from '../src/ui/result-layout';
import { BAND_DOT, BAND_X, LOG_PX_MAX, resultLog, type LogRow } from '../src/ui/result-log-layout';
import type { MissionResult } from '../src/ui/mission-result';
import { buildResultDoc, type ResultDoc } from '../src/ui/result-view-data';
import { fitOrWrap, wrapText } from '../src/ui/result-wrap';
import { NIGHT_IDS, NIGHT_MODES, busiest, marked, night } from './result-nights-kit';

afterEach(() => setLang('ja'));
const m = (text: string, px: number): number => jaWidthPx(text, px);
const WIDTHS = [1280, 1560, 1584];

interface Case { label: string; d: ResultDoc; kind: 'recorded' | 'marked' | 'busiest' }
function cases(): Case[] {
  const out: Case[] = [];
  for (const id of NIGHT_IDS) for (const mode of NIGHT_MODES) for (const en of [false, true]) for (const kind of ['recorded', 'marked', 'busiest'] as const) {
    setLang(en ? 'en' : 'ja');
    const r = kind === 'busiest' ? busiest(id, mode, en) : kind === 'marked' ? marked(night(id, mode), true, true, true) : night(id, mode);
    out.push({ label: `${id} ${mode} ${en ? 'en' : 'ja'} ${kind}`, d: buildResultDoc(r, gameData), kind });
  }
  setLang('ja');
  return out;
}
const CASES = cases();

describe('表の面（ui/result-layout）', () => {
  it('左の列: 語の下に理由・条件か杯・行が重ならずに並び、艇の様子（y 412）の 20 px 上で終わる。どの夜もどの行も落ちない', () => {
    expect(U.GAUGE_Y - U.FACT_BOTTOM).toBe(20);
    for (const { label, d } of CASES) {
      const c = resultColumn(d, m);
      expect(c.bottom, label).toBeLessThanOrEqual(U.FACT_BOTTOM);
      expect(c.gap, label).toBeGreaterThanOrEqual(U.GAP_MIN);
      expect(c.dropped, label).toBe(0);
      expect(c.reasonPx, label).toBeGreaterThanOrEqual(c.reason.length > 1 ? U.REASON_CUT_MIN : U.REASON_MIN);
      if (c.reason.length > 1) expect(c.reason[1]!.text, label).toMatch(/^[（(]/); // 2 行になる理由は括弧の前で折る
      expect(c.reason.length, label).toBeLessThanOrEqual(2);
      let y = c.ruleY;
      for (const r of c.reason) { expect(r.y, label).toBeGreaterThan(y); y = r.y + c.reasonPx * 0.9; expect(m(r.text, c.reasonPx), label).toBeLessThanOrEqual(U.COL + 0.5); }
      if (c.when) expect(c.when.x + c.when.w, label).toBeLessThanOrEqual(U.X + U.COL + 0.5);
      if (d.trophy) { expect(c.trophyY, label).toBeGreaterThan(y); y = c.trophyY + U.TROPHY_H; expect(U.X + m(d.trophy, U.TROPHY_PX) + 76, label).toBeLessThanOrEqual(U.X + U.COL); }
      for (const l of c.lines) {
        expect(l.px, label).toBeGreaterThanOrEqual(18);
        expect(l.x + m(l.text, l.px), `${label} ${l.text}`).toBeLessThanOrEqual(U.X + U.COL + 0.5);
        if (l.joined) continue;
        expect(l.y, `${label} ${l.text}`).toBeGreaterThanOrEqual(y - 0.01);
        y = l.y + l.px;
      }
    }
  });
  it('帰れなかった夜は、終わりの理由・夜明けの前後・米PT の行方のどの組でも「帰投地点まで」が出る。入らない時は後ろの事を丸ごと落とす（文の途中で切れない）', () => {
    let seen = 0;
    const ended = (Object.keys(REASON_LABEL) as MissionResult['reason'][]).filter((x) => x !== 'returned' && x !== 'cleared');
    for (const id of NIGHT_IDS) for (const en of [false, true]) for (const reason of ended) for (const dawn of [false, true]) for (const pt of [[1, 1, 1], [1, 0, 1], [0, 1, 1], [2, 0, 0], [0, 0, 2]] as const) {
      setLang(en ? 'en' : 'ja');
      const r = busiest(id, 'lost', en);
      if (!r.pt && pt[0] + pt[1] < 2) continue; // 米PT のいない任務は 1 通り
      Object.assign(r, { reason });
      Object.assign(r.dawn, { reached: dawn, caughtOutside: dawn });
      if (r.pt) Object.assign(r.pt, { sunk: pt[0], retired: pt[1], alive: pt[2] });
      const d = buildResultDoc(r, gameData);
      const c = resultColumn(d, m);
      const label = `${id} ${en ? 'en' : 'ja'} ${reason} ${dawn} ${pt.join()}`;
      expect([c.dropped, c.bottom <= U.FACT_BOTTOM], label).toEqual([0, true]);
      if (d.near) expect(c.lines.filter((l) => l.kind === 'near').map((l) => l.text).join(' '), label).toBe(d.near);
      seen++;
    }
    expect(seen).toBeGreaterThan(1000);
    setLang('ja');
    const long = 'あ'.repeat(70);
    const c = resultColumn({ en: false, head: { word: '任務未達', reason: '沈没', when: '', marks: [] }, cond: long, trophy: '', lead: long, state: long, near: '帰投地点まで あと 900 m' }, m);
    expect(c.dropped).toBeGreaterThan(0);
    expect(c.bottom).toBeLessThanOrEqual(U.FACT_BOTTOM);
    for (const kind of ['cond', 'lead', 'state'] as const) {
      const text = c.lines.filter((l) => l.kind === kind).map((l) => l.text).join('');
      expect(['', long], kind).toContain(text);
    }
  });
  it('任務の名と印は、上中央のビルド番号と右上のご褒美にかからない。判定の語は絵の艇（x 820〜）の手前', () => {
    for (const { label, d } of CASES) {
      const right = U.X + m(d.ident, U.IDENT_PX) + d.head.marks.reduce((a, t) => a + m(bare(t), U.IDENT_MARK_PX) + 24, 14);
      expect(right, label).toBeLessThanOrEqual(790);
      const word = U.X + m(d.head.word, d.en ? U.WORD_PX_EN : U.WORD_PX);
      expect(word, label).toBeLessThanOrEqual(760);
      if (d.reward && d.achieved) expect(1280 - U.M - m(d.reward, U.REWARD_PX) - 88, label).toBeGreaterThan(Math.max(right, word));
    }
    expect(U.IDENT_Y).toBeGreaterThanOrEqual(24 + 18 + 8); // ビルド番号（y 24・18 px）の下
  });
  it('艇の様子: 乗員の「全員無事」と燃料・燃料と時間がくっつかない（18 px 以上）・乗員の影は燃料の手前まで', () => {
    for (const { label, d } of CASES) {
      const g = d.gauge;
      const [, x1, x2, x3] = d.en ? U.GAUGE_DX_EN : U.GAUGE_DX;
      const crew = m(g.crewLabel, 16) + 8 + m(g.crewText, 20) + (g.safe ? 10 + m(d.en ? RESULT_SCREEN_EN.safe : RESULT_SAFE_JA, 16) : 0);
      expect(x1 + crew + 18, label).toBeLessThanOrEqual(x2);
      expect(x1 + Math.min(17, U.GAUGE_BAR[1] / g.crewTotal) * g.crewTotal, label).toBeLessThanOrEqual(x2 - 18);
      expect(m(g.hpText, 22) + 12, label).toBeLessThanOrEqual(x1);
      expect(x2 + Math.max(U.GAUGE_BAR[2], m(g.fuelText, 22)) + 18, label).toBeLessThanOrEqual(x3);
      expect(U.X + x3 + m(g.secs, 22), label).toBeLessThanOrEqual(690);
    }
  });
  it('得点の帯: 升は左から右へ隙間なく「もう一度」の上の合計まで。値と語は縮めずに入り、注は 16 px のまま入る（作り物の夜でも 0.85 倍まで）', () => {
    for (const { label, d, kind } of CASES) for (const W of WIDTHS) {
      const s = resultStrip(W, d.points, m);
      let x: number = U.M;
      d.points.forEach((q, i) => {
        const c = s.cells[i]!;
        expect(c.x, label).toBeCloseTo(x, 6);
        x += c.w;
        expect(m(String(q.value), 36), label).toBeLessThanOrEqual(c.w - 22);
        expect(m(q.label, 18), `${label} ${q.label}`).toBeLessThanOrEqual(c.w - 22 + (kind === 'busiest' ? 4 : 0));
        const note = m(bare(q.note), 16);
        expect(note * (kind === 'busiest' ? 0.85 : 1), `${label} W${W} ${q.note}`).toBeLessThanOrEqual(c.w - 22);
      });
      expect(x, label).toBeCloseTo(s.total.x, 6);
      expect(s.total.x, label).toBe(resultButtons(W).retry.x);
      const st = resultStoreLines(d.store, m);
      expect(st.lines.length, label).toBeLessThanOrEqual(3);
      for (const l of st.lines) expect(m(l, st.px) + 2 * Math.min(st.inset, 10), label).toBeLessThanOrEqual(U.TOTAL_W + 0.01);
      if (kind !== 'busiest') expect(st.inset, label).toBeGreaterThanOrEqual(15); // 幅いっぱいに詰めるのは作り物の「計 1,234,567 点・保存できず」だけ
      if (st.lines.length > 0) { expect(st.y + (st.lines.length - 1) * 19.5 + st.px, label).toBeLessThanOrEqual(U.STRIP_H - 4); expect(8 + st.totalPx, label).toBeLessThanOrEqual(st.y + 6); }
    }
  });
  it('3 つのボタン: 左に任務一覧・右にもう一度（今までの場所）・中央に戦闘記録。重ならず、下の余白 24 px', () => {
    for (const W of WIDTHS) {
      const b = resultButtons(W);
      expect([b.list.x, b.retry.x + b.retry.w]).toEqual([24, W - 24]);
      expect(b.log.x + b.log.w / 2).toBe(W / 2);
      expect(b.log.x - (b.list.x + b.list.w)).toBeGreaterThanOrEqual(100);
      expect(b.retry.x - (b.log.x + b.log.w)).toBeGreaterThanOrEqual(100);
      for (const q of [b.list, b.log, b.retry]) expect(q.y + q.h).toBe(720 - 24);
    }
    expect(U.STRIP_Y + U.STRIP_H).toBeLessThanOrEqual(U.BTN_Y - 8);
    expect(U.SHEET_Y + U.SHEET_H).toBeLessThanOrEqual(U.BTN_Y - 8);
    expect(U.GAUGE_Y + 51).toBeLessThan(U.STRIP_Y);
  });
});

describe('戦闘記録（ui/result-log-layout）', () => {
  it('2 つの列は板の内に収まり、行は重ならず・列からはみ出さず・16 px 以上（写した夜は 17 px 以上）', () => {
    const sizes = new Map<number, number>();
    for (const { label, d, kind } of CASES) for (const W of WIDTHS) {
      const l = resultLog(W, d, m);
      const where = `${label} W${W}`;
      sizes.set(l.px, (sizes.get(l.px) ?? 0) + 1);
      expect(l.bottom, where).toBeLessThanOrEqual(l.left.y + l.left.h + 0.5);
      expect(l.px, where).toBeGreaterThanOrEqual(kind === 'busiest' ? 16 : 17);
      expect([l.left.x, l.right.x + l.right.w], where).toEqual([U.M + U.SHEET_PAD, W - U.M - U.SHEET_PAD]);
      expect(l.right.x - (l.left.x + l.left.w), where).toBe(U.LOG_GAP);
      const rows = (rs: readonly LogRow[], w: number): void => {
        let y = -Infinity;
        for (const r of rs) {
          const half = r.row.quiet === true && rs.some((q) => q !== r && q.y === r.y);
          expect(r.px, where).toBeGreaterThanOrEqual(16);
          expect(r.y, `${where} ${r.lines[0]}`).toBeGreaterThanOrEqual(y - 0.5);
          for (const t of r.lines) { expect(t.trim(), where).not.toBe(''); expect(m(t, r.px), `${where} ${t}`).toBeLessThanOrEqual((half ? w / 2 : w) - U.LOG_ICON_W + 0.5); }
          if (!half) y = r.y + r.h;
        }
      };
      rows(l.night, l.left.w);
      rows(l.record, l.right.w);
      const lastBand = l.bands[l.bands.length - 1];
      if (lastBand && l.record[0]) expect(l.record[0].y, where).toBeGreaterThanOrEqual(lastBand.y + lastBand.h);
    }
    const n = [...sizes.values()].reduce((a, b) => a + b, 0);
    expect((sizes.get(LOG_PX_MAX) ?? 0) / n).toBeGreaterThan(0.7); // ほとんどの夜は一番大きい字
  });
  it('距離帯の段: 帯の名・今夜と点・通算の文・棒がぶつからない（棒は上の行の右端・通算の文は下の行）', () => {
    let seen = 0;
    for (const { label, d } of CASES) for (const W of WIDTHS) {
      const l = resultLog(W, d, m);
      l.bands.forEach((b, i) => {
        seen++;
        const q = b.band;
        const where = `${label} W${W} ${q.band}`;
        expect(m(q.band, Math.max(18, b.px - 1)), where).toBeLessThanOrEqual(BAND_X - 12);
        expect(m(q.career, b.careerPx), where).toBeLessThanOrEqual(l.right.w - BAND_X);
        expect(b.careerPx, where).toBeGreaterThanOrEqual(16);
        if (q.career) expect((b.px + b.careerPx) * 1.2, where).toBeLessThanOrEqual(b.h + (b.px === 16 ? 2 : 0)); // 2 行が段に入る（一番低い 38 px の段だけ字の上下の空きを使う）
        const dots = Math.max(m(q.tonight, b.px) + BAND_DOT.gap, BAND_DOT.min) + (q.hits + q.duds + q.misses) * BAND_DOT.pitch;
        if (q.tally) expect(dots + 12, where).toBeLessThanOrEqual(l.right.w - BAND_X - l.barW);
        expect(l.barW, where).toBeGreaterThanOrEqual(120);
        if (i > 0) expect(b.y, where).toBeGreaterThanOrEqual(l.bands[i - 1]!.y + l.bands[i - 1]!.h - 0.01);
        expect(q.hits + q.duds + q.misses, where).toBeGreaterThan(0);
      });
    }
    expect(seen).toBeGreaterThan(100);
  });
  it('段が 4 つまでの写した夜は、命中率の数（今夜 21 px・通算 20 px）が v0.13.5 までの 20 px より小さくならない（CLAUDE.md §9）', () => {
    let seen = 0;
    for (const { label, d, kind } of CASES) for (const W of WIDTHS) {
      if (kind !== 'recorded' || !d.bands.some((b) => b.career)) continue;
      for (const b of resultLog(W, d, m).bands) { seen++; expect([b.px, b.careerPx], `${label} W${W}`).toEqual([21, 20]); }
    }
    expect(seen).toBeGreaterThan(20);
    // 6 本を同じ距離で撃って不発もある夜でも、棒は点の右に残る
    const r = busiest('us_02', 'lost', false);
    r.bands = r.bands.map((b, i) => ({ ...b, shots: i === 1 ? 6 : 0, hits: i === 1 ? 3 : 0, duds: i === 1 ? 1 : 0 }));
    expect(resultLog(1280, buildResultDoc(r, gameData), m).barW).toBeGreaterThanOrEqual(90);
  });
  it('来なかった行（味方機・敵機）は 1 行に並ぶ', () => {
    const r = night('us_02', 'ret');
    Object.assign(r, { friendlyEnabled: true, friendlyPhase: 0, seaplaneEnabled: true, seaplaneSorties: 0 });
    const l = resultLog(1280, buildResultDoc(r, gameData), m);
    const [a, b] = l.night.filter((x) => x.row.quiet);
    expect([a!.row.text, b!.row.text]).toEqual(['味方機: 来ず', '敵機: 来ず']);
    expect(a!.y).toBe(b!.y);
    expect(b!.x).toBeGreaterThan(a!.x + 100);
  });
});

describe('折り返し（ui/result-wrap）', () => {
  it('意味の切れ目で折る: 文の終わり・区切り・括弧の前・読点。行の頭に閉じる字を置かない', () => {
    expect(wrapText('達成の条件: 駆逐艦を撃沈して帰投（ハードは2隻とも）。敵艦隊がいなくなれば帰投は不要', 20, 612, m)).toEqual(['達成の条件: 駆逐艦を撃沈して帰投（ハードは2隻とも）。', '敵艦隊がいなくなれば帰投は不要']);
    expect(wrapText('敵機: 見失わせた 1 回（減速まで 2.3 秒） → 照明弾の下 18.4 秒 ・ 砲撃 14 発', 21, 480, m)[0]).toBe('敵機: 見失わせた 1 回（減速まで 2.3 秒） →');
    for (const { d } of CASES) for (const r of [...d.night, ...d.record, d.boat]) for (const w of [540, 612, 680]) {
      const lines = wrapText(r.text, 20, w, m);
      for (const l of lines) {
        expect(m(l, 20), l).toBeLessThanOrEqual(w + 0.5);
        expect(l, r.text).not.toMatch(/^[）」』、。・／％%)\]!?！？ー々…〜]/);
        expect(l.trimEnd(), r.text).toBe(l);
      }
      expect(lines.join('').replace(/[\s\u00a0・·／]/g, '')).toBe(r.text.replace(/[\s\u00a0・·／]/g, ''));
    }
  });
  it('語の中（漢字どうし・片仮名どうし・送り仮名の前）と、名とその数の間では折らない。括弧の中は区切りと読点の後だけ', () => {
    const cut = (text: string, w: number, px = 21): string[] => wrapText(text, px, w, m);
    const barge = '大発の撃破 4 隻 ・ 距離 180〜460 m ・ 大発に気づかれた距離 520 m ・ 13mm の被弾 22 発（HP −44）';
    const raid = 'Dawn +15 s · Raid: 1 wave · 2 bombs (you 1, VIP boat 1) · hits: you 0, VIP boat 1 · turns — s';
    const raidJa = '夜明け後 15 秒 ・ 空襲 1 波 ・ 爆弾 2 発（自艇 1・僚艇 1） ・ 命中 自艇 0・僚艇 1 ・ 転舵 — 秒';
    for (const w of [540, 612, 680]) for (const px of [18, 21, 24]) {
      const has = (text: string, part: string): void => expect(cut(text, w, px).some((l) => l.includes(part)), `${part}: ${cut(text, w, px).join(' | ')}`).toBe(true);
      has(barge, '距離 520 m');
      has(barge, '13mm の被弾 22 発');
      has(raid, 'VIP boat 1');
      has(raidJa, '自艇 1');
      has(raidJa, '僚艇 1）');
    }
    const word = (c: string): string => (/[一-龥々]/.test(c) ? 'k' : /[ァ-ヶー]/.test(c) ? 't' : c);
    for (const { d } of CASES) for (const r of [...d.night, ...d.record, d.boat]) for (const w of [540, 680]) for (const px of [20, 24]) {
      const lines = wrapText(r.text, px, w, m);
      let at = 0;
      for (let i = 0; i + 1 < lines.length; i++) {
        const end = r.text.indexOf(lines[i]!, at) + lines[i]!.length;
        at = r.text.indexOf(lines[i + 1]!, end);
        const [a, b] = [r.text[end - 1]!, r.text[at]!];
        if (at === end) expect([word(a), lines.join(' | ')], r.text).not.toEqual([word(b), lines.join(' | ')]);
        if (at === end) expect(b, lines.join(' | ')).not.toMatch(/[ぁ-ゖ]/);
        if (/^ ?$/.test(r.text.slice(end, at)) && !/[、,・。→／]/.test(a)) expect(b, lines.join(' | ')).not.toMatch(/\d/);
      }
    }
  });
  it('行の数は一番少なく（どの切れ目を選んでも増えない）・どうしても入らない長い語は字で折る', () => {
    expect(wrapText('漢'.repeat(40), 20, 400, m)).toEqual(['漢'.repeat(20), '漢'.repeat(20)]);
    expect(wrapText('あい', 20, 10, m)).toEqual(['あい']); // 1 字も入らない幅では折らない（作る時の縮めに任せる）
    expect(wrapText('Required: See the transport finish unloading, then return', 20, 612, m)).toHaveLength(2);
  });
  it('長い括弧の中でしか折れない英語は語の間で折り、語と数は割らない（v0.13.7。ほかに折れる所があれば今までどおり括弧の中では折らない）', () => {
    const text = 'Uses the doctrine (friendly destroyers fire their torpedoes from 3,800 m while a searchlight holds them, historical too)';
    const words = text.split(' ');
    for (const w of [300, 380, 440, 520, 660]) for (const px of [16, 18, 20]) {
      const lines = wrapText(text, px, w, m);
      expect(lines.join(' '), `${w} ${px}`).toBe(text); // 空白でだけ折れた
      expect(lines.flatMap((l) => l.split(' '))).toEqual(words);
      for (const l of lines) expect(m(l, px)).toBeLessThanOrEqual(w + 0.5);
      expect(lines.some((l) => /^3,800|^m /.test(l)), lines.join(' | ')).toBe(false);
    }
    // 折れない空白（NBSP）は括弧の外でも折らない
    for (const w of [90, 120, 150]) expect(wrapText('上限 18 kt\u00a0も同じ', 20, w, m).some((l) => l.startsWith('も'))).toBe(false);
  });
  it('1 行に入れば縮めて 1 行・入らなければ折る。折った文を行の数の変わらない大きさまで大きく', () => {
    expect(fitOrWrap('短い文', 20, 18, 612, m)).toEqual({ px: 20, lines: ['短い文'] });
    const one = fitOrWrap('あ'.repeat(32), 20, 18, 612, m);
    expect([one.lines.length, one.px]).toEqual([1, 19]);
    const two = fitOrWrap('あ'.repeat(40), 20, 18, 612, m);
    expect([two.lines.length, two.px]).toEqual([2, 20]);
  });
});

describe('短く余る最後の行（表の面）', () => {
  it('写した夜の条件・頭の行・艦の行は、最後の行が幅の 3 割より短く余らない（行の数と大きさは同じまま早めに折る）', () => {
    const w = U.COL - U.ICON_W;
    for (const { label, d, kind } of CASES) {
      if (kind === 'busiest') continue;
      for (const l of resultColumn(d, m).lines) if (!l.icon) expect(m(l.text, l.px), `${label} ${l.text}`).toBeGreaterThanOrEqual(w * 0.3);
    }
    const text = 'Required: See the transport finish unloading, then return';
    expect(fitOrWrap(text, 20, 18, w, m)).toEqual({ px: 20, lines: ['Required: See the transport finish', 'unloading, then return'] });
  });
});

describe('配線（ソース）', () => {
  it('どの字も幅を超えたら作る時に 1 回だけ縮める（字の測りが端末で違っても、はみ出さない）', () => {
    const src = (f: string): string => readFileSync(`src/ui/${f}`, 'utf8');
    expect(src('result-kit.ts')).toContain('const k = o.maxW !== undefined && w > o.maxW ? o.maxW / w : 1;');
    for (const s of ["r.lines.join('\\n'), r.px, color, { bold: lead, blur: 0, lineH: r.lh, maxW: w - U.LOG_ICON_W }", 'd.headLine, 24,', 'maxW: col.w - BAND_X']) expect(src('result-log.ts')).toContain(s);
    expect(src('result-front.ts')).toContain('l.text, l.px, look.color, { maxW:');
  });
});
