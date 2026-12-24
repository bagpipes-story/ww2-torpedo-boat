// ストアの画面の新しい語の英語（v0.13.7。日本語は config/store-stage-config・store-gear-config・store-port-config・ui/store-raid-info）。前からある語（札・主ボタン・説明・艦級）は store・store-raid のまま。
// 値の import は ./format だけ（R8）。
import type { StoreCat, StoreGainKey } from '../../config/store-gear-config';
import type { PortStatKey } from '../../config/store-port-config';
import { SEP, count } from './format';

export const STORE_STAGE_EN = {
  /** 財布の単位と、点がどこから来るか */
  unit: 'pts',
  earn: 'Missions and raids',
  earnClosed: 'Earned in missions',
  /** タブの 2 行目 */
  buyCount: (n: number): string => `Can buy ${n}`,
  gearOwned: (n: number, total: number): string => `Owned ${n}/${total}`,
  fleet: (squads: number, ships: number): string => `${squads} sq${SEP}${count(ships, 'ship')}`,
  /** 品の種類（帯のボタンと見出し） */
  cat: { torp: 'Torpedoes', gun: 'Guns', eng: 'Engine/fuel', elec: 'Radar/smoke', crew: 'Crew' } as const satisfies Readonly<Record<StoreCat, string>>,
  works: 'Missions',
  /** 説明の文の中の任務（文の頭は大文字） */
  missionNo: (nos: readonly number[], head: boolean): string => `${head ? 'M' : 'm'}ission${nos.length > 1 ? 's' : ''} ${nos.join(', ')}`,
  fits: 'Fits',
  next: 'Next',
  goal: 'Next goal',
  shown: (boat: string): string => `Shown: ${boat}`,
  standing: (guns: readonly string[]): string => (guns.length === 0 ? '(no standard heavy gun)' : `(${guns.join(' and ')} standard)`),
} as const;

/** 効きの数の名と単位（STORE_GAIN_JA の英語） */
export const STORE_GAIN_EN: Readonly<Record<StoreGainKey, readonly [label: string, unit: string]>> = {
  speed: ['Speed', 'kt'],
  duds: ['Duds', '%'],
  range: ['Range', 'm'],
  torpedoes: ['Torpedoes', ''],
  heavy: ['Heavy gun', 'rds/min'],
  magazine: ['Magazine', ''],
  fuel: ['Fuel allotment', ''],
  top: ['Top speed', 'kt'],
  accel: ['Accel', ''],
  smoke: ['Smoke', 's'],
  recharge: ['Smoke recharge', 's'],
  ship: ['Radar range', 'm'],
  sweep: ['Sweep', 's'],
  reload: ['Reload', 's'],
  douse: ['Douse', 's'],
};

/** 殴り込みのタブ＝母港（v0.13.8。store-port-config の英語） */
export const PORT_EN = {
  stat: { hull: ['Hull', ''], hullUp: ['Hull (upgraded)', ''], guns: ['Main guns', 'in'], torpedoes: ['Torpedoes', ''], cats: ['Black Cats', ''], squads: ['Squads', ''], boats: ['PT boats', ''] } as const satisfies Readonly<Record<PortStatKey, readonly [label: string, unit: string]>>,
  squadMeta: (n: number, total: number): string => `PT squads${SEP}Owned ${n}/${total}`,
  repairNote: (to: string, lv: number, from: string, was: number): string => `Damage control goes by class: ${to} Lv${lv}, ${from} Lv${was}`,
  inService: 'In service',
  swap: 'Swap (free)',
  notChosen: 'Not chosen',
  or: 'or',
  nextRefit: 'Next',
  fork: 'Final refit: pick 1 of 2, no going back',
} as const;
