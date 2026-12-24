// ストアの「艇の装備」の品の効きの数（v0.13.7）: 前 → 後 を data（艇・魚雷・レーダー・品の effect）から組む。文に書かず数の升で見せる（説明の文はそのまま下に出る）。
// 「前」は、品の付く艇（魚雷は積み替える任務の魚雷）の値がみな同じ時だけ出す。悪くなる値（Mk 13 の射程）は loss＝隠さない。新しい effect.kind はここに case を足すまで型検査を通らない。
// Phaser も DOM を読む config も使わない（tests が node で読む）。英語は ui/store-gains-en（同じ数・名と単位だけ替わる）。確保は呼ぶ時だけ（品を選んだ時）。
import { getTorpedoRecord, type GameData } from '../config/game-data';
import { effectiveStoreItems } from '../config/custom-loadout';
import { getStoreCatalogue, pathValue } from '../config/store-data';
import { getRadarData } from '../config/radar-mission-data';
import { STORE_BOAT_IDS, STORE_GAIN_JA, type StoreBoatId, type StoreGainKey } from '../config/store-gear-config';
import type { StoreItem } from '../core/store';

/** 効きの数の 1 升（ui/store-stat-row が描く）。from が null なら後の値だけ。less は小さいほど良い・loss は悪くなる値 */
export interface StoreStat {
  readonly label: string;
  readonly from: number | null;
  readonly to: number | string;
  readonly unit: string;
  readonly prefix?: '×';
  readonly digits?: number;
  readonly less?: boolean;
  readonly loss?: boolean;
}
/** 言語に依らない 1 升（名と単位は表から） */
export interface StoreGain extends Omit<StoreStat, 'label' | 'unit'> {
  readonly key: StoreGainKey;
}

type Rec = Record<string, unknown>;

/** 値がみな同じ数ならその数（違うか無ければ null） */
function agreed(values: readonly unknown[]): number | null {
  const v = values[0];
  return typeof v === 'number' && values.every((x) => x === v) ? v : null;
}

/** 魚雷の記録の雷速・射程・不発の % */
function torpedoValues(data: GameData, id: string): { kt: number; m: number; dud: number } {
  const t = getTorpedoRecord(data, id);
  const s = t.settings[t.default_setting]!;
  return { kt: s.speed_kt, m: s.range_m, dud: Math.round(t.reliability.dud * 1000) / 10 };
}

/** 品の効きの数（data の値だけ。言語に依らない） */
export function storeGainParts(data: GameData, item: StoreItem): StoreGain[] {
  const boats = (data.boats.boats as readonly Rec[]).filter((b) => item.boats.includes(b['id'] as string));
  const now = (path: string): number | null => agreed(boats.map((b) => pathValue(b, path)));
  const e = item.effect;
  switch (e.kind) {
    case 'mission_torpedo': {
      const after = torpedoValues(data, e.torpedoId);
      const missions = (data.missionsSeed.missions as readonly Rec[]).filter((m) => effectiveStoreItems(data, m['id'] as string, [item.id]).length > 0);
      const ids = missions.map((m) => m['torpedo_type'] as string);
      const was = ids.length > 0 && ids.every((x) => x === ids[0]) ? torpedoValues(data, ids[0]!) : null;
      return [
        { key: 'speed', from: was?.kt ?? null, to: after.kt, ...(was && after.kt < was.kt ? { loss: true } : {}) },
        { key: 'duds', from: was?.dud ?? null, to: after.dud, less: true, ...(was && after.dud > was.dud ? { loss: true } : {}) },
        { key: 'range', from: was?.m ?? null, to: after.m, ...(was && after.m < was.m ? { loss: true } : {}) },
      ];
    }
    case 'boat_torpedo_count':
      return [{ key: 'torpedoes', from: now('torpedoes.count'), to: e.count }];
    case 'boat_gun_heavy': {
      // 重い砲の組の無い艇だけの品は 0 → 75（弾倉も前 → 後）。艇で違う品は足す数だけ
      const none = boats.every((b) => !((pathValue(b, 'gun_battery.groups') as readonly Rec[]).some((g) => (g['damage'] as number) >= e.group.damage)));
      const rounds = now('gun_battery.magazine.rounds');
      return none && rounds !== null
        ? [{ key: 'heavy', from: 0, to: e.group.roundsPerMin }, { key: 'magazine', from: rounds, to: rounds + e.magazineAdd }]
        : [{ key: 'heavy', from: null, to: `+${e.group.roundsPerMin}` }, { key: 'magazine', from: null, to: `+${e.magazineAdd}` }];
    }
    case 'mission_fuel_factor':
      return [{ key: 'fuel', from: 1, to: e.factor, prefix: '×' }];
    case 'boat_engine': {
      const top = now('speed_max_kt');
      return [
        top === null ? { key: 'top', from: null, to: `+${e.speedAddKt}` } : { key: 'top', from: top, to: top + e.speedAddKt },
        { key: 'accel', from: 1, to: e.accelFactor, prefix: '×' },
      ];
    }
    case 'boat_smoke':
      return [
        { key: 'smoke', from: now('smoke.duration_s'), to: e.durationS },
        { key: 'recharge', from: now('smoke.cooldown_s'), to: e.cooldownS, less: true },
      ];
    case 'mission_radar': {
      const r = getRadarData(data).models[e.model]!; // 型は Boot の V-S2 で radar.models にある
      return [{ key: 'ship', from: null, to: r.ship_range_m }, { key: 'sweep', from: null, to: r.sweep_s }];
    }
    case 'boat_crew':
      return [
        { key: 'reload', from: now('gun_battery.magazine.reload_s'), to: e.reloadS, digits: 1, less: true },
        { key: 'douse', from: now('damage.extinguish_hold_s'), to: e.extinguishHoldS, less: true },
      ];
  }
}

/** 名と単位を付ける（表は言語ごと） */
export function storeStatsWith(parts: readonly StoreGain[], words: Readonly<Record<StoreGainKey, readonly [label: string, unit: string]>>): StoreStat[] {
  return parts.map(({ key, ...v }) => ({ label: words[key][0], unit: words[key][1], ...v }));
}

/** 品の効きの数（日本語） */
export function storeGains(data: GameData, item: StoreItem): StoreStat[] {
  return storeStatsWith(storeGainParts(data, item), STORE_GAIN_JA);
}

/** 米の艇に乗る任務（任務の選択画面と同じ順）と、その画面の番号（missions_seed の order。us_05 は 6 番目＝id の数と違う） */
export function storeGearMissions(data: GameData): { id: string; no: number }[] {
  const missions = data.missionsSeed.missions as readonly Rec[];
  const open = getStoreCatalogue(data).openMissionIds;
  return missions
    .filter((m) => open.includes(m['id'] as string) && (STORE_BOAT_IDS as readonly unknown[]).includes(m['player_boat']))
    .map((m) => ({ id: m['id'] as string, no: m['order'] as number }))
    .sort((a, b) => a.no - b.no);
}
/** 任務の升: 絵と番号を並べ、効く任務だけを灯す */
export function storeWorkCells(data: GameData, item: StoreItem): { id: string; no: number; works: boolean }[] {
  return storeGearMissions(data).map((m) => ({ ...m, works: effectiveStoreItems(data, m.id, [item.id]).length > 0 }));
}

/** 積める艇の升 */
export function storeFitCells(item: Pick<StoreItem, 'boats'>): { id: StoreBoatId; fits: boolean }[] {
  return STORE_BOAT_IDS.map((id) => ({ id, fits: item.boats.includes(id) }));
}
