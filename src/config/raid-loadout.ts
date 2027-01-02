// 殴り込みの出撃の data: 買った補強（data/store.json の allies の kind upgrade。持っていればいつも効く）を raid.json・boats.json・torpedoes.json・enemies.json の写しに当てる。
// 補強が無ければ base そのもの（同じ参照）＝何も持っていない夜の世界は 1 ビットも同じ。base は書き換えない（copy-on-write）。window を読まない（tests と scripts から読める）。
// 呼ぶのは出撃の時だけ（scenes/raid-scene の create）＝毎フレームは何もしない。
// v0.14.0（ユーザーの要望「シナリオと殴り込みは別にしましょう。シナリオ購入分はシナリオでのみ装備可能。殴り込みはまた新しく購入」）: v0.10.3〜v0.13.20 はここで任務の装備の 3 品（機関の整備・大型煙幕・Mk 13）も
//   当てていた。今は任務の装備を読まない＝同じ 3 つを殴り込みの魚雷艇の補強（tier pt。config/raid-boat-upgrades）として買い直す。
//   帯と面の狙い（ユーザーの決め U-A10「4 品効く＋敵を強く」。v0.10.3 IP1 から 3 品）は raid.json の sim.gear＝魚雷艇の補強の最初の段 3 つを積んだ艇で測る（raidSimData。前の 3 品と同じ効き＝同じ夜）。
// v0.10.3 S2（ユーザーの決め U-A9）: 遠距離雷撃は raid.json の allies.lit_torpedo_range_m（照らされている時の撃つ距離）を、応急修理は enemies.json の味方の駆逐艦（allies.enemy_id）の hull_hp を替える。
// v0.13.1 IP3（ユーザーの決め U-A22・U-A23）: 補強は艦級ごと。駆逐艦の段の遠距離雷撃と応急修理（DESTROYER_KINDS）は今までどおりここで当て（それだけなら今と 1 バイトも同じ写し）、
//   ほかの全部（軽巡から上・v0.13.9 の駆逐艦の追加装備 3 品）は config/raid-class-upgrades の applyRaidClassUpgrades が艦級の記録へ当てる。
import type { GameData } from './game-data';
import { applyRaidBoatUpgrades } from './raid-boat-upgrades';
import { applyRaidClassUpgrades } from './raid-class-upgrades';
import { getRaidRules } from './raid-data';
import { getRaidAllyCatalogue } from './raid-store-data';
import type { RaidAlly, RaidAllyEffectKind } from '../core/raid-allies';
import { RAID_ERA_IDS } from '../core/raid-eras';

type Rec = Record<string, unknown>;

/** 帯を測る時の補強（raid.json の sim.gear。ユーザーの決め U-A10）。補強の表に無い id があれば例外（較正の前提が黙って抜けない） */
export function raidSimGear(data: GameData): string[] {
  const ids = getRaidRules(data).simGear;
  const eff = raidUpgradeIds(data, ids);
  if (eff.length !== ids.length) throw new Error(`raid.json の sim.gear に殴り込みの補強でない品がある（${ids.filter((id) => !eff.includes(id)).join('・')}）`);
  return eff;
}

/** 帯を測る data（sim.gear を当てた写し。base は書き換えない） */
export function raidSimData(data: GameData): GameData {
  return raidSortieData(data, raidSimGear(data));
}

/** 補強の id（表の順。表に無い id・補強でない品は落とす。v0.10.3） */
export function raidUpgradeIds(data: GameData, ids: readonly string[]): string[] {
  return getRaidAllyCatalogue(data).allies.filter((a) => a.kind === 'upgrade' && ids.includes(a.id)).map((a) => a.id);
}

/**
 * 殴り込みの出撃の data（補強が無ければ base そのもの）。魚雷艇 → 友軍艦の順・時代の順（core/raid-eras。後の時代の段は、前の時代の段を当てた写しの上に重ねる）。base は書き換えない。
 * v0.13.0 IP1: 同じ鎖の段（応急修理 Lv1〜Lv5）は一番強い段だけ（重ねて掛けない＝factor はその時代の前の船体からの倍率）。船体は四捨五入（300 × 3.375 → 1,013）。
 * v0.13.1 IP3: 駆逐艦の段（tier dd）の遠距離雷撃と応急修理を当ててから、ほかの全部（applyRaidClassUpgrades。v0.13.9 から駆逐艦の追加装備も）
 */
export function raidSortieData(base: GameData, ids: readonly string[]): GameData {
  const all = getRaidAllyCatalogue(base).allies.filter((a) => a.kind === 'upgrade' && ids.includes(a.id));
  let d = base;
  for (const era of RAID_ERA_IDS) {
    const ups = all.filter((u) => u.era === era);
    if (ups.length === 0) continue;
    d = applyRaidBoatUpgrades(d, ups.filter((u) => u.cls === 'pt'));
    const ships = ups.filter((u) => u.cls !== 'pt');
    const old = (u: RaidAlly): boolean => u.tier === 'dd' && DESTROYER_KINDS.includes(u.effect!.kind);
    const dd = ships.filter(old);
    if (dd.length > 0) d = applyDestroyerUpgrades(d, dd);
    d = applyRaidClassUpgrades(d, ships.filter((u) => !old(u)));
  }
  return d;
}

/** ここで当てる駆逐艦の補強の効きの形（v0.13.9） */
const DESTROYER_KINDS: readonly RaidAllyEffectKind[] = ['ally_torpedo_range', 'ally_hull_factor'];

/** 駆逐艦の段の補強（遠距離雷撃と応急修理。v0.10.3〜v0.13.0 の当て方のまま） */
function applyDestroyerUpgrades(base: GameData, ups: readonly RaidAlly[]): GameData {
  const raid0 = base.raid as unknown as Rec;
  let allies: Rec = raid0['allies'] as Rec;
  let enemies: readonly Rec[] = base.enemies.enemies as readonly Rec[];
  let rangeM = 0;
  let factor = 1;
  for (const u of ups) {
    const e = u.effect!;
    if (e.kind === 'ally_torpedo_range') rangeM = Math.max(rangeM, e.rangeM);
    else if (e.kind === 'ally_hull_factor') factor = Math.max(factor, e.factor);
  }
  if (rangeM > 0) allies = { ...allies, lit_torpedo_range_m: rangeM };
  if (factor > 1) enemies = enemies.map((r) => (r['id'] === allies['enemy_id'] ? { ...r, hull_hp: Math.round((r['hull_hp'] as number) * factor) } : r));
  return { ...base, raid: { ...raid0, allies }, enemies: { ...base.enemies, enemies } } as unknown as GameData;
}
