// 殴り込みモード（v0.10.0 S0・S0b）のテストの道具（テストのファイルではない＝vitest は走らせない）: 面ごとの設定・編成・1 夜を回す・data の写しに上書きを当てる・模擬の軽い組。
import { gameData, type GameData } from '../src/config/game-data';
import { validateRaid } from '../src/config/raid-data';
import { raidSimData } from '../src/config/raid-loadout';
import { runRaidNight } from '../src/core/raid-sim';
import { raidCellOf, type RaidCell } from '../src/core/raid-sim-cell';
import { RAID_END_NONE, type RaidSetup, type RaidWorld } from '../src/core/raid-types';
import { createRaidWorld, stepRaidWorld } from '../src/core/raid-world';
import { raidRows } from '../src/systems/raid-calibration';
import { buildRaidSetup, raidForceOf } from '../src/systems/raid-setup';

export const RAID_RULES = validateRaid(gameData);
const setups = new Map<number, RaidSetup>();
/** n 面の設定（1 回だけ組む） */
export function raidSetup(stage: number): RaidSetup {
  let s = setups.get(stage);
  if (!s) setups.set(stage, (s = buildRaidSetup(gameData, stage, RAID_RULES)));
  return s;
}
/** 1 面の設定 */
export const RAID_SETUP: RaidSetup = raidSetup(1);

type Rec = Record<string, unknown>;

/** data/raid.json の写しに f を当てた data（base は書き換えない） */
export function raidDataWith(f: (raid: Rec) => void): GameData {
  const raid = JSON.parse(JSON.stringify(gameData.raid)) as Rec;
  f(raid);
  return { ...gameData, raid } as unknown as GameData;
}

/**
 * v0.13.1 IP4-4 の前の data の写し: enemy.open_fire_s 0（開戦から撃つ）と、IP4-4 で較正し直した旗艦の沈む本数を前の値に（3 面 7 → 8・4 面 23 → 24・IP4-4b の 8 面 10 → 9）。
 * 前の指紋の試験（raid-air-baseline・raid-stage10-baseline）が「open_fire_s 0 なら前の夜と 1 ビットも同じ」を見る
 */
export function raidBeforeOpenFire(raid: Rec): void {
  (raid['enemy'] as Rec)['open_fire_s'] = 0;
  const st = raid['stages'] as Rec[];
  (st[2]!['flagship'] as Rec)['torpedo_hits_to_sink'] = 8;
  (st[3]!['flagship'] as Rec)['torpedo_hits_to_sink'] = 24;
  (st[7]!['flagship'] as Rec)['torpedo_hits_to_sink'] = 9; // v0.13.1 IP4-4b で 9 → 10
}

/** 編成と全体方針の語から世界を作る */
export function raidWorld(squads: number, destroyers: number, doctrine: string, seed: number, setup: RaidSetup = RAID_SETUP): RaidWorld {
  return createRaidWorld(setup, raidForceOf(squads, destroyers, doctrine), seed);
}

/** 決着か maxS 秒まで回す（each は毎ステップの後） */
export function raidRun(w: RaidWorld, maxS: number, each?: (w: RaidWorld) => void): void {
  const steps = Math.ceil(maxS / w.setup.stepS);
  for (let i = 0; i < steps && stepRaidWorld(w) === RAID_END_NONE; i++) each?.(w);
}

export function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

const simSetups = new Map<number, RaidSetup>();
/** n 面の帯を測る設定（v0.10.3 U-A10: raid.json の sim.gear の装備を持った艇。1 回だけ組む） */
export function raidSimSetup(stage: number): RaidSetup {
  let s = simSetups.get(stage);
  if (!s) simSetups.set(stage, (s = buildRaidSetup(raidSimData(gameData), stage)));
  return s;
}

/** 模擬の軽い組: 行の id（systems/raid-calibration の raidRowId。例 S1:auto×2）ごとに seeds の夜を回して集計（v0.10.3 から帯と同じく sim.gear の装備を持った艇） */
export function raidLightCells(ids: readonly string[], seeds: readonly number[]): Map<string, RaidCell> {
  const out = new Map<string, RaidCell>();
  for (const id of ids) {
    const stage = Number(id.slice(1, id.indexOf(':')));
    const r = raidRows(RAID_RULES, stage).find((x) => x.id === id);
    if (!r) throw new Error(`行 ${id} は無い`);
    const force = raidForceOf(r.squads, r.destroyers, r.doctrine);
    out.set(id, raidCellOf(seeds.map((s) => runRaidNight(raidSimSetup(stage), force, s))));
  }
  return out;
}
