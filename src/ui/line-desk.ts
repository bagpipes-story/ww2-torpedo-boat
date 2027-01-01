// 知らせの机（v0.13.20。純粋。tests/line-split・line-corpus）: 2 行目の 1 文と、その行のモード（ui/mission-mode）から、
//   自艇のそばの板（今する事 1 つ＋小さい 1 段）と、上の 1 行（出来事・案内）に分ける。板に入り切らない切れ端は上の 1 行へ回す（危ない事を先に）＝どの切れ端も消えない（何番機かだけは、わけと離れるなら言わない）。
// 板を出すのは「1 秒の内に手を動かす」時だけ: 爆弾・米PT の航過・衝突・浅瀬と暴風の減速・識別・機雷。ほかの赤い行（来る途中の敵機・突撃・遅れた僚艇）は上の 1 行（琥珀・薄くしない）。
// 夜の水上機の「減速！」は、機が近くて（PLANE_ORDER_M）どの艦にも見つかっていない間だけ板になる（撃たれている時に遠い機のための減速を大きく言わない。呼ぶ側の danger）。
import { MINE_ACT_EN } from '../i18n/en/hud-orders';
import { pick } from '../i18n/lang';
import {
  MISSION_ADRIFT, MISSION_BARGE_EVENT, MISSION_BARGE_SIGHTED, MISSION_BATTERY, MISSION_BOW_ON, MISSION_CALL, MISSION_ENGINE_FINAL, MISSION_ENGINE_STATUS, MISSION_EVAC, MISSION_FRIENDLY, MISSION_GUN, MISSION_BARGE_RUN,
  MISSION_LANDING_THREAT, MISSION_NORMAL, MISSION_PATROL, MISSION_PATROL_ATTACK, MISSION_PATROL_PASS, MISSION_PLANE, MISSION_PLANE_ATTACK, MISSION_PT, MISSION_PT_CONTACT, MISSION_PT_GUN, MISSION_PT_PASS, MISSION_RECON, MISSION_RESCUE,
  MISSION_RESCUE_EVENT, MISSION_SHALLOWS, MISSION_STORM, MISSION_STORM_WARN, MISSION_STRIKE, MISSION_STRIKE_REST, MISSION_WAITING,
} from './mission-mode';
import { LINE_EVENT, LINE_GUIDE, LINE_INFO, LINE_NONE, TONE_BAD, TONE_GOOD, TONE_HOME, TONE_PLAIN } from './line-level';
import { actRank, bare, cutNote, isWarning, joinPieces, linePieces, textEm } from './line-split';

/** 板の小さい 1 段の幅の限り（em。20 px の字で 520 px＝板の幅に入る倍へ少し縮む。16 px は下回らない） */
const REST_EM = 26;
/** 琥珀の「減速」の板を出しておく秒（あとは上の 1 行と舵輪の輪に任せる）。浅瀬は座礁＝任務の終わりなので守るまで出す */
const SLOW_HOLD_S = 5;
/** 機雷の板を出しておく秒（新しい一群ごとに 1 回。あとは上の 1 行と、機雷ごとの赤い輪） */
const MINE_HOLD_S = 2.5;
/** 機雷の板のする事（元の文は「機雷！」と数・方角・距離だけ。近道は選べる道なので「水路へ戻れ」とは言わない） */
export const MINE_ACT_JA = '機雷をよけよ';

/** 行の色: 警告・手柄・味方の青・ふつう */
export const INK_LINE_WARN = 2;
export const INK_LINE_GOOD = 1;
export const INK_LINE_OWN = 3;
export const INK_LINE_PLAIN = 0;

interface DeskIn {
  readonly mode: number;
  /** 行の色（INK_LINE_*） */
  readonly ink: number;
  /** 今まさに落ちてくる・進路に入られた・照らされている（呼ぶ側がテレメトリの段から決める） */
  readonly danger: boolean;
  readonly text: string;
  /** 縁の帰投の印が本当に出ている（省けば出ている）: 出ていなければ「帰投せよ」の距離を文に残し、薄くしない */
  readonly badge?: boolean;
  /** 消さずに残す案内（us_03 の狩り場の手引き。最初の大発が見えるまで） */
  readonly stay?: boolean;
  /** 起きた事を言う行（省けばモードで決める）: 出たばかりの間は譲らない */
  readonly news?: boolean;
}
export interface DeskOut {
  /** 板: する事（'' は出さない）・小さい 1 段・赤い板か・出しておく秒 */
  act: string; why: string; red: boolean; holdS: number;
  /** 上の 1 行と段・調子 */
  line: string; kind: number; tone: number;
  /** 板を引っ込めた後の上の 1 行（元の文の順のまま） */
  full: string;
  /** 消さない・薄くしない */
  stay: boolean; bright: boolean;
}
export const createDeskOut = (): DeskOut => ({ act: '', why: '', red: false, holdS: Infinity, line: '', kind: LINE_NONE, tone: TONE_PLAIN, full: '', stay: false, bright: false });

