// v0.13.9（ユーザーの要望 2026-12-24「また、駆逐艦、軽巡、重巡、戦艦、水上母艦の追加装備を各３つ足してそれぞれ５つの追加装備があるようにしてください」）: 艦級ごとの追加装備 15 品（44 段）の
// 表（data/store.json の値段・前の品・効き）・壊れた表の検査（config/raid-fittings-store-data の V-S8）・値の読み口（raidUpgradeBase・raidUpgradeValue・2 つ目の数）・説明の数（日本語と英語）・
// 出撃の写し（config/raid-class-upgrades）。世界の規則は tests/raid-fittings ほか。値と値段は設計の既定（ユーザー未確認）＝較正で替われば data と一緒にここも替える。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { gameData, type GameData } from '../src/config/game-data';
import { raidTierRecordId, raidUpgradeBase, raidUpgradeSecondBase, raidUpgradeSecondValue, raidUpgradeValue } from '../src/config/raid-class-upgrades';
import { getRaidRules, validateRaid } from '../src/config/raid-data';
import { raidSortieData } from '../src/config/raid-loadout';
import { getRaidAllyCatalogue } from '../src/config/raid-store-data';
import { PORT_INFO, PORT_LADDER, portGeo } from '../src/config/store-port-config';
import { RAID_ALLY_EFFECT_KINDS, RAID_LOWER_IS_BETTER, raidUpgradeChains, raidUpgradeStrength } from '../src/core/raid-allies';
import { RAID_TORPEDO_HITS_MAX, type RaidTierId } from '../src/core/raid-refit';
import { RAID_ALLY_EN } from '../src/i18n/en/store';
import { buildRaidSetup } from '../src/systems/raid-setup';
import { fitBody } from '../src/ui/store-info-layout';
import { ALLIES, FIT_HEADS, FIT_IDS, FIT_KINDS, RULES, ally, gunOf, isFit, lvIds, type Rec } from './raid-class-kit';

type Row = readonly [head: string, tier: RaidTierId, prices: readonly number[], effect: (k: number) => object, base: number | null, values: readonly number[]];
/** 表の順の 15 品: 1 段目の id・艦級・値段・段 k（0 から）の効き・買っていない値・段の値 */
const ROWS: readonly Row[] = [
  ['raid_dd_sonar', 'dd', [7000, 9000, 11000], (k) => ({ kind: 'ally_sonar', hearM: [800, 1200, 1600][k] }), null, [800, 1200, 1600]],
  ['raid_dd_cic', 'dd', [8000, 10000, 12000], (k) => ({ kind: 'ally_cic', gunId: 'main_127mm', factor: [0.85, 0.7, 0.6][k], spreadDeg: [2.8, 2.6, 2.4][k] }), 160, [136, 112, 96]],
  ['raid_dd_warhead', 'dd', [9000, 11000, 13000], (k) => ({ kind: 'ally_warhead', factor: [1.5, 1.75, 2][k] }), 1, [1.5, 1.75, 2]],
  ['raid_cl_flashless', 'cl', [9000, 11000, 13000], (k) => ({ kind: 'ally_flashless', factor: [0.9, 0.8, 0.7][k] }), 100, [90, 80, 70]],
  ['raid_cl_star', 'cl', [10000, 12000, 14000], (k) => ({ kind: 'ally_star_shell', factor: [0.9, 0.82, 0.75][k] }), 100, [90, 82, 75]],
  ['raid_cl_reach', 'cl', [10000, 12000, 14000], (k) => ({ kind: 'ally_gun_reach', gunId: 'main_152mm', addM: [400, 800, 1200][k] }), 5000, [5400, 5800, 6200]],
  ['raid_ca_ready', 'ca', [11000, 13000, 15000], (k) => ({ kind: 'ally_ready_ammo', gunId: 'sec_127mm', factor: [1.3, 1.6, 2][k] }), 10, [13, 16, 20]],
  ['raid_ca_pump', 'ca', [12000, 14000, 16000], (k) => ({ kind: 'ally_pump', pctPerMin: [8, 16, 24][k] }), null, [8, 16, 24]],
  ['raid_ca_vt', 'ca', [11000, 13000, 15000], (k) => ({ kind: 'ally_ship_aa', rangeM: [2500, 3250, 4000][k] }), null, [2500, 3250, 4000]],
  ['raid_bb_tds', 'bb', [15000, 18000], (k) => ({ kind: 'ally_torpedo_hits', hits: [4, 5][k] }), 3, [4, 5]],
  ['raid_bb_battery', 'bb', [14000, 16000, 18000], (k) => ({ kind: 'ally_second_battery', mounts: [2, 3, 4][k] }), null, [2, 3, 4]],
  ['raid_bb_power', 'bb', [14000, 16000, 18000], (k) => ({ kind: 'ally_power', keep: [0.2, 0.35, 0.5][k] }), 40, [52, 61, 70]],
  ['raid_av_radar', 'av', [12000, 14000, 16000], (k) => ({ kind: 'ally_cat_radar', launchS: [17, 14, 11][k], speedMps: [48, 51, 54][k] }), 20, [17, 14, 11]],
  ['raid_av_call', 'av', [13000, 15000, 17000], (k) => ({ kind: 'ally_cat_call', everyS: [100, 70, 50][k] }), null, [100, 70, 50]],
  ['raid_av_bomb', 'av', [12000, 14000, 16000], (k) => ({ kind: 'ally_cat_bomb', damage: [150, 200, 250][k] }), 100, [150, 200, 250]],
];
const raw = (id: string): Rec => ((gameData as unknown as Rec)['store'] as { allies: Rec[] }).allies.find((a) => a['id'] === id)!;

