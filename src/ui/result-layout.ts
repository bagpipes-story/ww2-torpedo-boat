// Result の表の面の置き方（v0.13.6。純粋な関数。W は 1280〜1584・高さ 720。論理 px）。字の幅は measure で受け取る（画面では作った Text の幅、tests では ui/evac-text の jaWidthPx）。
import { RESULT_UI as U } from '../config/result-layout-config';
import { bare, type ResultHead, type ResultPoint } from './result-doc';
import { fitOrWrap, type Measure } from './result-wrap';

export interface Box { x: number; y: number; w: number; h: number }
const NEAR_GAP = 26;
export function resultButtons(W: number): { list: Box; log: Box; retry: Box } {
  const b = (x: number, w: number): Box => ({ x, y: U.BTN_Y, w, h: U.BTN_H });
  return { list: b(U.M, U.BTN_W), log: b(W / 2 - U.LOG_W / 2, U.LOG_W), retry: b(W - U.M - U.BTN_W, U.BTN_W) };
}

export type FactKind = 'cond' | 'lead' | 'state' | 'near';
export interface ColumnLine { kind: FactKind; text: string; x: number; y: number; icon: boolean; px: number; /** 前の行の右に続く */ joined?: boolean }
export interface ResultColumn { word: number; ruleY: number; reasonPx: number; reason: { text: string; y: number }[]; when: Box | null; trophyY: number; lines: ColumnLine[]; bottom: number; gap: number; /** 落とした事の数 */ dropped: number }
export interface ColumnIn { en: boolean; head: ResultHead; cond: string; trophy: string; lead: string; state: string; near: string }

