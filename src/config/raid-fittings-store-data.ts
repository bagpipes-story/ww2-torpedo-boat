// 殴り込みの艦級ごとの追加装備 15 品（v0.13.9。ユーザーの要望 2026-12-24「また、駆逐艦、軽巡、重巡、戦艦、水上母艦の追加装備を各３つ足してそれぞれ５つの追加装備があるようにしてください」）の
// 効き（data/store.json の allies の effect）の読み出しと検査＝V-S8 の続き（前の 6 形は config/raid-store-data。そこから呼ばれる）。範囲は今の data の値に照らす＝買った段が必ず今より強い。
// 範囲と向きは設計の既定（ユーザー未確認）。守るユーザーの決め: 応急電源の keep は 1 に届かない（U-A28「中破と大破は速力と砲撃力に影響」）・九三式の本数は 1 つの艦級の 1 本の鎖だけが持つ。
// window を読まない（tests と scripts から読める）。確保は読む時だけ（Boot と出撃の前の 1 回）。
import type { RaidAlly } from '../core/raid-allies';
import type { RaidFittingEffect } from '../core/raid-ally-effects';
import type { RaidRules } from '../core/raid-data';
import { RAID_DUAL_GUN_ID } from '../core/raid-fittings';
import { RAID_TORPEDO_HITS_MAX, type RaidTierId } from '../core/raid-refit';

type Rec = Record<string, unknown>;

/** 効きの形ごとの鍵（kind を除く） */
export const FITTING_EFFECT_KEYS: Readonly<Record<RaidFittingEffect['kind'], readonly string[]>> = {
  ally_sonar: ['hear_m'], ally_cic: ['gun_id', 'factor', 'spread_deg'], ally_warhead: ['factor'],
  ally_flashless: ['factor'], ally_star_shell: ['factor'], ally_gun_reach: ['gun_id', 'add_m'],
  ally_ready_ammo: ['gun_id', 'factor'], ally_pump: ['pct_per_min'], ally_ship_aa: ['range_m'],
  ally_torpedo_hits: ['hits'], ally_second_battery: ['mounts'], ally_power: ['keep'],
  ally_cat_radar: ['launch_s', 'speed_mps'], ally_cat_call: ['every_s'], ally_cat_bomb: ['damage'],
};

export function isFittingKind(k: string): k is RaidFittingEffect['kind'] {
  return Object.prototype.hasOwnProperty.call(FITTING_EFFECT_KEYS, k);
}

/** 読む時に要る物（呼ぶ側＝config/raid-store-data が渡す） */
export interface FittingEffectInput {
  readonly rules: RaidRules;
  readonly tier: RaidTierId;
  /** その艦級の記録の砲 1 つ（無ければ V-S8 で止まる）と、砲の全部 */
  readonly gun: (gunId: unknown) => Rec;
  readonly guns: readonly Rec[];
  /** V-S8 の例外（鍵を名指す日本語） */
  readonly bad: (msg: string) => never;
}

