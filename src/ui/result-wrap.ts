// 文の折り返し（v0.13.6。純粋）: 行の数を一番少なく、その中で「切れ目の強さ + 行の埋まり」の和が一番良い折り方を選ぶ。切れ目は強い順に、文の終わりと区切り（・ · → ／）→ 括弧の前 → 読点と空白 → 文節の終わり（平仮名と漢字・片仮名の間）。
// 語の中（漢字どうし・片仮名どうし・送り仮名と助詞の前）と、名とその数の間（「距離 520 m」「VIP boat 1」）では、ほかに折れる所が無い時だけ折る。括弧の中はなるべく折らない（長い英語の括弧は語の間でだけ）。
export type Measure = (text: string, px: number, bold?: boolean) => number;

const NO_HEAD = '）」』、。・／％%)]!?！？ー々…〜ぁぃぅぇぉっゃゅょァィゥェォッャュョ';
/** 行の頭に置くと前の語から離れる字（数・符号・数の代わりの —） */
const NUMBER = /[\d+±−—=]/;
const HALF = /[!-~\u00a0×−°+±—]/;
/** 折る強さ: 括弧の中の英語の語の間（括弧の外で折れない時だけ。v0.13.7）・語の中・どうしても */
const IN_PAREN = -0.5;
const IN_WORD = -1;
const FORCED = -9;
/** 行の埋まり 1 つ分の重さと、埋まりが 3 割より短い行（「return」「航行中 3」だけ）の罰（短いほど重い） */
const FILL = 2.2;
const SHORT = 0.3;
const SHORT_COST = 5;
/** even を渡した時（ストアの説明の文）: 文の途中で折れた行がこの割合より短いほど罰 */
const EVEN = 0.62;

/** 字の種類（漢字 k・片仮名 t・平仮名 h・半角 a・ほか o） */
function kindOf(c: string): 'k' | 't' | 'h' | 'a' | 'o' {
  return /[一-龥々]/.test(c) ? 'k' : /[ァ-ヶー]/.test(c) ? 't' : /[ぁ-ゖ]/.test(c) ? 'h' : HALF.test(c) ? 'a' : 'o';
}

/** k 文字目の前で折る強さ（4 = 文の終わりと区切り …… IN_WORD = 語の中・FORCED = 禁則と数の途中）。括弧の中（inside）は区切りと読点だけ */
function breakAt(s: string, k: number, inside: boolean): number {
  const a = s[k - 1]!;
  const b = s[k]!;
  const next = s[k + 1] ?? '';
  const space = b === ' ';
  if (a === ' ' || a === '（' || a === '〜' || (NO_HEAD.includes(b) && !s.startsWith('・ ', k))) return FORCED;
  if (/^(?: [・·→／] |・ | {3})/.test(s.slice(k, k + 3))) return inside ? 1.5 : 4;
  if (!inside && (a === '。' || (a === '.' && space && /[A-Z]/.test(next)))) return 4;
  if (b === '（' || (space && next === '(')) return inside ? 1.5 : 3;
  if (a === '、' || a === '・' || (a === ',' && space)) return inside ? 1.5 : 2;
  if (space && /[\d/=]/.test(a)) return FORCED; // 数と単位・「1 / 4」
  if (a === '\u00a0' || b === '\u00a0') return FORCED; // 折れない空白（「18 kt も」「5 秒 → 8 秒」。呼ぶ側が入れる）
  if (inside) {
    if (a === '。') return 1.5;
    // 長い括弧の中でしか折れない時: 英語は語の間で折り、語の途中では割らない
    if (space && HALF.test(a) && !NUMBER.test(next)) return IN_PAREN;
    return HALF.test(a) && HALF.test(b) ? FORCED : IN_WORD;
  }
  if (space) return NUMBER.test(next) ? IN_WORD : 2;
  const x = kindOf(a);
  const y = kindOf(b);
  if (x === 'a' && y === 'a') return FORCED;
  if (y === 'h') return IN_WORD; // 送り仮名・助詞の前
  return x === 'h' ? 1.2 : x === 'o' || y === 'o' ? 1 : IN_WORD; // 助詞の後ろ（文節の終わり）・記号の前後・漢字や片仮名や数の続き
}

