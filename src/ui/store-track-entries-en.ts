// ストアの殴り込みのタブの強化の行の英語（v0.13.1 IP3-4。ui/store-track-entries の日本語と同じ分かれ・同じ数）。札の欄の名は日本語の型と同じ（nameJa などに英語が入る＝
// ui/store-entries-en と同じ作法）。語は i18n/en/store-raid の STORE_RAID_EN、説明は data の id ごとの表（i18n/en/store の RAID_ALLY_EN）。
import type { GameData } from '../config/game-data';
import type { RaidAlly } from '../core/raid-allies';
import type { RaidRules } from '../core/raid-data';
import type { RaidDock } from '../core/raid-docks';
import { raidUpgradeTracks } from '../core/raid-upgrade-tracks';
import { storeTrackLines } from '../config/store-raid-config';
import { DOCK_EN, RAID_ALLY_EN } from '../i18n/en/store';
import { STORE_RAID_EN } from '../i18n/en/store-raid';
import type { StoreEntry } from './store-entries';
import { storeTrackParts } from './store-track-entries';

/** 強化の行の札（storeTrackEntries の英語） */
export function storeTrackEntriesEn(data: GameData, rules: RaidRules, owned: readonly string[], allies: readonly RaidAlly[], docks: readonly RaidDock[], cleared: number): StoreEntry[] {
  return raidUpgradeTracks(owned, allies, cleared).map((t): StoreEntry => {
    const p = storeTrackParts(data, rules, t, allies, docks);
    const a = p.item;
    const reqName = p.prev ? (p.prevLevel > 0 ? `Lv${p.prevLevel}` : p.prevDock > 0 ? DOCK_EN.name(p.prevDock) : (RAID_ALLY_EN[p.prev.id]?.name ?? p.prev.id)) : '';
    return {
      id: a.id, nameJa: STORE_RAID_EN.track[p.kind], subJa: storeTrackLines(STORE_RAID_EN.words[p.kind].card, p.track.now, p.track.next)[0]!, descJa: RAID_ALLY_EN[a.id]?.desc ?? '', whereJa: '', price: a.price, item: null,
      ally: a, requiresNameJa: reqName, dock: 0, requiresDock: p.prevDock, ship: null, alt: null, track: p.track, fit: null, fits: [], cleared,
    };
  });
}
