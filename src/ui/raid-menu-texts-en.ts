// 殴り込みの編成の画面の文の英語（v0.11.0 S6・v0.13.11 で作り直し。ui/raid-menu-texts の日本語と同じ分かれ・同じ数の並び）。句は i18n/en/raid。呼ぶ側が isEn() ? 英語 : 日本語。
import type { RaidStageSetup } from '../core/raid-types';
import { RAID_MENU_EN } from '../i18n/en/raid';
import { RAID_ALLY_EN } from '../i18n/en/store';
import { raidEscortCounts } from './raid-menu-texts';

/** 艦種の短い語（core/raid-events の RAID_SHIP_CLASS_IDS の番号）と、2 隻からの形 */
const CLASS_EN: readonly (readonly [one: string, many: string])[] = [['destroyer', 'destroyers'], ['light cruiser', 'light cruisers'], ['heavy cruiser', 'heavy cruisers'], ['battleship', 'battleships'], ['tender', 'tenders']];
export const raidEscortsEn = (sg: Pick<RaidStageSetup, 'kits'>): string => raidEscortCounts(sg).map((x) => `${x.n} ${CLASS_EN[x.code]![x.n === 1 ? 0 : 1]}`).join(', ');

/** 持っている駆逐艦の補強（id から短い名） */
export const raidUpgradeTailEn = (ids: readonly string[], more: number): string => RAID_MENU_EN.upgrades(ids.map((id) => RAID_ALLY_EN[id]?.short ?? id), more);
