// ストアの主ボタンの見せ方の決め（v0.13.7。純粋・Phaser なし）: ui/store-entries の主ボタンの中身（題・2 行目・act）に、どの見た目で出すか（琥珀・硝子・足りない・済み・ご褒美）と
// 財布の割合を足す。act と enabled は変えない（交換の規則は今のまま）。
import { raidShortfall } from '../core/store-next';
import type { RaidAlly } from '../core/raid-allies';
import type { StoreState } from '../core/store';
import type { StoreEntry, StoreEntryAction } from './store-entries';

/** gold = 今する事（交換・配備・改装・装着・替える）／glass = 外す・ドックへ／short = 点が足りない（割合の帯）／done = する事が無い／reward = まだのご褒美（金の縁と杯） */
export type StoreActionLook = 'gold' | 'glass' | 'short' | 'done' | 'reward';
export interface StoreActionView extends StoreEntryAction {
  readonly look: StoreActionLook;
  /** 点 ÷ 値段（short の時） */
  readonly ratio?: number;
}

/** 札 e の主ボタン a の見た目。alt は重巡のドックで水上機母艦の札を選んでいる時のその改装 */
export function storeActionView(s: Pick<StoreState, 'points' | 'owned' | 'off'>, e: StoreEntry, a: StoreEntryAction, alt: RaidAlly | null = null): StoreActionView {
  if (a.act === 'buy' || a.act === 'switch') return { ...a, look: 'gold' };
  if (a.act === 'goto') return { ...a, look: 'glass' };
  if (a.act === 'toggle') return { ...a, look: s.off.includes(e.id) ? 'gold' : 'glass' };
  if (e.item?.reward) return { ...a, look: 'reward' };
  const price = alt ? alt.price : e.price;
  const lack = e.item ? Math.max(0, price - s.points) : raidShortfall(s, alt ? { ...e, price, alt: null } : { ...e, alt: null });
  return lack !== null && lack > 0 ? { ...a, look: 'short', ratio: Math.min(1, s.points / price) } : { ...a, look: 'done' };
}
