// 殴り込みモード（v0.10.0 S0・S0b で面 × 全体方針 × 編成）の模擬の行と帯の ✓/✗（scripts/raid-sim.ts と tests/raid-sim-* が同じ物を使う。ゲームは import しない）。
// 帯: 1 面は data/raid.json の sim.bands（全体方針「自動」の勝ち %）。2〜5 面は標準の戦力（帯の最後の行＝4 隊＋駆逐艦 2＝ユーザーの決め U-A5 の「全戦力」。v0.10.3 の駆逐艦
// 3 番艦・補強と v0.10.3 IP1 の第 5〜8 隊は買い足しで易しくなる側＝ユーザーの要望 2026-12-08「…8チームくらいまでストアで順に購入できるようにして面を重ねていくにつれて強化できるように」。
// 8 隊＋駆逐艦 3 で狙いを測ると旗艦が 30〜40 本で沈む敵になった＝v0.10.3 IP1 の探り）の一番良い方針の勝ちが面の target_win_pct の内で、面ごとに下がり続け、
// 6 面からの伸びでも下がる。方針の設計の狙い（lead の指定。届かなければ正直に ✗ を出す）: 一番良い「自動のほかの方針」が面で替わる（T1）・自動はどの面でも一番良い方針の auto_floor 倍以上（T2）で、
// どの面でも一番ではない（T3）。
import { RAID_DOCTRINE_IDS, type RaidRules } from '../core/raid-data';
import type { RaidCell } from '../core/raid-sim-cell';

export interface RaidRow { readonly id: string; readonly stage: number; readonly squads: number; readonly destroyers: number; readonly doctrine: string }

/** 模擬の編成の 4 つ（帯の 4 つと同じ: 手持ち・2 隊・3 隊・4 隊＋駆逐艦 2） */
export function raidForces(rules: RaidRules): readonly (readonly [number, number])[] {
  return rules.bands.map((b) => [b.squads, b.destroyers] as const);
}

/** 面の狙い G・M と方針の狙い T を測る標準の戦力（帯の最後の行＝4 隊＋駆逐艦 2。上の注） */
export function raidStandardForce(rules: RaidRules): readonly [number, number] {
  const b = rules.bands[rules.bands.length - 1]!;
  return [b.squads, b.destroyers];
}

export const raidRowId = (stage: number, doctrine: string, squads: number, destroyers: number): string => `S${stage}:${doctrine}×${squads}${destroyers ? `+DD${destroyers}` : ''}`;

/** stage 面の行: 方針 5 つ × 編成（fullOnly なら標準の戦力だけ） */
export function raidRows(rules: RaidRules, stage: number, fullOnly = false): RaidRow[] {
  const use = fullOnly ? [raidStandardForce(rules)] : raidForces(rules);
  const rows: RaidRow[] = [];
  for (const d of RAID_DOCTRINE_IDS) for (const [squads, destroyers] of use) rows.push({ id: raidRowId(stage, d, squads, destroyers), stage, squads, destroyers, doctrine: d });
  return rows;
}

export interface RaidCheck { readonly id: string; readonly text: string; readonly ok: boolean }

const f1 = (x: number): string => x.toFixed(1);

/** 標準の戦力の行の勝ち %（方針ごと）。行が無ければ NaN */
function fullWins(rules: RaidRules, cells: ReadonlyMap<string, RaidCell>, stage: number): number[] {
  const [sq, dd] = raidStandardForce(rules);
  return RAID_DOCTRINE_IDS.map((d) => cells.get(raidRowId(stage, d, sq, dd))?.winPct ?? NaN);
}

