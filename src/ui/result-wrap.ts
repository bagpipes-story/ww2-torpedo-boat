// 文の折り返し（v0.13.6。純粋）: 意味の切れ目で折る。日本語は 。→ 区切り → 括弧の前 → 、→ 字（行頭に置けない字は前の行へ）、英語は文の終わり → 区切り → 括弧の前 → 空白。
export type Measure = (text: string, px: number, bold?: boolean) => number;

const NO_HEAD = '）」』、。・／％%)]!?！？ー々…〜';
/** k 文字目の前で折ってよい強さ（0 = 不可・4 = 文の終わりと区切り）。括弧の中（inside）は字と空白だけ＝弱い */
function breakAt(s: string, k: number, inside: boolean): number {
  const a = s[k - 1]!;
  const b = s[k]!;
  if (!inside) {
    if (a === '。' || (a === '.' && b === ' ' && /[A-Z]/.test(s[k + 1] ?? ''))) return 4;
    if (s.startsWith(' ・ ', k) || s.startsWith('・ ', k) || s.startsWith(' · ', k) || s.startsWith(' → ', k) || s.startsWith('   ', k) || s.startsWith(' ／ ', k)) return 4;
    if (b === '（' || (b === ' ' && s[k + 1] === '(')) return 3;
    if (a === '、' || (a === ',' && b === ' ') || (a === ':' && b === ' ')) return 2;
    if (b === ' ' && !/\d/.test(a)) return /[+\d]/.test(s[k + 1] ?? '') ? 0.5 : 2; // 「照明弾の下 18.4 秒」の名と数を分けない
  }
  if (b === ' ' && /[A-Za-z,;:.]/.test(a)) return 1;
  if (/[!-~\u00a0×−°+±]/.test(a) && /[!-~\u00a0×−°+±]/.test(b)) return 0;
  return NO_HEAD.includes(b) || a === '（' || a === ' ' || b === ' ' ? 0 : 1;
}

/** w に収まる行へ折る。意味の切れ目を選んだせいで行が増えるなら、埋まりを重く見て折り直す（行の数は増やさない） */
export function wrapText(text: string, px: number, w: number, m: Measure, bold = false): string[] {
  const nice = wrapBy(text, px, w, m, bold, 2.2);
  if (nice.length <= 2) return nice;
  const full = wrapBy(text, px, w, m, bold, 12);
  return full.length < nice.length ? full : nice;
}

/** 行の 3 割より後ろで「切れ目の強さ + fill × 行の埋まり」が一番良い所で折る。行の終わりの区切り（・ · ／）は落とし、→ は残す */
function wrapBy(text: string, px: number, w: number, m: Measure, bold: boolean, fill: number): string[] {
  const out: string[] = [];
  let s = text;
  while (m(s, px, bold) > w) {
    let fit = 1;
    while (fit < s.length && m(s.slice(0, fit + 1), px, bold) <= w) fit++;
    let best = 0;
    let at = fit;
    let depth = 0;
    for (let k = 1; k <= fit; k++) {
      const a = s[k - 1]!;
      if (a === '（' || a === '(') depth++;
      else if (a === '）' || a === ')') depth = Math.max(0, depth - 1);
      const q = breakAt(s, k, depth > 0);
      const u = m(s.slice(0, k), px, bold) / w;
      if (q > 0 && u >= 0.3 && q + fill * u > best && !(s.startsWith(' → ', k) && m(`${s.slice(0, k)} →`, px, bold) > w)) {
        best = q + fill * u;
        at = k;
      }
    }
    const head = s.slice(0, at).trimEnd();
    let rest = s.slice(at);
    const sep = /^(\s*[・·／]\s|\s+→\s|\s+)/.exec(rest);
    if (sep) rest = rest.slice(sep[0].length);
    out.push(sep?.[0].includes('→') ? `${head} →` : head);
    s = rest;
  }
  out.push(s);
  return out;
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

/** 折った最後の行が短く余る（幅の 3 割より短い「return」「航行中 3」だけ）なら、行の数と字の大きさを変えずに早めに折り直す。できなければそのまま */
export function evenLines(f: { px: number; lines: string[] }, text: string, w: number, m: Measure): { px: number; lines: string[] } {
  const short = (ls: readonly string[]): boolean => m(ls[ls.length - 1]!, f.px) < w * 0.3;
  if (f.lines.length < 2 || !short(f.lines)) return f;
  for (const k of [0.88, 0.76, 0.64]) {
    const lines = wrapText(text, f.px, w * k, m);
    if (lines.length === f.lines.length && !short(lines)) return { px: f.px, lines };
  }
  return f;
}
