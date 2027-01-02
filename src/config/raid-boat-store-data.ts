// 殴り込みの魚雷艇の補強（v0.14.0。data/store.json の allies の tier pt）の効きの読み出しと検査＝V-S8 の続き（艦級の形は config/raid-store-data・raid-fittings-store-data。そこから呼ばれる）。
// 範囲は今の data の値に照らす＝買った段が必ず今より強い。煙の玉の数 puff_pool は、置いた段ではその段の張り方で同時に残る玉の上限（smokePuffsPeak）以上
// （足りないと古い玉から早く消える。買っていない夜と最初の段は raid.json の player.smoke_pool のまま＝前の版の夜と 1 ビットも同じ）。
// window を読まない（tests と scripts から読める）。確保は読む時だけ（Boot と出撃の前の 1 回）。
import { getBoatDamageParams, getBoatSmokeParams, type GameData } from './game-data';
import { torpedoDefaultSpeedKt } from './raid-boat-upgrades';
import type { RaidAlly } from '../core/raid-allies';
import type { RaidBoatEffect, RaidBoatEffectKind } from '../core/raid-boat-effects';
import type { RaidRules } from '../core/raid-data';
import { RAID_ROCKET_SALVOS_MAX } from '../core/raid-rockets';

type Rec = Record<string, unknown>;

/** 効きの形ごとの鍵（kind を除く。optional は無くてもよい鍵） */
export const BOAT_EFFECT_KEYS: Readonly<Record<RaidBoatEffectKind, readonly string[]>> = {
  pt_engine: ['speed_add_kt', 'accel_factor'], pt_smoke: ['duration_s', 'cooldown_s'], pt_torpedo: ['torpedo_id'], pt_hull: ['hull_hp'], pt_rocket: ['salvos', 'suppress_s'],
};
const BOAT_EFFECT_OPTIONAL: Readonly<Partial<Record<RaidBoatEffectKind, string>>> = { pt_smoke: 'puff_pool', pt_torpedo: 'speed_kt' };
/** raw にある、無くてもよい鍵 */
export function boatEffectOptional(raw: Rec, k: RaidBoatEffectKind): readonly string[] {
  const o = BOAT_EFFECT_OPTIONAL[k];
  return o !== undefined && o in raw ? [o] : [];
}

/** 張る durationS 秒・張り始めから次まで cooldownS 秒を繰り返す時、寿命 lifetimeS の玉が同時に残る数の上限（玉は intervalS おき・張り始めと終わりの 1 つずつを多めに数える） */
export function smokePuffsPeak(durationS: number, cooldownS: number, intervalS: number, lifetimeS: number): number {
  const per = Math.floor(durationS / intervalS) + 1;
  const full = Math.floor(lifetimeS / cooldownS);
  return full * per + Math.min(per, Math.floor((lifetimeS - full * cooldownS) / intervalS) + 1);
}

