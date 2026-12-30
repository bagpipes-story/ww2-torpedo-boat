// 殴り込みの夜の終わりの文書（v0.13.20。純粋・Phaser なし。tests/raid-end-panel）: 題と行（ui/raid-lines の raidEndTitle・raidEndPanelLines。日本語も英語も）を、区切りの所で「切るだけ」＝字は足さない・落とさない
// （任務の結果の ui/result-doc と同じ考え）。題 → 大きい語と理由、最後の行 → 上の 1 行（面・方針・秒）、数の行 → 升 4 つ（旗艦・護衛・命中・沈んだ艇）、残り（航過・水上機・装備）→ 左の列の表（頭と、数の並び）。
import { RAID_END_SPENT, RAID_END_WIPED, type RaidWorld } from '../core/raid-types';

/** 題に使う決着: 艇がみな沈んで終わった夜は「全滅」（最後の艇が沈んだその瞬間は、世界の決着の番号がまだ「撃ち尽くした」の事がある。世界の値は変えない） */
export const raidEndShown = (w: Pick<RaidWorld, 'end' | 'boats'>): number => (w.end === RAID_END_SPENT && w.boats.every((b) => !b.afloat) ? RAID_END_WIPED : w.end);

/** 数の升: 題・数・分母（無ければ ''）・単位・下の注（括弧の中か、同じ行の次の数）と、もう 1 つの注 */
export interface RaidEndTile { readonly label: string; readonly value: string; readonly of: string; readonly unit: string; readonly note: string; readonly extra: string }
/** 表の 1 行: 頭（「敵の水上機」）と、数の並び（「照明弾 4 発」…） */
export interface RaidEndFact { readonly head: string; readonly items: readonly string[] }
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
  /** 升に入らない行（ブラックキャット・水上機・装備） */
  readonly facts: readonly RaidEndFact[];
}

/** 行の区切り（日本語の「 ・ 」・英語の「 · 」） */
const SEP = / [・·] /;
/** 「題 12/34 隻（…）」「題 +1,530 …」→ 升 */
const CELL = /^(.*?) (\+?[\d,]+)(?:\/(\d+))?(.*)$/;
export function raidEndTile(s: string, extra = ''): RaidEndTile {
  const m = CELL.exec(s);
  if (!m) return { label: s, value: '', of: '', unit: '', note: '', extra };
  const rest = m[4]!;
  const cut = rest.search(/[（(]/);
  return { label: m[1]!, value: m[2]!, of: m[3] ?? '', unit: (cut < 0 ? rest : rest.slice(0, cut)).trim(), note: cut < 0 ? '' : rest.slice(cut).trim(), extra };
}

/** 括弧の外の区切りで分ける（「爆弾 7 発（命中 0）・ 撃墜 1 機」も「回避の転舵 5 回・星弾 6 発」も） */
function pieces(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (c === '（' || c === '(') depth++;
    else if (c === '）' || c === ')') depth--;
    else if (depth === 0 && (c === '・' || c === '·')) {
      out.push(s.slice(from, i).trim());
      from = i + 1;
    }
  }
  out.push(s.slice(from).trim());
  return out.filter((p) => p !== '');
}
/** 「頭: 数の並び」か「頭 数・数」→ 表の 1 行 */
export function raidEndFact(s: string): RaidEndFact {
  const colon = s.indexOf(': ');
  if (colon >= 0) return { head: s.slice(0, colon), items: pieces(s.slice(colon + 2)) };
  const at = s.search(/\d/);
  return at <= 0 ? { head: '', items: pieces(s) } : { head: s.slice(0, at).trim(), items: pieces(s.slice(at)) };
}
/** 数だけを大きく明るく描くための切り分け（「爆弾 7 発（命中 0）」→ 爆弾 ／7／ 発（命中 ／0／）） */
export const raidEndRuns = (s: string): { readonly text: string; readonly num: boolean }[] => s.split(/(\d[\d,]*×?)/).filter((p) => p !== '').map((text) => ({ text, num: /^\d/.test(text) }));

/** hasNote・hasStore: 行の頭に、面の進みとストアの行があるか */
export function raidEndDoc(title: string, lines: readonly string[], hasNote: boolean, hasStore: boolean): RaidEndDoc {
  const [word = '', ...tail] = title.split(' — ');
  const body = [...lines];
  const progress = hasNote ? body.shift()! : '';
  let store: RaidEndTile | null = null;
  if (hasStore) {
    // 「ストア +1,530 ・ 開店 +3,000（計 12,345 点）」の「開店」は注に（計の額がその後に続く）
    const m = CELL.exec(body.shift()!)!;
    store = { label: m[1]!, value: m[2]!, of: '', unit: '', note: m[4]!.replace(/^ [・·] /, '').trim(), extra: '' };
  }
  const ident = body.pop() ?? '';
  const [flag = '', torp = '', escorts = '', boats = '', ...more] = body;
  // 「撃った魚雷 86 本 ・ 命中 16 本 ・ 敵の銃撃で爆発 15 本」の真ん中が升の数、ほかの 2 つは注
  const [fired = '', hits = '', shot = ''] = torp.split(SEP);
  const [lost = '', allies = '', ...cats] = boats.split(SEP);
  const facts = [...cats, ...more].map(raidEndFact);
  return { ident, word, reason: tail.join(' — '), progress, tiles: [raidEndTile(flag), raidEndTile(escorts), { ...raidEndTile(hits), note: fired, extra: shot }, raidEndTile(lost, allies)], store, facts };
}