/** 折れる所: 前の行の終わり end（行の終わりの区切りは落とし、→ は残す）・次の行の頭 next・強さ q */
interface Cut { end: number; next: number; q: number }
function cutsOf(s: string, floor: number): Cut[] {
  const out: Cut[] = [];
  let depth = 0;
  for (let k = 1; k < s.length; k++) {
    const a = s[k - 1]!;
    if (a === '（' || a === '(') depth++;
    else if (a === '）' || a === ')') depth = Math.max(0, depth - 1);
    const q = breakAt(s, k, depth > 0);
    if (q < floor) continue;
    const sep = /^(?:\s*[・·／]\s|\s+→\s|\s+)/.exec(s.slice(k))?.[0] ?? '';
    const arrow = sep.indexOf('→');
    out.push({ end: arrow >= 0 ? k + arrow + 1 : k, next: k + sep.length, q });
  }
  return out;
}

/** cuts のどれかで折り、行の数が一番少なく、次に良さの和が一番大きい並び（どう折っても w に入らなければ null） */
function best(s: string, cuts: readonly Cut[], width: (to: number) => number, w: number, even: number): string[] | null {
  const all = [...cuts, { end: s.length, next: s.length, q: 0 }];
  const from = [{ next: 0, x: 0, lines: 0, score: 0, prev: -1 }]; // 0 = 文の頭・i + 1 = i 番目の折れ目の後ろ
  for (const c of all) {
    const x = width(c.end);
    const mid = even > 0 && c.end < s.length && s[c.end - 1] !== '。' ? even : 0;
    const o = { next: c.next, x: width(c.next), lines: Infinity, score: 0, prev: -1 };
    for (let i = 0; i < from.length; i++) {
      const f = from[i]!;
      const u = (x - f.x) / w;
      if (u > 1 || u <= 0 || f.lines === Infinity) continue;
      const score = f.score + c.q + (c.end === s.length ? 0 : FILL * u) - SHORT_COST * Math.max(0, 1 - u / SHORT) - mid * Math.max(0, 1 - u / EVEN);
      if (f.lines + 1 < o.lines || (f.lines + 1 === o.lines && score > o.score)) Object.assign(o, { lines: f.lines + 1, score, prev: i });
    }
    from.push(o);
  }
  if (from[from.length - 1]!.lines === Infinity) return null;
  const out: string[] = [];
  for (let i = from.length - 1; i > 0; i = from[i]!.prev) out.unshift(s.slice(from[from[i]!.prev]!.next, all[i - 1]!.end));
  return out;
}

/** w に収まる行へ折る。even は文の途中の短い行を避ける強さ（続きの文の段落。区切りの多い 1 行の記録は 0） */
export function wrapText(text: string, px: number, w: number, m: Measure, bold = false, even = 0): string[] {
  if (m(text, px, bold) <= w) return [text];
  const width = (to: number): number => m(text.slice(0, to), px, bold);
  for (const floor of [0, IN_PAREN, IN_WORD, FORCED]) {
    const lines = best(text, cutsOf(text, floor), width, w, even);
    if (lines) return lines;
  }
  return [text];
}

/** 1 行に収まる一番大きい字（min まで）。入らなければ折る: 行の数が min の時と同じなら大きい字のまま（折った文を小さくしない） */
export function fitOrWrap(text: string, max: number, min: number, w: number, m: Measure, bold = false): { px: number; lines: string[] } {
  const one = Math.floor((max * w) / Math.max(1, m(text, max, bold)));
  if (one >= max) return { px: max, lines: [text] };
  if (one >= min) return { px: one, lines: [text] };
  const small = wrapText(text, min, w, m, bold);
  for (let px = max; px > min; px--) {
    const lines = wrapText(text, px, w, m, bold);
    if (lines.length <= small.length) return { px, lines };
  }
  return { px: min, lines: small };
}
