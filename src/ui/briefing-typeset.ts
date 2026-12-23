// 出撃準備の文の組み直し（v0.13.5。純粋な関数）: core/briefing（と briefing-en）が作る 6 行の字を 1 字も変えず、行の作り手が書いた区切り（「 ・ 」「、」・括弧）で分けて、
// 目的・成功・計器（見える・見つかる距離・時計・燃料・魚雷）・敵の識別表・危険・一言の行に置く。落とすのは区切りと、自分の行を貰った括弧だけ。
// 形に読めない句は計器にせず一言の行へ字のまま出す（場所が変わることはあっても消えない。tests/briefing-typeset が 13 任務 × 形 × 言語で字の数を数える）。
import type { BriefingRow } from '../core/briefing';
import type { MoonPhase } from '../core/visibility';

/**
 * 行の作り手の文の形（読むだけ＝画面に出す文ではない。scripts/i18n/scan-ja の CARRIED_OWNERS）: 数字と単位・見える距離・見つかる距離・空からの見え方・今夜いない危険・8 方位・一言の印
 */
const GRAMMAR = {
  open: /[（(]/,
  close: /[）)]/,
  dot: /[・\u00b7]/,
  comma: /、/,
  figure: /^(.*?)[ \u00a0]?(\d+(?:\.\d+)?)[ \u00a0](秒|gal|本|s|torpedoes|torpedo)$/,
  torpedoes: /^(本|torpedo|torpedoes)$/,
  sight: /^(見える|Sight)[ \u00a0](\d+)[ \u00a0]m$/,
  spottedJa: /^(見つかる)[ \u00a0](巡航)[ \u00a0](\d+)[ \u00a0]m／(静音)[ \u00a0](\d+)[ \u00a0]m$/,
  spottedEn: /^(Spotted at)[ \u00a0](\d+)[ \u00a0]m (cruising) \/ (\d+)[ \u00a0]m (quiet)$/,
  airJa: /^(空から)[ \u00a0](航跡)[ \u00a0](\d+)[ \u00a0]m／(動く船体)[ \u00a0](\d+)[ \u00a0]m／(停止は見えない)$/,
  airEn: /^(From the air:) (wake)[ \u00a0](\d+)[ \u00a0]m \/ (moving hull)[ \u00a0](\d+)[ \u00a0]m \/ (stopped: unseen)$/,
  absent: /（今夜は [^）]*なし）$|\(none tonight: [^)]*\)$/,
  dirs: [[/北東|northeast/g, 45], [/南東|southeast/g, 135], [/南西|southwest/g, 225], [/北西|northwest/g, 315], [/北|north/g, 0], [/東|east/g, 90], [/南|south/g, 180], [/西|west/g, 270]],
  notes: [
    [/^出撃前|^Before sortie/, 'calm'], [/レーダー|Radar/, 'radar'], [/マーカー|marker/, 'marker'], [/帰投の輪|home ring/, 'ring'], [/揚陸|Unloading/, 'unload'],
    [/^魚雷|^Torpedoes/, 'torp'], [/航跡|Wake/, 'wake'], [/編隊|formation/, 'plane'], [/停止|stopped/, 'eye'],
  ],
} as const;

/** 一言の行の項目の種類（印を選ぶ。どれでもなければ機銃） */
export type BriefNoteKind = 'calm' | 'radar' | 'marker' | 'ring' | 'unload' | 'wake' | 'plane' | 'eye' | 'torp' | 'mg';
export function noteKindOf(text: string): BriefNoteKind {
  return GRAMMAR.notes.find(([re]) => re.test(text))?.[1] ?? 'mg';
}

/** 月の印: 新月・半月・満月・昼、言い換えのある闇夜（「月没後」）は水平線つき */
export type MoonGlyph = 'dark' | 'half' | 'set' | 'day' | 'full';
export function moonGlyphOf(moon: MoonPhase, relabeled: boolean): MoonGlyph {
  if (moon === 'dark') return relabeled ? 'set' : 'dark';
  return moon === 'half' || moon === 'day' ? moon : 'full';
}

/** 数字の計器 1 つ（「夜明けまで」270 秒（昼の空は味方…）） */
export interface BriefFigure {
  label: string;
  num: string;
  unit: string;
  note: string;
}
/** 距離の棒 1 本（海図の輪と同じ数） */
export type RangeKind = 'see' | 'quiet' | 'cruise';
export interface BriefBar {
  group: string;
  label: string;
  m: number;
  kind: RangeKind;
}
export interface BriefEnemy {
  name: string;
  /** 「×2」。書いていなければ '' */
  count: string;
}
export interface BriefView {
  /** 目的・成功・月（時）・敵・危険・条件 */
  labels: readonly string[];
  goal: string;
  success: string;
  /** 成功の最後の括弧（帰投地点の輪・壕や陰） */
  ring: string;
  moon: string;
  bars: BriefBar[];
  /** 距離の無い任務（jp_03）の月（時）の行の残り */
  skyLines: string[];
  enemy: BriefEnemy[];
  /** 敵の行の最後の括弧（来る方角・停泊の方角） */
  from: string;
  enemyExtra: string[];
  hazards: string[];
  absent: string;
  hazardHint: string[];
  clock: BriefFigure | null;
  fuel: BriefFigure | null;
  weapon: BriefFigure | null;
  /** 一言の行（レーダー・見え方の残り → 条件の残り） */
  notes: string[];
}

const isOpen = (c: string): boolean => GRAMMAR.open.test(c);
const isClose = (c: string): boolean => GRAMMAR.close.test(c);
const isDot = (c: string | undefined): boolean => c !== undefined && GRAMMAR.dot.test(c);

