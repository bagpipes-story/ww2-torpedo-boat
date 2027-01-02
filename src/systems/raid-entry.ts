// 殴り込みモード（v0.10.1 S1b）の入口と手持ちの読み口（scenes/title-scene・raid-menu-scene が読む）: Title に「殴り込み」を出すか（13 任務の達成＝ストアを開く条件と同じ。CLAUDE.md §2
// 「殴り込みモード」の「全任務クリア後」・課金の第二弾のパックは v0.12.0。?debug&raidopen は保存を変えずに出す）と、編成の画面の手持ち（core/raid-progress の raidOwnedOf。?debug&raidown の写し）。
// 規則は core（tests/raid-progress）。ここは ?debug の値を渡すだけ（config/debug-raid は window を読むので tests はここを import しない）。
// v0.10.2: 手持ちはストアの味方の品の分を足す（core/raid-allies の raidOwnedFromAllies。財布の写し＝?debug&points でも同じ読み）。
// v0.14.0: 持っている補強（魚雷艇と艦級。?debug&ups の写し）もここで読む。
import { DEBUG_RAID_OPEN, DEBUG_RAID_OWN, DEBUG_RAID_UPS } from '../config/debug-raid';
import { DEBUG_CUSTOM_ALL } from '../config/game-config';
import type { GameData } from '../config/game-data';
import { getRaidAllyCatalogue } from '../config/raid-store-data';
import { raidOwnedFromAllies, raidUpgradesOwned, type RaidAlly } from '../core/raid-allies';
import { raidDockTiers } from '../core/raid-docks';
import type { RaidRules } from '../core/raid-data';
import { raidOwnedOf, type RaidOwned } from '../core/raid-progress';
import { loadStoreState, storedStoreStatus } from './store-storage';

/** Title に「殴り込み」を出すか（保存の達成で 13 任務を達成した端末か ?debug&raidopen） */
export function raidIsOpen(data: GameData): boolean {
  return DEBUG_RAID_OPEN || storedStoreStatus(data).open;
}

/** 編成の画面の手持ち（何も買っていなければ data の player.squads_start 隊・駆逐艦 0。ストアの味方の品の分を足す。?debug&raidown の写し） */
export function raidOwned(data: GameData, rules: RaidRules): RaidOwned {
  const limits = { squadsStart: rules.player.squadsStart, squadsMax: rules.player.squadsMax, destroyersMax: rules.allies.destroyersMax };
  return raidOwnedOf(rules, DEBUG_RAID_OWN, raidOwnedFromAllies(limits, loadStoreState(data).owned, getRaidAllyCatalogue(data).allies));
}

/** 持っている補強（鎖ごとに一番上の段 1 つ。いつも出撃の値へ）。?debug&ups=<id>|all は持ち物の代わりの写し（v0.14.0） */
export function raidUpgradesHeld(data: GameData): RaidAlly[] {
  const { allies } = getRaidAllyCatalogue(data);
  const ups = DEBUG_RAID_UPS;
  return raidUpgradesOwned(ups === null ? loadStoreState(data).owned : ups.includes(DEBUG_CUSTOM_ALL) ? allies.map((a) => a.id) : ups, allies);
}

/** 編成の画面のドック 1〜n の段の番号（v0.13.1 IP4-1: 出撃する艦の級＝ストアで替えた艦。保存の持ち物と off を 1 回読む） */
export function raidDockTiersStored(data: GameData, n: number): number[] {
  const s = loadStoreState(data);
  return raidDockTiers(Array.from({ length: n }, (_, k) => k + 1), s.owned, getRaidAllyCatalogue(data).allies, s.off);
}
