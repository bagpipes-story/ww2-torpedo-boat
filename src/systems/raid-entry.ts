// 殴り込みモード（v0.10.1 S1b）の入口と手持ちの読み口（scenes/title-scene・raid-menu-scene が読む）: Title に「殴り込み」を出すか（13 任務の達成＝ストアを開く条件と同じ。CLAUDE.md §2
// 「殴り込みモード」の「全任務クリア後」・課金の第二弾のパックは v0.12.0。?debug&raidopen は保存を変えずに出す）と、編成の画面の手持ち（core/raid-progress の raidOwnedOf。?debug&raidown の写し）。
// 規則は core（tests/raid-progress）。ここは ?debug の値を渡すだけ（config/debug-raid は window を読むので tests はここを import しない）。
import { DEBUG_RAID_OPEN, DEBUG_RAID_OWN } from '../config/debug-raid';
import type { GameData } from '../config/game-data';
import type { RaidRules } from '../core/raid-data';
import { raidOwnedOf, type RaidOwned } from '../core/raid-progress';
import { storedStoreStatus } from './store-storage';

/** Title に「殴り込み」を出すか（保存の達成で 13 任務を達成した端末か ?debug&raidopen） */
export function raidIsOpen(data: GameData): boolean {
  return DEBUG_RAID_OPEN || storedStoreStatus(data).open;
}

/** 編成の画面の手持ち（何も買っていなければ data の player.squads_start 隊・駆逐艦 0。?debug&raidown の写し） */
export function raidOwned(rules: RaidRules): RaidOwned {
  return raidOwnedOf(rules, DEBUG_RAID_OWN);
}
