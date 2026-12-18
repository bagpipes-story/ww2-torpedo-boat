// ストアの画面の札と主ボタンの英語（v0.11.0 S6。ui/store-entries の日本語と同じ分かれ・同じ規則）。札の欄の名は日本語の型と同じ（nameJa などに英語が入る＝
// systems/briefing-numbers の *Ja の鍵と同じ作法）。品の名と説明は data の id ごとの表（i18n/en/store）。呼ぶ側（scenes/store-scene）が isEn() ? 英語 : 日本語。
import type { GameData } from '../config/game-data';
import { getRaidRules, raidHullHp } from '../config/raid-data';
import { getRaidAllyCatalogue } from '../config/raid-store-data';
import { getStoreCatalogue } from '../config/store-data';
import { raidAllyCards, raidAllyLocked, raidUpgradePrevLevel, type RaidAlly } from '../core/raid-allies';
import { raidDockOfItem, raidDocksOfStore } from '../core/raid-docks';
import { raidTierTorpedoes } from '../core/raid-refit';
import type { StoreState } from '../core/store';
import { DOCK_EN, RAID_ALLY_EN, STORE_DESC_EN, STORE_EN, STORE_NAME_EN } from '../i18n/en/store';
import { dockItemOf, raidDockShipHull, type StoreEntry, type StoreEntryAction, type StoreTab } from './store-entries';
import { formatFactor, formatPoints, type StoreCardTone } from './store-texts';
import { storeCardStateEn, storeCardSubEn, storeItemMissionsEn, storePriceEn } from './store-texts-en';

const allyNameEn = (id: string): string => RAID_ALLY_EN[id]?.name ?? id;

/** 味方の札の 2 行目（allySubJa の英語） */
function allySubEn(data: GameData, a: RaidAlly, rank: number): string {
  const r = getRaidRules(data);
  if (a.kind === 'squad') return STORE_EN.squadSub(r.player.boatsPerSquad, r.player.squadsStart + rank);
  if (a.kind === 'destroyer') return STORE_EN.destroyerSub(r.allies.torpedoes, rank);
  const e = a.effect!;
  if (e.kind === 'ally_torpedo_range') return STORE_EN.rangeSub(formatPoints(e.rangeM));
  if (e.kind !== 'ally_hull_factor') return ''; // v0.13.1 IP3: 艦級の補強はまだ札に出さない
  const hp = raidHullHp(data, r.allies.enemyId);
  return STORE_EN.hullSub(formatFactor(e.factor), formatPoints(hp), formatPoints(Math.round(hp * e.factor)));
}

/** 味方の説明の 2 行目（allyWhereJa の英語） */
function allyWhereEn(a: RaidAlly): string {
  if (a.kind === 'upgrade') return STORE_EN.usedUpgrade;
  return a.kind === 'squad' ? STORE_EN.usedSquad : STORE_EN.usedDestroyer;
}

/** タブの札（storeEntriesOf の英語。並びと id・値段・item・ally は同じ） */
export function storeEntriesOfEn(data: GameData, tab: StoreTab, owned: readonly string[] = []): StoreEntry[] {
  if (tab === 'gear') {
    return getStoreCatalogue(data).items.map((it) => ({
      id: it.id, nameJa: STORE_NAME_EN[it.id] ?? it.id, subJa: storeCardSubEn(data, it), descJa: STORE_DESC_EN[it.id] ?? '', whereJa: storeItemMissionsEn(data, it), price: it.price, item: it, ally: null, requiresNameJa: '', dock: 0,
      requiresDock: 0, ship: null, alt: null,
    }));
  }
  const allies = getRaidAllyCatalogue(data).allies;
  const cards = raidAllyCards(owned, allies)
    .filter((a) => a.kind !== 'destroyer' && (a.tier === null || a.tier === 'dd')) // v0.13.1 S1: 駆逐艦はドックへ。v0.13.1 IP3: 艦級の補強はまだ札に出さない
    .map((a): StoreEntry => {
      const rank = allies.filter((x) => x.kind === a.kind).indexOf(a) + 1;
      const req = a.requires === null ? undefined : allies.find((x) => x.id === a.requires);
      const lv = req ? raidUpgradePrevLevel(a, req, allies) : 0;
      const rd = req ? raidDockOfItem(req.id, allies) : 0;
      const reqName = req ? (lv > 0 ? `Lv${lv}` : rd > 0 ? DOCK_EN.name(rd) : allyNameEn(req.id)) : '';
      return {
        id: a.id, nameJa: allyNameEn(a.id), subJa: allySubEn(data, a, rank), descJa: RAID_ALLY_EN[a.id]?.desc ?? '', whereJa: allyWhereEn(a), price: a.price, item: null, ally: a, requiresNameJa: reqName, dock: 0, requiresDock: rd,
        ship: null, alt: null,
      };
    });
  const r = getRaidRules(data);
  const docks = raidDocksOfStore(owned, allies).map((d): StoreEntry => {
    const it = dockItemOf(d, owned, allies);
    const desc = d.ship
      ? DOCK_EN.deployedDesc(d.n, DOCK_EN.clsFull[d.ship], DOCK_EN.stats(d.ship, raidTierTorpedoes(r.allies, d.ship), formatPoints(raidDockShipHull(data, owned, allies, d.ship, r))), DOCK_EN.role[d.ship], DOCK_EN.next[d.ship])
      : RAID_ALLY_EN[d.item.id]?.desc ?? '';
    return {
      id: it.id, nameJa: DOCK_EN.name(d.n), subJa: '', descJa: desc, whereJa: DOCK_EN.where, price: it.price, item: null, ally: it, requiresNameJa: d.n > 1 && !d.ship ? DOCK_EN.name(d.n - 1) : '', dock: d.n,
      requiresDock: d.n > 1 && !d.ship ? d.n - 1 : 0, ship: d.ship, alt: d.next[1] ?? null,
    };
  });
  return [...cards, ...docks];
}

