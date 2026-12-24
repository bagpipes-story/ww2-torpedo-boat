// ストアの文の英語（v0.11.0 S6。ui/store-texts の日本語と同じ分かれ・同じ数の並び）: 財布・値段・札の状態。句は i18n/en/store。
// 呼ぶ側（ui/store-entries-en・scenes/store-scene・scenes/raid-menu-scene）が isEn() ? 英語 : 日本語。数は data から（直書きしない）。
import type { StoreItem, StoreState } from '../core/store';
import { STORE_EN } from '../i18n/en/store';
import { formatPoints, type StoreCardTone } from './store-texts';

/** 財布「12,345 pts」（walletJa の英語） */
export function walletEn(points: number): string {
  return STORE_EN.wallet(Math.max(0, Math.round(points)), formatPoints(points));
}

/** 値段「3,000 pts」 */
export function storePriceEn(price: number): string {
  return STORE_EN.price(price, formatPoints(price));
}

/** 格子の 1 枚の右の状態（storeCardState の英語。色は同じ） */
export function storeCardStateEn(s: StoreState, item: StoreItem, progress: { readonly done: number; readonly total: number } = { done: 0, total: 0 }): { text: string; tone: StoreCardTone } {
  if (s.owned.includes(item.id)) return s.off.includes(item.id) ? { text: STORE_EN.unequipped, tone: 'off' } : { text: STORE_EN.equipped, tone: 'on' };
  if (item.reward) return { text: `${progress.done}/${progress.total}`, tone: 'short' };
  return { text: storePriceEn(item.price), tone: s.points >= item.price ? 'price' : 'short' };
}
