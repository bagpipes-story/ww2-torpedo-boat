// ストアの画面の札と主ボタンの英語（v0.11.0 S6。ui/store-entries の日本語と同じ分かれ・同じ規則）。札の欄の名は日本語の型と同じ（nameJa などに英語が入る＝
// systems/briefing-numbers の *Ja の鍵と同じ作法）。品の名と説明は data の id ごとの表（i18n/en/store）。呼ぶ側（scenes/store-scene）が isEn() ? 英語 : 日本語。
// v0.13.1 IP4-1: ドックの札の fit・fits と替える主ボタン（storeDockSwitchActionEn）も日本語と同じ規則。
// v0.13.1 IP3-4: 殴り込みのタブは 隊の札 ＋ 強化の行 10 枚（ui/store-track-entries-en）＋ ドック 4 つ（日本語と同じ 15 枚の並び）。IP3-4b: 色（poor・max）と「Go to Dock N」も日本語と同じ規則。
import type { GameData } from '../config/game-data';
import { raidStoreShipStats } from '../config/raid-class-upgrades';
import { getRaidRules } from '../config/raid-data';
import { getRaidAllyCatalogue } from '../config/raid-store-data';
import { getStoreCatalogue } from '../config/store-data';
import { raidAllyCards, raidAllyLocked, type RaidAlly } from '../core/raid-allies';
import type { RaidRules } from '../core/raid-data';
import { raidDocksOfStore } from '../core/raid-docks';
import { raidTierTorpedoes, type RaidTierId } from '../core/raid-refit';
import type { StoreState } from '../core/store';
import { DOCK_EN, RAID_ALLY_EN, STORE_DESC_EN, STORE_EN, STORE_NAME_EN } from '../i18n/en/store';
import { RAID_MENU_EN } from '../i18n/en/raid';
import { STORE_RAID_EN } from '../i18n/en/store-raid';
import { dockItemOf, storeRefitTone, type StoreEntry, type StoreEntryAction, type StoreTab } from './store-entries';
import { formatPoints, type StoreCardTone } from './store-texts';
import { storeCardStateEn, storeCardSubEn, storeItemMissionsEn, storePriceEn } from './store-texts-en';
import { storeTrackEntriesEn } from './store-track-entries-en';

const allyNameEn = (id: string): string => RAID_ALLY_EN[id]?.name ?? id;

/** 味方の札の 2 行目（allySubJa の英語） */
function allySubEn(r: RaidRules, a: RaidAlly, rank: number): string {
  if (a.kind === 'squad') return STORE_EN.squadSub(r.player.boatsPerSquad, r.player.squadsStart + rank);
  return STORE_EN.destroyerSub(r.allies.torpedoes, rank);
}

/** 味方の説明の 2 行目（allyWhereJa の英語） */
function allyWhereEn(a: RaidAlly): string {
  return a.kind === 'squad' ? STORE_EN.usedSquad : STORE_EN.usedDestroyer;
}

/** タブの札（storeEntriesOf の英語。並びと id・値段・item・ally は同じ） */
export function storeEntriesOfEn(data: GameData, tab: StoreTab, owned: readonly string[] = [], off: readonly string[] = []): StoreEntry[] {
  if (tab === 'gear') {
    return getStoreCatalogue(data).items.map((it) => ({
      id: it.id, nameJa: STORE_NAME_EN[it.id] ?? it.id, subJa: storeCardSubEn(data, it), descJa: STORE_DESC_EN[it.id] ?? '', whereJa: storeItemMissionsEn(data, it), price: it.price, item: it, ally: null, requiresNameJa: '', dock: 0,
      requiresDock: 0, ship: null, alt: null, track: null, fit: null, fits: [],
    }));
  }
  const allies = getRaidAllyCatalogue(data).allies;
  const r = getRaidRules(data);
  const squad = raidAllyCards(owned, allies)
    .filter((a) => a.kind === 'squad') // v0.13.1 S1: 駆逐艦はドックへ。v0.13.1 IP3-4: 補強は強化の行へ
    .map((a): StoreEntry => {
      const rank = allies.filter((x) => x.kind === a.kind).indexOf(a) + 1;
      const reqName = a.requires === null ? '' : allyNameEn(a.requires);
      return {
        id: a.id, nameJa: allyNameEn(a.id), subJa: allySubEn(r, a, rank), descJa: RAID_ALLY_EN[a.id]?.desc ?? '', whereJa: allyWhereEn(a), price: a.price, item: null, ally: a, requiresNameJa: reqName, dock: 0, requiresDock: 0,
        ship: null, alt: null, track: null, fit: null, fits: [],
      };
    });
  const ds = raidDocksOfStore(owned, allies, off);
  const stats = raidStoreShipStats(data, owned, allies, r);
  const docks = ds.map((d): StoreEntry => {
    const it = dockItemOf(d, owned, allies);
    const f = d.fit;
    const desc = d.ship && f
      ? DOCK_EN.deployedDesc(d.n, DOCK_EN.clsFull[f], DOCK_EN.stats(f, raidTierTorpedoes(r.allies, f), formatPoints(stats.hull[f]), stats.cats), DOCK_EN.role[f], DOCK_EN.next[d.ship])
      : RAID_ALLY_EN[d.item.id]?.desc ?? '';
    const where = d.fits.length > 1 ? DOCK_EN.fitsWhere(d.fits.map((t) => RAID_MENU_EN.dockClass[t])) : DOCK_EN.where;
    return {
      id: it.id, nameJa: DOCK_EN.name(d.n), subJa: '', descJa: desc, whereJa: where, price: it.price, item: null, ally: it, requiresNameJa: d.n > 1 && !d.ship ? DOCK_EN.name(d.n - 1) : '', dock: d.n,
      requiresDock: d.n > 1 && !d.ship ? d.n - 1 : 0, ship: d.ship, alt: d.next[1] ?? null, track: null, fit: f, fits: d.fits,
    };
  });
  return [...squad, ...storeTrackEntriesEn(data, r, owned, allies, ds), ...docks];
}

