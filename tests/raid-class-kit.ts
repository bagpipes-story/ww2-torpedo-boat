// 殴り込みの艦級の補強（v0.13.1 IP3）のテストの道具（テストのファイルではない＝vitest は走らせない）: tests/raid-class-upgrades（表・検査・鎖）・raid-class-upgrades-world（出撃の写しと世界）・
// raid-class-levels（説明の数）が使う表と読み口。
import { gameData, type GameData } from '../src/config/game-data';
import { getRaidRules } from '../src/config/raid-data';
import { getRaidAllyCatalogue, raidAllyById } from '../src/config/raid-store-data';
import { RAID_TIER_UPGRADE_KINDS, type RaidAlly, type RaidAllyEffectKind } from '../src/core/raid-allies';
import { RAID_TIER_IDS } from '../src/core/raid-refit';

export type Rec = Record<string, unknown>;
export const CAT = getRaidAllyCatalogue(gameData);
export const ALLIES = CAT.allies;
export const ally = (id: string): RaidAlly => raidAllyById(CAT, id)!;
export const RULES = getRaidRules(gameData);
export const lvIds = (head: string, n: number): string[] => Array.from({ length: n }, (_, k) => (k === 0 ? head : `${head}_${k + 1}`));
/** v0.13.9 の追加装備 15 形（艦級の順・鎖の並び 2〜4）と、その 44 品・鎖の 1 段目の 15 品 */
export const FIT_KINDS: readonly RaidAllyEffectKind[] = RAID_TIER_IDS.flatMap((t) => RAID_TIER_UPGRADE_KINDS[t].slice(2));
export const isFit = (a: RaidAlly): boolean => a.effect !== null && FIT_KINDS.includes(a.effect.kind);
export const FIT_IDS = ALLIES.filter(isFit).map((a) => a.id);
export const FIT_HEADS = FIT_IDS.filter((id) => !/_\d$/.test(id));
/** v0.13.1 IP3 の艦級の補強 34 品（軽巡から上の特別の強化と応急修理。追加装備は FIT_IDS） */
export const CLASS_IDS = ALLIES.filter((a) => a.kind === 'upgrade' && a.tier !== null && a.tier !== 'dd' && !isFit(a)).map((a) => a.id);
export const DD_UPS = ['raid_dd_far', 'raid_dd_repair', 'raid_dd_repair_2', 'raid_dd_repair_3', 'raid_dd_repair_4', 'raid_dd_repair_5'];
export const enemyOf = (d: GameData, id: string): Rec => (d.enemies.enemies as readonly Rec[]).find((r) => r['id'] === id)!;
export const gunOf = (d: GameData, enemyId: string, gunId: string): Rec => (enemyOf(d, enemyId)['guns'] as readonly Rec[]).find((g) => g['id'] === gunId)!;
