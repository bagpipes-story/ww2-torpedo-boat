// ストアの殴り込みのタブの「改装の道」（いちばん下の艦級 5 つの札。v0.13.8）の純粋な決め: 今のドックから見た札ごとの状態（出撃する艦・無料で替えられる・次の改装・先の改装・選ばなかった最終段）と、
// 押した時にする事（ドックの改装を選ぶ・無料で替える先・その艦級の強化を選ぶ）。前の画面の艦級のタブ・主ボタンの 2 つ目・説明の「替える（無料）」の行をこの 1 段に集めた物＝規則は core/raid-docks のまま。
// Phaser なし（tests が node で読む）。確保は呼ぶ時だけ（ドックを選んだ時）。
import { PORT_BARS } from '../config/store-port-config';
import { RAID_UPGRADE_CLASSES, raidAllyLocked, type RaidAlly } from '../core/raid-allies';
import { RAID_TIER_IDS, type RaidTierId } from '../core/raid-refit';
import type { StoreState } from '../core/store';
import type { StoreEntry } from './store-entries';

/** service＝出撃する艦・owned＝持っている（無料で替える）・next＝次の配備か改装・later＝まだ先・gone＝選ばなかった最終段 */
export type PathState = 'service' | 'owned' | 'next' | 'later' | 'gone';
export interface PathCard {
  readonly tier: RaidTierId;
  readonly state: PathState;
  /** この札の改装（駆逐艦は配備）の値段 */
  readonly price: number;
  /** next: 今の点で交換できる・前のドックがまだで進めない・主ボタンの何番目の改装か（1 は重巡の水上機母艦） */
  readonly ok: boolean;
  readonly locked: boolean;
  readonly branch: 0 | 1;
}

/** ドック e の次の段（未配備は駆逐艦・重巡は戦艦と水上機母艦・最終段は無し）。順は主ボタンの branch */
export function dockNextTiers(e: StoreEntry): RaidTierId[] {
  if (e.ship === null) return ['dd'];
  if (e.ship === 'bb' || e.ship === 'av') return [];
  const out: RaidTierId[] = [];
  if (e.ally?.kind === 'refit' && e.ally.tier !== null) out.push(e.ally.tier);
  if (e.alt?.tier) out.push(e.alt.tier);
  return out;
}

/** 第 n ドックの段 t の値段（駆逐艦は配備の品） */
function priceOf(allies: readonly RaidAlly[], n: number, t: RaidTierId): number {
  let k = 0;
  for (const a of allies) {
    if (t === 'dd' ? a.kind === 'destroyer' && ++k === n : a.kind === 'refit' && a.dock === n && a.tier === t) return a.price;
  }
  return 0;
}

/** 今のドック e の道の 5 枚（RAID_TIER_IDS の順） */
export function pathCards(s: Pick<StoreState, 'points' | 'owned'>, e: StoreEntry, allies: readonly RaidAlly[]): PathCard[] {
  const next = dockNextTiers(e);
  const locked = e.ship === null && e.ally !== null && raidAllyLocked(s.owned, e.ally, e.cleared);
  return RAID_TIER_IDS.map((tier) => {
    const at = next.indexOf(tier);
    const price = priceOf(allies, e.dock, tier);
    const state: PathState = tier === e.fit ? 'service' : e.fits.includes(tier) ? 'owned' : at >= 0 ? 'next' : (tier === 'bb' && e.ship === 'av') || (tier === 'av' && e.ship === 'bb') ? 'gone' : 'later';
    return { tier, state, price, ok: state === 'next' && !locked && s.points >= price, locked: state === 'next' && locked, branch: at === 1 ? 1 : 0 };
  });
}

/** 札を押した時: ドックを選んで改装 branch・無料で替える先 tier（null は取り消し）・その艦級の強化を選ぶ */
export type PathTap = { readonly to: 'refit'; readonly branch: 0 | 1 } | { readonly to: 'swap'; readonly tier: RaidTierId | null } | { readonly to: 'track' };
export function pathTap(c: PathCard, swap: RaidTierId | null): PathTap {
  if (c.state === 'next') return { to: 'refit', branch: c.branch };
  if (c.state === 'owned') return { to: 'swap', tier: c.tier };
  if (c.state === 'service' && swap !== null) return { to: 'swap', tier: null };
  return { to: 'track' };
}

/** 強化を選んだ時の今のドック: 今のドックにその艦級の艦がいればそのまま、いなければいる一番若いドック（どこにもいなければそのまま） */
export function dockForTier(entries: readonly StoreEntry[], cur: number, t: RaidTierId): number {
  const has = (n: number): boolean => entries.some((e) => e.dock === n && e.fit === t);
  if (has(cur)) return cur;
  return entries.find((e) => e.dock > 0 && e.fit === t)?.dock ?? cur;
}

/** 作り直しをまたいで覚える物（今のドック・見せている艦級〔RAID_UPGRADE_CLASSES の番号＝5 は魚雷艇〕・強化の札の並び 0〜4）を 1 つの数に（StoreHost.first・StoreTabView.scroll。前の版の 2 本の時の数もそのまま読める） */
export function packRaidView(v: { readonly dock: number; readonly shown: number; readonly slot: number }): number {
  return v.dock + 8 * (v.shown + 1) + 64 * v.slot;
}
export function unpackRaidView(n: number, docks: number): { dock: number; shown: number; slot: number } {
  const ok = Number.isInteger(n) && n > 0 && n < 64 * PORT_BARS;
  const dock = ok ? n % 8 : 0;
  const shown = ok ? (Math.floor(n / 8) % 8) - 1 : -1;
  return { dock: dock >= 1 && dock <= docks ? dock : 1, shown: shown < RAID_UPGRADE_CLASSES.length ? shown : -1, slot: ok ? Math.floor(n / 64) : 0 };
}