/** 右の状態（storeEntryState の英語） */
export function storeEntryStateEn(s: StoreState, e: StoreEntry, progress: { readonly done: number; readonly total: number }): { text: string; tone: StoreCardTone } {
  if (e.item) return storeCardStateEn(s, e.item, progress);
  const a = e.ally!;
  if (e.ship === 'bb' || e.ship === 'av') return { text: DOCK_EN.refitted, tone: 'on' };
  if (e.ship !== null && a.kind === 'refit') return { text: DOCK_EN.refitState(formatPoints(a.price)), tone: s.points >= a.price ? 'price' : 'short' };
  if (s.owned.includes(a.id)) return { text: e.dock > 0 ? DOCK_EN.deployed : STORE_EN.have, tone: 'on' };
  if (raidAllyLocked(s.owned, a)) return { text: STORE_EN.after(e.requiresNameJa), tone: 'short' };
  return { text: storePriceEn(a.price), tone: s.points >= a.price ? 'price' : 'short' };
}

/** 主ボタン（storeEntryAction の英語。act と enabled は同じ規則） */
export function storeEntryActionEn(s: StoreState, e: StoreEntry, progress: { readonly done: number; readonly total: number }): StoreEntryAction {
  const owned = s.owned.includes(e.id);
  if (e.item && owned) {
    const on = !s.off.includes(e.id);
    return { title: on ? STORE_EN.unequip : STORE_EN.equip, sub: on ? STORE_EN.nowEquipped : STORE_EN.nowUnequipped, enabled: true, act: 'toggle' };
  }
  if (e.item?.reward) return { title: STORE_EN.rewardAction, sub: STORE_EN.rewardProgress(progress.done, progress.total), enabled: false, act: 'none' };
  if (e.dock > 0 && (e.ship === 'bb' || e.ship === 'av')) return { title: DOCK_EN.refitted, sub: DOCK_EN.ownedSub, enabled: false, act: 'none' };
  if (e.dock > 0 && e.ship !== null && e.ally?.kind === 'refit') return storeRefitActionEn(s, e.ally);
  if (e.dock > 0 && owned) return { title: DOCK_EN.deployed, sub: DOCK_EN.ownedSub, enabled: false, act: 'none' };
  if (e.ally && owned) return { title: STORE_EN.owned, sub: e.ally.kind === 'upgrade' ? STORE_EN.upgradeOwnedSub : STORE_EN.ownedSub, enabled: false, act: 'none' };
  const buy = e.dock > 0 ? DOCK_EN.deploy : STORE_EN.buy;
  if (e.ally && raidAllyLocked(s.owned, e.ally)) return { title: buy, sub: e.requiresDock > 0 ? DOCK_EN.deployFirst(e.requiresNameJa) : STORE_EN.buyFirst(e.requiresNameJa), enabled: false, act: 'none' };
  const short = e.price - s.points;
  return { title: buy, sub: short > 0 ? STORE_EN.shortBy(short, formatPoints(short)) : storePriceEn(e.price), enabled: short <= 0, act: short <= 0 ? 'buy' : 'none' };
}

/** 改装の主ボタン（storeRefitAction の英語） */
export function storeRefitActionEn(s: StoreState, a: RaidAlly): StoreEntryAction {
  const title = DOCK_EN.refitTitle(DOCK_EN.cls[a.tier ?? 'dd']);
  const short = a.price - s.points;
  return { title, sub: short > 0 ? STORE_EN.shortBy(short, formatPoints(short)) : storePriceEn(a.price), enabled: short <= 0, act: short <= 0 ? 'buy' : 'none' };
}

/** 殴り込みの味方のタブの左下の一言（storeAllyHintJa の英語） */
export function storeAllyHintEn(data: GameData): string {
  const p = getRaidAllyCatalogue(data).points;
  return STORE_EN.allyHint(formatPoints(p.hit), formatPoints(p.escortSunk), formatPoints(p.win));
}