/** 句に分ける: 括弧の外の「 ・ 」「 · 」（後ろは空白か NBSP） */
export function briefClauses(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (isOpen(c)) depth++;
    else if (isClose(c)) depth--;
    const next = text[i + 2];
    if (depth === 0 && c === ' ' && isDot(text[i + 1]) && (next === ' ' || next === '\u00a0')) {
      out.push(cur);
      cur = '';
      i += 2;
      continue;
    }
    cur += c;
  }
  out.push(cur);
  return out;
}

/** 並べた名に分ける: 括弧の外の「、」か ', ' */
export function briefItems(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (isOpen(c)) depth++;
    else if (isClose(c)) depth--;
    const comma = c === ',' && text[i + 1] === ' ';
    if (depth === 0 && (GRAMMAR.comma.test(c) || comma)) {
      out.push(cur);
      cur = '';
      if (comma) i++;
      continue;
    }
    cur += c;
  }
  out.push(cur);
  return out;
}

/** 文の最後の括弧の組を外す: [前, 括弧ごとの組]（最後が括弧でなければ [文, '']） */
export function briefTail(text: string): [string, string] {
  if (!isClose(text[text.length - 1] ?? '')) return [text, ''];
  let depth = 0;
  for (let i = text.length - 1; i >= 0; i--) {
    const c = text[i]!;
    if (isClose(c)) depth++;
    else if (isOpen(c) && --depth === 0) return [text.slice(0, i).trimEnd(), text.slice(i)];
  }
  return [text, ''];
}

/** 自分の行を貰った組の外の括弧を外す */
export function bareGroup(s: string): string {
  return s.replace(/^ ?[\uff08(]|[\uff09)]$/g, '');
}

/** 「夜明けまで 270 秒（…）」→ 計器。「名 数 単位」の形でなければ null */
export function figureOf(clause: string): BriefFigure | null {
  const [head, note] = briefTail(clause);
  const m = GRAMMAR.figure.exec(head);
  return m ? { label: m[1]!, num: m[2]!, unit: m[3]!, note } : null;
}

/** 月（時）の行の句から距離の棒を取り出す（残りはそのまま返す） */
function barsOf(clauses: readonly string[]): { bars: BriefBar[]; rest: string[] } {
  const bars: BriefBar[] = [];
  const rest: string[] = [];
  const pair = (group: string, quiet: string, quietM: string, cruise: string, cruiseM: string): void => {
    bars.push({ group, label: quiet, m: Number(quietM), kind: 'quiet' }, { group, label: cruise, m: Number(cruiseM), kind: 'cruise' });
  };
  for (const c of clauses) {
    const see = GRAMMAR.sight.exec(c);
    const ja = GRAMMAR.spottedJa.exec(c);
    const en = GRAMMAR.spottedEn.exec(c);
    const air = GRAMMAR.airJa.exec(c) ?? GRAMMAR.airEn.exec(c);
    if (see) bars.push({ group: '', label: see[1]!, m: Number(see[2]), kind: 'see' });
    else if (ja) pair(ja[1]!, ja[4]!, ja[5]!, ja[2]!, ja[3]!);
    else if (en) pair(en[1]!, en[5]!, en[4]!, en[3]!, en[2]!);
    else if (air) {
      pair(air[1]!, air[4]!, air[5]!, air[2]!, air[3]!);
      rest.push(air[6]!);
    } else rest.push(c);
  }
  return { bars, rest };
}

function enemyOf(item: string): BriefEnemy {
  const m = /^(.*) (\u00d7\d+)$/.exec(item);
  return m ? { name: m[1]!, count: m[2]! } : { name: item, count: '' };
}

/** 6 行（目的・成功・月か時・敵・危険・条件）を画面の置き場に分ける */
export function briefView(rows: readonly BriefingRow[]): BriefView {
  const [goal, successRow, moonRow, enemyRow, hazardRow, termsRow] = rows.map((r) => r.text) as [string, string, string, string, string, string];
  const [success, ring] = briefTail(successRow);
  const sky = briefClauses(moonRow);
  const { bars, rest } = barsOf(sky.slice(1));
  const enemy = briefClauses(enemyRow);
  const [enemyList, from] = briefTail(enemy[0]!);
  const hazard = briefClauses(hazardRow);
  const [hazardList, absent] = GRAMMAR.absent.test(hazard[0]!) ? briefTail(hazard[0]!) : [hazard[0]!, ''];
  const terms = briefClauses(termsRow);
  const clock = figureOf(terms[0] ?? '');
  const fuel = figureOf(terms[1] ?? '');
  const third = figureOf(terms[2] ?? '');
  const weapon = third && GRAMMAR.torpedoes.test(third.unit) ? third : null;
  const unread = [clock ? '' : (terms[0] ?? ''), fuel ? '' : (terms[1] ?? '')].filter((t) => t !== '');
  return {
    labels: rows.map((r) => r.label),
    goal,
    success,
    ring,
    moon: sky[0]!,
    bars,
    skyLines: bars.length > 0 ? [] : rest,
    enemy: briefItems(enemyList).map(enemyOf),
    from,
    enemyExtra: enemy.slice(1),
    hazards: briefItems(hazardList),
    absent,
    hazardHint: hazard.slice(1),
    clock,
    fuel,
    weapon,
    notes: [...(bars.length > 0 ? rest : []), ...unread, ...terms.slice(weapon ? 3 : 2)],
  };
}

/** 句の中の 8 方位の語 → 度（長い語から探す。海図の矢じり＝文と同じ向き） */
export function dirsOf(text: string): number[] {
  const out: number[] = [];
  let t = text;
  for (const [re, deg] of GRAMMAR.dirs) {
    if (t.search(re) < 0) continue;
    out.push(deg);
    t = t.replace(re, '*');
  }
  return out;
}
