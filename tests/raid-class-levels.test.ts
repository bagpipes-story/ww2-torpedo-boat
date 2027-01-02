// v0.13.1 IP3 の見直し: 艦級の補強 34 品（軽巡 速射・重巡 超重量弾・戦艦 射撃レーダー・水上機母艦 搭載機数と、どの艦級も応急修理。ユーザーの決め U-A22・U-A23）の説明の数
// （日本語の desc_ja と英語の表 i18n/en/store-raid）が data から計算した数と同じか（tests/raid-dd-levels の艦級版）。
// 段 k の「前 → 今」: 前は Lv1 なら補強の無い値（config/raid-class-upgrades の raidUpgradeBase）・Lv2 からは 1 つ前の段の値（raidUpgradeValue）、今はその段の値。
// 数の書き方は formatPoints（毎分の発だけは formatFactor＝小数を丸めない）。英語の数も日本語の字でなく data の値と比べる（表の字を写し違えても通らない）。
// 応急修理の「九三式は今と同じく N 本で沈む」は raid.json の allies.refits.<段>.torpedo_hits_to_sink。値は出撃の写し（raidSortieData）の値とも同じ。
// v0.13.1 IP3-3b（ユーザーの決め U-A25）: 段の effect.torpedo_hits_to_sink が本数を増やす段は「九三式は N 本で沈む（Lv{k-1} までは M 本）」（英語 It now takes N … (Lv{k-1}: M)）。
import { describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import { raidTierRecordId, raidUpgradeBase, raidUpgradeValue } from '../src/config/raid-class-upgrades';
import { getRaidRules, raidHullHp } from '../src/config/raid-data';
import { raidSortieData } from '../src/config/raid-loadout';
import { raidUpgradeChains, type RaidAlly } from '../src/core/raid-allies';
import { NBSP } from '../src/i18n/en/format';
import { RAID_ALLY_EN } from '../src/i18n/en/store';
import { formatFactor, formatPoints } from '../src/ui/store-texts';
import { ALLIES, RULES, gunOf, isFit } from './raid-class-kit';

type Kind = NonNullable<RaidAlly['effect']>['kind'];
/** 説明の括弧の中の「前 → 今」の頭と尾（日本語・英語。data/store.json の desc_ja と i18n/en/store-raid の DESC と同じ形） */
const AROUND: Partial<Record<Kind, { ja: [string, string]; en: [string, string] }>> = {
  ally_hull_factor: { ja: ['', '）'], en: ['', ')'] },
  ally_gun_rate: { ja: ['毎分 ', ' 発/門）'], en: ['', ' rounds/min per gun)'] },
  ally_gun_damage: { ja: ['威力 ', '）'], en: ['damage ', ')'] },
  ally_gun_dispersion: { ja: ['散布 ', ' m）'], en: ['spread ', `${NBSP}m)`] },
  ally_black_cats: { ja: ['', ' 機。'], en: ['', ', launched closer'] },
};
const fmt = (kind: Kind, v: number): string => (kind === 'ally_gun_rate' ? formatFactor(v) : formatPoints(v));
/** 前の 8 本（v0.13.9 の追加装備の説明の数は tests/raid-fittings-store・v0.14.0 の魚雷艇は tests/raid-boat-upgrades） */
const chains = raidUpgradeChains(ALLIES).filter((c) => c[0]!.tier !== null && c[0]!.tier !== 'dd' && !isFit(c[0]!));

/** 出撃の写しが当てる値（説明の数と同じでなければならない） */
function applied(a: RaidAlly): number {
  const d = raidSortieData(gameData, [a.id]);
  const e = a.effect!;
  const rec = raidTierRecordId(RULES, a.tier!);
  if (e.kind === 'ally_hull_factor') return raidHullHp(d, rec);
  if (e.kind === 'ally_black_cats') return getRaidRules(d).allies.refits.av.blackCats;
  if (e.kind === 'ally_torpedo_range') return getRaidRules(d).allies.litTorpedoRangeM;
  if (e.kind !== 'ally_gun_rate' && e.kind !== 'ally_gun_damage' && e.kind !== 'ally_gun_dispersion') throw new Error(`${a.id} は追加装備（tests/raid-fittings-store）`);
  const field = { ally_gun_rate: 'rof_per_min', ally_gun_damage: 'damage', ally_gun_dispersion: 'dispersion_m' }[e.kind];
  return gunOf(d, rec, e.gunId)[field] as number;
}

describe('艦級の補強の説明の数（v0.13.1 IP3。駆逐艦の段は tests/raid-dd-levels）', () => {
  it('鎖は 8 本・34 段（軽巡・重巡・戦艦・水上機母艦 × 特別の強化と応急修理）', () => {
    expect(chains.map((c) => [c[0]!.tier, c[0]!.effect!.kind, c.length])).toEqual([
      ['cl', 'ally_gun_rate', 3], ['cl', 'ally_hull_factor', 5], ['ca', 'ally_gun_damage', 3], ['ca', 'ally_hull_factor', 5],
      ['bb', 'ally_gun_dispersion', 3], ['bb', 'ally_hull_factor', 5], ['av', 'ally_black_cats', 5], ['av', 'ally_hull_factor', 5],
    ]);
    expect(chains.reduce((n, c) => n + c.length, 0)).toBe(34);
  });

  it('どの段も「前 → 今」は data から計算した数（日本語と英語）・前の段の名「Lv{k-1}」・値は出撃の写しと同じ', () => {
    for (const chain of chains) {
      chain.forEach((a, k) => {
        const e = a.effect!;
        const around = AROUND[e.kind]!;
        const prev = k === 0 ? raidUpgradeBase(gameData, RULES, a)! : raidUpgradeValue(gameData, RULES, chain[k - 1]!);
        const v = raidUpgradeValue(gameData, RULES, a);
        expect(applied(a), a.id).toBe(v);
        expect(v, a.id).not.toBe(prev); // 段ごとに値が替わる
        const span = `${fmt(e.kind, prev)} → ${fmt(e.kind, v)}`;
        const ja = `（${k === 0 ? '' : `Lv${k} の `}${around.ja[0]}${span}${around.ja[1]}`;
        const en = `(${k === 0 ? '' : `Lv${k} `}${around.en[0]}${span}${around.en[1]}`;
        expect(a.descJa, a.id).toContain(ja);
        expect(RAID_ALLY_EN[a.id]!.desc, a.id).toContain(en);
        // 「前 → 今」は説明に 1 回だけ（別の段の数を書いていない）
        expect(a.descJa.split(' → ').length - 1, a.id).toBe(1);
        expect(RAID_ALLY_EN[a.id]!.desc.split(' → ').length - 1, a.id).toBe(1);
      });
    }
  });

  it('応急修理: 元の倍率と、九三式で沈む本数（段の effect.torpedo_hits_to_sink・無ければ raid.json の allies.refits の段の値）は日本語と英語の説明と出撃の写しと同じ', () => {
    const repairs = chains.filter((c) => c[0]!.effect!.kind === 'ally_hull_factor');
    expect(repairs.map((c) => c[0]!.tier)).toEqual(['cl', 'ca', 'bb', 'av']);
    for (const chain of repairs) {
      const tier = chain[0]!.tier as 'cl' | 'ca' | 'bb' | 'av';
      const base = RULES.allies.refits[tier].torpedoHitsToSink;
      // v0.13.1 IP3-3b（ユーザーの決め U-A25「魚雷にも耐える」）: 段の本数（無ければ今の本数）
      const hits = chain.map((a) => (a.effect!.kind === 'ally_hull_factor' ? (a.effect!.torpedoHitsToSink ?? base) : base));
      chain.forEach((a, k) => {
        const e = a.effect!;
        const f = e.kind === 'ally_hull_factor' ? String(e.factor) : '';
        const en = RAID_ALLY_EN[a.id]!.desc;
        const [was, n] = [k === 0 ? base : hits[k - 1]!, hits[k]!];
        expect(getRaidRules(raidSortieData(gameData, [a.id])).allies.refits[tier].torpedoHitsToSink, a.id).toBe(n);
        expect(a.descJa, a.id).toContain(`元の ${f} 倍`);
        expect(en, a.id).toContain(`hull ×${f} of stock`);
        if (n === was) {
          expect(a.descJa, a.id).toContain(`九三式は今と同じく ${n} 本で沈む`);
          expect(en, a.id).toContain(`${n} Type 93 torpedoes still sink one`);
        } else {
          expect(a.descJa, a.id).toContain(`九三式は ${n} 本で沈む（${k === 0 ? '今は' : `Lv${k} までは`} ${was} 本）`);
          expect(en, a.id).toContain(`It now takes ${n} Type 93 torpedoes to sink one (${k === 0 ? 'stock' : `Lv${k}`}: ${was})`);
        }
        expect(a.descJa.split('九三式').length - 1, a.id).toBe(1);
      });
    }
    expect((['cl', 'ca', 'bb', 'av'] as const).map((t) => RULES.allies.refits[t].torpedoHitsToSink)).toEqual([2, 2, 3, 2]);
    expect(repairs[3]!.map((a) => (a.effect!.kind === 'ally_hull_factor' ? a.effect!.torpedoHitsToSink : 0))).toEqual([2, 2, 3, 3, 4]); // U-A25
    // 特別の強化の説明は九三式を書かない
    for (const chain of chains.filter((c) => c[0]!.effect!.kind !== 'ally_hull_factor')) for (const a of chain) expect(a.descJa, a.id).not.toContain('九三式');
  });
});