/** store.json を写して直した data（壊れた表の検査） */
function withAllies(mut: (eff: (id: string) => Rec, row: (id: string) => Rec) => void): GameData {
  const store = JSON.parse(JSON.stringify((gameData as unknown as Rec)['store'])) as { allies: Rec[] };
  const row = (id: string): Rec => store.allies.find((a) => a['id'] === id)!;
  mut((id) => row(id)['effect'] as Rec, row);
  return { ...gameData, store } as unknown as GameData;
}

describe('表（data/store.json の追加装備 15 品・44 段）', () => {
  it('並び・艦級・値段・前の品・効き。計 573,000 点。同じ並びの品は同じ段で 駆逐艦 ＜ 軽巡 ＜ 重巡 ＜ 水上機母艦 ＜ 戦艦', () => {
    expect(FIT_HEADS).toEqual(ROWS.map((r) => r[0]));
    expect(FIT_IDS).toEqual(ROWS.flatMap(([head, , prices]) => lvIds(head, prices.length)));
    expect([FIT_IDS.length, ALLIES.length - FIT_IDS.length]).toEqual([44, 82]); // v0.14.0: 魚雷艇の補強 15 品を足した（67 → 82）
    for (const [head, tier, prices, effect] of ROWS) {
      lvIds(head, prices.length).forEach((id, k) => {
        const a = ally(id);
        expect([a.kind, a.tier, a.dock, a.price, a.requires], id).toEqual(['upgrade', tier, 0, prices[k], k > 0 ? lvIds(head, k)[k - 1] : tier === 'dd' ? 'raid_destroyer_1' : null]);
        expect(a.effect, id).toEqual(effect(k));
        expect([a.nameJa.endsWith(` Lv${k + 1}`), a.shortJa.endsWith(` Lv${k + 1}`)], id).toEqual([true, true]);
      });
    }
    expect(FIT_IDS.reduce((s, id) => s + ally(id).price, 0)).toBe(573000);
    const at = (t: RaidTierId, slot: number, k: number): number | undefined => ROWS.filter((r) => r[1] === t)[slot]![2][k];
    for (let slot = 0; slot < 3; slot++) {
      for (let k = 0; k < 3; k++) {
        const ps = (['dd', 'cl', 'ca', 'av', 'bb'] as const).map((t) => at(t, slot, k)).filter((p): p is number => p !== undefined);
        for (let i = 1; i < ps.length; i++) expect(ps[i]!, `slot ${slot} Lv${k + 1}`).toBeGreaterThan(ps[i - 1]!);
      }
    }
  });
  it('1 段目の source はユーザーの要望・値の理由・史実の一言の出どころ（抜粋だけ）を持ち、2 段目からは 1 段目を指す', () => {
    for (const id of FIT_IDS) {
      const src = raw(id)['source'] as string;
      expect(src.startsWith('design (v0.13.9。ユーザーの要望 2026-12-24'), id).toBe(true);
      if (FIT_HEADS.includes(id)) for (const w of ['「また、駆逐艦、軽巡、重巡、戦艦、水上母艦の追加装備を各３つ足してそれぞれ５つの追加装備があるようにしてください」', '値の理由: ', '史実の一言: ', 'WebSearch の抜粋のみ・本文未読']) expect(src, id).toContain(w);
      else expect(src, id).toContain(`理由は ${id.slice(0, -2)} の source`);
    }
  });
  it('説明: 一番狭い幅で 4 行の内（17 px 以上）・英語の表に全部あり、日本語の数を全部含む・英語の字だけ・段の値は data の値', () => {
    const H = PORT_INFO.bodyBottom - (PORT_LADDER.y + PORT_LADDER.h + PORT_LADDER.bodyGap);
    const digits = (s: string): string[] => (s.match(/\d[\d,.]*\d|\d/g) ?? []).sort();
    const f = (n: number): string => n.toLocaleString('en-US');
    for (const [head, , prices, , base, values] of ROWS) {
      lvIds(head, prices.length).forEach((id, k) => {
        const ja = ally(id).descJa;
        const en = RAID_ALLY_EN[id]!;
        for (const d of [ja, en.desc]) {
          const b = fitBody(d, portGeo(1280).colW, H);
          expect([b.h <= H, b.lines.length <= 4, b.px >= 17], `${id} ${b.px} px ${d}`).toEqual([true, true, true]);
        }
        for (const t of [en.name, en.short, en.desc]) expect(/^[\x20-\x7e·×—→←−✓°\u00a0]*$/.test(t), `${id} ${t}`).toBe(true);
        const left = digits(en.desc);
        for (const d of digits(ja)) {
          const j = left.indexOf(d);
          expect(j, `${id}: ${d} が無い ${en.desc}`).toBeGreaterThanOrEqual(0);
          left.splice(j, 1);
        }
        for (const d of digits(ally(id).nameJa)) expect(digits(en.name), id).toContain(d);
        // 段の値（と、「前 → 今」と書く品は前の値も）は data から計算した数
        const prev = k === 0 ? base : values[k - 1]!;
        for (const d of [ja, en.desc]) expect(d, id).toContain(d.includes(' → ') ? `${f(prev!)} → ${f(values[k]!)}` : f(values[k]!));
        expect(ja.endsWith('。'), id).toBe(false); // ほかの品と同じく文の終わりに句点を置かない
      });
    }
    // CIC の魚雷の間隔・機の速さ（2 つ目の数）も
    expect([ally('raid_dd_cic_2').descJa.includes('間隔が 2.6 度'), ally('raid_av_radar_3').descJa.includes('105 kt')]).toEqual([true, true]);
  });
});