/** 1 面の帯（自動）の ✓/✗。slackPct は軽い組（tests）の統計の余白（表の本番は 0） */
export function raidBandChecks(rules: RaidRules, cells: ReadonlyMap<string, RaidCell>, slackPct = 0): RaidCheck[] {
  const out: RaidCheck[] = [];
  for (const b of rules.bands) {
    const c = cells.get(raidRowId(1, 'auto', b.squads, b.destroyers));
    if (!c) continue;
    out.push({ id: b.id, text: `1 面・自動 ${b.squads} 隊${b.destroyers ? `＋駆逐艦 ${b.destroyers}` : ''}の勝ち ${f1(c.winPct)}%（帯 ${b.winMinPct}〜${b.winMaxPct}%${slackPct ? ` ± ${slackPct}` : ''}・N ${c.n}）`, ok: c.winPct >= b.winMinPct - slackPct && c.winPct <= b.winMaxPct + slackPct });
  }
  return out;
}

/** 自動が一番良い方針の何倍以上なら「まずまず」と数えるか（T2 の物差し。強さの値ではない） */
export const RAID_AUTO_FLOOR = 0.6;

/** 面の狙い（2 面から）と方針の設計の狙い。stages は表にある面の番号（昇順。手作りの面と、その先の伸びの面） */
export function raidStageChecks(rules: RaidRules, cells: ReadonlyMap<string, RaidCell>, stages: readonly number[]): RaidCheck[] {
  const out: RaidCheck[] = [];
  const auto = RAID_DOCTRINE_IDS.indexOf('auto');
  let prevBest = NaN;
  const bestOther: string[] = [];
  let autoDecent = true;
  let autoBestEverywhere = true;
  for (const n of stages) {
    const wins = fullWins(rules, cells, n);
    if (wins.some((x) => Number.isNaN(x))) continue;
    const best = Math.max(...wins);
    const others = wins.filter((_, i) => i !== auto);
    const bestOtherWin = Math.max(...others);
    const bi = wins.findIndex((x, i) => i !== auto && x === bestOtherWin);
    const sg = rules.stages[n - 1];
    const table = RAID_DOCTRINE_IDS.map((d, i) => `${d} ${f1(wins[i]!)}`).join('・');
    if (sg && sg.winMinPct !== null && sg.winMaxPct !== null) out.push({ id: `G${n}`, text: `${n} 面・4 隊＋駆逐艦 2 の一番良い方針 ${f1(best)}%（狙い ${sg.winMinPct}〜${sg.winMaxPct}%。${table}）`, ok: best >= sg.winMinPct && best <= sg.winMaxPct });
    else if (n > rules.stages.length) out.push({ id: `G${n}`, text: `${n} 面（伸び）・4 隊＋駆逐艦 2 の一番良い方針 ${f1(best)}%（${table}）`, ok: true });
    if (!Number.isNaN(prevBest)) {
      // v0.10.4 S0: 標準の戦力が勝てない面どうし（どちらも 0%）は難しさを測れない＝同じ扱い（10 面「大和の艦隊」とその先の伸びは買い足しの側＝全戦力で測る）
      const zero = prevBest === 0 && best === 0;
      out.push({ id: `M${n}`, text: `${n} 面は前の面より難しい: 一番良い方針 ${f1(prevBest)} → ${f1(best)}%${zero ? '（どちらも 0%＝標準の戦力では勝てない面）' : ''}`, ok: best < prevBest || zero });
    }
    prevBest = best;
    if (n <= rules.stages.length) {
      bestOther.push(RAID_DOCTRINE_IDS[bi]!);
      if (wins[auto]! < best * RAID_AUTO_FLOOR) autoDecent = false;
      if (wins[auto]! < best) autoBestEverywhere = false;
    }
  }
  if (bestOther.length >= 2) {
    out.push({ id: 'T1', text: `一番良い方針（自動のほか）が面で替わる: ${bestOther.join(' → ')}`, ok: new Set(bestOther).size >= 2 });
    out.push({ id: 'T2', text: `自動はどの面でも一番良い方針の ${RAID_AUTO_FLOOR} 倍以上`, ok: autoDecent });
    out.push({ id: 'T3', text: '自動がどの面でも一番、ではない', ok: !autoBestEverywhere });
  }
  return out;
}
