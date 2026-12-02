// 輸送船の近くの機銃（v0.9.1 IP2。実機 2 回目のユーザーの要望 2026-12-01「輸送船も7.7mか12.7m機銃くらい少しは積んでますよね。…300m以内に入ると機銃で応戦してくるようにしてください。（ただし貧弱）」）
// の data の読み出し: enemies.json の記録の close_guns（砲の記録の配列＝core/gunnery の isGunDataRecord と同じ形＋min_dispersion_m＝散布の最小半径）と source。V-G2: 1 つ以上・有効射程は正。
// 近くの機銃は照らされていなくても、艦が艇を見つけていて煙幕に遮られていなければ撃つ（core/gunnery の firesWhenSighted）。煙幕への乱射はしない（core/smoke-barrage）。
// world-enemies が敵の輸送船（隊の輸送船＝us_02・us_06）の砲にだけ足す（setup の transport.gunnery は今のまま＝setup の snapshot は変わらない。jp_04 の味方の輸送船は寸法しか読まない）。
// window を読まない（tests と scripts の node から読める）。
import { gunParamsFromData, isGunDataRecord, type GunneryParams, type GunParams } from '../core/gunnery';
import type { GameData } from './game-data';

/** 記録の close_guns を砲の params に（無い記録は []）。壊れていれば例外（起動時に分かる） */
export function getTransportCloseGuns(data: GameData, enemyId: string): GunParams[] {
  const rec = data.enemies.enemies.find((e) => e.id === enemyId) as Record<string, unknown> | undefined;
  const raw = rec?.['close_guns'];
  if (raw === undefined) return [];
  const bad = (msg: string): never => {
    throw new Error(`enemies.json の ${enemyId}.close_guns: ${msg}（V-G2。config/transport-mg-data）`);
  };
  if (!Array.isArray(raw) || raw.length === 0) return bad('1 つ以上の砲の記録の配列');
  return raw.map((g, k) => {
    if (!isGunDataRecord(g)) return bad(`${k} 番目は砲の記録（id・count・effective_night_m・rof_per_min・damage・shell_speed_mps・dispersion_m・splash_radius_m・fire_chance・engine_damage_chance）`);
    if (!(g.effective_night_m > 0 && g.count >= 1 && g.rof_per_min > 0)) bad(`${g.id}: effective_night_m・rof_per_min は正、count は 1 以上`);
    const src = (g as unknown as Record<string, unknown>)['source'];
    if (typeof src !== 'string' || !src.startsWith('design')) bad(`${g.id}: source は design で始める`);
    const md = (g as unknown as Record<string, unknown>)['min_dispersion_m'];
    if (!(typeof md === 'number' && md >= 0)) bad(`${g.id}: min_dispersion_m は 0 以上（近くでの散布の円の最小半径 m）`);
    return { ...gunParamsFromData(g), firesWhenSighted: true as const, minDispersionM: md as number };
  });
}

/** 輸送船の砲に近くの機銃を後ろに足した写し（足す物が無ければ t そのもの＝今の世界） */
export function withCloseGuns<T extends { readonly gunnery: GunneryParams }>(t: T, close: readonly GunParams[]): T {
  if (close.length === 0) return t;
  return { ...t, gunnery: { ...t.gunnery, guns: [...t.gunnery.guns, ...close] } };
}
