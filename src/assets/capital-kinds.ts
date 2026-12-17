// v0.10.4 S1（殴り込みの新しい艦の絵）: 戦艦・巡洋艦の形ごとの細部の読み口（Phaser にも Canvas にも依らない）。13 任務の扶桑型・最上は config/capital-layout-config と
// capital-art-config の表のまま（今の絵は 1 本の線も同じ）、殴り込みの金剛型・大和型・妙高型・長良型は config/raid-capital-art-config の表。
// v0.13.1 S2: 殴り込みの米の友軍艦（クリーブランド級・ニューオーリンズ級・ノースカロライナ級・カーチス）は config/ally-capital-art-config の表。
// 読むのは置き方と描き方（起動時と殴り込みの戦闘の始め・ストアのドックの始めだけ。毎フレームではない）。
import { ALLY_CAPITAL_ART, ALLY_TOWER_ROWS } from '../config/ally-capital-art-config';
import { BREAKWATER, PLANK_ZONE } from '../config/capital-art-config';
import { CAPITAL_DETAILS, CAPITAL_TOWER_ROWS, TURRET_EARS, type CapitalDetail, type CapitalTowerName, type TowerRow } from '../config/capital-layout-config';
import { RAID_CAPITAL_ART, RAID_TOWER_ROWS, type RaidCapitalArt } from '../config/raid-capital-art-config';
import type { CapitalKind } from './destroyer-plan';

type MissionKind = 'fuso' | 'mogami';
/** 殴り込みの艦（敵の 5 艦と米の友軍艦 4 艦）の表 */
const RAID_ART: Readonly<Record<Exclude<CapitalKind, MissionKind>, RaidCapitalArt>> = { ...RAID_CAPITAL_ART, ...ALLY_CAPITAL_ART };
const RAID_TOWERS: Readonly<Record<Exclude<CapitalTowerName, MissionKind | 'fusoAft'>, readonly TowerRow[]>> = { ...RAID_TOWER_ROWS, ...ALLY_TOWER_ROWS };

/** 13 任務の形（扶桑型・最上）か */
function isMissionKind(kind: CapitalKind): kind is MissionKind {
  return kind === 'fuso' || kind === 'mogami';
}

/** 細部の置き方（主砲塔の大きさ・段・塔・副砲・高角砲・25 mm・カタパルト・水上機など） */
export function capitalDetailOf(kind: CapitalKind): CapitalDetail {
  return isMissionKind(kind) ? CAPITAL_DETAILS[kind] : RAID_ART[kind].detail;
}
/** 主砲塔の後ろの測距儀の耳の張り出し（砲塔の幅の割合） */
export function turretEarsOf(kind: CapitalKind): number {
  return isMissionKind(kind) ? TURRET_EARS[kind] : RAID_ART[kind].ears;
}
/** 木甲板の範囲（長さの割合） */
export function plankZoneOf(kind: CapitalKind): readonly [number, number] {
  return isMissionKind(kind) ? PLANK_ZONE[kind] : RAID_ART[kind].plank;
}
/** 艦首の防波堤（艦首からの割合・幅の割合） */
export function breakwaterOf(kind: CapitalKind): readonly [number, number, number] {
  return isMissionKind(kind) ? BREAKWATER[kind] : RAID_ART[kind].breakwater;
}
/** 塔の段の表 */
export function towerRowsOf(style: CapitalTowerName): readonly TowerRow[] {
  return style === 'fuso' || style === 'fusoAft' || style === 'mogami' ? CAPITAL_TOWER_ROWS[style] : RAID_TOWERS[style];
}
