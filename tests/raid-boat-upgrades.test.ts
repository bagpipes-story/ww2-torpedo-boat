// 殴り込みの魚雷艇の補強（v0.14.0。ユーザーの要望「シナリオと殴り込みは別にしましょう…殴り込みの購入画面は艦艇と同様の作りにしてください。５つ枠があるので、３つは既存の大型煙幕、MK13、機関で残り２つは耐久力上昇とあと一つ
// あなたの方で考えてください」）: data/store.json の tier pt の 15 品（機関・大型煙幕・Mk 13・船体・ロケット弾 各 Lv1〜3）の表と検査（V-S8・V-S5）・出撃の写し（config/raid-boat-upgrades）・煙の玉の数・説明の数。
// 任務の装備との切り分け（殴り込みの品は任務に効かない）も。逆（任務の装備は殴り込みに効かない）と sim.gear の同一は tests/raid-loadout・時代と交換の規則は tests/raid-eras。値と値段は設計の既定（ユーザー未確認）。
import { describe, expect, it } from 'vitest';
import { applyStoreItems, effectiveStoreItems } from '../src/config/custom-loadout';
import { gameData, getBoatSmokeParams, type GameData } from '../src/config/game-data';
import { raidBoatUpgradeBase, raidBoatUpgradeSecondBase, raidBoatUpgradeSecondValue, raidBoatUpgradeValue, torpedoDefaultSpeedKt } from '../src/config/raid-boat-upgrades';
import { smokePuffsPeak } from '../src/config/raid-boat-store-data';
import { validateRaid } from '../src/config/raid-data';
import { raidSortieData } from '../src/config/raid-loadout';
import { getRaidAllyCatalogue } from '../src/config/raid-store-data';
import { getStoreCatalogue } from '../src/config/store-data';
import { RAID_CLASS_UPGRADE_KINDS, RAID_UPGRADE_CLASSES, raidUpgradeChains, type RaidAlly } from '../src/core/raid-allies';
import { RAID_BOAT_UPGRADE_KINDS, isRaidBoatEffect, raidBoatEffectNumber, type RaidBoatEffect } from '../src/core/raid-boat-effects';
import { RAID_TIER_IDS } from '../src/core/raid-refit';
import { runRaidNight } from '../src/core/raid-sim';
import { RAID_ALLY_EN } from '../src/i18n/en/store';
import { buildRaidSetup, raidForceOf } from '../src/systems/raid-setup';
import { ALLIES, RULES, ally, lvIds, type Rec } from './raid-class-kit';

const PT = ALLIES.filter((a) => a.cls === 'pt');
const PT_IDS = PT.map((a) => a.id);
const KEYS = ['engine', 'smoke', 'mk13', 'hull', 'rocket'];
const eff = (id: string): RaidBoatEffect => ally(id).effect as RaidBoatEffect;
const boatOf = (d: GameData): Rec => (d.boats.boats as readonly Rec[]).find((b) => b['id'] === RULES.player.boatId)!;
const playerOf = (d: GameData): Rec => (d.raid as unknown as Rec)['player'] as Rec;
function deepFreeze<T>(o: T): T {
  if (typeof o === 'object' && o !== null && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o as Rec)) deepFreeze(v);
  }
  return o;
}
const FROZEN = deepFreeze(JSON.parse(JSON.stringify(gameData)) as GameData);
/** store.json の allies を写して直した data（壊れた表の検査） */
function withAllies(mut: (list: Rec[]) => void): GameData {
  const store = JSON.parse(JSON.stringify((gameData as unknown as Rec)['store'])) as Rec;
  mut(store['allies'] as Rec[]);
  return { ...gameData, store } as unknown as GameData;
}
const effOf = (list: Rec[], id: string): Rec => list.find((a) => a['id'] === id)!['effect'] as Rec;
const digits = (s: string): string[] => (s.match(/\d[\d,.]*\d|\d/g) ?? []).sort();

