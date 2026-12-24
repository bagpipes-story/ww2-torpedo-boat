// 殴り込みの出撃の data（v0.10.3 S1。ユーザーの決め U1「買った装備は全任務（やり直し）と後の殴り込みで使える」）: ストアの艇の装備（品の表 items）のうち殴り込みの艇
// （raid.json の player.boat_id）に効く品だけを写しに当てる。効く形は RAID_GEAR_KINDS＝機関・煙幕・魚雷の型（mission_torpedo は raid.json の player.torpedo_id を替える）。
// v0.10.3 IP1（ユーザーの要望 2026-12-08「魚雷艇のカスタム装備での魚雷6本は多すぎて面白く無くなってしまうので殴り込みでは使えないようして4本固定にしましょう」）: 魚雷の本数
//   （boat_torpedo_count＝魚雷架台 6 基）を効く形から外した＝殴り込みの艇は装備に依らず 4 本。任務では今までどおり効く（config/custom-loadout は変えない）。
// 燃料・レーダー・重い砲・乗員は殴り込みが読まない（燃料もレーダーも無い・機銃は陽動の閃光だけ・火は乗員が ai_extinguish_s で消す）＝効かない。
// 艇の直し方は任務と同じ config/custom-loadout の boatWithStoreEffect。効く品が無ければ base そのもの（同じ参照）＝デフォルトと何も持っていない夜の世界は 1 ビットも同じ。
// base は書き換えない（copy-on-write）。window を読まない（tests と scripts から読める）。呼ぶのは出撃の時だけ（scenes/raid-scene の create・編成の画面の create）＝毎フレームは何もしない。
// v0.10.3 S2（ユーザーの決め U-A9）: 駆逐艦の補強（data/store.json の allies の kind upgrade。持っていればいつも効く）も写しに当てる＝遠距離雷撃は raid.json の allies.lit_torpedo_range_m
//   （照らされている時の撃つ距離。v0.10.3 IP1 で torpedo_range_m から替えた＝照らされていない駆逐艦は今までどおり寄って撃つ）を、応急修理は enemies.json の味方の駆逐艦（allies.enemy_id）の hull_hp を替える。殴り込みの出撃の data は raidSortieData（装備 → 補強の順。どちらも無ければ base そのもの）。
// v0.10.3 S3（ユーザーの決め U-A10「4 品効く＋敵を強く」。IP1 で魚雷架台 6 基を外して 3 品）: 帯と面の狙いは raid.json の sim.gear の装備を持った艇で測る（raidSimData。scripts/raid-sim と tests の軽い組）。
// v0.13.1 IP3（ユーザーの決め U-A22・U-A23）: 補強は艦級ごと（tier）。駆逐艦の段（tier dd）は今までどおりここで当て（駆逐艦の補強だけなら今と 1 バイトも同じ写し）、
//   軽巡から上の段は config/raid-class-upgrades の applyRaidClassUpgrades が艦級の記録へ当てる（前は応急修理の倍率をみな us_destroyer に掛けていた＝艦級の応急修理は駆逐艦に効かない）。
// v0.13.9: ここで当てるのは駆逐艦の段の遠距離雷撃と応急修理だけ（DESTROYER_KINDS。写しは今と 1 バイトも同じ）。駆逐艦の追加装備 3 品も applyRaidClassUpgrades へ。
import type { GameData } from './game-data';
import { boatWithStoreEffect } from './custom-loadout';
import { applyRaidClassUpgrades } from './raid-class-upgrades';
import { getRaidRules } from './raid-data';
import { getRaidAllyCatalogue } from './raid-store-data';
import { getStoreCatalogue, pathValue, storeItemById } from './store-data';
import type { RaidAlly, RaidAllyEffectKind } from '../core/raid-allies';
import type { StoreEffectKind, StoreItem } from '../core/store';

type Rec = Record<string, unknown>;

/** 殴り込みで効く艇の装備の効きの形（品の表 items の effect.kind） */
export const RAID_GEAR_KINDS: readonly StoreEffectKind[] = ['boat_engine', 'boat_smoke', 'mission_torpedo'];

function boatRecord(data: GameData, id: string): Rec | undefined {
  return (data.boats.boats as readonly Rec[]).find((b) => b['id'] === id);
}

