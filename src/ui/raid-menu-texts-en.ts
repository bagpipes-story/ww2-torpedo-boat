// 殴り込みの編成の画面の文の英語（v0.11.0 S6。ui/raid-menu-texts の日本語と同じ分かれ・同じ数の並び）。句は i18n/en/raid。呼ぶ側（scenes/raid-menu-scene）が isEn() ? 英語 : 日本語。
import { RAID_MENU_EN, raidFlagshipClassEn } from '../i18n/en/raid';
import { RAID_ALLY_EN } from '../i18n/en/store';
import { raidClockJa } from './raid-lines';

/** 面の札の 2 行目: 「Flagship Fuso class (20 hits to sink) · 4 escorts · 12 kt · Dawn in 7:00」（護衛に戦艦がいれば「16 escorts (5 battleships)」） */
export function raidStageSubEn(flagEnemyId: string, flagHitsToSink: number, escorts: number, fleetKt: number, durationS: number, escortBattleships = 0): string {
  return RAID_MENU_EN.stageSub(raidFlagshipClassEn(flagEnemyId), flagHitsToSink, escorts, escortBattleships, Math.round(fleetKt), raidClockJa(durationS));
}

/** 面の札の右: 勝った面（届いた面より前）は「Won」・届いた面は「Not won yet」 */
export function raidStageStateEn(stage: number, reached: number): string {
  return stage < reached ? RAID_MENU_EN.won : RAID_MENU_EN.notWon;
}

/** 隊の札「2 squads (6 boats)」・駆逐艦の札「1 destroyer」 */
export function raidSquadsEn(squads: number, boatsPerSquad: number): string {
  return RAID_MENU_EN.squads(squads, squads * boatsPerSquad);
}
export function raidDestroyersEn(destroyers: number): string {
  return RAID_MENU_EN.destroyers(destroyers);
}

/** 編成の段の見出し: 「Setup (owned: 1 squad · 0 destroyers)」。持っている補強は id から短い名を並べる */
export function raidOwnedLabelEn(squads: number, destroyers: number, upgradeIds: readonly string[] = []): string {
  return RAID_MENU_EN.owned(squads, destroyers, upgradeIds.map((id) => RAID_ALLY_EN[id]?.short ?? id));
}
