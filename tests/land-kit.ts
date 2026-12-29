// 陸の絵の試験の道具（v0.13.17）: 任務の岸を作る・切れを焼き切る。
import { LandBaker } from '../src/assets/land-bake';
import { landShores, type LandShore } from '../src/assets/land-source';
import type { LandPixels } from '../src/assets/land-sprite';
import { landScale, landTiles, type LandTile } from '../src/assets/land-tiles';
import { gameData } from '../src/config/game-data';
import { LAND_RES } from '../src/config/land-art-config';
import { hasHardVariant } from '../src/config/mission-data';
import { buildWorldSetup } from '../src/systems/world-setup';

export const LAND_MISSIONS = ['us_03', 'us_04', 'us_05', 'us_06', 'us_07', 'jp_01', 'jp_02', 'jp_03', 'jp_04'] as const;
export interface Coast { readonly id: string; readonly hard: boolean; readonly shores: LandShore[]; readonly tiles: LandTile[][]; readonly px: number }
export function coastOf(id: string, hard = false): Coast {
  const shores = landShores(buildWorldSetup(gameData, id, { hard }));
  return { id, hard, shores, tiles: landTiles(shores), px: LAND_RES[landScale(shores)][0].px };
}
export const allCoasts = (): Coast[] => LAND_MISSIONS.flatMap((id) => (hasHardVariant(gameData, id) ? [false, true] : [false]).map((h) => coastOf(id, h)));
/** 止まらずに最後まで（steps は回数を数える） */
export function finish<T>(g: Generator<void, T>, count?: { n: number }): T {
  for (;;) {
    const r = g.next();
    if (count) count.n++;
    if (r.done) return r.value;
  }
}
export const freshBaker = (c: Coast, k: number): LandBaker => new LandBaker(c.shores[k]!, c.px);
const made = new Map<string, LandBaker>();
/** 岸の設計を試験の間で使い回す焼き手 */
export function bakerOf(c: Coast, k: number): LandBaker {
  const key = c.shores[k]!.key, b = made.get(key) ?? freshBaker(c, k);
  made.set(key, b);
  return b;
}
export const bake = (b: LandBaker, t: LandTile): LandPixels => finish(b.tile(t));