/** 右の状態（storeEntryState の英語） */
export function storeEntryStateEn(s: StoreState, e: StoreEntry, progress: { readonly done: number; readonly total: number }): { text: string; tone: StoreCardTone } {
  if (e.item) return storeCardStateEn(s, e.item, progress);
  const a = e.ally!;
  if (e.ship === 'bb' || e.ship === 'av') return { text: DOCK_EN.refitted, tone: 'on' };
  if (e.ship !== null && a.kind === 'refit') return { text: DOCK_EN.refitState(formatPoints(a.price)), tone: storeRefitTone(s, e, a) };
  if (e.track && e.track.level === e.track.levels) return { text: STORE_RAID_EN.max, tone: 'max' };
  if (s.owned.includes(a.id)) return { text: e.dock > 0 ? DOCK_EN.deployed : STORE_EN.have, tone: 'on' };
  if (raidAllyLocked(s.owned, a)) return { text: STORE_EN.after(e.requiresNameJa), tone: 'short' };
  if (e.track && !e.track.open) return { text: storePriceEn(a.price), tone: 'short' };
  return { text: storePriceEn(a.price), tone: s.points >= a.price ? 'price' : 'poor' };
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
  if (e.track && e.track.via > 0 && (!e.track.open || raidAllyLocked(s.owned, e.ally!))) return { title: STORE_RAID_EN.goto(e.track.via), sub: STORE_RAID_EN.needs(e.track.tier), enabled: true, act: 'goto', dock: e.track.via };
  if (e.ally && raidAllyLocked(s.owned, e.ally)) return { title: buy, sub: e.requiresDock > 0 ? DOCK_EN.deployFirst(e.requiresNameJa) : STORE_EN.buyFirst(e.requiresNameJa), enabled: false, act: 'none' };
  if (e.track && !e.track.open) return { title: buy, sub: STORE_RAID_EN.needs(e.track.tier), enabled: false, act: 'none' };
  const short = e.price - s.points;
  return { title: buy, sub: short > 0 ? STORE_EN.shortBy(short, formatPoints(short)) : storePriceEn(e.price), enabled: short <= 0, act: short <= 0 ? 'buy' : 'none' };
}

/** 改装の主ボタン（storeRefitAction の英語） */
export function storeRefitActionEn(s: StoreState, a: RaidAlly): StoreEntryAction {
  const title = DOCK_EN.refitTitle(DOCK_EN.cls[a.tier ?? 'dd']);
  const short = a.price - s.points;
  return { title, sub: short > 0 ? STORE_EN.shortBy(short, formatPoints(short)) : storePriceEn(a.price), enabled: short <= 0, act: short <= 0 ? 'buy' : 'none' };
}

/** ドックの艦を t へ替える主ボタン（storeDockSwitchAction の英語。act と dock・tier は同じ） */
export function storeDockSwitchActionEn(e: StoreEntry, t: RaidTierId): StoreEntryAction {
  return { title: DOCK_EN.switchTitle(STORE_RAID_EN.cls[t]), sub: DOCK_EN.switchSub(e.dock), enabled: true, act: 'switch', dock: e.dock, tier: t };
}

/** 殴り込みの味方のタブの左下の一言（storeAllyHintJa の英語） */
export function storeAllyHintEn(data: GameData): string {
  const p = getRaidAllyCatalogue(data).points;
  return STORE_EN.allyHint(formatPoints(p.hit), formatPoints(p.escortSunk), formatPoints(p.win));
}
