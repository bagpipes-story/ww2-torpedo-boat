// 殴り込みモード（v0.10.0 S0）の模擬: 1 夜を世界（core/raid-world の createRaidWorld・stepRaidWorld＝後の段の Phaser の世界が呼ぶのと同じ物）で最後まで回し、記録（RaidTrial）を返す。
// 人の操縦は無い（全隊が方針のまま）。集計は core/raid-sim-cell・表は scripts/raid-sim.ts・帯は systems/raid-calibration。Phaser 非依存。
import { RAID_END_NONE, RAID_END_WIN, RAID_FLAGSHIP, RAID_PH_ORBIT, type RaidForce, type RaidSetup, type RaidWorld } from './raid-types';
import { createRaidWorld, stepRaidWorld } from './raid-world';

export interface RaidSquadTrial {
  /** 最後の役（RAID_ROLE_*。全体方針が割り振った物）と、陽動として輪を回ったか */
  readonly role: number;
  readonly decoyed: boolean;
  readonly fired: number;
  readonly hits: number;
  readonly sunk: number;
  readonly firstFireS: number;
  readonly firstFireRangeM: number;
  readonly detectedBeforeFire: boolean;
}

export interface RaidTrial {
  readonly seed: number;
  readonly end: number;
  readonly win: boolean;
  readonly endS: number;
  readonly steps: number;
  readonly fired: number;
  readonly hits: number;
  readonly flagshipHits: number;
  readonly escortsSunk: number;
  readonly boatsSunk: number;
  readonly boats: number;
  readonly alliesSunk: number;
  readonly allyGunHits: number;
  readonly magazine: boolean;
  /** 魚雷への射撃で壊された本数と、自動が最後に選んでいた方針（RAID_DOCTRINE_*） */
  readonly shotDown: number;
  readonly autoPick: number;
  readonly squads: readonly RaidSquadTrial[];
  /** v0.10.4 S2: 夜の水上機の記録（水上機のいない面は null） */
  readonly air: RaidAirTrial | null;
}

/** v0.10.4 S2: 夜の水上機の記録（core/raid-air の数のまま） */
export interface RaidAirTrial {
  readonly launched: number;
  readonly flares: number;
  readonly bombsDropped: number;
  readonly bombsHitting: number;
  readonly boatHits: number;
  readonly boatsSunk: number;
  readonly runs: number;
  readonly dodges: number;
  readonly grounded: number;
}

/** 世界の今の状態から記録を作る（決着の後に呼ぶ） */
export function raidTrialOf(w: RaidWorld, seed: number, decoyed: readonly boolean[]): RaidTrial {
  let boatsSunk = 0;
  for (const b of w.boats) if (!b.afloat) boatsSunk++;
  let alliesSunk = 0;
  let allyGunHits = 0;
  for (const a of w.allies) {
    if (!a.afloat) alliesSunk++;
    allyGunHits += a.gunHits;
  }
  return {
    seed, end: w.end, win: w.end === RAID_END_WIN, endS: w.endS, steps: w.steps, fired: w.torpedoesFired, hits: w.torpedoHits, flagshipHits: w.ships[RAID_FLAGSHIP]!.hitsTaken, escortsSunk: w.escortsSunk,
    boatsSunk, boats: w.boats.length, alliesSunk, allyGunHits, magazine: w.magazineBoom, shotDown: w.torpedoesShotDown, autoPick: w.autoPick,
    squads: w.squads.map((sq, i) => ({ role: sq.role, decoyed: decoyed[i]!, fired: sq.fired, hits: sq.hits, sunk: sq.sunk, firstFireS: sq.firstFireS, firstFireRangeM: sq.firstFireRangeM, detectedBeforeFire: sq.detectedBeforeFire })),
    air: w.air === null ? null : { launched: w.air.launched, flares: w.air.flares, bombsDropped: w.air.bombsDropped, bombsHitting: w.air.bombsHitting, boatHits: w.air.boatHits, boatsSunk: w.air.boatsSunk, runs: w.air.runs, dodges: w.air.dodges, grounded: w.air.grounded },
  };
}

/** 1 夜（seed は出撃の seed）。onStep は探り用（毎ステップの後） */
export function runRaidNight(setup: RaidSetup, force: RaidForce, seed: number, onStep?: (w: RaidWorld) => void): RaidTrial {
  const w = createRaidWorld(setup, force, seed);
  const decoyed = w.squads.map(() => false);
  // 夜明けで必ず終わる（duration_s）。念のための上限は夜明けの 2 倍のステップ
  const maxSteps = Math.ceil((setup.stage.durationS / setup.stepS) * 2);
  for (let i = 0; i < maxSteps && stepRaidWorld(w) === RAID_END_NONE; i++) {
    for (let k = 0; k < w.squads.length; k++) if (w.squads[k]!.phase === RAID_PH_ORBIT) decoyed[k] = true;
    onStep?.(w);
  }
  return raidTrialOf(w, seed, decoyed);
}

