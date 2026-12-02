// 殴り込みモード（v0.10.0 S0）の模擬の行（編成と方針の組）と帯の ✓/✗（scripts/raid-sim.ts と tests/raid-sim-* が同じ物を使う。ゲームは import しない）。
// 帯は data/raid.json の sim.bands（全隊が方針「自動」の夜の勝ち %）。陽動の効き D1・D2 は奇襲の隊の数が同じ行で陽動の有り無しを比べ、P1〜P4 は方針が別物でどれも支配しないことを見る。
import type { RaidRules } from '../core/raid-data';
import type { RaidCell } from '../core/raid-sim-cell';

export interface RaidRow { readonly id: string; readonly squads: number; readonly destroyers: number; readonly policies: readonly string[] }

/** 表の行: 帯の 4 つ（自動）・方針ごと（全部強襲・全部奇襲・陽動＋ほか）・陽動の効きの比べ・味方の駆逐艦だけ足した行 */
export function raidRows(rules: RaidRules): RaidRow[] {
  const rows: RaidRow[] = rules.bands.map((b) => ({ id: `${b.id}:auto×${b.squads}${b.destroyers ? `+DD${b.destroyers}` : ''}`, squads: b.squads, destroyers: b.destroyers, policies: ['auto'] }));
  for (const n of [1, 2, 3, 4]) {
    if (n > rules.player.squadsMax) continue;
    rows.push({ id: `assault×${n}`, squads: n, destroyers: 0, policies: ['assault'] });
    rows.push({ id: `stealth×${n}`, squads: n, destroyers: 0, policies: ['stealth'] });
    if (n >= 2) rows.push({ id: `decoy+stealth×${n - 1}`, squads: n, destroyers: 0, policies: ['decoy', 'stealth'] });
    if (n >= 2) rows.push({ id: `decoy+assault×${n - 1}`, squads: n, destroyers: 0, policies: ['decoy', 'assault'] });
  }
  rows.push({ id: 'auto×4', squads: Math.min(4, rules.player.squadsMax), destroyers: 0, policies: ['auto'] });
  if (rules.allies.destroyersMax >= 1) rows.push({ id: 'auto×1+DD1', squads: 1, destroyers: 1, policies: ['auto'] });
  if (rules.allies.destroyersMax >= 2) rows.push({ id: 'auto×2+DD2', squads: 2, destroyers: 2, policies: ['auto'] });
  return rows;
}

export interface RaidCheck { readonly id: string; readonly text: string; readonly ok: boolean }

/** 帯の ✓/✗（cells は行の id → 集計）。slackPct は軽い組（tests）の統計の余白（表の本番は 0） */
export function raidBandChecks(rules: RaidRules, cells: ReadonlyMap<string, RaidCell>, slackPct = 0): RaidCheck[] {
  const out: RaidCheck[] = [];
  const f = (x: number): string => x.toFixed(1);
  for (const b of rules.bands) {
    const c = [...cells.entries()].find(([id]) => id.startsWith(`${b.id}:`))?.[1];
    if (!c) continue;
    out.push({ id: b.id, text: `自動 ${b.squads} 隊${b.destroyers ? `＋駆逐艦 ${b.destroyers}` : ''}の勝ち ${f(c.winPct)}%（帯 ${b.winMinPct}〜${b.winMaxPct}%${slackPct ? ` ± ${slackPct}` : ''}・N ${c.n}）`, ok: c.winPct >= b.winMinPct - slackPct && c.winPct <= b.winMaxPct + slackPct });
  }
  // 陽動の効き: 奇襲の隊の数が同じ行どうし（奇襲 2 隊 対 陽動＋奇襲 2 隊）で、奇襲の 1 隊あたりの命中と勝ちが上がる（陽動のいない奇襲は撃つ前に旗艦に見つかり、旗艦が艦尾を向けて逃げる）
  const base = cells.get('stealth×2');
  const withDecoy = cells.get('decoy+stealth×2');
  if (base && withDecoy) {
    out.push({ id: 'D1', text: `陽動で奇襲の隊の命中が上がる: 1 隊あたり ${f(base.atkHitsMean)} → ${f(withDecoy.atkHitsMean)} 本（1.5 倍以上）`, ok: withDecoy.atkHitsMean >= base.atkHitsMean * 1.5 });
    out.push({ id: 'D2', text: `陽動で奇襲 2 隊の勝ちが上がる: ${f(base.winPct)}% → ${f(withDecoy.winPct)}%`, ok: withDecoy.winPct > base.winPct });
  }
  // 方針は別物: 陽動がいれば奇襲が強襲より勝ち（P2）、陽動なしの 4 隊は強襲が奇襲より勝つ（P3。奇襲は波を待って夜明けになる）、強襲は奇襲より艇を失う（P4）
  const ds = cells.get('decoy+stealth×2');
  const da = cells.get('decoy+assault×2');
  if (ds && da) out.push({ id: 'P2', text: `陽動つきは奇襲が強襲より勝つ: 奇襲 ${f(ds.winPct)}%・強襲 ${f(da.winPct)}%`, ok: ds.winPct > da.winPct });
  const a4 = cells.get('assault×4');
  const s4 = cells.get('stealth×4');
  if (a4 && s4) out.push({ id: 'P3', text: `陽動なしの 4 隊は強襲が奇襲より勝つ: 強襲 ${f(a4.winPct)}%・奇襲 ${f(s4.winPct)}%`, ok: a4.winPct > s4.winPct });
  const a2 = cells.get('assault×2');
  if (a2 && base) out.push({ id: 'P4', text: `強襲は奇襲より艇を失う（2 隊）: 強襲 ${f(a2.boatsSunkPct)}%・奇襲 ${f(base.boatsSunkPct)}%`, ok: a2.boatsSunkPct > base.boatsSunkPct });
  // 方針がどれも支配しない: 1 隊の強襲と奇襲の勝ちはどちらも手持ちの帯の上限の内（どちらかだけが勝てる、にしない）
  const r1 = rules.bands.find((b) => b.squads === 1 && b.destroyers === 0);
  const a1 = cells.get('assault×1');
  const s1 = cells.get('stealth×1');
  if (r1 && a1 && s1) out.push({ id: 'P1', text: `手持ち 1 隊はどの方針でも勝てない: 強襲 ${f(a1.winPct)}%・奇襲 ${f(s1.winPct)}%（${r1.winMaxPct}% 以下${slackPct ? ` ± ${slackPct}` : ''}）`, ok: a1.winPct <= r1.winMaxPct + slackPct && s1.winPct <= r1.winMaxPct + slackPct });
  return out;
}
