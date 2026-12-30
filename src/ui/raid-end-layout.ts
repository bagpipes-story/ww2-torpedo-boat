// 殴り込みの夜の終わりの画面の置き方（v0.13.20。純粋・Phaser なし。tests/raid-end-panel）: 数の帯の升の幅は中身から（英語の長い注も 16 px のまま収まる。足りなければ注を 2 段に折る）・左の列の表は列をそろえる。
// 字の幅は呼ぶ側の測り（Measure）で。帯の目盛りは 1 本・1 隻ごと（多すぎれば 1 本の帯）。
import { RAID_END_TICK as T, RAID_END_UI as U } from '../config/raid-end-config';
import { raidEndRuns, type RaidEndDoc, type RaidEndFact, type RaidEndTile } from './raid-end-doc';
import { wrapText, type Measure } from './result-wrap';

/** 升: 左の仕切り x・幅 w と、注の行（中身は x + PAD から幅 w − 2 PAD） */
export interface RaidEndCell { readonly x: number; readonly w: number; readonly notes: readonly string[] }
export interface RaidEndStrip { readonly cells: readonly RaidEndCell[]; /** ストアの点（無い夜は null） */ readonly total: RaidEndCell | null }

/** 全部を包む括弧だけを外す（「（計 12,345 点）」→「計 12,345 点」。途中から始まる括弧は残す） */
export const unwrapNote = (s: string): string => (/^[（(][^（(]*[）)]$/.test(s) ? s.slice(1, -1) : s);
/** 余りの幅の分け方（旗艦の升を主役に） */
const SHARE = [2, 1, 1, 1] as const;
/** 数の右の「/38 隻」 */
export const raidEndOf = (q: RaidEndTile): string => [q.of === '' ? '' : `/${q.of}`, q.unit].filter((s) => s !== '').join(' ');

function need(q: RaidEndTile, notes: readonly string[], numPx: number, m: Measure): number {
  const num = m(q.value, numPx, true) + 5 + m(raidEndOf(q), U.OF_PX);
  return Math.ceil(Math.max(m(q.label, U.LABEL_PX) + U.ICON_W, num, ...notes.map((s) => m(s, U.NOTE_PX)))) + 2 * U.PAD;
}

export function raidEndStrip(W: number, d: Pick<RaidEndDoc, 'tiles' | 'store'>, m: Measure): RaidEndStrip {
  const totalW = d.store ? U.TOTAL_W : 0;
  const room = W - 2 * U.M - totalW;
  const notes = d.tiles.map((q) => [q.note, q.extra].filter((s) => s !== '').map(unwrapNote));
  const px = (i: number): number => (i === 0 ? U.HERO_PX : U.NUM_PX);
  let w = d.tiles.map((q, i) => need(q, notes[i]!, px(i), m));
  // 入り切らなければ、注が 1 行だけの升から長い順に 2 段へ折る
  for (let guard = 0; guard < 4 && w.reduce((a, b) => a + b, 0) > room; guard++) {
    const at = notes.reduce((best, n, i) => (n.length === 1 && (best < 0 || m(n[0]!, U.NOTE_PX) > m(notes[best]![0]!, U.NOTE_PX)) ? i : best), -1);
    if (at < 0) break;
    const long = notes[at]![0]!;
    notes[at] = wrapText(long, U.NOTE_PX, m(long, U.NOTE_PX) * 0.62, m);
    w = d.tiles.map((q, i) => need(q, notes[i]!, px(i), m));
  }
  const sum = w.reduce((a, b) => a + b, 0);
  const share = SHARE.reduce((a, b) => a + b, 0);
  const cells: RaidEndCell[] = [];
  let x: number = U.M;
  w.forEach((v, i) => {
    const cw = sum > room ? (v * room) / sum : v + ((room - sum) * SHARE[i]!) / share;
    cells.push({ x, w: cw, notes: notes[i]! });
    x += cw;
  });
  const total = d.store ? { x: W - U.M - totalW, w: totalW, notes: d.store.note === '' ? [] : wrapText(unwrapNote(d.store.note), U.NOTE_PX, totalW - 2 * U.PAD, m) } : null;
  return { cells, total };
}

/** 表の 1 切れ（列の左端から x。num は大きく明るい数） */
export interface RaidEndRun { readonly text: string; readonly x: number; readonly num: boolean }
export interface RaidEndTable { readonly rows: readonly { readonly head: string; readonly runs: readonly RaidEndRun[] }[]; readonly w: number }

export function raidEndTable(facts: readonly RaidEndFact[], m: Measure): RaidEndTable {
  const runW = (t: string, num: boolean): number => m(t, num ? U.FACT_NUM_PX : U.FACT_PX, num);
  const itemW = (s: string): number => raidEndRuns(s).reduce((a, r) => a + runW(r.text, r.num), 0);
  const headW = Math.max(0, ...facts.map((f) => m(f.head, U.FACT_PX)));
  const cols = Math.max(0, ...facts.map((f) => f.items.length));
  const at: number[] = [];
  let x = headW > 0 ? headW + U.FACT_HEAD_GAP : 0;
  for (let c = 0; c < cols; c++) {
    at.push(x);
    x += Math.max(...facts.map((f) => (f.items[c] === undefined ? 0 : itemW(f.items[c]!)))) + U.FACT_GAP;
  }
  const rows = facts.map((f) => ({
    head: f.head,
    runs: f.items.flatMap((s, c) => {
      let rx = at[c]!;
      return raidEndRuns(s).map((r) => {
        const run = { text: r.text, x: rx, num: r.num };
        rx += runW(r.text, r.num);
        return run;
      });
    }),
  }));
  return { rows, w: Math.max(0, x - U.FACT_GAP) };
}

/** 帯の目盛り 1 つの送り（細くなりすぎる数なら 0 = 1 本の帯で） */
export const raidEndPitch = (w: number, of: number): number => (of > 0 && w / of >= T.min ? w / of : 0);
