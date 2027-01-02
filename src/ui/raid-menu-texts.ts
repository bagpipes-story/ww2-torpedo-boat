// 殴り込みモード（v0.10.1 S1b）の編成の画面と Title の入口の文（scenes/raid-menu-scene・title-scene が読む）。Phaser 非依存・何も確保し続けない（tests/raid-menu）。
// v0.13.11 で面の札の 2 行目をやめ、護衛は艦種ごとの数に。方針の説明は CLAUDE.md §2「殴り込みモード」の全体方針（ユーザーの決め U-A3）と core/raid-doctrine の動き（自動の選びは data の doctrines.auto）を短くした物。
import type { GameData } from '../config/game-data';
import type { RaidAlly, RaidAllyEffectKind } from '../core/raid-allies';
import { RAID_DOCTRINE_AUTO, RAID_DOCTRINE_IDS } from '../core/raid-data';
import { RAID_SHIP_CLASS_IDS } from '../core/raid-events';
import type { RaidStageSetup } from '../core/raid-types';
import { raidEscortNounJa } from './raid-lines';

/** 全体方針の説明（RAID_DOCTRINE_IDS と同じ並び: 強襲・陽動＋奇襲・包囲連携・波状攻撃・自動） */
export const RAID_DOCTRINE_DESC_JA: readonly string[] = [
  '全隊が全速で寄って中くらいの距離から撃ち、煙幕を張って離れる',
  '1 隊が遠めで見つかって敵の目と砲を引き、ほかの隊は静かに反対の側から寄って近くで撃つ（1 隊なら奇襲）',
  '隊が左右へ分かれて旗艦の両側へ回り込み、そろって同時に挟んで撃つ',
  '回り込まず、同じ側から波が次々に寄る。1 波目は遠めで撃って煙幕で離れ、よけて遅くなった旗艦を次の波が寄って撃つ。少ない隊や短い夜は苦手',
  '状況で選ぶ（6 隊以上・長い夜・足の速い小さめの艦隊なら波状攻撃。ほかは護衛が厚ければ包囲連携、薄ければ陽動＋奇襲で、奇襲の隊が見つかり続ければ包囲連携へ）',
];

/** 方針の語 → 番号（無い語は自動） */
export function raidDoctrineIndexOf(id: string): number {
  const i = (RAID_DOCTRINE_IDS as readonly string[]).indexOf(id);
  return i >= 0 ? i : RAID_DOCTRINE_AUTO;
}

/** 艦の日本語の名（enemies.json の name_ja。無ければ id のまま） */
export function raidEnemyNameJa(data: GameData, enemyId: string): string {
  const e = (data.enemies.enemies as readonly { id: string }[]).find((x) => x.id === enemyId) as { name_ja?: unknown } | undefined;
  return e !== undefined && typeof e.name_ja === 'string' ? e.name_ja : enemyId;
}

/** 護衛の艦種ごとの数（重い艦から。v0.13.11）: 「戦艦 5・重巡 4・駆逐艦 4・水上機母艦 1」 */
const CLASS_ORDER = ['battleship', 'heavy_cruiser', 'light_cruiser', 'destroyer', 'seaplane_tender'] as const;
export function raidEscortCounts(sg: Pick<RaidStageSetup, 'kits'>): { code: number; n: number }[] {
  return CLASS_ORDER.map((id) => {
    const code = RAID_SHIP_CLASS_IDS.indexOf(id);
    return { code, n: sg.kits.reduce((a, k, i) => a + (i > 0 && k.classCode === code ? 1 : 0), 0) };
  }).filter((x) => x.n > 0);
}
export const raidEscortsJa = (sg: Pick<RaidStageSetup, 'kits'>): string => raidEscortCounts(sg).map((x) => `${raidEscortNounJa(x.code)} ${x.n}`).join('・');

/** 持っている駆逐艦の補強（友軍艦の見出しの尾。v0.13.9: 追加装備の鎖は数だけ）: 「 ・ 遠距離雷撃・応急修理 Lv2 ほか 3」。無ければ空 */
export function raidUpgradeTailJa(upgradesJa: readonly string[], more: number): string {
  if (upgradesJa.length === 0) return more > 0 ? ` ・ 補強 ${more}` : '';
  return ` ・ ${upgradesJa.join('・')}${more > 0 ? ` ほか ${more}` : ''}`;
}

/** 見出しに名で出す補強（v0.13.1 IP3: 駆逐艦の段だけ＝艦級の補強の段は見出しの幅に収まらない。v0.13.9: 駆逐艦も前からの 2 本〔遠距離雷撃・応急修理〕だけ。出撃にはみな入る＝raid-menu-scene の upgradeIds） */
const LABEL_KINDS: readonly RaidAllyEffectKind[] = ['ally_torpedo_range', 'ally_hull_factor'];
export const raidLabelUpgrades = (ups: readonly RaidAlly[]): RaidAlly[] => ups.filter((u) => u.tier === 'dd' && u.effect !== null && LABEL_KINDS.includes(u.effect.kind));
/** 見出しに数だけ出す駆逐艦の追加装備（v0.13.9。鎖ごとに 1 つ＝raidUpgradesOwned の並びから） */
export const raidLabelMore = (ups: readonly RaidAlly[]): number => ups.filter((u) => u.tier === 'dd').length - raidLabelUpgrades(ups).length;

/** 魚雷艇の補強の数（v0.14.0。鎖ごとに 1 つ＝raidUpgradesOwned の並びから） */
export const raidBoatUpgradeCount = (ups: readonly RaidAlly[]): number => ups.filter((u) => u.cls === 'pt').length;

/** Title の入口の 2 行目: 「届いた面 2 面」 */
export function raidTitleSubJa(reached: number): string {
  return `届いた面 ${reached} 面`;
}
