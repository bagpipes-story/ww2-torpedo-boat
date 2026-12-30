// 2 行目の文（ui/hud-lines・pt-lines・evac-lines … が作る。言葉は変えない）を、下の知らせの窓の「大きい一言」と「残り」に置き直す（v0.13.20）。純粋な関数（tests/line-split）。
// 文は「 ・ 」と「！」で切れている。大きくするのは「いま指がする事」の一言（転舵・減速・止まれ・離れろ …）＝文の順では後ろに来る事が多い。無ければ先頭の一言。
// どの字も捨てない・新しい言葉は足さない（大きい一言 ＋ 残りで、元の文の全部）。

/** する事の語（日本語・英語）。先に見つけた物でなく、これを含む一番短い切れ端 */
const ACT_JA = /転舵|減速|止まれ|待て|離れろ|逃げ|急げ|落とせ|撃ち返せ|識別せよ|寄れ|向けよ|かわせ|外へ|隠れ|保て|進め|帰投せよ|通れ|下で/;
const ACT_EN = /\b(turn|slow|stop|hold|leave|go home|show id|drop|smoke|return home|keep|stay|fight)\b/i;
/** 大きい一言の長さの限り（字。これより長い切れ端は大きくしない） */
const HEAD_MAX = 15;

export interface SplitLine {
  head: string;
  rest: string;
}

/** 文 → 切れ端（「！」は付けたまま） */
export function linePieces(text: string): string[] {
  const out: string[] = [];
  for (const part of text.split(/ [・·] | — /)) {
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

/** order が真なら「する事」を大きく、偽なら先頭を大きく */
export function splitLine(text: string, order: boolean): SplitLine {
  const p = linePieces(text);
  if (p.length <= 1) return { head: text, rest: '' };
  let k = 0;
  if (order) {
    let best = Infinity;
    p.forEach((s, i) => {
      if (s.length <= HEAD_MAX && s.length < best && (ACT_JA.test(s) || ACT_EN.test(s))) {
        best = s.length;
        k = i;
      }
    });
  }
  return { head: p[k]!, rest: p.filter((_, i) => i !== k).join(' ・ ') };
}

/** 平常の行から、いつも変わらない集計（命中・撃沈・輸送船の無事＝一時停止の画面にある）を落とした残り（無ければ ''） */
export function quietNews(text: string): string {
  return text.split(/ [・·] /).filter((s) => !/^(命中|撃沈|輸送船|Hits|Sunk|Transport)/.test(s)).join(' ・ ');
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
