// 植生の組の登録（v0.13.17）。足し方: LandVeg を満たす assets/land-veg-<名>.ts を作り、land-place-types の LandVegId とここの表に 1 行ずつ足す（部品の種類は config/land-kit-config）。
import type { PieceId } from '../config/land-kit-config';
import type { LandVegId } from '../config/land-place-types';
import type { LandBrush } from './land-brush';
import type { LandPass } from './land-pass';
import { ATOLL_SCRUB } from './land-veg-atoll';
import { BOCAGE } from './land-veg-bocage';
import { CONE_FOREST, PALM_COVE, PALM_FOREST, PALM_ISLET, RAINFOREST } from './land-veg-forest';
import { GRASS_RIDGE } from './land-veg-grass-ridge';
import { RYUKYU } from './land-veg-ryukyu';
import { MUD_FOREST, SWAMP_FOREST } from './land-veg-swamp';
import type { LandZones } from './land-zones';

export interface LandVeg {
  /** 使う部品（切れを焼く前に作る） */
  readonly pieces: readonly PieceId[];
  /** 岸の際の奥の地面（林の床・草・畑）の画素 */
  floor(b: LandBrush, z: LandZones): void;
  passes(z: LandZones): readonly LandPass[];
}
export const LAND_VEGS: Readonly<Record<LandVegId, LandVeg>> = { rainforest: RAINFOREST, palmForest: PALM_FOREST, atollScrub: ATOLL_SCRUB, ryukyu: RYUKYU, bocage: BOCAGE,
  coneForest: CONE_FOREST, swampForest: SWAMP_FOREST, mudForest: MUD_FOREST, grassRidge: GRASS_RIDGE, palmCove: PALM_COVE, palmIslet: PALM_ISLET };