/** 赤い行のうち、いつも板になるモードと、danger の時だけ板になるモード */
const ORDER: ReadonlySet<number> = new Set([MISSION_BOW_ON, MISSION_PT_PASS, MISSION_FRIENDLY, MISSION_STORM_WARN, MISSION_SHALLOWS, MISSION_ENGINE_FINAL, MISSION_PATROL_PASS]);
const ORDER_IN_DANGER: ReadonlySet<number> = new Set([MISSION_PLANE, MISSION_STRIKE, MISSION_PATROL_ATTACK, MISSION_PLANE_ATTACK, MISSION_BATTERY, MISSION_EVAC, MISSION_RESCUE_EVENT]);
/** 板が琥珀（速さ・識別）になるモード。ほかは赤（次の数秒で痛む） */
const AMBER: ReadonlySet<number> = new Set([MISSION_FRIENDLY, MISSION_STORM_WARN, MISSION_SHALLOWS, MISSION_PLANE, MISSION_ENGINE_FINAL, MISSION_PATROL_PASS]);
/** 数秒で消してよい知らせと、薄く残す案内 */
const INFO: ReadonlySet<number> = new Set([MISSION_NORMAL, MISSION_PT]);
const GUIDE: ReadonlySet<number> = new Set([MISSION_STORM, MISSION_STRIKE_REST, MISSION_PATROL, MISSION_RESCUE, MISSION_RECON, MISSION_WAITING, MISSION_ENGINE_STATUS, MISSION_BARGE_SIGHTED, MISSION_SHALLOWS, MISSION_PATROL_PASS, MISSION_CALL, MISSION_EVAC, MISSION_PT_CONTACT, MISSION_LANDING_THREAT, MISSION_GUN, MISSION_PT_GUN, MISSION_BARGE_RUN, MISSION_ADRIFT, MISSION_BATTERY, MISSION_PATROL_ATTACK]);

/** ほかの計器と印がもう出している切れ端: 命中と撃沈の数（印・左上の札）・僚艇の HP と報告の段（［任務］の行）・弾倉（機銃の輪）・帰投の距離（家の印） */
export function saidPiece(mode: number, s: string): boolean {
  if (/^(僚艇 |VIP boat )?HP \d+(?: \/ \d+)?$/.test(s)) return true;
  if (mode === MISSION_NORMAL) return /^(命中 \d|撃沈 \d|輸送船 (健在|撃沈)|大発 撃破 \d|Hits \d|Sunk \d|Transport (sunk|afloat)|Barges \d)/.test(s);
  if (mode === MISSION_CALL) return /^(撃沈！|撃破！|報告済み|Sunk!|Quota met!|Reported)$/.test(s);
  if (mode === MISSION_RECON) return /^(報告: 追尾中|報告済み|無線故障|Report: tracking|Reported|Radio down|No radio)$/.test(s);
  if (mode === MISSION_RESCUE || mode === MISSION_RESCUE_EVENT) return /^(乗せている|Aboard|aboard) \d+\/\d+$/.test(s);
  if (mode === MISSION_BARGE_EVENT) return /^(大発 撃破！|Barge destroyed!|\d+\/\d+)$/.test(s);
  if (mode === MISSION_GUN || mode === MISSION_BARGE_RUN || mode === MISSION_PT_GUN) return /^(射撃中|弾倉交換|あと \d+ 秒|撃破 \d+\/\d+|命中 計 \d+|Reloading|\d+\s?s left|Kills \d+\/\d+|Hits \d+ total)$/.test(s);
  return false;
}
/** 帰投の呼びかけの「 2900 m」（家の印が出している間だけ外す） */
const HOME_M = /(帰投せよ|[Rr]eturn home|[Gg]o home)\s+[\d,]+\s?m$/;

/** 報告の任務の「報告: 戦艦を目で確かめよ（わけ）」: する事は［任務］の行が言っているので、わけだけを言う */
const RECON_LOOK = /^(?:報告: .+（|Report: .+ \()([^（()）]+)[）)]$/;
export const reconNote = (mode: number, s: string): string => (mode === MISSION_RECON ? s.replace(RECON_LOOK, (_, n: string) => n[0]!.toUpperCase() + n.slice(1)) : s);

