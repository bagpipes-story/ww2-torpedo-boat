// 殴り込みの魚雷艇の補強（v0.14.0。core/raid-boat-effects の 5 形）を出撃の data の写しに当てる。ユーザーの要望「シナリオ購入分はシナリオでのみ装備可能。殴り込みはまた新しく購入」＝
// 任務の装備（data/store.json の items）は殴り込みに効かず、殴り込みの品（allies の tier pt）は任務に効かない。買った段は全部の隊のどの艇にも効く（効くのは鎖ごとに一番上の段だけ）。
// 当てる所: 艇の記録（raid.json の player.boat_id の boats.json）の機関・煙幕・船体／raid.json の player の魚雷の型 torpedo_id と煙の玉の数 smoke_pool／雷速を替える段だけ魚雷の記録（torpedoes.json）／
// ロケット弾は raid.json の player.rockets の斉射の数と止まる秒（撃つ規則は core/raid-rocket-step。距離・弾・冷却は raid.json の値のまま）。
// 機関と煙幕の直し方は任務の装備と同じ関数（config/custom-loadout の boatWithStoreEffect）＝Lv1 の夜は、前の版で任務の機関の整備・大型煙幕・Mk 13 を積んだ夜と 1 ビットも同じ。
// base は書き換えない（copy-on-write。替えない記録は同じ物）。window を読まない（tests と scripts から読める）。呼ぶのは出撃の時とストアの画面の create だけ。
import { boatWithStoreEffect } from './custom-loadout';
import { getBoatDamageParams, getBoatRecord, getBoatSmokeParams, getTorpedoRecord, type GameData } from './game-data';
import type { RaidAlly } from '../core/raid-allies';
import { isRaidBoatEffect, type RaidBoatEffect } from '../core/raid-boat-effects';
import type { RaidRules } from '../core/raid-data';

type Rec = Record<string, unknown>;

/** 魚雷の型の既定の速さの雷速 kt */
export function torpedoDefaultSpeedKt(data: GameData, torpedoId: string): number {
  const t = getTorpedoRecord(data, torpedoId);
  return t.settings[t.default_setting]!.speed_kt;
}

/** 今（買っていない夜）の値: 最大速力 kt・煙幕を張る秒・雷速 kt・船体の HP。買うまで無い働き（ロケット弾）は null＝画面は前の値と矢印を出さない */
export function raidBoatUpgradeBase(data: GameData, rules: RaidRules, e: RaidBoatEffect): number | null {
  const pl = rules.player;
  switch (e.kind) {
    case 'pt_engine':
      return getBoatRecord(data, pl.boatId).speed_max_kt;
    case 'pt_smoke':
      return getBoatSmokeParams(data, pl.boatId)!.durationS;
    case 'pt_torpedo':
      return torpedoDefaultSpeedKt(data, pl.torpedoId);
    case 'pt_hull':
      return getBoatDamageParams(data, pl.boatId).maxHp;
    case 'pt_rocket':
      return null;
  }
}

/** 段の値（上と同じ単位。ロケット弾は 1 夜の斉射の数） */
export function raidBoatUpgradeValue(data: GameData, rules: RaidRules, e: RaidBoatEffect): number {
  switch (e.kind) {
    case 'pt_engine':
      return raidBoatUpgradeBase(data, rules, e)! + e.speedAddKt;
    case 'pt_smoke':
      return e.durationS;
    case 'pt_torpedo':
      return e.speedKt > 0 ? e.speedKt : torpedoDefaultSpeedKt(data, e.torpedoId);
    case 'pt_hull':
      return e.hullHp;
    case 'pt_rocket':
      return e.salvos;
  }
}

/** 2 つ目の数の今の値と段の値（煙幕＝次に張れるまでの秒〔短いほど良い〕・ロケット弾＝敵の砲と探照灯が止まる秒）。無い形は null（どちらも） */
export function raidBoatUpgradeSecondBase(data: GameData, rules: RaidRules, e: RaidBoatEffect): number | null {
  return e.kind === 'pt_smoke' ? getBoatSmokeParams(data, rules.player.boatId)!.cooldownS : null;
}
export function raidBoatUpgradeSecondValue(e: RaidBoatEffect): number | null {
  return e.kind === 'pt_smoke' ? e.cooldownS : e.kind === 'pt_rocket' ? e.suppressS : null;
}

/** 魚雷艇の補強を当てた data（ups に魚雷艇の補強が無ければ d そのもの＝世界は 1 ビットも同じ）。効きの形ごとに一番強い段だけ（ups は表の順＝後の段ほど強い。V-S8） */
export function applyRaidBoatUpgrades(d: GameData, ups: readonly RaidAlly[]): GameData {
  const top = new Map<RaidBoatEffect['kind'], RaidBoatEffect>();
  for (const u of ups) if (u.effect && isRaidBoatEffect(u.effect)) top.set(u.effect.kind, u.effect);
  if (top.size === 0) return d;
  const raid0 = d.raid as unknown as Rec;
  const player0 = raid0['player'] as Rec;
  const player: Rec = { ...player0 };
  const boatId = player0['boat_id'] as string;
  const b0 = (d.boats.boats as readonly Rec[]).find((b) => b['id'] === boatId)!;
  let boat = b0;
  let torpedoes = d.torpedoes;
  for (const e of top.values()) {
    switch (e.kind) {
      case 'pt_engine':
        boat = boatWithStoreEffect(boat, { kind: 'boat_engine', speedAddKt: e.speedAddKt, accelFactor: e.accelFactor });
        break;
      case 'pt_smoke':
        boat = boatWithStoreEffect(boat, { kind: 'boat_smoke', durationS: e.durationS, cooldownS: e.cooldownS });
        if (e.puffPool > 0) player['smoke_pool'] = e.puffPool;
        break;
      case 'pt_torpedo':
        player['torpedo_id'] = e.torpedoId;
        if (e.speedKt > 0) torpedoes = withTorpedoSpeed(torpedoes, e.torpedoId, e.speedKt);
        break;
      case 'pt_hull':
        boat = { ...boat, hull_hp: e.hullHp };
        break;
      case 'pt_rocket':
        player['rockets'] = { ...(player['rockets'] as Rec), salvos: e.salvos, suppress_s: e.suppressS };
        break;
    }
  }
  const boats = boat === b0 ? d.boats : { ...d.boats, boats: (d.boats.boats as readonly Rec[]).map((b) => (b === b0 ? boat : b)) };
  return { ...d, boats, torpedoes, raid: { ...raid0, player } } as unknown as GameData;
}

/** 魚雷の記録の既定の速さの雷速だけを替えた写し（射程・信頼性・雷跡は同じ。ほかの型は同じ物） */
function withTorpedoSpeed(t: GameData['torpedoes'], id: string, speedKt: number): GameData['torpedoes'] {
  const list = (t.torpedoes as readonly Rec[]).map((r) => {
    if (r['id'] !== id) return r;
    const k = r['default_setting'] as number;
    return { ...r, settings: (r['settings'] as readonly Rec[]).map((s, i) => (i === k ? { ...s, speed_kt: speedKt } : s)) };
  });
  return { ...t, torpedoes: list } as unknown as GameData['torpedoes'];
}
