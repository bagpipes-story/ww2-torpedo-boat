// 殴り込みモード（v0.10.0 S0）のテストの道具（テストのファイルではない＝vitest は走らせない）: 設定・編成・1 夜を回す・data の写しに上書きを当てる・模擬の軽い組。
import { gameData, type GameData } from '../src/config/game-data';
import { runRaidNight } from '../src/core/raid-sim';
import { raidCellOf, type RaidCell } from '../src/core/raid-sim-cell';
import { RAID_END_NONE, type RaidSetup, type RaidWorld } from '../src/core/raid-types';
import { createRaidWorld, stepRaidWorld } from '../src/core/raid-world';
import { raidRows } from '../src/systems/raid-calibration';
import { buildRaidSetup, raidForceOf } from '../src/systems/raid-setup';

export const RAID_SETUP: RaidSetup = buildRaidSetup(gameData);

type Rec = Record<string, unknown>;

/** data/raid.json の写しに f を当てた data（base は書き換えない） */
export function raidDataWith(f: (raid: Rec) => void): GameData {
  const raid = JSON.parse(JSON.stringify(gameData.raid)) as Rec;
  f(raid);
  return { ...gameData, raid } as unknown as GameData;
}

/** 編成を語で作って世界を作る */
export function raidWorld(squads: number, destroyers: number, policies: readonly string[], seed: number, setup: RaidSetup = RAID_SETUP): RaidWorld {
  return createRaidWorld(setup, raidForceOf(setup.rules, squads, destroyers, policies), seed);
}

/** 決着か maxS 秒まで回す（each は毎ステップの後） */
export function raidRun(w: RaidWorld, maxS: number, each?: (w: RaidWorld) => void): void {
  const steps = Math.ceil(maxS / w.setup.stepS);
  for (let i = 0; i < steps && stepRaidWorld(w) === RAID_END_NONE; i++) each?.(w);
}

export function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

/** 模擬の軽い組: 行の id（systems/raid-calibration の raidRows）ごとに seeds の夜を回して集計 */
export function raidLightCells(ids: readonly string[], seeds: readonly number[]): Map<string, RaidCell> {
  const out = new Map<string, RaidCell>();
  for (const r of raidRows(RAID_SETUP.rules)) {
    if (!ids.some((id) => r.id === id || r.id.startsWith(`${id}:`))) continue;
    const force = raidForceOf(RAID_SETUP.rules, r.squads, r.destroyers, r.policies);
    out.set(r.id, raidCellOf(seeds.map((s) => runRaidNight(RAID_SETUP, force, s))));
  }
  return out;
}