describe('壊れた効きは Boot で止まる（V-S8）', () => {
  it('鍵・範囲・今の値より強い・1 つ前の段より強い（2 つの値を持つ段は両方）', () => {
    const cases: [string, (eff: (id: string) => Rec, row: (id: string) => Rec) => void][] = [
      ['hear_m', (e) => (e('raid_dd_sonar')['hear_m'] = 199)], ['hear_m', (e) => (e('raid_dd_sonar_3')['hear_m'] = 5001)], ['hear_m', (e) => (e('raid_dd_sonar')['hear_m'] = 800.5)],
      ['余り extra', (e) => (e('raid_dd_sonar')['extra'] = 1)], ['欠け spread_deg', (e) => delete e('raid_dd_cic')['spread_deg']],
      ['gun_id', (e) => (e('raid_dd_cic')['gun_id'] = 'main_152mm')], ['factor', (e) => (e('raid_dd_cic')['factor'] = 0.999)], ['spread_deg', (e) => (e('raid_dd_cic')['spread_deg'] = 3)],
      ['raid_dd_cic_2.effect.spread_deg', (e) => (e('raid_dd_cic_2')['spread_deg'] = 2.8)], // 散布は締まるが魚雷の間隔が前の段と同じ
      ['0.25 の倍数', (e) => (e('raid_dd_warhead')['factor'] = 1.3)], ['0.25 の倍数', (e) => (e('raid_dd_warhead_3')['factor'] = 4.25)],
      ['factor', (e) => (e('raid_cl_flashless')['factor'] = 1)], ['factor', (e) => (e('raid_cl_star_3')['factor'] = 0.2)],
      ['add_m', (e) => (e('raid_cl_reach')['add_m'] = 0)], ['range_m', (e) => (e('raid_cl_reach_3')['add_m'] = 13000)], ['gun_id', (e) => (e('raid_cl_reach')['gun_id'] = 'main_127mm')],
      ['factor', (e) => (e('raid_ca_ready')['factor'] = 3.5)], ['pct_per_min', (e) => (e('raid_ca_pump_3')['pct_per_min'] = 61)],
      ['range_m', (e) => (e('raid_ca_vt')['range_m'] = 400)], ['range_m', (e) => (e('raid_ca_vt_3')['range_m'] = 16001)],
      ['hits', (e) => (e('raid_bb_tds')['hits'] = 3)], ['hits', (e) => (e('raid_bb_tds_2')['hits'] = RAID_TORPEDO_HITS_MAX + 1)],
      ['mounts', (e) => (e('raid_bb_battery_3')['mounts'] = 6)], ['mounts', (e) => (e('raid_bb_battery')['mounts'] = 0)],
      ['keep', (e) => (e('raid_bb_power_3')['keep'] = 1)], // 1 にすると傷みが消える（ユーザーの決め U-A28）
      ['launch_s', (e) => (e('raid_av_radar')['launch_s'] = 20)], ['speed_mps', (e) => (e('raid_av_radar')['speed_mps'] = 45)], ['speed_mps', (e) => (e('raid_av_radar_3')['speed_mps'] = 81)],
      ['raid_av_radar_2.effect.speed_mps', (e) => (e('raid_av_radar_2')['speed_mps'] = 48)],
      ['every_s', (e) => (e('raid_av_call_3')['every_s'] = 15)], ['every_s', (e) => (e('raid_av_call')['every_s'] = 601)],
      ['damage', (e) => (e('raid_av_bomb')['damage'] = 100)], ['damage', (e) => (e('raid_av_bomb_3')['damage'] = 501)],
      ['より強い', (e) => (e('raid_dd_sonar_2')['hear_m'] = 800)], ['より強い', (e) => (e('raid_cl_star_2')['factor'] = 0.95)], ['より強い', (e) => (e('raid_av_call_2')['every_s'] = 110)],
      ['effect.kind', (_, r) => (r('raid_dd_sonar')['tier'] = 'cl')], ['requires', (_, r) => (r('raid_ca_pump_2')['requires'] = null)], ['requires', (_, r) => (r('raid_cl_star')['requires'] = 'raid_destroyer_1')],
      ['raid_bb_tds の鎖と重なる', (e) => { for (const [k, id] of lvIds('raid_bb_repair', 5).entries()) e(id)['torpedo_hits_to_sink'] = k < 4 ? 3 : 4; }],
    ];
    for (const [word, mut] of cases) {
      expect(() => getRaidAllyCatalogue(withAllies(mut)), mut.toString()).toThrow('V-S8');
      expect(() => getRaidAllyCatalogue(withAllies(mut)), mut.toString()).toThrow(word);
    }
    expect(() => getRaidAllyCatalogue(withAllies(() => undefined))).not.toThrow();
  });
});

