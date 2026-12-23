// Result の材料 → 画面の文書（v0.13.6。純粋・Phaser なし）。文は今の関数（ui/result-lines・result-body ほか）が組んだ物をそのまま受け取り、区切りの所で「切るだけ」。字は足さない・落とさない
// （切った物をつなぎ直すと元の行＝tests/result-doc）。日本語の字はここに書かない（印の字は渡された語から）。
export type ResultRowKind = 'lead' | 'fact' | 'status' | 'raid' | 'dawn' | 'chase' | 'clock' | 'escort' | 'friendly' | 'seaplane' | 'crew' | 'storm' | 'home' | 'record' | 'legend' | 'boat';
export interface ResultRow { kind: ResultRowKind; text: string; strong?: boolean; /** 来なかった・入らなかった（静かに見せ、2 つ続けば 1 行に並べる） */ quiet?: boolean }
/** 得点の後の節の行（ui/result-lines の resultTailRowsJa/En） */
export type ResultTailRow = Pick<ResultRow, 'kind' | 'text' | 'quiet'>;
export interface ResultPoint { label: string; value: number; note: string }
/** 1 つの距離帯: 今夜の「命中 / 発射」・通算の文・点（hits は不発を除く。記録の hits は不発を含む＝core/hit-rate） */
export interface ResultBand { band: string; tonight: string; career: string; hits: number; duds: number; misses: number; tally: readonly [hits: number, shots: number, pct: number, lo: number, hi: number] | null }

/** 見出し「語 — 理由（夜明け後 5 秒）（ハード）（史実）」→ 語・理由・終わった時・印。marks は後ろから順に外す字（カスタム・史実・ハードの今の定数）。when は秒の付いた最後の括弧 */
export interface ResultHead { word: string; reason: string; when: string; marks: string[] }
const WHEN = /(?:（[^（）]*\d+ 秒）| \([^()]*\+\d+[\s\u00a0]s\))$/;
export function splitHead(line: string, markTails: readonly string[]): ResultHead {
  const i = line.indexOf(' — ');
  let rest = line.slice(i + 3);
  const marks: string[] = [];
  for (const t of markTails) if (rest.endsWith(t)) { marks.unshift(t);
  rest = rest.slice(0, -t.length); }
  const m = WHEN.exec(rest);
  return { word: line.slice(0, i), reason: m ? rest.slice(0, m.index) : rest, when: m ? m[0] : '', marks };
}
export const joinHead = (h: ResultHead): string => `${h.word} — ${h.reason}${h.when}${h.marks.join('')}`;
/** 括弧を外した字（札・注） */
export const bare = (t: string): string => t.trim().replace(/^[（(]|[）)]$/g, '');

/** 得点の行「帰投 630（夜明け後 ×0.9） ・ 撃沈 0」→ 項（sep は言語の区切り）。数の無い項は無い（tests/result-doc）が、あっても落ちずに語だけの 0 点の升にする */
export function splitPoints(line: string, sep: string): ResultPoint[] {
  return line.split(sep).map((p) => {
    const m = /^(.*?) (\d+)(.*)$/.exec(p);
    return m ? { label: m[1]!, value: Number(m[2]), note: m[3]! } : { label: p, value: 0, note: '' };
  });
}
export const joinPoints = (ps: readonly ResultPoint[], sep: string): string => ps.map((p) => `${p.label} ${p.value}${p.note}`).join(sep);

/** スコアの行「スコア 1328 ・ ストア +1,383（計 12,410 点）」→ 語とストアの点（合計の数は得点そのものから） */
export function splitScore(line: string): { label: string; store: string } {
  const m = /^(\S+) \d+(?: [・·] )?(.*)$/.exec(line);
  return m ? { label: m[1]!, store: m[2]! } : { label: line, store: '' };
}

/** 状況の行 → 前（艦の行と帰投）と、後ろの 4 つ（HP・乗員・燃料・秒） */
export function splitStatus(line: string): { state: string; hp: string; crew: string; fuel: string; secs: string } {
  const c = line.split('   ');
  const [hp, crew, fuel, secs] = c.slice(-4) as [string, string, string, string];
  return { state: c.slice(0, -4).join('   '), hp, crew, fuel, secs };
}
/** 「艇 HP 92 / 100」→ 語と値 */
export function splitGauge(cell: string): [string, string] {
  const m = /^(.*?)\s(\d.*)$/.exec(cell);
  return m ? [m[1]!, m[2]!] : ['', cell];
}

/** 本文の行を、経過（白・既定の色）と 記録（KPI の色と距離帯）に分ける。色は今も「調整の根拠」の印なので、任務ごとの表は要らない */
const BAND = /^(\S+yd): (.*?)(?:   (.*))?$/;
const TALLY = /(\d+)\/(\d+) = (\d+)%\D+(\d+)\D+(\d+)%/;
export function splitBody(body: readonly { text: string; color: string | undefined }[], bands: readonly { band: string; shots: number; hits: number; duds: number }[], kpiColor: string, strongColor: string): { night: ResultRow[]; bands: ResultBand[]; record: ResultRow[] } {
  const out = { night: [] as ResultRow[], bands: [] as ResultBand[], record: [] as ResultRow[] };
  for (const b of body) {
    const m = BAND.exec(b.text);
    if (m) {
      const s = bands.find((x) => x.band === m[1])!;
      const t = TALLY.exec(m[3] ?? '');
      out.bands.push({ band: m[1]!, tonight: m[2]!, career: m[3] ?? '', hits: s.hits - s.duds, duds: s.duds, misses: s.shots - s.hits, tally: t ? [Number(t[1]), Number(t[2]), Number(t[3]), Number(t[4]), Number(t[5])] : null });
    } else if (b.color === kpiColor) out.record.push({ kind: out.record.length === 0 && out.bands.length > 0 ? 'legend' : 'record', text: b.text });
    else out.night.push({ kind: out.night.length === 0 ? 'lead' : 'fact', text: b.text, strong: b.color === strongColor });
  }
  return out;
}
