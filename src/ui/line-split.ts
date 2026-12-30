// 2 行目の文（ui/hud-lines・pt-lines・evac-lines … が作る。言葉は変えない）を切れ端に分け、自艇のそばの板（大きい「する事」＋ 小さい 1 段）と上の 1 行に置き直す材料（v0.13.20）。純粋な関数（tests/line-split・line-corpus）。
// 文は「 ・ 」「 — 」と「！」で切れている。大きくするのは「いま指がする事」の切れ端（転舵・減速・止まれ …）＝文の順では後ろに来る事が多い。
// どの切れ端も捨てない（ほかの計器がもう出している物だけ、呼ぶ側が saidPiece で外す）・新しい言葉は足さない・切ってひとりになった括弧は外す。

/** する事の段（小さいほど先）。日本語と英語 */
const ACTS: readonly RegExp[] = [
  /転舵|かわせ|止まれ|光の外へ|離れろ|\b[Tt]urn\b|[Ss]top (?:now|within)|[Ll]eave the light|full speed away/,
  /減速|識別せよ|落とせ|射界の外へ|Slow to|Shoal .*slow|Show ID|Ease off|Drop to|[Ll]eave the arc|cruise or less/i,
  /撃ち返せ|針路そのまま|離れて戦え|kt 以下|北へ|水路を通れ|fire back|hold course|\bmax \d|or less|[Uu]se the channel|Go N/i,
];
/** する事の段（無ければ 9） */
export function actRank(piece: string): number {
  const i = ACTS.findIndex((r) => r.test(piece));
  return i < 0 ? 9 : i;
}
/** 危ない事を言う切れ端（上の 1 行に回る時も先に出す） */
export const isWarning = (piece: string): boolean => /浅瀬|暴風|沿岸砲|狙われる|機関(?:限界|不調)|kt 以下|Shoal|Storm|[Ss]hore.?guns?|targeted|[Ee]ngine/.test(piece);

/** 場所や敵そのものが危ない切れ端（沿岸砲！・浅瀬・暴風・機雷・機関）: 上の 1 行で先頭に琥珀で出し、薄くしない（ui/line-runs）。守る速さだけの句（5 kt 以下を保て）は入れない */
export const isAlarm = (piece: string): boolean => /浅瀬|暴風|沿岸砲|狙われる|機雷|機関(?:限界|不調)|Shoal|Storm|[Ss]hore.?guns?|targeted|\bMines?\b/.test(piece);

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

/** 「する事（わけ）」→ する事と、括弧を外したわけ */
export function cutNote(s: string): string[] {
  const m = /^(.+?)\s?[（(]([^（(]+)[）)]$/.exec(s);
  return m && actRank(m[1]!) < 9 ? [m[1]!, m[2]!] : [s];
}
/** 切ってひとりになった括弧だけを外す（「（このままだと不調）」→「このままだと不調」。対になった括弧の中の注はそのまま） */
export function bare(s: string): string {
  const t = s.replace(/^[（(]([^（()）]*)[）)]$/, '$1').trim();
  const open = (t.match(/[（(]/g) ?? []).length;
  const close = (t.match(/[）)]/g) ?? []).length;
  return open === close ? t : t.replace(/[（(）)]/g, '').trim();
}

/** 字の幅（em。全角 1・半角 0.602）。Text を作らずに置き場を決めるための見積もり */
export function textEm(s: string): number {
  let w = 0;
  for (let i = 0; i < s.length; i++) w += s.charCodeAt(i) > 0x2000 ? 1 : 0.602;
  return w;
}
export const SEP_JA = ' ・ ';
export const SEP_EN = ' · ';
/** 切れ端をつなぐ（日本語の字があれば「 ・ 」） */
export function joinPieces(p: readonly string[]): string {
  const sep = p.some((s) => /[\u3040-\u9fff]/.test(s)) ? SEP_JA : SEP_EN;
  let out = p[0] ?? '';
  for (let n = 1; n < p.length; n++) out += (/[！!]$/.test(p[n - 1]!) ? ' ' : sep) + p[n]!;
  return out;
}

/** 速さの命令の限り kt（「15 kt 以下に減速！」「Slow to 15 kt!」）。速さの命令でなければ NaN（浅瀬・暴風・機関の句は、呼ぶ側が限りを知っている） */
export function limitKtOf(act: string): number {
  const m = /(\d+)\s?kt 以下|Slow to (\d+)|\bmax (\d+)|(\d+)\s?kt or less/i.exec(act);
  return m ? Number(m[1] ?? m[2] ?? m[3] ?? m[4]) : NaN;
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
