// 停泊して揚陸する輸送船と米PT の雷撃（jp_04。v0.6.9）・味方の駆逐艦 卯月（v0.6.10）の英語（v0.11.0 S4b）: 名（data の label_ja の値ごと）・2 行目・呼びかけ・右上の時計・
// 輸送船の状態の札・地図の札と端の印・任務の行・Result。日本語は ui/landing-lines・ui/ally-lines・ui/landing-result・ui/ally-result・ui/ally-ship-view・config/landing-config・
// ui/objective-specs のまま（使う所で isEn() ? 英語 : 日本語 か pick）。値の import は ./format・./hud・./objective だけ（R8）。
// 語: 揚陸 unloading・被雷 hit（輸送船に魚雷が当たった）・雷跡 wake・離れて戦え Fight away from it・慌てて hurried・戦いながら while fighting・照らされて lit。
import { NBSP, SEP, count } from './format';
import { dirShortEn, dirsShortInOrderEn } from './hud';
import { OBJECTIVE_DONE_EN, OBJECTIVE_FAIL_EN, OBJECTIVE_TAG_EN } from './objective';

const m = (n: number): string => `${n}${NBSP}m`;
const sec = (n: number): string => `${n}${NBSP}s`;
const torps = (n: number): string => count(n, 'torpedo', 'torpedoes');
const fires = (boats: number): string => (boats >= 2 ? `${boats} PTs fire` : 'PT fires');

/** 名（data の landing.label_ja・mark_label_ja・ally_destroyer.label_ja） */
const NAME_EN: Readonly<Record<string, string>> = { 輸送船: 'Transport', 揚陸地点: 'Unloading point', 卯月: 'Uzuki' };
/** 表の鍵（tests が data と比べる） */
export const LANDING_EN_KEYS = { names: Object.keys(NAME_EN) } as const;

/** 表に無い名は一般の語（日本語を出さない） */
export const landingNameEn = (ja: string): string => NAME_EN[ja] ?? 'Ship';
/** PT の来る方角の並び（core/landing-data の joinDirsJa の値「北と東」「北・東・北東」）を書いてある順に短い字で（「N and E」「N, E and NE」）。8 方位の語は i18n/en/hud の表の鍵 */
export function landingFromDirsEn(ja: string): string {
  const found = dirsShortInOrderEn(ja);
  if (found.length === 0) return 'several sides';
  return found.length === 1 ? found[0]! : `${found.slice(0, -1).join(', ')} and ${found[found.length - 1]}`;
}
/** 方角（日本語の 8 方位）の短い字 */
const dir = (ja: string): string => dirShortEn(ja);

/** 地図の端の印・海の上の札（config/landing-config の LANDING_SHIP_MARKER_LABEL・LANDING_RUNNER_MARKER_LABEL・LANDING_CARET_LABEL） */
export const LANDING_MARKER_EN = { ship: 'Transport', runner: 'Attack', caret: 'Attack' } as const;

/** 待ちの語（LANDING_WAIT_JA「揚陸を待て」）と後ろ（「揚陸を待て あと N 秒」・卯月のいる夜の夜明け近しは「帰投の輪で揚陸を待て」） */
export const LANDING_WAIT_EN = 'Wait for unloading';
export const landingWaitTailEn = (leftS: number, ring = false): string => `${ring ? 'In the home ring, wait for unloading' : LANDING_WAIT_EN}${SEP}${sec(leftS)} left`;

