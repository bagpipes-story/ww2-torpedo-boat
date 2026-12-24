// 殴り込みの友軍艦の追加装備（v0.13.9）の世界のテストの道具（テストのファイルではない＝vitest は走らせない）: 出撃の道（config/raid-loadout の applyRaidUpgrades）で装備を当てた面の設定と世界・
// 敵の艦と艇を黙らせる・九三式と砲弾を狙って置く・乱数の系列を 1 回も引いていないかの確かめ・夜の跡の指紋。
import { gameData } from '../src/config/game-data';
import { applyRaidUpgrades } from '../src/config/raid-loadout';
import type { RaidAlly, RaidFx, RaidSetup, RaidShip, RaidWorld } from '../src/core/raid-types';
import { RAID_END_NONE, RAID_FLAGSHIP } from '../src/core/raid-types';
import { createRaidWorld, stepRaidWorld } from '../src/core/raid-world';
import { SeededRng } from '../src/core/rng';
import { launchTorpedo } from '../src/core/torpedo';
import { markTorpedoDefense } from '../src/core/torpedo-defense';
import { interceptHeadingDeg, velocityFromHeading } from '../src/core/torpedo-solver';
import { bearingDeg } from '../src/core/ship-ai';
import { buildRaidSetup, raidForceOf } from '../src/systems/raid-setup';

const cache = new Map<string, RaidSetup>();
/** n 面の設定（ids は store.json の補強の id。買っていない夜は []。艇の装備はデフォルト） */
export function fitSetup(stage: number, ids: readonly string[] = []): RaidSetup {
  const key = `${stage}:${ids.join(',')}`;
  let s = cache.get(key);
  if (!s) cache.set(key, (s = buildRaidSetup(applyRaidUpgrades(gameData, ids), stage)));
  return s;
}

/** 世界（tiers は味方の艦の段の並び＝ドック 1 から） */
export function fitWorld(stage: number, ids: readonly string[], tiers: readonly number[], seed: number, squads = 1, doctrine = 'auto'): RaidWorld {
  return createRaidWorld(fitSetup(stage, ids), raidForceOf(squads, tiers.length, doctrine, tiers.map((_, i) => i + 1), tiers), seed);
}

/** 艦を黙らせる（沈み始めた艦は見ない・撃たない・動かない・的にならない）。keep の艦だけ残す（旗艦を沈めると夜が終わるので旗艦はいつも残す） */
export function quiet(w: RaidWorld, keep: readonly number[] = []): void {
  for (const s of w.ships) if (s.index !== RAID_FLAGSHIP && !keep.includes(s.index)) s.sinking = true;
}

/** 位置・針路・速さ（省けば今の速さ）を置く */
export function put(o: RaidAlly | RaidShip, x: number, y: number, headingDeg: number, speedMps = o.state.speedMps): void {
  Object.assign(o.state, { x, y, headingDeg, speedMps });
}

/** 艦の砲を 1 発も撃たせない（次の 1 発までの秒を夜より長く） */
export function holdFire(w: RaidWorld): void {
  for (const s of w.ships) for (const g of [s.gunnery, s.priority?.state, s.main?.state]) g?.gunCooldownS.fill(1e6);
  for (const s of w.ships) s.torpedoesLeft = 0;
}

/** 味方の艦 a へ九三式 1 本（bearing の方位の rangeM 先から。aim は狙いのずれ 度。戻りは枠の番号） */
export function shootType93(w: RaidWorld, a: RaidAlly, bearing: number, rangeM: number, aim = 0, slot = 0): number {
  const r = (bearing * Math.PI) / 180;
  const x = a.state.x + Math.sin(r) * rangeM;
  const y = a.state.y - Math.cos(r) * rangeM;
  const v = { x: 0, y: 0 };
  velocityFromHeading(a.state.headingDeg, a.state.speedMps, v);
  const h = interceptHeadingDeg(x, y, w.setup.enemyTorpedo.speedMps, a.state.x, a.state.y, v.x, v.y) ?? bearingDeg(x, y, a.state.x, a.state.y);
  launchTorpedo(w.enemyTorpedoes[slot]!, x, y, h + aim, false, false, 0, rangeM, 0);
  w.enemyTorpedoOwner[slot] = 1;
  return slot;
}

/**
 * 敵の艦 s の舷側 220 m から魚雷を 1 本置き、当たるか決着するまで進める（unit は撃った艇か味方の艦＝大型弾頭が効くかを世界が決める番号）。雷跡は見えない扱い＝魚雷への射撃で壊されない。
 * 戻りは当たった時の数え（知らせの hits・power。無ければ null）
 */
export function strike(w: RaidWorld, s: RaidShip, unit: number, dud = false): { hits: number; power: number } | null {
  let out: { hits: number; power: number } | null = null;
  (w as { fx: Partial<RaidFx> | null }).fx = { ...MUTE_FX, onTorpedoHit: (k, _x, _y, _d, hits = 1, power = 1) => { if (k === s.index) out = { hits, power }; } };
  const h = ((s.state.headingDeg + 90) * Math.PI) / 180;
  const slot = w.torpedoes.findIndex((t) => !t.active);
  launchTorpedo(w.torpedoes[slot]!, s.state.x + Math.sin(h) * 220, s.state.y - Math.cos(h) * 220, s.state.headingDeg - 90, dud, false, 0, 220, 0);
  w.torpedoOwner[slot] = unit;
  markTorpedoDefense(w.defense, slot, false);
  for (let i = 0; i < 400 && w.torpedoes[slot]!.active; i++) if (stepRaidWorld(w) !== RAID_END_NONE) break;
  return out;
}
/** 何もしない口（見た目と音の口のうち必ず呼ばれる物） */
export const MUTE_FX: RaidFx = {
  onShellFire: () => undefined, onShellImpact: () => undefined, onTorpedoHit: () => undefined, onShipSinking: () => undefined, onUnitSunk: () => undefined, onTorpedoLaunch: () => undefined, onTorpedoShotDown: () => undefined,
  onGroupFire: () => undefined, onGroupImpact: () => undefined, onEnemyTorpedoLaunch: () => undefined, onAllyTorpedoed: () => undefined,
};

/** n ステップ（夜が終われば止まる。each は 1 ステップごと） */
export function run(w: RaidWorld, seconds: number, each?: (w: RaidWorld) => void): void {
  for (let i = 0; i < Math.round(seconds / w.setup.stepS) && stepRaidWorld(w) === RAID_END_NONE; i++) each?.(w);
}

/** 系列 seed + off を 1 回も引いていないか（最後に 1 回引いて新しい系列の 1 つ目と比べる。引いた後の系列は使わない） */
export function untouched(rng: SeededRng, seed: number, off: number): boolean {
  return rng.next() === new SeededRng((seed + off) >>> 0).next();
}