export function deskOf(i: DeskIn, o: DeskOut): void {
  o.act = o.why = '';
  o.red = false;
  o.holdS = Infinity;
  const { mode } = i;
  const said = linePieces(i.text).filter((s) => !saidPiece(mode, s)).map((s) => reconNote(mode, s));
  o.bright = i.badge === false && said.some((s) => HOME_M.test(s));
  const pieces = o.bright ? said.map((s) => s.replace(/\s{2,}/g, ' ')) : said.map((s) => s.replace(HOME_M, '$1'));
  o.full = joinPieces(pieces);
  o.stay = i.stay === true;
  const warn = i.ink === INK_LINE_WARN;
  let rest = pieces;
  // 夜の哨戒機: 「あと 4 秒で止まれ」（行の色は白）と、見つかった時の「全速で走り 投下で転舵」も手を動かす事＝琥珀の板
  const now = (mode === MISSION_PATROL_PASS && /止まれ|[Ss]top (?:now|within|in)/.test(i.text)) || (mode === MISSION_PATROL_ATTACK && warn && !i.danger && /全速で走り|Full speed, turn/.test(i.text));
  const order = now || ORDER.has(mode) || (i.danger && ORDER_IN_DANGER.has(mode));
  if (now) rest = orderOf(pieces, o, false);
  else if (warn && order) rest = orderOf(pieces, o, !AMBER.has(mode));
  else {
    // ほかの行の後ろに付いた「浅瀬 150 m 減速」「暴風 18 kt 以下」は、それだけを琥珀の板に上げる
    const k = pieces.findIndex((s) => /^浅瀬 \d+ m 減速$|^Shoal \d+\s?m, slow$/.test(s));
    const st = k >= 0 ? -1 : pieces.findIndex((s) => /^暴風 \d+ kt 以下$|^Storm: max \d+/.test(s));
    const at = k >= 0 ? k : st;
    if (at >= 0) {
      o.act = pieces[at]!;
      if (st >= 0) o.holdS = SLOW_HOLD_S;
      rest = pieces.filter((_, n) => n !== at);
    }
  }
  if (mode === MISSION_STORM_WARN || mode === MISSION_ENGINE_FINAL || (now && mode === MISSION_PATROL_ATTACK)) o.holdS = SLOW_HOLD_S;
  o.line = joinPieces(rest);
  const bad = warn && (!order || rest.some(isWarning)); // 板へ全部を渡した行の残りだけは、危ない切れ端が無ければふつうの色
  o.tone = mode === MISSION_CALL ? TONE_HOME : bad ? TONE_BAD : i.ink === INK_LINE_GOOD ? TONE_GOOD : i.ink === INK_LINE_OWN ? TONE_HOME : TONE_PLAIN; // 「沿岸砲！」などの切れ端は、行の中で琥珀になる（ui/line-runs）
  o.kind = o.line === '' ? LINE_NONE : i.news === true ? LINE_EVENT : o.stay ? LINE_GUIDE : INFO.has(mode) && !warn ? LINE_INFO : GUIDE.has(mode) ? LINE_GUIDE : LINE_EVENT;
}

/** 切れ端 → 板（する事・小さい 1 段）。戻りは板に入らなかった切れ端（危ない事が先） */
function orderOf(pieces: readonly string[], o: DeskOut, red: boolean): string[] {
  const p = pieces.flatMap(cutNote).map(bare);
  let k = 0;
  let best = 10;
  p.forEach((s, n) => {
    const r = actRank(s);
    if (r < best) {
      best = r;
      k = n;
    }
  });
  if (best === 9) k = Math.max(0, p.findIndex((s) => /[！!]$/.test(s))); // する事の語が無ければ「！」の付いた知らせ（機雷！）
  o.act = p[k] ?? '';
  o.red = red;
  if (/^(機雷|Mine)[！!]$/.test(o.act)) {
    o.act = pick(MINE_ACT_JA, MINE_ACT_EN);
    o.holdS = MINE_HOLD_S;
  }
  const rest = p.filter((_, n) => n !== k);
  // 小さい 1 段: わけ（先頭の切れ端）→ 危ない事 → ほか、の順に入るだけ。並びは文の順
  const order = rest.map((_, n) => n).sort((a, b) => need(rest, a) - need(rest, b) || a - b);
  const take = new Set<number>();
  let em = 0;
  for (const n of order) {
    const w = textEm(rest[n]!) + (take.size > 0 ? 3 * 0.602 + 0.4 : 0);
    if (em + w > REST_EM && take.size > 0) continue;
    em += w;
    take.add(n);
  }
  o.why = joinPieces(rest.filter((_, n) => take.has(n)));
  const left = rest.filter((t, n) => !take.has(n) && !PLANE_NO.test(t)); // 板に入り切らなかった何番機かは言わない
  return [...left.filter(isWarning), ...left.filter((s) => !isWarning(s))];
}
/** 何番機か（わけ「爆撃進路」の続き。1 つだけで上の 1 行に残ると何の事か分からない） */
const PLANE_NO = /^\d+ 番機$|^Plane \d+$/;
/** 小さい 1 段に入れる順: わけ → 危ない事 → 二つ目のする事（旋回中は逆へ） → 何番機か → ほか（それだけで読める事＝上の 1 行でもよい） */
const need = (p: readonly string[], n: number): number => (n === 0 ? 0 : isWarning(p[n]!) ? 1 : actRank(p[n]!) < 9 || /逆へ|the other way/.test(p[n]!) ? 2 : PLANE_NO.test(p[n]!) ? 3 : 4);
