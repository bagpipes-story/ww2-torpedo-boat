// 殴り込みの艦の傷みの効き（v0.13.1 IP7-2）のテストの道具（テストのファイルではない＝vitest は走らせない）: 倍率を設計の値にした data の写し（ON）と 8 つとも 1 にした写し（OFF）。
// 今の data/raid.json の倍率がどちらでも同じ試験が通るように、動きの試験は写しで見る（仕組みだけの段は 8 つとも 1・次の段で設計の値）。
import type { GameData } from '../src/config/game-data';
import { validateRaid } from '../src/config/raid-data';
import type { RaidRules } from '../src/core/raid-data';
import type { RaidSetup, RaidWorld } from '../src/core/raid-types';
import { createRaidWorld } from '../src/core/raid-world';
import { buildRaidSetup, raidForceOf } from '../src/systems/raid-setup';
import { raidDataWith } from './raid-kit';

type Rec = Record<string, unknown>;

/** 設計の既定の値（中破 速力 0.8・砲 0.7／大破 速力 0.65・砲 0.4。敵と味方で同じ） */
export const DESIGN_SIDE = { medium_speed: 0.8, heavy_speed: 0.65, medium_gun_rate: 0.7, heavy_gun_rate: 0.4 } as const;
export const OFF_SIDE = { medium_speed: 1, heavy_speed: 1, medium_gun_rate: 1, heavy_gun_rate: 1 } as const;

/** data/raid.json の写しの damage に f を当てた data */
export function damageDataWith(f: (damage: Rec) => void): GameData {
  return raidDataWith((raid) => f(raid['damage'] as Rec));
}

function sides(side: Readonly<Record<string, number>>): GameData {
  return damageDataWith((d) => {
    d['enemy'] = { ...side };
    d['allies'] = { ...side };
  });
}

export const DATA_ON = sides(DESIGN_SIDE);
export const DATA_OFF = sides(OFF_SIDE);
export const RULES_ON: RaidRules = validateRaid(DATA_ON);
export const RULES_OFF: RaidRules = validateRaid(DATA_OFF);

const cache = new Map<string, RaidSetup>();
/** n 面の設定（on＝設計の値の写し・off＝8 つとも 1 の写し。1 回だけ組む） */
export function damageSetup(stage: number, on: boolean): RaidSetup {
  const key = `${stage}:${on ? 1 : 0}`;
  let s = cache.get(key);
  if (!s) cache.set(key, (s = buildRaidSetup(on ? DATA_ON : DATA_OFF, stage, on ? RULES_ON : RULES_OFF)));
  return s;
}

/** 世界（tiers は味方の艦の段の並び＝ドック 1 から。空なら味方の艦なし） */
export function damageWorld(stage: number, on: boolean, squads: number, tiers: readonly number[], seed: number, doctrine = 'auto'): RaidWorld {
  const force = raidForceOf(squads, tiers.length, doctrine, tiers.map((_, i) => i + 1), tiers);
  return createRaidWorld(damageSetup(stage, on), force, seed);
}

/** 艦の hitsTaken を沈む本数の share 以上になる最少の本数にする（戻りはその本数） */
export function hitsFor(hitsToSink: number, share: number): number {
  return Math.ceil(hitsToSink * share - 1e-9);
}
