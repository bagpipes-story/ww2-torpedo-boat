// 殴り込みの夜の終わりの文書（v0.13.20。純粋・Phaser なし。tests/raid-end-doc）: 題と行（ui/raid-lines の raidEndTitle・raidEndPanelLines。日本語も英語も）を、区切りの所で「切るだけ」＝字は足さない・落とさない
// （任務の結果の ui/result-doc と同じ考え）。題 → 大きい語と理由、最後の行 → 上の 1 行（面・方針・秒）、数の行の先頭 → 升、残り → 左の列の行。
import { RAID_END_SPENT, RAID_END_WIPED, type RaidWorld } from '../core/raid-types';
import { textEm } from './line-split';

/** 題に使う決着: 艇がみな沈んで終わった夜は「全滅」（最後の艇が沈んだその瞬間は、世界の決着の番号がまだ「撃ち尽くした」の事がある。世界の値は変えない） */
export const raidEndShown = (w: Pick<RaidWorld, 'end' | 'boats'>): number => (w.end === RAID_END_SPENT && w.boats.every((b) => !b.afloat) ? RAID_END_WIPED : w.end);

/** 数の升: 題・数・分母（無ければ ''）・単位・下の注（括弧の中） */
export interface RaidEndTile { readonly label: string; readonly value: string; readonly of: string; readonly unit: string; readonly note: string }
export interface RaidEndDoc {
  /** 面・方針・秒（「5 面 決戦の本隊 ・ 方針 自動（包囲連携） ・ 0:55」） */
  readonly ident: string;
  readonly word: string;
  readonly reason: string;
  /** 面の進み（無い夜は ''） */
  readonly progress: string;
  /** 旗艦への命中・撃沈した護衛・命中・沈んだ艇 */
  readonly tiles: readonly RaidEndTile[];
  /** ストアの点（無い夜は null） */
  readonly store: RaidEndTile | null;
  /** 升に入らない行（銃撃で爆発・友軍艦・水上機・装備） */
  readonly facts: readonly string[];
}

/** 行の区切り（日本語の「 ・ 」・英語の「 · 」） */
const SEP = / [・·] /;
const sepOf = (s: string): string => (SEP.exec(s) ?? [' ・ '])[0]!;
/** 「題 12/34 隻（…）」「題 +1,530 …」→ 升 */
const CELL = /^(.*?) (\+?[\d,]+)(?:\/(\d+))?(.*)$/;
export function raidEndTile(s: string): RaidEndTile {
  const m = CELL.exec(s);
  if (!m) return { label: s, value: '', of: '', unit: '', note: '' };
  const rest = m[4]!;
  const cut = rest.search(/[（(]/);
  return { label: m[1]!, value: m[2]!, of: m[3] ?? '', unit: (cut < 0 ? rest : rest.slice(0, cut)).trim(), note: cut < 0 ? '' : rest.slice(cut).trim() };
}

/** 注が升の幅 maxEm（字の高さの倍）を越えれば、区切り（・ か , ）の後で 2 段に（字は同じ） */
export function raidEndNoteRows(note: string, maxEm: number): string {
  if (textEm(note) <= maxEm) return note;
  const m = /^(.*?(?:・|, ?))(.+)$/.exec(note);
  return m ? `${m[1]!.trimEnd()}\n${m[2]!}` : note;
}

/** hasNote・hasStore: 行の頭に、面の進みとストアの行があるか */
export function raidEndDoc(title: string, lines: readonly string[], hasNote: boolean, hasStore: boolean): RaidEndDoc {
  const [word = '', ...tail] = title.split(' — ');
  const body = [...lines];
  const progress = hasNote ? body.shift()! : '';
  let store: RaidEndTile | null = null;
  const facts: string[] = [];
  if (hasStore) {
    // 「ストア +1,530 ・ 開店 +3,000（計 12,345 点）」の「開店」は左の列へは出さず注に（計の額がその後に続く）
    const s = body.shift()!;
    const m = CELL.exec(s)!;
    store = { label: m[1]!, value: m[2]!, of: '', unit: '', note: m[4]!.replace(/^ [・·] /, '').trim() };
  }
  const ident = body.pop() ?? '';
  const [flag = '', torp = '', escorts = '', boats = '', ...more] = body;
  const rest = (s: string, from: number): void => {
    const p = s.split(SEP).slice(from);
    if (p.length > 0) facts.push(p.join(sepOf(s)));
  };
  const [fired = '', hits = ''] = torp.split(SEP);
  const h = raidEndTile(hits);
  rest(torp, 2);
  rest(boats, 1);
  facts.push(...more);
  return { ident, word, reason: tail.join(' — '), progress, tiles: [raidEndTile(flag), raidEndTile(escorts), { ...h, note: fired }, raidEndTile(boats.split(SEP)[0]!)], store, facts };
}