/** 2 行目の句（ui/landing-lines・ui/ally-lines・ui/pt-lines の揚陸の枝の英語） */
export const LANDING_LINE_EN = {
  callSunk: `Transport sunk${SEP}`,
  callDone: `Unloaded${SEP}`,
  /** 呼びかけの頭（CALL_EN の「Dawn soon · 」「Low fuel · 」「Air raid · 」）はもう区切りで終わるので、頭に区切りを付けない（日本語の頭は空白で終わり「・ 」を足す） */
  waitFuel: (leftS: number): string => `${sec(leftS)} to unload${SEP}Stop in the home ring and wait`,
  waitDawn: (tail: string): string => tail,
  ring: (leftS: number): string => `Home ring${SEP}Wait for unloading, ${sec(leftS)} left`,
  fireLine: (dirJa: string, d: number): string => `PT aiming at the transport! ${m(d)} ${dir(dirJa)} of it${SEP}Fight away from it`,
  passTail: `${SEP}Transport targeted!`,
  noTorpedoes: 'The PTs can no longer fire torpedoes',
  allArmed: (n: number, dirsJa: string): string => `${n} PTs from ${landingFromDirsEn(dirsJa)} aim at the transport`,
  someArmed: (n: number): string => (n === 1 ? '1 PT left aims at the transport' : `${n} PTs left aim at the transport`),
  allyRun: (ally: string): string => `${SEP}Run and ${ally} lights them`,
  slow: (d: number, dirJa: string, gunM: number): string => `PT ${m(d)} (${dir(dirJa)})${SEP}Close to ${m(gunM)} and fire, or run fast to draw it`,
  fast: (d: number, dirJa: string): string => `PT ${m(d)} (${dir(dirJa)})${SEP}About to spot you${SEP}Ready for the red line`,
  wakes: (n: number, s: number): string => `${count(n, 'wake')} toward the transport${SEP}closest in ${sec(s)}`,
  where: (dirJa: string, d: number): string => `${m(d)} ${dir(dirJa)} of transport`,
  near: (where: string): string => `PT attack close! ${where}${SEP}Close in and it fires hurried (misses)`,
  far: (where: string): string => `PT coming to attack! ${where}${SEP}Draw it off now`,
  /** 出来事（モード 35）。where は輸送船から見た「from 900 m NE of transport」か足した斉射の「at the transport」。主語と動詞は隻数でそろえる（PT fires／2 PTs fire） */
  from: (d: number, dirJa: string): string => `from ${m(d)} ${dir(dirJa)} of transport`,
  atTransport: 'at the transport',
  calm: (boats: number, dirJa: string, n: number): string => (boats >= 2 ? `${boats} PTs attack! ${torps(n)} at the transport` : `PT attack! ${torps(n)} at the transport from ${dir(dirJa)}`),
  hurried: (boats: number, where: string, n: number): string => `${fires(boats)} in a hurry ${where}: ${torps(n)}${SEP}Likely to miss`,
  engaged: (boats: number, where: string, n: number, spent: boolean): string => `${fires(boats)} while fighting ${where}: ${torps(n)}${SEP}${spent ? 'Torpedoes spent' : 'Fight away from it'}`,
  lit: (boats: number, where: string, n: number): string => `${boats >= 2 ? `${boats} PTs lit up, fire` : 'PT lit up, fires'} ${where}: ${torps(n)}${SEP}Likely to miss`,
  hit: (left: number): string => `Transport hit! ${left} more sink${left === 1 ? 's' : ''} it`,
  dudStill: (hits: number): string => `Hit the transport${SEP}Dud! Still ${count(hits, 'hit')}`,
  dudSafe: `Hit the transport${SEP}Dud! Transport safe`,
  missStill: (hits: number): string => `Wake missed${SEP}Still ${count(hits, 'hit')}`,
  missSafe: 'Wake missed! Transport safe',
  missGoOn: `Wake missed! Transport safe${SEP}Unloading goes on`,
  sunk: (pct: number): string => `Transport sunk... Unloading stopped at ${pct}%${SEP}Go home`,
  done: 'Unloaded! Now get home alive',
  sunkDone: 'Transport sunk... (unloading was done)',
} as const;

/** 右上の揚陸の時計（20 px・184 px の内） */
export const LANDING_CLOCK_EN = {
  done: 'Unloaded',
  doneSunk: 'Unloaded (sunk)',
  sunk: 'Transport sunk',
  left: (s: number): string => `Unload ${sec(s)}`,
} as const;

/** 輸送船の状態の札（ui/ally-ship-view） */
export const LANDING_SHIP_EN = {
  wakes: (s: number): string => `Wakes! ${sec(s)}`,
  done: 'Unloaded',
  sunk: (pct: number): string => `Sunk (${pct}% unloaded)`,
  sunkDone: 'Sunk (unloaded)',
  hit: (hits: number, pct: number): string => `${count(hits, 'hit')}${SEP}Unload ${pct}%`,
  pct: (pct: number): string => `Unload ${pct}%`,
} as const;

