// 英語の文の部品（v0.11.0 S1）: 数え方の単数・複数・並べ方・日付・点・区切り。何も import しない（src/i18n/en の表と tests から読む）。
// 英語の字は ASCII と · × — → ← − ✓ ° と NBSP だけ（← と − は v0.11.0 S2 から＝日本語の画面と同じ「← 任務一覧」「HP −20」の字）（Menlo の幅 0.602 em のまま。全角の字は日本語の字の幅になる）。

/** 区切り（日本語の ' ・ '） */
export const SEP = ' · ';
/** 数と単位の間の折り返さない空白（Phaser の折り返しは ASCII の空白だけで切る） */
export const NBSP = ' ';

/** 数え方: 1 は単数、ほかは複数（複数を省けば単数に s） */
export function count(n: number, one: string, many: string = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** 単数か複数の語だけ（数を前に出さない時） */
export function plural(n: number, one: string, many: string = `${one}s`): string {
  return n === 1 ? one : many;
}

/** 並べる: 'a' ・ 'a and b' ・ 'a, b and c' */
export function listEn(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** 日付（data の 'YYYY-MM-DD'）: short 'Mar 11, 1942'・long 'March 11, 1942'。読めなければそのまま */
export function dateEn(iso: string, form: 'short' | 'long'): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  const name = (form === 'short' ? MONTHS_SHORT : MONTHS_LONG)[Number(m[2]) - 1];
  if (name === undefined) return iso;
  return `${name} ${Number(m[3])}, ${m[1]}`;
}

/** 点（'1 pt'・'3,000 pts'。数は使う側が 3 桁ごとの , を付けた文＝ui/store-texts の formatPoints） */
export function pts(n: number, formatted: string): string {
  return `${formatted} ${n === 1 ? 'pt' : 'pts'}`;
}
