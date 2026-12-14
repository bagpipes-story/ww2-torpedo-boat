// ストアの文の英語（v0.11.0 S6。ui/store-texts の日本語と同じ分かれ・同じ数の並び）: 財布・品の効きの短い文・格子の右の状態・効く任務・ご褒美の札。句は i18n/en/store。
// 呼ぶ側（ui/store-entries-en・scenes/store-scene・scenes/raid-menu-scene）が isEn() ? 英語 : 日本語。数は data から（直書きしない）。
import type { GameData } from '../config/game-data';
import { getStoreCatalogue } from '../config/store-data';
import { getRadarData } from '../config/radar-mission-data';
import type { StoreItem, StoreState } from '../core/store';
import { STORE_EN, TORPEDO_SHORT_EN } from '../i18n/en/store';
import { formatPoints, storeItemMissionIds, type StoreCardTone } from './store-texts';

/** 財布「12,345 pts」（walletJa の英語） */
export function walletEn(points: number): string {
  return STORE_EN.wallet(Math.max(0, Math.round(points)), formatPoints(points));
}

/** 値段「3,000 pts」 */
export function storePriceEn(price: number): string {
  return STORE_EN.price(price, formatPoints(price));
}

/** 品の効きの短い文（storeEffectJa の英語。effect の値から） */
export function storeEffectEn(data: GameData, item: StoreItem): string {
  const e = item.effect;
  switch (e.kind) {
    case 'mission_fuel_factor':
      return STORE_EN.fuel(e.factor);
    case 'boat_smoke':
      return STORE_EN.smoke(e.durationS, e.cooldownS);
    case 'mission_torpedo':
      return STORE_EN.carries(TORPEDO_SHORT_EN[e.torpedoId] ?? e.torpedoId);
    case 'boat_torpedo_count':
      return STORE_EN.torpedoCount(e.count);
    case 'boat_crew':
      return STORE_EN.crew(e.reloadS.toFixed(1), e.extinguishHoldS);
    case 'boat_gun_heavy':
      return STORE_EN.gun(/^[\x20-\x7e]+$/.test(e.labelJa) ? e.labelJa : 'Gun', e.group.roundsPerMin, e.magazineAdd);
    case 'boat_engine':
      return STORE_EN.engine(e.speedAddKt, e.accelFactor);
    case 'mission_radar': {
      const r = getRadarData(data).models[e.model]!; // 型は Boot の V-S2 で radar.models にある
      return STORE_EN.radar(formatPoints(r.ship_range_m), r.sweep_s);
    }
  }
}

/** 格子の 1 枚の右の状態（storeCardState の英語。色は同じ） */
export function storeCardStateEn(s: StoreState, item: StoreItem, progress: { readonly done: number; readonly total: number } = { done: 0, total: 0 }): { text: string; tone: StoreCardTone } {
  if (s.owned.includes(item.id)) return s.off.includes(item.id) ? { text: STORE_EN.unequipped, tone: 'off' } : { text: STORE_EN.equipped, tone: 'on' };
  if (item.reward) return { text: `${progress.done}/${progress.total}`, tone: 'short' };
  return { text: storePriceEn(item.price), tone: s.points >= item.price ? 'price' : 'short' };
}

/** 格子の 1 枚の 2 行目（storeCardSubJa の英語。ご褒美は札「Reward: all 13 on Hard · Hist. · Default」） */
export function storeCardSubEn(data: GameData, item: StoreItem): string {
  return item.reward ? STORE_EN.rewardCard(getStoreCatalogue(data).openMissionIds.length) : storeEffectEn(data, item);
}

/** 説明の 2 行目「Works in: us_02, us_04」（storeItemMissionsJa の英語） */
export function storeItemMissionsEn(data: GameData, item: StoreItem): string {
  const ids = storeItemMissionIds(data, item);
  return ids.length === 0 ? STORE_EN.worksInNone : STORE_EN.worksIn(ids);
}