/** 4 行目の任務の行: 「[Mission] Unloading 63% · Hits 0/3 · See it through」（20 px で 556 px に縮んで 16 px 以上） */
export const OBJECTIVE_LANDING_EN = {
  done: (sunkAfter: boolean): string => `${OBJECTIVE_TAG_EN}Unloaded${sunkAfter ? ' (transport sunk)' : ''}${SEP}${OBJECTIVE_DONE_EN}`,
  sunk: `${OBJECTIVE_TAG_EN}Transport sunk${SEP}${OBJECTIVE_FAIL_EN}`,
  going: (pct: number, hits: number, toSink: number): string => `${OBJECTIVE_TAG_EN}Unloading ${pct}%${SEP}Hits ${hits}/${toSink}${SEP}See it through`,
} as const;

/** Result（ui/landing-result・ui/ally-result の英語） */
export const LANDING_RESULT_EN = {
  noHits: 'No hits',
  hits: (hits: number, duds: number): string => `${count(hits, 'hit')}${duds > 0 ? ` (${count(duds, 'dud')})` : ''}`,
  headDone: (tail: string): string => `Transport: unloaded${SEP}${tail}`,
  sunkAfter: 'sunk afterwards',
  headSunk: (pct: number): string => `Transport: sunk at ${pct}% unloaded`,
  headOpen: (pct: number, hits: string, end: string): string => `Transport: ${pct}% unloaded${SEP}${hits ? `${hits}${SEP}` : ''}${end}`,
  ends: ['', 'went home before unloading', 'your boat sank, mission over', 'your boat drifted, mission over', 'your boat ran aground, mission over'] as readonly string[],
  hurried: 'hurried ',
  engaged: 'while fighting ',
  lit: 'lit ',
  resHit: (h: number): string => `hit ${h}`,
  running: 'running',
  dud: 'dud',
  miss: 'miss',
  salvo: (d: number, how: string, res: string): string => `${m(d)} ${how}${res}`,
  allyRepelled: (ally: string): string => `repelled by ${ally}`,
  allySank: (ally: string): string => `sunk by ${ally}`,
  gunRepelled: (gun: string): string => `repelled by ${gun}`,
  gunSank: (gun: string): string => `sunk by ${gun}`,
  gunDefault: 'gun',
  drawn: 'drawn off',
  dawn: 'left at dawn',
  goalGone: 'left (transport sunk)',
  never: 'never fired',
  run: (dirJa: string, word: string): string => `${dir(dirJa)} ${word}`,
  runLog: (parts: readonly string[]): string => `Runs: ${parts.join(' / ')}`,
  noneFired: 'The PTs never got to fire a torpedo',
  totals: (fired: number, hits: number, duds: number, hurried: number, engaged: number): string =>
    `PT torpedoes ${fired}${SEP}Hits ${hits}${duds > 0 ? ` (${count(duds, 'dud')})` : ''}${hurried > 0 ? `${SEP}Hurried ${hurried}` : ''}${engaged > 0 ? `${SEP}While fighting ${engaged}` : ''}`,
  statusDone: 'unloaded',
  statusDoneSunk: 'unloaded (sunk)',
  statusSunk: 'sunk',
  statusOpen: (pct: number): string => `${pct}% unloaded`,
  status: (s: string, ptHead: string): string => `Transport ${s}${SEP}${ptHead}`,
  /** 卯月の 1 行 */
  ally: (ally: string, lit: number, salvo: number, gun: string): string => `${ally}: lit ${count(lit, 'PT')}${salvo > 0 ? `${SEP}${salvo} fired while lit` : ''}${SEP}${gun}`,
  allyIdle: 'held fire',
  allyChase: (c: number): string => `chase fire ${c}`,
  allyHits: (h: number, a: number): string => `hits ${h}/${a}`,
  allyGun: (shots: string, retired: number, sunk: number, supp: number): string => `${shots}${SEP}repelled ${retired}${SEP}sunk ${sunk}${supp > 0 ? `${SEP}suppressed ${supp}` : ''}`,
} as const;