describe('値の読み口（config/raid-class-upgrades）', () => {
  it('買っていない値（買うまで無い働きは null）・段の値・向きの表（小さいほど強い形）', () => {
    for (const [head, , prices, , base, values] of ROWS) {
      const ids = lvIds(head, prices.length);
      expect(raidUpgradeBase(gameData, RULES, ally(head)), head).toBe(base);
      expect(ids.map((id) => raidUpgradeValue(gameData, RULES, ally(id))), head).toEqual(values);
      const less = RAID_LOWER_IS_BETTER.has(ally(head).effect!.kind);
      const all = base === null ? [...values] : [base, ...values];
      for (let k = 1; k < all.length; k++) expect(less ? all[k]! < all[k - 1]! : all[k]! > all[k - 1]!, `${head} ${k}`).toBe(true);
      for (let k = 1; k < ids.length; k++) expect(raidUpgradeStrength(ally(ids[k]!)), ids[k]).toBeGreaterThan(raidUpgradeStrength(ally(ids[k - 1]!)));
    }
    expect([...RAID_LOWER_IS_BETTER].sort()).toEqual(['ally_cat_call', 'ally_cat_radar', 'ally_cic', 'ally_flashless', 'ally_gun_dispersion', 'ally_star_shell']);
    expect(FIT_KINDS.length).toBe(15);
    expect(RAID_ALLY_EFFECT_KINDS.slice(6, 21)).toEqual([...FIT_KINDS]); // 21 からは魚雷艇の 5 つ（v0.14.0）
  });
  it('2 つ目の数: CIC の扇・応急電源の大破の速力・機の速さ kt・水上機母艦の応急修理の九三式の本数。ほかは null', () => {
    const second = (head: string, n: number): (number | null)[] => [raidUpgradeSecondBase(gameData, RULES, ally(head)), ...lvIds(head, n).map((id) => raidUpgradeSecondValue(RULES, ally(id)))];
    expect(second('raid_dd_cic', 3)).toEqual([3, 2.8, 2.6, 2.4]);
    expect(second('raid_bb_power', 3)).toEqual([65, 72, 77, 83]);
    expect(second('raid_av_radar', 3)).toEqual([87, 93, 99, 105]);
    expect(second('raid_av_repair', 5)).toEqual([2, 2, 2, 3, 3, 4]);
    const has = ['ally_cic', 'ally_power', 'ally_cat_radar'];
    for (const c of raidUpgradeChains(ALLIES)) {
      const a = c[0]!;
      if (a.cls !== 'pt' && !has.includes(a.effect!.kind) && a.id !== 'raid_av_repair') expect([raidUpgradeSecondBase(gameData, RULES, a), raidUpgradeSecondValue(RULES, a)], a.id).toEqual([null, null]);
    }
  });
});