/** 魚雷艇の補強の効き 1 つ（at は「allies.<id>.effect」。鍵の余りと欠けは呼ぶ側が見る） */
export function readBoatEffect(data: GameData, rules: RaidRules, raw: Rec, k: RaidBoatEffectKind, at: string, bad: (msg: string) => never): RaidBoatEffect {
  const num = (key: string, ok: (v: number) => boolean, want: string): number => {
    const v = raw[key];
    return typeof v === 'number' && Number.isFinite(v) && ok(v) ? v : bad(`${at}.${key} は ${want}（${String(v)}）`);
  };
  const int = (key: string, ok: (v: number) => boolean, want: string): number => num(key, (v) => Number.isInteger(v) && ok(v), `${want}の整数`);
  const pl = rules.player;
  switch (k) {
    case 'pt_engine':
      return { kind: k, speedAddKt: num('speed_add_kt', (v) => v > 0 && v <= 12, '0 より大きく 12 以下（足す kt）'), accelFactor: num('accel_factor', (v) => v >= 1 && v <= 2, '1 以上 2 以下') };
    case 'pt_smoke': {
      const now = getBoatSmokeParams(data, pl.boatId) ?? bad(`${at}: ${pl.boatId} に煙幕が無い`);
      const durationS = num('duration_s', (v) => v > now.durationS && v <= 30, `今の smoke.duration_s（${now.durationS}）より長く 30 以下`);
      const cooldownS = num('cooldown_s', (v) => v >= durationS && v < now.cooldownS, `duration_s（${durationS}）以上で今の smoke.cooldown_s（${now.cooldownS}）より短い`);
      const peak = smokePuffsPeak(durationS, cooldownS, now.puffIntervalS, now.puffLifetimeS);
      const puffPool = 'puff_pool' in raw ? int('puff_pool', (v) => v >= peak && v > pl.smokePool && v <= 256, `今の player.smoke_pool（${pl.smokePool}）より多く、同時に残る玉の上限 ${peak} 以上 256 以下`) : 0;
      return { kind: k, durationS, cooldownS, puffPool };
    }
    case 'pt_torpedo': {
      const id = raw['torpedo_id'];
      if (!(data.torpedoes.torpedoes as readonly { readonly id: string }[]).some((t) => t.id === id)) bad(`${at}.torpedo_id（${String(id)}）は torpedoes.json の型`);
      const own = torpedoDefaultSpeedKt(data, id as string);
      if (!(own > torpedoDefaultSpeedKt(data, pl.torpedoId))) bad(`${at}.torpedo_id（${String(id)}）の雷速（${own} kt）は今の ${pl.torpedoId} より速い`);
      return { kind: k, torpedoId: id as string, speedKt: 'speed_kt' in raw ? num('speed_kt', (v) => v > own && v <= 60, `型の雷速（${own} kt）より速く 60 以下`) : 0 };
    }
    case 'pt_hull': {
      const now = getBoatDamageParams(data, pl.boatId).maxHp;
      return { kind: k, hullHp: int('hull_hp', (v) => v > now && v <= 1000, `今の hull_hp（${now}）より多く 1,000 以下`) };
    }
    case 'pt_rocket':
      return { kind: k, salvos: int('salvos', (v) => v >= 1 && v <= RAID_ROCKET_SALVOS_MAX, `1〜${RAID_ROCKET_SALVOS_MAX}`), suppressS: num('suppress_s', (v) => v > 0 && v <= 60, '0 より大きく 60 以下') };
  }
}

/** 鎖ごとの検査の続き（V-S8）: 2 つ目の値は 1 つ前の段より弱くならない（加速・次の煙幕までの秒・煙の玉の数・敵の砲が止まる秒）・魚雷の型は鎖で同じ（効くのは一番上の段だけ） */
export function checkBoatChain(chain: readonly RaidAlly[], bad: (msg: string) => never): void {
  for (let k = 1; k < chain.length; k++) {
    const u = chain[k]!;
    const e = u.effect!;
    const p = chain[k - 1]!.effect!;
    const at = `allies.${u.id}.effect`;
    if (e.kind === 'pt_engine' && p.kind === 'pt_engine' && !(e.accelFactor >= p.accelFactor)) bad(`${at}.accel_factor（${e.accelFactor}）は 1 つ前の段の ${p.accelFactor} 以上`);
    if (e.kind === 'pt_smoke' && p.kind === 'pt_smoke' && !(e.cooldownS <= p.cooldownS && e.puffPool >= p.puffPool)) bad(`${at} の cooldown_s（${e.cooldownS}）と puff_pool（${e.puffPool}）は 1 つ前の段（${p.cooldownS}・${p.puffPool}）より弱くしない`);
    if (e.kind === 'pt_torpedo' && p.kind === 'pt_torpedo' && e.torpedoId !== p.torpedoId) bad(`${at}.torpedo_id は鎖の最初の段と同じ ${p.torpedoId}（${e.torpedoId}）`);
    if (e.kind === 'pt_rocket' && p.kind === 'pt_rocket' && !(e.suppressS >= p.suppressS)) bad(`${at}.suppress_s（${e.suppressS}）は 1 つ前の段の ${p.suppressS} 以上`);
  }
}
