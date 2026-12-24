// 殴り込みモード（v0.10.1 S1b）の編成の画面と Title の入口の文（scenes/raid-menu-scene・title-scene が読む）。Phaser 非依存・何も確保し続けない（tests/raid-menu）。
// 方針の説明は CLAUDE.md §2「殴り込みモード」の全体方針（ユーザーの決め U-A3）と core/raid-doctrine の動き（自動の選びは data の doctrines.auto）を短くした物。
import type { GameData } from '../config/game-data';
import type { RaidAlly, RaidAllyEffectKind } from '../core/raid-allies';
import { RAID_DOCTRINE_AUTO, RAID_DOCTRINE_IDS } from '../core/raid-data';
import { RAID_SHIP_CLASS_IDS } from '../core/raid-events';
import type { RaidStageSetup } from '../core/raid-types';
import { raidClockJa } from './raid-lines';

/** 全体方針の説明（RAID_DOCTRINE_IDS と同じ並び: 強襲・陽動＋奇襲・包囲連携・波状攻撃・自動） */
export const RAID_DOCTRINE_DESC_JA: readonly string[] = [
  '全隊が全速で寄って中くらいの距離から撃ち、煙幕を張って離れる',
  '1 隊が遠めで見つかって敵の目と砲を引き、ほかの隊は静かに反対の側から寄って近くで撃つ（1 隊なら奇襲）',
  '隊が左右の正横へ分かれて回り込み、そろって多方向から寄って撃つ',
  '隊が左右へ分かれ、着いた隊から間をおいて 1 隊ずつ寄って撃つ',
  '状況で選ぶ（夜明けが近ければ強襲・2 隊以上で護衛が厚ければ包囲連携・ほかは陽動＋奇襲。寄る前の奇襲の隊が見つかり続ければ包囲連携へ）',
];

/** 方針の語 → 番号（無い語は自動） */
export function raidDoctrineIndexOf(id: string): number {
  const i = (RAID_DOCTRINE_IDS as readonly string[]).indexOf(id);
  return i >= 0 ? i : RAID_DOCTRINE_AUTO;
}

/**
 * 面の札の 2 行目: 「旗艦 戦艦（扶桑型）・魚雷 8 本で沈む ・ 護衛 4 隻 ・ 12 kt ・ 夜明けまで 7:00」。v0.10.4 S0: 護衛に戦艦がいる面は「護衛 11 隻（戦艦 2）」
 * （重巡・軽巡まで並べると 1,280 の札に収まらない＝戦艦だけ。ユーザーの要望「戦艦の数が増えたり」）
 */
export function raidStageSubJa(flagNameJa: string, flagHitsToSink: number, escorts: number, fleetKt: number, durationS: number, escortBattleships = 0): string {
  const bb = escortBattleships > 0 ? `（戦艦 ${escortBattleships}）` : '';
  return `旗艦 ${flagNameJa}・魚雷 ${flagHitsToSink} 本で沈む ・ 護衛 ${escorts} 隻${bb} ・ ${Math.round(fleetKt)} kt ・ 夜明けまで ${raidClockJa(durationS)}`;
}

/** v0.10.4 S0: 面の護衛のうち戦艦の数（面の札の「護衛 11 隻（戦艦 2）」。艦種の番号は core/raid-events の RAID_SHIP_CLASS_IDS） */
export function raidEscortBattleships(sg: Pick<RaidStageSetup, 'kits'>): number {
  const bb = RAID_SHIP_CLASS_IDS.indexOf('battleship');
  let n = 0;
  for (let i = 1; i < sg.kits.length; i++) if (sg.kits[i]!.classCode === bb) n++;
  return n;
}

/** 艦の日本語の名（enemies.json の name_ja。無ければ id のまま） */
export function raidEnemyNameJa(data: GameData, enemyId: string): string {
  const e = (data.enemies.enemies as readonly { id: string }[]).find((x) => x.id === enemyId) as { name_ja?: unknown } | undefined;
  return e !== undefined && typeof e.name_ja === 'string' ? e.name_ja : enemyId;
}

/** 面の札の右: 勝った面（届いた面より前）は「勝利済み」・届いた面は「未勝利」 */
export function raidStageStateJa(stage: number, reached: number): string {
  return stage < reached ? '勝利済み' : '未勝利';
}

/** 隊の札「2 隊（6 隻）」・駆逐艦の札「駆逐艦 1 隻」 */
export function raidSquadsJa(squads: number, boatsPerSquad: number): string {
  return `${squads} 隊（${squads * boatsPerSquad} 隻）`;
}

/**
 * 編成の段の見出し: 「編成（手持ち: 隊 1・駆逐艦 0 隻）」。v0.10.3: 持っている駆逐艦の補強があれば「 ・ 補強: 遠距離雷撃・応急修理」を中に足す（v0.10.3 IP1 で遠い雷撃を遠距離雷撃に）。
 * v0.13.9: 追加装備の鎖は数だけ＝「 ・ 補強: 遠距離雷撃・応急修理 Lv2・ほか 3」（前からの 2 本が無ければ「 ・ 補強 3」）。1 つも無ければ前の見出しのまま
 */
export function raidOwnedLabelJa(squads: number, destroyers: number, upgradesJa: readonly string[] = [], mixed = false, more = 0): string {
  const up = upgradesJa.length > 0 ? ` ・ 補強: ${upgradesJa.join('・')}${more > 0 ? `・ほか ${more}` : ''}` : more > 0 ? ` ・ 補強 ${more}` : '';
  // v0.13.1 S2: ドックに改装した艦（軽巡・重巡・戦艦・水上機母艦）がいれば「友軍艦」（駆逐艦だけなら前のまま）
  return `編成（手持ち: 隊 ${squads}・${mixed ? '友軍艦' : '駆逐艦'} ${destroyers} 隻${up}）`;
}

/** 見出しに名で出す補強（v0.13.1 IP3: 駆逐艦の段だけ＝艦級の補強の段は見出しの幅に収まらない。v0.13.9: 駆逐艦も前からの 2 本〔遠距離雷撃・応急修理〕だけ。出撃にはみな入る＝raid-menu-scene の upgradeIds） */
const LABEL_KINDS: readonly RaidAllyEffectKind[] = ['ally_torpedo_range', 'ally_hull_factor'];
export const raidLabelUpgrades = (ups: readonly RaidAlly[]): RaidAlly[] => ups.filter((u) => u.tier === 'dd' && u.effect !== null && LABEL_KINDS.includes(u.effect.kind));
/** 見出しに数だけ出す駆逐艦の追加装備（v0.13.9。鎖ごとに 1 つ＝raidUpgradesOwned の並びから） */
export const raidLabelMore = (ups: readonly RaidAlly[]): number => ups.filter((u) => u.tier === 'dd').length - raidLabelUpgrades(ups).length;

/** Title の入口の 2 行目: 「届いた面 2 面」 */
export function raidTitleSubJa(reached: number): string {
  return `届いた面 ${reached} 面`;
}