/** 終わりの理由: 1 行（29 → 24 px）。入らなければ括弧の前で 2 行（22 px まで。「Enemy fleet gone / (friendly skies · no return needed)」）、それでも入らなければふつうの折り返し */
function reasonLines(text: string, w: number, m: Measure): { px: number; lines: string[] } {
  const f = fitOrWrap(text, U.REASON_PX, U.REASON_MIN, w, m, true);
  const cut = text.search(/（| \(/);
  if (f.lines.length === 1 || cut <= 0) return f;
  const lines = [text.slice(0, cut), text.slice(cut).trim()];
  for (let px: number = U.REASON_PX; px >= U.REASON_CUT_MIN; px--) if (lines.every((l) => m(l, px, true) <= w)) return { px, lines };
  return f;
}

/** 左の列: 語 → 線 → 理由と「夜明け後 N 秒」の札 → 達成の条件か杯 → 本文の頭・艦の行・帰投地点まで。間は 20 px から 4 px まで詰め、なお入らなければ後ろの事を丸ごと落とす（今の終わりの理由ではどの夜も落ちない＝tests/result-layout。戦闘記録には必ずある） */
export function resultColumn(d: ColumnIn, m: Measure): ResultColumn {
  const word = U.WORD_Y + (d.en ? 8 : 0);
  const ruleY = word + (d.en ? U.WORD_H_EN : U.WORD_H) + 2;
  const whenW = d.head.when ? m(bare(d.head.when), U.WHEN_PX) + 20 + 14 : 0;
  const r = reasonLines(d.head.reason, U.COL - whenW, m);
  const lh = r.px * U.REASON_LH;
  const tw = U.COL - U.ICON_W;
  const groups: ColumnLine[][] = [];
  const line = (kind: FactKind, text: string, first: boolean, px: number = U.TEXT_PX): ColumnLine => ({ kind, text, x: U.X + U.ICON_W, y: 0, icon: first, px });
  const flow = (kind: FactKind, text: string): ColumnLine[] => {
    const f = fitOrWrap(text, U.TEXT_PX, 18, tw, m);
    return f.lines.map((s, i) => line(kind, s, i === 0, f.px));
  };
  if (d.cond) groups.push(flow('cond', d.cond));
  const facts = flow('lead', d.lead);
  if (d.state) facts.push(...flow('state', d.state));
  if (d.near) {
    // 艦の行が短ければ、その右に続ける（入らなければ次の行）
    const s = facts[facts.length - 1]!;
    const w = s.kind === 'state' ? m(s.text, s.px) + NEAR_GAP + U.ICON_W : Infinity;
    if (w + m(d.near, U.TEXT_PX) <= tw) facts.push({ ...line('near', d.near, true), x: s.x + w, joined: true });
    else facts.push(...flow('near', d.near));
  }
  groups.push(facts);
  for (let gap: number = U.GAP_MAX; ; gap -= 2) {
    let y = ruleY + 10;
    const reason = r.lines.map((text) => {
      const o = { text, y };
      y += lh;
      return o;
    });
    const last = reason[reason.length - 1]!;
    const when = d.head.when ? { x: U.X + m(last.text, r.px, true) + 14, y: last.y + r.px * 0.58 - U.WHEN_H / 2, w: whenW - 14, h: U.WHEN_H } : null;
    y += gap - 4;
    let trophyY = 0;
    if (d.trophy) {
      trophyY = y;
      y += U.TROPHY_H + gap;
    }
    const lines: ColumnLine[] = [];
    for (const g of groups) {
      for (const l of g) {
        if (l.joined) y -= U.TEXT_LH;
        lines.push({ ...l, y });
        y += U.TEXT_LH;
      }
      y += gap;
    }
    const bottomOf = (): number => lines[lines.length - 1]!.y + lines[lines.length - 1]!.px;
    if (bottomOf() <= U.FACT_BOTTOM || gap <= U.GAP_MIN) {
      // 1 つの事（絵のある行から次の絵のある行の前まで）ごと落とす＝文の途中で切れない
      let dropped = 0;
      while (bottomOf() > U.FACT_BOTTOM) {
        let head = lines.length - 1;
        while (head > 0 && !lines[head]!.icon) head--;
        if (head === 0) break;
        lines.length = head;
        dropped++;
      }
      return { word, ruleY, reasonPx: r.px, reason, when, trophyY, lines, bottom: bottomOf(), gap, dropped };
    }
  }
}

/** 得点の帯: 項の升（注の長い升は広く）と、右端の合計。どの任務も 5〜6 項 */
export function resultStrip(W: number, parts: readonly ResultPoint[], m: Measure): { cells: { x: number; w: number }[]; total: Box } {
  const w = W - 2 * U.M - U.TOTAL_W;
  const even = w / parts.length;
  const wt = parts.map((p) => Math.max(1, (Math.max(m(bare(p.note), 16), m(p.label, 18), m(String(p.value), 36, true)) + 34) / even));
  const sum = wt.reduce((a, b) => a + b, 0);
  let x: number = U.M;
  return { cells: wt.map((k) => {
    const c = { x, w: (w * k) / sum };
    x += c.w;
    return c;
  }), total: { x: W - U.M - U.TOTAL_W, y: U.STRIP_Y, w: U.TOTAL_W, h: U.STRIP_H } };
}

/** 合計の下のストアの点「ストア +1,383 ・ 開店 +3,000（計 4,383 点）」: 17 → 16 px で 1 行、入らなければ 括弧の前で 2 行、それでも入らなければ区切りでも折って 3 行（開店の支度金の夜だけ）。行が増えるほど合計の字を小さく。
 * inset は右の余白（1 行が幅いっぱいの夜だけ左右を同じに詰める＝16 px より小さくしない） */
export function resultStoreLines(store: string, m: Measure): { px: number; lines: string[]; totalPx: number; y: number; inset: number } {
  const w = U.TOTAL_W - 30;
  const of = (px: number, lines: string[], totalPx: number, y: number) => ({ px, lines, totalPx, y, inset: Math.max(4, Math.min(16, (U.TOTAL_W - Math.max(0, ...lines.map((l) => m(l, px)))) / 2)) });
  if (!store) return of(17, [], 62, 0);
  if (m(store, 17) <= w) return of(17, [store], 62, 82);
  if (m(store, 16) <= w) return of(16, [store], 62, 83);
  const i = store.search(/（| \(/);
  const head = store.slice(0, i);
  const tail = store.slice(i).trim();
  return m(head, 16) <= w ? of(16, [head, tail], 54, 68) : of(16, [...head.split(/ [・·] /), tail], 44, 51);
}