/** 追加装備の効き 1 つ（at は「allies.<id>.effect」。鍵の余りと欠けは呼ぶ側が見る） */
export function readFittingEffect(raw: Rec, k: RaidFittingEffect['kind'], at: string, o: FittingEffectInput): RaidFittingEffect {
  const { rules, tier, bad } = o;
  const al = rules.allies;
  const num = (key: string, ok: (v: number) => boolean, want: string): number => {
    const v = raw[key];
    return typeof v === 'number' && Number.isFinite(v) && ok(v) ? v : bad(`${at}.${key} は ${want}（${String(v)}）`);
  };
  const int = (key: string, ok: (v: number) => boolean, want: string): number => num(key, (v) => Number.isInteger(v) && ok(v), `${want}の整数`);
  const gunId = (): string => {
    o.gun(raw['gun_id']);
    return raw['gun_id'] as string;
  };
  const bc = al.refits.blackCat;
  switch (k) {
    case 'ally_sonar':
      return { kind: k, hearM: int('hear_m', (v) => v >= 200 && v <= 5000, '200〜5,000 m ') };
    case 'ally_cic': {
      const disp = o.gun(raw['gun_id'])['dispersion_m'] as number;
      return {
        kind: k, gunId: gunId(),
        factor: num('factor', (f) => f > 0 && f < 1 && Math.round(disp * f) < disp, `0 より大きく 1 より小さく、dispersion_m（${disp}）× factor の四捨五入が dispersion_m より小さい`),
        spreadDeg: num('spread_deg', (v) => v > 0 && v < al.torpedoSpreadDeg, `0 より大きく今の allies.torpedo_spread_deg（${al.torpedoSpreadDeg}）より狭い`),
      };
    }
    case 'ally_warhead':
      return { kind: k, factor: num('factor', (f) => f > 1 && f <= 4 && Number.isInteger(f * 4), '1 より大きく 4 以下の 0.25 の倍数（端数を割り切れる数で持ち越す）') };
    case 'ally_flashless':
    case 'ally_star_shell':
      return { kind: k, factor: num('factor', (f) => f >= 0.3 && f < 1, '0.3 以上 1 未満') };
    case 'ally_gun_reach': {
      const id = gunId();
      if (tier === 'dd' || tier === 'av') return bad(`${at} は軽巡・重巡・戦艦の段だけ（${tier} に砲を撃つ距離 gun_range_m が無い）`);
      const range = al.refits[tier].gunRangeM;
      const now = o.gun(id)['effective_night_m'] as number;
      const addM = int('add_m', (v) => v > 0, '正');
      for (const g of o.guns) if (!((g['effective_night_m'] as number) + addM <= (g['range_m'] as number))) bad(`${at}.add_m（${addM}）を足した ${String(g['id'])} の effective_night_m が砲の射程 range_m（${String(g['range_m'])}）を超える`);
      if (!(now <= range)) bad(`${at}: ${id} の effective_night_m（${now}）は allies.refits.${tier}.gun_range_m（${range}）以下（延ばした分だけ撃てる）`);
      return { kind: k, gunId: id, addM };
    }
    case 'ally_ready_ammo':
      return { kind: k, gunId: gunId(), factor: num('factor', (f) => f > 1 && f <= 3, '1 より大きく 3 以下（毎分の発の倍率）') };
    case 'ally_pump':
      return { kind: k, pctPerMin: num('pct_per_min', (v) => v > 0 && v <= 60, '0 より大きく 60 以下（毎分直る船体の %）') };
    case 'ally_ship_aa': {
      const max = o.gun(RAID_DUAL_GUN_ID)['range_m'] as number;
      return { kind: k, rangeM: int('range_m', (v) => v >= 500 && v <= max, `500 m 以上で ${RAID_DUAL_GUN_ID} の射程（${max}）以下`) };
    }
    case 'ally_torpedo_hits': {
      const now = tier === 'dd' ? RAID_TORPEDO_HITS_MAX : al.refits[tier].torpedoHitsToSink; // 駆逐艦は九三式 1 本で沈むまま（置けない）
      return { kind: k, hits: int('hits', (v) => v > now && v <= RAID_TORPEDO_HITS_MAX, `今の allies.refits.${tier}.torpedo_hits_to_sink（${now}）より多く ${RAID_TORPEDO_HITS_MAX} 以下`) };
    }
    case 'ally_second_battery': {
      const max = o.gun(RAID_DUAL_GUN_ID)['count'] as number;
      return { kind: k, mounts: int('mounts', (v) => v >= 1 && v <= max, `1〜${max}（記録の ${RAID_DUAL_GUN_ID} の数）`) };
    }
    case 'ally_power':
      return { kind: k, keep: num('keep', (v) => v > 0 && v < 1, '0 より大きく 1 未満（傷みは必ず残る＝ユーザーの決め U-A28）') };
    case 'ally_cat_radar':
      return {
        kind: k, launchS: num('launch_s', (v) => v >= 0 && v < bc.launchS, `0 以上で今の black_cat.launch_s（${bc.launchS}）より早い`),
        speedMps: num('speed_mps', (v) => v > bc.speedMps && v <= 80, `今の black_cat.speed_mps（${bc.speedMps}）より速く 80 以下`),
      };
    case 'ally_cat_call':
      return { kind: k, everyS: num('every_s', (v) => v > bc.distractS && v <= 600, `black_cat.distract_s（${bc.distractS}）より長く 600 以下`) };
    case 'ally_cat_bomb':
      return { kind: k, damage: num('damage', (v) => v > bc.bombDamage && v <= 500, `今の black_cat.bomb_damage（${bc.bombDamage}）より大きく 500 以下`) };
  }
}

/**
 * 鎖ごとの検査の続き（V-S8）: 2 つの値を持つ段は 2 つとも 1 つ前の段より強い（CIC の扇は狭く・対水上レーダーの速さは速く）。九三式の本数 hits の鎖がある艦級は、応急修理の段に
 * torpedo_hits_to_sink を置かない（どちらも allies.refits.<段>.torpedo_hits_to_sink を替える＝後に当てた方だけが残る）
 */
export function checkFittingChains(chains: readonly (readonly RaidAlly[])[], bad: (msg: string) => never): void {
  for (const chain of chains) {
    for (let k = 1; k < chain.length; k++) {
      const e = chain[k]!.effect!;
      const p = chain[k - 1]!.effect!;
      if (e.kind === 'ally_cic' && p.kind === 'ally_cic' && !(e.spreadDeg < p.spreadDeg)) bad(`allies.${chain[k]!.id}.effect.spread_deg（${e.spreadDeg}）は 1 つ前の段の ${p.spreadDeg} より狭い`);
      if (e.kind === 'ally_cat_radar' && p.kind === 'ally_cat_radar' && !(e.speedMps > p.speedMps)) bad(`allies.${chain[k]!.id}.effect.speed_mps（${e.speedMps}）は 1 つ前の段の ${p.speedMps} より速い`);
    }
    if (chain[0]!.effect!.kind !== 'ally_torpedo_hits') continue;
    const repair = chains.find((c) => c[0]!.tier === chain[0]!.tier && c[0]!.effect!.kind === 'ally_hull_factor');
    const both = repair?.find((u) => u.effect!.kind === 'ally_hull_factor' && 'torpedoHitsToSink' in u.effect!);
    if (both) bad(`allies.${both.id}.effect.torpedo_hits_to_sink は ${chain[0]!.id} の鎖と重なる（九三式の本数は 1 つの艦級の 1 本の鎖だけが持つ）`);
  }
}
