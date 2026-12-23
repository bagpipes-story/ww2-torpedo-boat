// 殴り込みの艦級の補強（v0.13.1 IP3）のテストの道具（テストのファイルではない＝vitest は走らせない）: tests/raid-class-upgrades（表・検査・鎖）・raid-class-upgrades-world（出撃の写しと世界）・
// raid-class-levels（説明の数）が使う表と読み口。
import { gameData, type GameData } from '../src/config/game-data';
import { getRaidRules } from '../src/config/raid-data';
import { getRaidAllyCatalogue, raidAllyById } from '../src/config/raid-store-data';
import type { RaidAlly } from '../src/core/raid-allies';

export type Rec = Record<string, unknown>;
export const CAT = getRaidAllyCatalogue(gameData);
export const ALLIES = CAT.allies;
export const ally = (id: string): RaidAlly => raidAllyById(CAT, id)!;
export const RULES = getRaidRules(gameData);
export const lvIds = (head: string, n: number): string[] => Array.from({ length: n }, (_, k) => (k === 0 ? head : `${head}_${k + 1}`));
export const CLASS_IDS = ALLIES.filter((a) => a.kind === 'upgrade' && a.tier !== 'dd').map((a) => a.id);
export const DD_UPS = ['raid_dd_far', 'raid_dd_repair', 'raid_dd_repair_2', 'raid_dd_repair_3', 'raid_dd_repair_4', 'raid_dd_repair_5'];
export const enemyOf = (d: GameData, id: string): Rec => (d.enemies.enemies as readonly Rec[]).find((r) => r['id'] === id)!;
export const gunOf = (d: GameData, enemyId: string, gunId: string): Rec => (enemyOf(d, enemyId)['guns'] as readonly Rec[]).find((g) => g['id'] === gunId)!;