/** 品が殴り込みで何かを変えるか（効く形で・殴り込みの艇に効く品で・値が今と違う） */
function raidGearChanges(data: GameData, item: StoreItem): boolean {
  const e = item.effect;
  if (!RAID_GEAR_KINDS.includes(e.kind)) return false;
  const pl = getRaidRules(data).player;
  if (!item.boats.includes(pl.boatId)) return false;
  const boat = boatRecord(data, pl.boatId);
  switch (e.kind) {
    case 'mission_torpedo':
      return pl.torpedoId !== e.torpedoId;
    case 'boat_smoke':
      return pathValue(boat, 'smoke.duration_s') !== e.durationS || pathValue(boat, 'smoke.cooldown_s') !== e.cooldownS;
    case 'boat_engine':
      return e.speedAddKt !== 0 || e.accelFactor !== 1;
    default:
      return false;
  }
}

/** 殴り込みで効く艇の装備の id（品の表の順。表に無い id・効かない品は落とす） */
export function raidEffectiveGear(data: GameData, ids: readonly string[]): string[] {
  return getStoreCatalogue(data).items.filter((it) => ids.includes(it.id) && raidGearChanges(data, it)).map((it) => it.id);
}

/** 艇の装備を当てた data（効く品が無ければ base そのもの）。base は書き換えない */
export function applyRaidGear(base: GameData, ids: readonly string[]): GameData {
  const eff = raidEffectiveGear(base, ids);
  if (eff.length === 0) return base;
  const cat = getStoreCatalogue(base);
  const boatId = getRaidRules(base).player.boatId;
  const b0 = boatRecord(base, boatId)!;
  const raid0 = base.raid as unknown as Rec;
  let player: Rec = raid0['player'] as Rec;
  let boat: Rec = { ...b0 };
  for (const id of eff) {
    const e = storeItemById(cat, id)!.effect;
    if (e.kind === 'mission_torpedo') player = { ...player, torpedo_id: e.torpedoId };
    else boat = boatWithStoreEffect(boat, e);
  }
  const boats = (base.boats.boats as readonly Rec[]).map((b) => (b === b0 ? boat : b));
  return { ...base, boats: { ...base.boats, boats }, raid: { ...raid0, player } } as unknown as GameData;
}

/** 帯を測る時の装備（raid.json の sim.gear。v0.10.3 U-A10）。殴り込みで効かない品・表に無い品があれば例外（較正の前提が黙って抜けない） */
export function raidSimGear(data: GameData): string[] {
  const ids = getRaidRules(data).simGear;
  const eff = raidEffectiveGear(data, ids);
  if (eff.length !== ids.length) throw new Error(`raid.json の sim.gear に殴り込みで効かない品がある（${ids.filter((id) => !eff.includes(id)).join('・')}）`);
  return eff;
}

/** 帯を測る data（sim.gear を当てた写し。base は書き換えない） */
export function raidSimData(data: GameData): GameData {
  return applyRaidGear(data, raidSimGear(data));
}

/** 補強の id（表の順。表に無い id・補強でない品は落とす。v0.10.3） */
export function raidUpgradeIds(data: GameData, ids: readonly string[]): string[] {
  return getRaidAllyCatalogue(data).allies.filter((a) => a.kind === 'upgrade' && ids.includes(a.id)).map((a) => a.id);
}

/**
 * 補強を当てた data（補強が無ければ base そのもの）。base は書き換えない。
 * v0.13.0 IP1: 同じ効きの段（応急修理 Lv1〜Lv5）は一番強い段だけ（重ねて掛けない＝factor は base の船体からの倍率）。船体は四捨五入（300 × 3.375 → 1,013）。
 * v0.13.1 IP3: 駆逐艦の段（tier dd）の遠距離雷撃と応急修理を当ててから、ほかの全部（applyRaidClassUpgrades。v0.13.9 から駆逐艦の追加装備も）
 */
export function applyRaidUpgrades(base: GameData, ids: readonly string[]): GameData {
  const all = getRaidAllyCatalogue(base).allies.filter((a) => a.kind === 'upgrade' && ids.includes(a.id));
  if (all.length === 0) return base;
  const old = (u: RaidAlly): boolean => u.tier === 'dd' && DESTROYER_KINDS.includes(u.effect!.kind);
  const ups = all.filter(old);
  const dd = ups.length > 0 ? applyDestroyerUpgrades(base, ups) : base;
  return applyRaidClassUpgrades(dd, all.filter((u) => !old(u)));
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

/** 殴り込みの出撃の data（艇の装備 → 駆逐艦の補強の順に当てる。どちらも無ければ base そのもの＝世界は 1 ビットも同じ） */
export function raidSortieData(base: GameData, gear: readonly string[], upgrades: readonly string[]): GameData {
  return applyRaidUpgrades(applyRaidGear(base, gear), upgrades);
}
