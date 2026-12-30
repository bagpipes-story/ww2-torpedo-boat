// 2 行目の文（ui/hud-lines・pt-lines・evac-lines … が作る。言葉は変えない）を、下の知らせの窓の「大きい一言」と「残り」に置き直す（v0.13.20）。純粋な関数（tests/line-split）。
// 文は「 ・ 」と「！」で切れている。大きくするのは「いま指がする事」の一言（転舵・減速・止まれ・離れろ …）＝文の順では後ろに来る事が多い。無ければ先頭の一言。
// どの字も捨てない・新しい言葉は足さない（大きい一言 ＋ 残りで、元の文の全部）。

/** する事の語（日本語・英語）。先に見つけた物でなく、これを含む一番短い切れ端 */
const ACT_JA = /転舵|減速|止まれ|待て|離れろ|逃げ|急げ|落とせ|撃ち返せ|識別せよ|寄れ|向けよ|かわせ|外へ|隠れ|保て|進め|帰投せよ|通れ|下で|kt 以下|以内/;
const ACT_EN = /\b(turn|slow|stop|hold|leave|go home|show id|drop|smoke|return home|keep|stay|fight)\b/i;
/** 大きい一言の長さの限り（字。これより長い切れ端は大きくしない。英語は字が半分の幅） */
const HEAD_MAX = 15;
const HEAD_MAX_EN = 24;
const fits = (s: string): boolean => s.length <= (/[\u3040-\u9fff]/.test(s) ? HEAD_MAX : HEAD_MAX_EN);

export interface SplitLine {
  head: string;
  rest: string;
}

/** 文 → 切れ端（「！」は付けたまま） */
export function linePieces(text: string): string[] {
  const out: string[] = [];
  for (const part of text.split(/ [・·] | — |(?<=\S) (?=帰投せよ)/)) {
    let from = 0;
    for (let i = 0; i < part.length; i++) {
      const c = part[i];
      if ((c === '！' || c === '!') && i < part.length - 1) {
        out.push(part.slice(from, i + 1).trim());
        from = i + 1;
      }
    }
    const tail = part.slice(from).trim();
    if (tail !== '') out.push(tail);
  }
  return out;
}

/** 長い「する事（わけ）」は、わけを切り離して「する事」を大きくできるように */
function cutNote(s: string): string[] {
  const i = s.indexOf('（');
  return s.length > HEAD_MAX && i > 0 && ACT_JA.test(s.slice(0, i)) ? [s.slice(0, i), s.slice(i)] : [s];
}

/** HEAD_MAX の内で、合う一番短い切れ端（無ければ -1） */
function shortest(p: readonly string[], ok: (s: string) => boolean): number {
  let k = -1;
  p.forEach((s, i) => {
    if (fits(s) && ok(s) && (k < 0 || s.length < p[k]!.length)) k = i;
  });
  return k;
}

/** order が真なら「する事」を大きく、偽なら先頭を大きく */
export function splitLine(text: string, order: boolean): SplitLine {
  let p = linePieces(text);
  if (order) p = p.flatMap(cutNote);
  if (p.length <= 1) return { head: text, rest: '' };
  let k = 0;
  if (order) {
    k = shortest(p, (s) => ACT_JA.test(s) || ACT_EN.test(s));
    if (k < 0) k = shortest(p, (s) => /[！!]$/.test(s)); // する事が無ければ「！」の付いた知らせ（沿岸砲！）
    if (k < 0) k = 0;
  }
  return { head: p[k]!, rest: p.filter((_, i) => i !== k).join(' ・ ') };
}

/** 長い残りを、切れ目で長さの近い 2 行に */
export function twoRows(rest: string): string {
  const p = rest.split(' ・ ');
  let best = rest;
  let gap = Infinity;
  for (let i = 1; i < p.length; i++) {
    const a = p.slice(0, i).join(' ・ ');
    const b = p.slice(i).join(' ・ ');
    const d = Math.abs(a.length - b.length);
    if (d < gap) {
      gap = d;
      best = `${a}\n${b}`;
    }
  }
  return best;
}

/** 平常の行から、いつも変わらない集計（命中・撃沈・輸送船の無事＝一時停止の画面にある）を落とした残り（無ければ ''） */
export function quietNews(text: string): string {
  return text.split(/ [・·] /).filter((s) => !/^(命中|撃沈|輸送船|Hits|Sunk|Transport)/.test(s)).join(' ・ ');
}
/** 大発の射撃の行から、盤と上の行がもう出している切れ端（射撃中・弾倉の交換と秒・撃破の数）を落とす */
export function gunNews(text: string): string {
  return text.split(/ [・·] /).filter((s) => !/^(射撃中|弾倉交換|あと \d+ 秒|撃破 |Firing|Reloading|\d+\s?s left|Kills )/.test(s)).join(' ・ ');
}
/** 数字だけが変わった同じ知らせかを見分ける鍵 */
export const lineShape = (text: string): string => text.replace(/[\d.]+/g, '#');

const DIRS_JA: readonly string[] = ['北', '北東', '東', '南東', '南', '南西', '西', '北西'];
const DIRS_EN: readonly string[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
/** 「南へ全速で転舵」「Turn S at full speed」の向き（度）。文に向きが無ければ NaN */
export function turnDegOf(text: string): number {
  const ja = /(北東|北西|南東|南西|北|南|東|西)へ(?:全速で)?(?:転舵|走)/.exec(text);
  if (ja) return DIRS_JA.indexOf(ja[1]!) * 45;
  const en = /[Tt]urn (NE|NW|SE|SW|N|S|E|W)\b/.exec(text);
  return en ? DIRS_EN.indexOf(en[1]!) * 45 : NaN;
}
/** 転舵の文か・回っている向きと逆へか */
export const wantsTurn = (text: string): boolean => /転舵|\b[Tt]urn\b/.test(text);
export const wantsOpposite = (text: string): boolean => /逆へ転舵|other way/i.test(text);