describe('表（data/store.json の tier pt の 15 品）', () => {
  it('並び・値段・前の品・効き。艦級は pt（段 tier は持たない＝友軍艦の段に入らない）・時代は基本・最初の段は初めから交換できる', () => {
    expect(PT_IDS).toEqual(KEYS.flatMap((k) => lvIds(`raid_pt_${k}`, 3)));
    expect(PT.map((a) => a.price)).toEqual([6000, 9000, 12000, 4000, 7000, 10000, 4000, 7000, 10000, 5000, 8000, 11000, 6000, 9000, 12000]);
    expect(PT.reduce((s, a) => s + a.price, 0)).toBe(120000);
    PT.forEach((a, k) => expect([a.kind, a.tier, a.cls, a.era, a.unlockStage, a.requires], a.id).toEqual(['upgrade', null, 'pt', 'base', 0, k % 3 === 0 ? null : PT_IDS[k - 1]]));
    expect(PT.map((a) => a.effect)).toEqual([
      { kind: 'pt_engine', speedAddKt: 2, accelFactor: 1.1 }, { kind: 'pt_engine', speedAddKt: 4, accelFactor: 1.15 }, { kind: 'pt_engine', speedAddKt: 6, accelFactor: 1.2 },
      { kind: 'pt_smoke', durationS: 8, cooldownS: 15, puffPool: 0 }, { kind: 'pt_smoke', durationS: 10, cooldownS: 14, puffPool: 44 }, { kind: 'pt_smoke', durationS: 12, cooldownS: 13, puffPool: 52 },
      { kind: 'pt_torpedo', torpedoId: 'us_mk13', speedKt: 0 }, { kind: 'pt_torpedo', torpedoId: 'us_mk13', speedKt: 37 }, { kind: 'pt_torpedo', torpedoId: 'us_mk13', speedKt: 40 },
      { kind: 'pt_hull', hullHp: 125 }, { kind: 'pt_hull', hullHp: 165 }, { kind: 'pt_hull', hullHp: 205 },
      { kind: 'pt_rocket', salvos: 1, suppressS: 6 }, { kind: 'pt_rocket', salvos: 2, suppressS: 8 }, { kind: 'pt_rocket', salvos: 3, suppressS: 10 },
    ]);
    // 艦級は段の 6 つ目ではない＝ドックの改装の表・絵・保存の段の番号は今のまま
    expect(RAID_TIER_IDS as readonly string[]).not.toContain('pt');
    expect(RAID_UPGRADE_CLASSES).toEqual([...RAID_TIER_IDS, 'pt']);
    expect(RAID_CLASS_UPGRADE_KINDS.pt).toEqual(RAID_BOAT_UPGRADE_KINDS);
    expect(raidUpgradeChains(PT).map((c) => c.map((a) => a.id))).toEqual(KEYS.map((k) => lvIds(`raid_pt_${k}`, 3)));
    for (const a of ALLIES) expect(a.effect !== null && isRaidBoatEffect(a.effect), a.id).toBe(a.cls === 'pt');
  });
  it('任務の装備の品と id は重ならない（1 つの財布で分け合う持ち物）', () => {
    const items = getStoreCatalogue(gameData).items.map((x) => x.id);
    for (const id of PT_IDS) expect(items, id).not.toContain(id);
    expect(() => getRaidAllyCatalogue(withAllies((l) => void (l.find((a) => a['id'] === 'raid_pt_rocket_3')!['id'] = 'smoke_large')))).toThrow('V-S5');
  });
  it('説明の数: 前 → 後は data の値そのもの・英語も同じ数（説明は「どの艇にも効く・いつも効く」と言う。沈むまでの弾数は 40 の砲弾で数える）', () => {
    for (const chain of raidUpgradeChains(PT)) {
      chain.forEach((a, k) => {
        const e = a.effect as RaidBoatEffect;
        const from = k === 0 ? raidBoatUpgradeBase(gameData, RULES, e) : raidBoatUpgradeValue(gameData, RULES, eff(chain[k - 1]!.id));
        const to = raidBoatUpgradeValue(gameData, RULES, e);
        expect(a.descJa, a.id).toContain(from === null ? `${to} 回` : `${from} → ${to}`);
        expect(a.descJa, a.id).toContain('全部の隊の艇に効く・持っていればいつも効く');
        const s0 = k === 0 ? raidBoatUpgradeSecondBase(gameData, RULES, e) : raidBoatUpgradeSecondValue(eff(chain[k - 1]!.id));
        const s1 = raidBoatUpgradeSecondValue(e);
        if (s1 !== null) expect(a.descJa, a.id).toContain(s0 === null ? `${s1} 秒` : `${s0} → ${s1} 秒`);
        if (e.kind === 'pt_engine') expect(a.descJa, a.id).toContain(`加速が ${e.accelFactor} 倍`);
        if (e.kind === 'pt_hull') expect(a.descJa, a.id).toContain(`${Math.ceil(e.hullHp / 40) - 1} 発まで耐える`);
        const en = RAID_ALLY_EN[a.id]!;
        expect(digits(en.desc), a.id).toEqual(digits(a.descJa));
        expect(en.desc, a.id).toMatch(/^[\x20-\x7e×·→\u00a0]+$/);
      });
    }
  });
  it('壊れた効きは止まる（V-S8）: 今より弱い・鎖の途中で弱くなる・煙の玉が足りない・型を替える・鍵の余り・友軍艦の形を pt に', () => {
    const cases: [string, (l: Rec[]) => void][] = [
      ['speed_add_kt', (l) => void (effOf(l, 'raid_pt_engine')['speed_add_kt'] = 0)],
      ['accel_factor', (l) => void (effOf(l, 'raid_pt_engine_2')['accel_factor'] = 1.05)],
      ['duration_s', (l) => void (effOf(l, 'raid_pt_smoke')['duration_s'] = 5)],
      ['cooldown_s', (l) => void (effOf(l, 'raid_pt_smoke_2')['cooldown_s'] = 15.5)],
      ['puff_pool', (l) => void (effOf(l, 'raid_pt_smoke_2')['puff_pool'] = 30)],
      ['puff_pool', (l) => void delete effOf(l, 'raid_pt_smoke_3')['puff_pool']],
      ['torpedo_id', (l) => void (effOf(l, 'raid_pt_mk13')['torpedo_id'] = 'us_mk8')],
      ['speed_kt', (l) => void (effOf(l, 'raid_pt_mk13_2')['speed_kt'] = 33)],
      ['hull_hp', (l) => void (effOf(l, 'raid_pt_hull')['hull_hp'] = 100)],
      ['より強い', (l) => void (effOf(l, 'raid_pt_hull_3')['hull_hp'] = 165)],
      ['salvos', (l) => void (effOf(l, 'raid_pt_rocket')['salvos'] = 0)],
      ['suppress_s', (l) => void (effOf(l, 'raid_pt_rocket_3')['suppress_s'] = 7)],
      ['V-S8', (l) => void (effOf(l, 'raid_pt_hull')['factor'] = 1)],
      ['V-S8', (l) => void (l.find((a) => a['id'] === 'raid_pt_hull')!['effect'] = { kind: 'ally_hull_factor', factor: 1.5 })],
      ['V-S8', (l) => void (l.find((a) => a['id'] === 'raid_dd_far')!['tier'] = 'pt')],
      ['V-S8', (l) => void (l.find((a) => a['id'] === 'raid_pt_hull')!['requires'] = 'raid_squad_2')],
      ['V-S10', (l) => void l.splice(l.findIndex((a) => a['id'] === 'raid_pt_hull'), 3)],
    ];
    for (const [msg, mut] of cases) expect(() => getRaidAllyCatalogue(withAllies(mut)), mut.toString()).toThrow(msg);
    expect(() => getRaidAllyCatalogue(withAllies(() => undefined))).not.toThrow();
  });
});

