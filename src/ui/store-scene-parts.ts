// ストアのシーン（scenes/store-scene）が組む物のうち、画面に触らない所（v0.13.7）: 今の言語の札・一言・タブの 2 行目・主ボタンの中身。規則と文は ui/store-entries（英語は -en）のまま、ここは選ぶだけ。
import type { GameData } from '../config/game-data';
import { getRaidRules } from '../config/raid-data';
import { getRaidAllyCatalogue } from '../config/raid-store-data';
import { DOCK_CLASS_JA, DOCK_CONFIRM_JA, DOCK_FINAL_SUB_JA, dockRefitConfirmJa } from '../config/store-dock-config';
import { STORE_CONFIRM_JA, STORE_HINT_JA } from '../config/store-layout-config';
import { stageBuyCountJa, stageFleetJa, stageGearOwnedJa } from '../config/store-stage-config';
import { raidAlliesOwnedCount, type RaidAlly } from '../core/raid-allies';
import type { RaidTierId } from '../core/raid-refit';
import type { StoreState } from '../core/store';
import { buyCounts } from '../core/store-next';
import { DOCK_EN, STORE_EN } from '../i18n/en/store';
import { STORE_STAGE_EN } from '../i18n/en/store-stage';
import { isEn, pick } from '../i18n/lang';
import { storeActionView, type StoreActionView } from './store-action-view';
import { storeAllyHintJa, storeDockSwitchAction, storeEntriesOf, storeEntryAction, storeEntryBuyable, storeRefitAction, type StoreEntry, type StoreTab } from './store-entries';
import { storeAllyHintEn, storeDockSwitchActionEn, storeEntriesOfEn, storeEntryActionEn, storeRefitActionEn } from './store-entries-en';
import { formatPoints } from './store-texts';

/** タブの札（今の言語で）。cleared は勝った一番先の面（systems/raid-storage の loadRaidCleared。シーンが渡す） */
export function storeTabEntries(data: GameData, tab: StoreTab, s: StoreState, cleared: number): StoreEntry[] {
  return isEn() ? storeEntriesOfEn(data, tab, s.owned, s.off, cleared) : storeEntriesOf(data, tab, s.owned, s.off, cleared);
}

/** 一言の 2 行（1 行目 = どこで効くか・点の貯まり方、2 行目 = 保存の場所） */
export function storeHintLines(data: GameData, tab: StoreTab): string[] {
  const text = isEn() ? (tab === 'ally' ? storeAllyHintEn(data) : STORE_EN.hint) : tab === 'ally' ? storeAllyHintJa(data) : STORE_HINT_JA;
  return text.split('\n');
}

/** タブの 2 行目: 今の点で交換できる数（琥珀）・無ければ持っている数と、隊と艦の数（殴り込みが閉じていれば出さない） */
export function storeTabSubs(data: GameData, s: StoreState, gear: readonly StoreEntry[], raid: readonly StoreEntry[]): { subs: [string, string]; hot: [boolean, boolean] } {
  if (raid.length === 0) return { subs: ['', ''], hot: [false, false] };
  const n = buyCounts(s, gear.map((e) => e.item!), raid, (e) => storeEntryBuyable(s, e));
  const own = gear.filter((e) => s.owned.includes(e.id)).length;
  const squads = getRaidRules(data).player.squadsStart + raidAlliesOwnedCount(s.owned, getRaidAllyCatalogue(data).allies, 'squad');
  const ships = raid.filter((e) => e.fit !== null).length;
  const buy = (k: number): string => (isEn() ? STORE_STAGE_EN.buyCount(k) : stageBuyCountJa(k));
  const have = isEn() ? STORE_STAGE_EN.gearOwned(own, gear.length) : stageGearOwnedJa(own, gear.length);
  const fleet = isEn() ? STORE_STAGE_EN.fleet(squads, ships) : stageFleetJa(squads, ships);
  return { subs: [n.gear > 0 ? buy(n.gear) : have, n.raid > 0 ? buy(n.raid) : fleet], hot: [n.gear > 0, n.raid > 0] };
}

/** 主ボタンの中身: 替える先 swap があれば「〜にする」・2 択の 1 なら水上機母艦へ改装・ほかは札のまま */
export function storeMainAction(s: StoreState, e: StoreEntry, progress: { readonly done: number; readonly total: number }, swap: RaidTierId | null, branch: 0 | 1): StoreActionView {
  const t = e.dock > 0 ? swap : null;
  const alt = t === null && branch === 1 ? e.alt : null;
  const a = isEn()
    ? t !== null ? storeDockSwitchActionEn(e, t) : alt ? storeRefitActionEn(s, alt) : storeEntryActionEn(s, e, progress)
    : t !== null ? storeDockSwitchAction(e, t) : alt ? storeRefitAction(s, alt) : storeEntryAction(s, e, progress);
  return storeActionView(s, e, a, alt);
}

/** 2 回押しの 1 回目の題と 2 行目（a は交換する味方の品＝改装は艦の名を入れる。重巡のドックの最終段は替えられないと断る。値段は札と財布の「→ N 点」にある） */
export function storeConfirmText(e: StoreEntry, a: RaidAlly | null, price: number): { title: string; sub: string } {
  const sub = isEn() ? STORE_EN.confirmSub(price, formatPoints(price)) : `${formatPoints(price)} 点 ・ もう一度押す`;
  const t = a?.kind === 'refit' ? a.tier : null;
  if (t !== null && t !== 'dd') return { title: isEn() ? DOCK_EN.refitConfirm[t] : dockRefitConfirmJa(DOCK_CLASS_JA[t]), sub: e.alt ? pick(DOCK_FINAL_SUB_JA, DOCK_EN.finalSub) : sub };
  return { title: e.dock > 0 ? pick(DOCK_CONFIRM_JA, DOCK_EN.confirm) : pick(STORE_CONFIRM_JA, STORE_EN.confirm), sub };
}