describe('出撃の写し（raidSortieData）', () => {
  it('段ごとに当てる所: 替わるのはその値だけ・base は書き換えない・検査を通る・一番上の段だけ（重ねて掛けない）', () => {
    const before = JSON.stringify(gameData);
    const F = (d: GameData) => getRaidRules(d).allies.fittings;
    const F0 = F(gameData);
    const want: Record<string, (d: GameData, v: number, k: number) => void> = {
      ally_sonar: (d, v) => expect(F(d)).toEqual({ ...F0, sonarHearM: v }),
      ally_cic: (d, v, k) => expect([gunOf(d, 'us_destroyer', 'main_127mm')['dispersion_m'], getRaidRules(d).allies.torpedoSpreadDeg, F(d)]).toEqual([v, [2.8, 2.6, 2.4][k], F0]),
      ally_warhead: (d, v) => expect(F(d)).toEqual({ ...F0, warheadFactor: v }),
      ally_flashless: (d, v) => expect(F(d)).toEqual({ ...F0, flashlessHitLength: v / 100 }),
      ally_star_shell: (d, v) => expect(F(d)).toEqual({ ...F0, star: { ...F0.star, dispersionFactor: v / 100 } }),
      ally_gun_reach: (d, v, k) => {
        const cl = getRaidRules(d).allies.refits.cl;
        const g = (id: string) => [gunOf(d, 'us_cruiser_cleveland', id)['effective_night_m'], gunOf(d, 'us_cruiser_cleveland', id)['dispersion_m']];
        expect([cl.sightM, cl.gunRangeM]).toEqual([4500 + v - 5000, 5600 + v - 5000]);
        expect([g('main_152mm'), g('sec_127mm')]).toEqual([[v, [184, 197, 211][k]], [v - 1000, [176, 192, 208][k]]]); // 散布は射程の比（170 × v/5,000・160 × (v − 1,000)/4,000 の四捨五入）
      },
      ally_ready_ammo: (d, v) => expect([gunOf(d, 'us_cruiser_baltimore', 'sec_127mm')['rof_per_min'], gunOf(d, 'us_cruiser_baltimore', 'main_203mm')['rof_per_min']]).toEqual([v, 2.5]),
      ally_pump: (d, v) => expect(F(d)).toEqual({ ...F0, pumpHullPerS: v / 6000 }),
      ally_ship_aa: (d, v) => expect(F(d)).toEqual({ ...F0, aaRangeM: v }),
      ally_torpedo_hits: (d, v) => expect([getRaidRules(d).allies.refits.bb.torpedoHitsToSink, F(d)]).toEqual([v, F0]),
      ally_second_battery: (d, v) => expect(F(d)).toEqual({ ...F0, batteryMounts: v }),
      ally_power: (d, _, k) => expect(F(d)).toEqual({ ...F0, powerKeep: [0.2, 0.35, 0.5][k] }),
      ally_cat_radar: (d, v, k) => expect([getRaidRules(d).allies.refits.blackCat.launchS, getRaidRules(d).allies.refits.blackCat.speedMps]).toEqual([v, [48, 51, 54][k]]),
      ally_cat_call: (d, v) => expect(F(d)).toEqual({ ...F0, flagCallS: v }),
      ally_cat_bomb: (d, v) => expect(getRaidRules(d).allies.refits.blackCat).toEqual({ ...RULES.allies.refits.blackCat, bombDamage: v }),
    };
    for (const [head, tier, prices, , , values] of ROWS) {
      lvIds(head, prices.length).forEach((id, k) => {
        const d = raidSortieData(gameData, [id]);
        want[ally(id).effect!.kind]!(d, values[k]!, k);
        expect(() => validateRaid(d), id).not.toThrow();
        expect(JSON.stringify(raidSortieData(gameData, lvIds(head, k + 1))), id).toBe(JSON.stringify(d));
        // 替えない記録は同じ物
        const recs = d.enemies.enemies.filter((r, i) => r !== gameData.enemies.enemies[i]).map((r) => r.id);
        expect(recs.every((r) => r === raidTierRecordId(RULES, tier)), `${id} ${recs.join()}`).toBe(true);
      });
    }
    expect(JSON.stringify(gameData)).toBe(before);
  });
  it('応急電源は速力と砲の表へ（0.72・0.7725・0.825／0.52・0.61・0.7。1 には届かない）・買っていなければ段の表は damage.allies そのもの・両用砲の別の組は無い', () => {
    const base = buildRaidSetup(gameData, 1);
    for (const t of base.allyTiers) expect([t.damageSpeed === base.rules.damage.allies.speed, t.damageGunRate === base.rules.damage.allies.gunRate, t.battery]).toEqual([true, true, null]);
    expect([base.allyStarred.every((g, i) => g === base.allyKits[i]!.gunnery), base.allyStarredSpotted === base.allySpotted]).toEqual([true, true]);
    lvIds('raid_bb_power', 3).forEach((id, k) => {
      const s = buildRaidSetup(raidSortieData(gameData, [id]), 1);
      const bb = s.allyTiers[3]!;
      expect([bb.damageSpeed[0], bb.damageGunRate[0]]).toEqual([1, 1]);
      expect(bb.damageSpeed[2]).toBeCloseTo([0.72, 0.7725, 0.825][k]!, 9);
      expect(bb.damageGunRate[2]).toBeCloseTo([0.52, 0.61, 0.7][k]!, 9);
      expect(s.allyTiers[2]!.damageGunRate).toBe(s.rules.damage.allies.gunRate); // 重巡には効かない
    });
  });
  it('Boot は V-G12（追加装備の値は買っていない値）を base の data で見る', () => {
    expect(readFileSync('src/scenes/boot-scene.ts', 'utf8')).toContain('    validateRaidFittings(gameData);');
    expect(FIT_IDS.every((id) => isFit(ally(id)))).toBe(true);
  });
});