describe('出撃の写し（config/raid-boat-upgrades）', () => {
  it('段ごとの艇と魚雷: 速力 41・43・45 kt・煙幕 8・10・12 秒と次の 15・14・13 秒・煙の玉 24（今のまま）・44・52・雷速 33.5・37・40 kt・船体 125・165・205・ロケット弾の値。買っていなければ base そのもの', () => {
    const at = (key: string, k: number): GameData => raidSortieData(FROZEN, lvIds(`raid_pt_${key}`, 3).slice(0, k));
    expect(raidSortieData(FROZEN, [])).toBe(FROZEN);
    expect([1, 2, 3].map((k) => boatOf(at('engine', k))['speed_max_kt'])).toEqual([41, 43, 45]);
    const acc = boatOf(FROZEN)['accel_mps2'] as number;
    [1.1, 1.15, 1.2].forEach((f, k) => expect(boatOf(at('engine', k + 1))['accel_mps2']).toBeCloseTo(acc * f, 12));
    expect([1, 2, 3].map((k) => [getBoatSmokeParams(at('smoke', k), RULES.player.boatId)!.durationS, getBoatSmokeParams(at('smoke', k), RULES.player.boatId)!.cooldownS])).toEqual([[8, 15], [10, 14], [12, 13]]);
    expect([0, 1, 2, 3].map((k) => playerOf(at('smoke', k))['smoke_pool'])).toEqual([24, 24, 44, 52]);
    expect([1, 2, 3].map((k) => [playerOf(at('mk13', k))['torpedo_id'], torpedoDefaultSpeedKt(at('mk13', k), 'us_mk13')])).toEqual([['us_mk13', 33.5], ['us_mk13', 37], ['us_mk13', 40]]);
    expect([0, 1, 2, 3].map((k) => boatOf(at('hull', k))['hull_hp'])).toEqual([100, 125, 165, 205]);
    expect([0, 1, 2, 3].map((k) => [(playerOf(at('rocket', k))['rockets'] as Rec)['salvos'], (playerOf(at('rocket', k))['rockets'] as Rec)['suppress_s']])).toEqual([[0, 0], [1, 6], [2, 8], [3, 10]]);
    // 触らない物は同じ物: 雷速を替えない段の魚雷の表・ほかの型・ほかの艇・敵の記録・任務
    expect(at('mk13', 1).torpedoes).toBe(FROZEN.torpedoes);
    const t3 = at('mk13', 3).torpedoes.torpedoes as readonly Rec[];
    (FROZEN.torpedoes.torpedoes as readonly Rec[]).forEach((t, i) => (t['id'] === 'us_mk13' ? expect({ ...t3[i], settings: 0 }).toEqual({ ...t, settings: 0 }) : expect(t3[i]).toBe(t)));
    const all = raidSortieData(FROZEN, PT_IDS);
    expect([all.enemies, all.missionsSeed]).toEqual([FROZEN.enemies, FROZEN.missionsSeed]);
    expect(all.enemies).toBe(FROZEN.enemies);
    (FROZEN.boats.boats as readonly Rec[]).forEach((b, i) => b['id'] === RULES.player.boatId || expect((all.boats.boats as readonly Rec[])[i]).toBe(b));
  });
  it('効くのは鎖ごとに一番上の段だけ・並びに依らない・全部そろえた写しも Boot の検査を通り、夜の設定に入る', () => {
    const all = raidSortieData(FROZEN, PT_IDS);
    expect(JSON.stringify(all)).toBe(JSON.stringify(raidSortieData(FROZEN, KEYS.map((k) => `raid_pt_${k}_3`).reverse())));
    const r = validateRaid(all);
    expect([r.player.smokePool, r.player.torpedoId, r.player.rockets]).toEqual([52, 'us_mk13', { salvos: 3, suppressS: 10 }]);
    expect(RULES.player.rockets).toEqual({ salvos: 0, suppressS: 0 });
    const su = buildRaidSetup(all, 1);
    expect(su.rules.player.smokePool).toBe(52);
    // 友軍艦の補強と一緒に当てても、艇の側は同じ
    expect(boatOf(raidSortieData(FROZEN, [...PT_IDS, 'raid_dd_far', 'raid_bb_radar_3']))).toEqual(boatOf(all));
  });
  it('煙の玉の数: 段ごとの張り方で同時に残る玉の上限（smokePuffsPeak）が今の玉の数 24 に収まるのは最初の段まで＝Lv2・3 だけが増やす', () => {
    const p = getBoatSmokeParams(gameData, RULES.player.boatId)!;
    const peak = (id: string): number => {
      const e = eff(id);
      return e.kind === 'pt_smoke' ? smokePuffsPeak(e.durationS, e.cooldownS, p.puffIntervalS, p.puffLifetimeS) : NaN;
    };
    for (const id of ['raid_pt_smoke_2', 'raid_pt_smoke_3']) {
      const e = eff(id);
      expect(peak(id), id).toBeGreaterThan(RULES.player.smokePool);
      expect(e.kind === 'pt_smoke' ? e.puffPool : 0, id).toBeGreaterThanOrEqual(peak(id));
    }
    // 上限の式: 1 秒おき・寿命 20 秒の玉を 5 秒ずつ 20 秒おき＝6 個と次の張りの 1 個・寿命の内に 2 回張る煙
    expect(smokePuffsPeak(5, 20, 1, 20)).toBe(7);
    expect(smokePuffsPeak(5, 10, 1, 20)).toBe(13);
  });
  it('ロケット弾は値だけ（撃つ規則は次の段）＝買った夜も今は 1 ビットも同じ。ほかの 4 本は夜を変える', () => {
    const force = raidForceOf(3, 0, 'auto');
    const night = (ids: readonly string[]): string => JSON.stringify(runRaidNight(buildRaidSetup(raidSortieData(gameData, ids), 2), force, 5));
    const base = night([]);
    expect(night(['raid_pt_rocket_3'])).toBe(base);
    for (const k of ['engine', 'smoke', 'mk13', 'hull']) expect(night([`raid_pt_${k}_3`]), k).not.toBe(base);
  }, 60_000);
  it('段が上がるほど強い数（raidBoatEffectNumber）・煙幕の 2 つ目の値は短いほど良い', () => {
    for (const chain of raidUpgradeChains(PT) as RaidAlly[][]) {
      const main = chain.map((a) => raidBoatEffectNumber(a.effect as RaidBoatEffect));
      expect(main.slice(1).every((v, k) => v > main[k]! || (chain[0]!.effect!.kind === 'pt_torpedo' && k === 0)), chain[0]!.id).toBe(true);
    }
    expect([1, 2, 3].map((k) => raidBoatUpgradeSecondValue(eff(lvIds('raid_pt_smoke', 3)[k - 1]!)))).toEqual([15, 14, 13]);
  });
});

describe('殴り込みの品は任務に効かない（v0.14.0）', () => {
  it('13 任務のどれでも、魚雷艇の補強と友軍の品はカスタムの組み立てで 1 つも効かない＝base そのもの（任務の品だけが効く）', () => {
    const missions = (gameData.missionsSeed.missions as readonly Rec[]).map((m) => m['id'] as string);
    expect(missions.length).toBeGreaterThanOrEqual(13);
    const ids = ALLIES.map((a) => a.id);
    for (const id of missions) {
      expect(effectiveStoreItems(gameData, id, ids), id).toEqual([]);
      expect(applyStoreItems(gameData, id, ids), id).toBe(gameData);
    }
    expect(effectiveStoreItems(gameData, 'us_02', [...ids, 'engine_tuned'])).toEqual(['engine_tuned']);
  });
});
