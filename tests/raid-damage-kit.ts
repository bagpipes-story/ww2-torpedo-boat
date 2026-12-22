// 殴り込みの艦の傷みの効き（v0.13.1 IP7-2）のテストの道具（テストのファイルではない＝vitest は走らせない）: 倍率を効かせた data の写し（ON）と 8 つとも 1 にした写し（OFF）。
// 今の data/raid.json の倍率がどちらでも同じ試験が通るように、動きの試験は写しで見る（仕組みだけの段は 8 つとも 1・次の段で設計の値）。
// ON の写しは敵と味方で値を変える（敵＝設計の値・味方＝別の値）＝敵の艦が味方の表を読む・味方の艦が敵の表を読む取り違えを、速さでも砲の時計でも試験が見分ける（v0.13.1 IP7-2b。見直しの指摘）。
import type { GameData } from '../src/config/game-data';
import { validateRaid } from '../src/config/raid-data';
import type { RaidRules } from '../src/core/raid-data';
import type { RaidSetup, RaidWorld } from '../src/core/raid-types';
import { RAID_END_NONE, RAID_FLAGSHIP, type RaidShip } from '../src/core/raid-types';
import { createRaidWorld, stepRaidWorld } from '../src/core/raid-world';
import { buildRaidSetup, raidForceOf } from '../src/systems/raid-setup';
import { dist, raidDataWith } from './raid-kit';

type Rec = Record<string, unknown>;

/** 設計の既定の値（中破 速力 0.8・砲 0.7／大破 速力 0.65・砲 0.4。data/raid.json は敵と味方で同じ値） */
export const DESIGN_SIDE = { medium_speed: 0.8, heavy_speed: 0.65, medium_gun_rate: 0.7, heavy_gun_rate: 0.4 } as const;
/** ON の写しの敵の側（設計の値）と味方の側（わざと別の値。V-G11 の (c) を通る＝戦艦 28 kt × 0.7 ≥ 18 kt） */
export const ON_ENEMY = DESIGN_SIDE;
export const ON_ALLIES = { medium_speed: 0.85, heavy_speed: 0.7, medium_gun_rate: 0.75, heavy_gun_rate: 0.5 } as const;
export const OFF_SIDE = { medium_speed: 1, heavy_speed: 1, medium_gun_rate: 1, heavy_gun_rate: 1 } as const;

/** data/raid.json の写しの damage に f を当てた data */
export function damageDataWith(f: (damage: Rec) => void): GameData {
  return raidDataWith((raid) => f(raid['damage'] as Rec));
}

function sides(enemy: Readonly<Record<string, number>>, allies: Readonly<Record<string, number>>): GameData {
  return damageDataWith((d) => {
    d['enemy'] = { ...enemy };
    d['allies'] = { ...allies };
  });
}

export const DATA_ON = sides(ON_ENEMY, ON_ALLIES);
export const DATA_OFF = sides(OFF_SIDE, OFF_SIDE);
export const RULES_ON: RaidRules = validateRaid(DATA_ON);
export const RULES_OFF: RaidRules = validateRaid(DATA_OFF);

const cache = new Map<string, RaidSetup>();
/** n 面の設定（on＝倍率を効かせた写し〔敵 ON_ENEMY・味方 ON_ALLIES〕・off＝8 つとも 1 の写し。1 回だけ組む） */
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

/** n ステップ進める（夜が終われば止まる。each は 1 ステップごと） */
export function steps(w: RaidWorld, n: number, each?: (w: RaidWorld) => void): void {
  for (let i = 0; i < n && stepRaidWorld(w) === RAID_END_NONE; i++) each?.(w);
}

/** 護衛の今の位置（旗艦の哨戒の針路から測った点）からの遅れ m */
export function stationLag(w: RaidWorld, s: RaidShip): number {
  const f = w.ships[RAID_FLAGSHIP]!;
  const a = ((f.aiState.patrolHeadingDeg + s.stationBearingDeg) * Math.PI) / 180;
  return dist(f.state.x + Math.sin(a) * s.stationRangeM, f.state.y - Math.cos(a) * s.stationRangeM, s.state.x, s.state.y);
}

/** 艇を艦隊から遠い角に置き続ける（見つからない＝旗艦は巡航のまま。毎ステップ呼ぶ） */
export function parkBoats(w: RaidWorld): void {
  const f = w.ships[RAID_FLAGSHIP]!.state;
  const sea = w.setup.bounds;
  for (const b of w.boats) {
    b.state.x = f.x < sea.width / 2 ? sea.width - 60 : 60;
    b.state.y = f.y < sea.height / 2 ? sea.height - 60 : 60;
  }
}
