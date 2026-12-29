// 任務 → 場所の表（v0.13.17。絵だけ・data は変えない）。中身は土地ごとのファイル（land-place-<土地>-config.ts）。表に無い任務の岸は LAND_PLACE_DEFAULT。
import { BLACKETT } from './land-place-blackett-config';
import { GUADALCANAL } from './land-place-guadalcanal-config';
import { HUON } from './land-place-huon-config';
import { LEYTE_JP04, LEYTE_US06 } from './land-place-leyte-config';
import { NORMANDY } from './land-place-normandy-config';
import { OKINAWA } from './land-place-okinawa-config';
import { SURIGAO } from './land-place-surigao-config';
import type { LandPlace, LandShorePlace } from './land-place-types';
import { WAKE } from './land-place-wake-config';

export const LAND_PLACES: Readonly<Record<string, LandPlace>> = {
  us_03: HUON, us_04: BLACKETT, us_05: SURIGAO, us_06: LEYTE_US06, us_07: NORMANDY,
  jp_01: GUADALCANAL, jp_02: WAKE, jp_03: OKINAWA, jp_04: LEYTE_JP04,
};
export const LAND_PLACE_DEFAULT: LandShorePlace = { look: HUON.south!.look };
export const shorePlaceOf = (missionId: string, north: boolean): LandShorePlace => LAND_PLACES[missionId]?.[north ? 'north' : 'south'] ?? LAND_PLACE_DEFAULT;
