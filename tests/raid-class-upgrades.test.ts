// 殴り込みの艦級の補強（v0.13.1 IP3。ユーザーの決め U-A22「艦級ごとの改良」＝軽巡 速射・重巡 超重量弾・戦艦 射撃レーダー・水上機母艦 搭載機数 Lv1〜5、どの艦級も応急修理。
// U-A23「艦級ごと」＝1 回買えばその艦級のどのドックの艦にも効く）: data/store.json の 34 品（値・値段・鎖）・壊れた表の検査（V-S8・V-S10）・鎖と強さ・艦級へ届いたかの門・
// 出撃の写し（config/raid-class-upgrades。copy-on-write）・ストアの説明の値（raidStoreShipStats）・夜の設定と世界・駆逐艦だけの夜と、搭載機数の無い母艦の夜は今と 1 ビットも同じ。
// 値段と倍率は設計の既定（CLAUDE.md §2「殴り込みモード」。v0.13.1 IP3 の較正で替われば data と一緒にここも替える）。
import { describe, expect, it } from 'vitest';
import { gameData, type GameData } from '../src/config/game-data';
import { applyRaidClassUpgrades, raidStoreShipStats, raidTierRecordId, raidUpgradeBase, raidUpgradeValue } from '../src/config/raid-class-upgrades';
import { getRaidRules, raidHullHp, validateRaid } from '../src/config/raid-data';
import { applyRaidUpgrades, raidUpgradeIds } from '../src/config/raid-loadout';
import { getRaidAllyCatalogue, raidAllyById } from '../src/config/raid-store-data';
import { STORE_DESC_PX, STORE_DESC_WRAP } from '../src/config/store-layout-config';
import {
  RAID_TIER_UPGRADE_KINDS, purchaseAlly, raidAllyLocked, raidTierReached, raidUpgradeChains, raidUpgradeStrength, raidUpgradesOwned, type RaidAlly,
} from '../src/core/raid-allies';
import { raidDocksOfStore } from '../src/core/raid-docks';
import { RAID_BLACK_CATS_MAX, RAID_TIER_AV, RAID_TIER_BB, RAID_TIER_CA, RAID_TIER_CL, RAID_TIER_IDS, type RaidTierId } from '../src/core/raid-refit';
import { runRaidNight } from '../src/core/raid-sim';
import { createRaidWorld } from '../src/core/raid-world';
import { SeededRng } from '../src/core/rng';
import { emptyStoreState } from '../src/core/store';
import { raidStoreDefaultTier, raidTierDocks, raidUpgradeTracks } from '../src/core/raid-upgrade-tracks';
import { RAID_ALLY_EN } from '../src/i18n/en/store';
import { buildRaidSetup, raidForceOf } from '../src/systems/raid-setup';
import { textWidthPx } from './pt-ui-kit';

type Rec = Record<string, unknown>;
const CAT = getRaidAllyCatalogue(gameData);
const ALLIES = CAT.allies;
const ally = (id: string): RaidAlly => raidAllyById(CAT, id)!;
const RULES = getRaidRules(gameData);
const lvIds = (head: string, n: number): string[] => Array.from({ length: n }, (_, k) => (k === 0 ? head : `${head}_${k + 1}`));
const CLASS_IDS = ALLIES.filter((a) => a.kind === 'upgrade' && a.tier !== 'dd').map((a) => a.id);
const DD_UPS = ['raid_dd_far', 'raid_dd_repair', 'raid_dd_repair_2', 'raid_dd_repair_3', 'raid_dd_repair_4', 'raid_dd_repair_5'];
const enemyOf = (d: GameData, id: string): Rec => (d.enemies.enemies as readonly Rec[]).find((r) => r['id'] === id)!;
const gunOf = (d: GameData, enemyId: string, gunId: string): Rec => (enemyOf(d, enemyId)['guns'] as readonly Rec[]).find((g) => g['id'] === gunId)!;
function deepFreeze<T>(o: T): T {
  if (typeof o === 'object' && o !== null && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o as Rec)) deepFreeze(v);
  }
  return o;
}
const FROZEN = deepFreeze(JSON.parse(JSON.stringify(gameData)) as GameData);

/** store.json を写して直した data（壊れた表の検査） */
function withAllies(mut: (list: Rec[]) => Rec[] | void): GameData {
  const store = JSON.parse(JSON.stringify((gameData as unknown as Rec)['store'])) as Rec;
  const list = store['allies'] as Rec[];
  const out = mut(list);
  if (out) store['allies'] = out;
  return { ...gameData, store } as unknown as GameData;
}
const row = (list: Rec[], id: string): Rec => list.find((a) => a['id'] === id)!;
const eff = (list: Rec[], id: string): Rec => row(list, id)['effect'] as Rec;

/** Phaser の advanced wrap の行の数（空白で切った 1 つずつを詰める＝tests/store-tabs と同じ見積もり） */
function wrapLines(text: string, px: number, width: number): number {
  let lines = 1;
  let cur = 0;
  const space = textWidthPx(' ', px);
  for (const run of text.split(' ')) {
    const w = textWidthPx(run, px);
    if (cur > 0 && cur + space + w <= width) cur += space + w;
    else if (cur === 0 && w <= width) cur = w;
    else {
      lines += cur > 0 ? 1 : 0;
      cur = w;
      while (cur > width) {
        lines++;
        cur -= width;
      }
    }
  }
  return lines;
}
const digits = (s: string): string[] => (s.match(/\d[\d,.]*\d|\d/g) ?? []).sort();

describe('表（data/store.json の艦級の補強 34 品）', () => {
  it('並び・艦級・名・値段・前の品・効き（値段と倍率は設計の既定）。全部で 67 品・計 1,234,500 点', () => {
    const rows = ALLIES.filter((a) => a.kind === 'upgrade' && a.tier !== 'dd');
    expect(rows.map((a) => [a.id, a.tier, a.price, a.requires])).toEqual([
      ['raid_cl_rapid', 'cl', 9000, null], ['raid_cl_rapid_2', 'cl', 12000, 'raid_cl_rapid'], ['raid_cl_rapid_3', 'cl', 15000, 'raid_cl_rapid_2'],
      ['raid_cl_repair', 'cl', 6000, null], ['raid_cl_repair_2', 'cl', 9000, 'raid_cl_repair'], ['raid_cl_repair_3', 'cl', 12000, 'raid_cl_repair_2'],
      ['raid_cl_repair_4', 'cl', 15000, 'raid_cl_repair_3'], ['raid_cl_repair_5', 'cl', 18000, 'raid_cl_repair_4'],
      ['raid_ca_shell', 'ca', 12000, null], ['raid_ca_shell_2', 'ca', 15000, 'raid_ca_shell'], ['raid_ca_shell_3', 'ca', 18000, 'raid_ca_shell_2'],
      ['raid_ca_repair', 'ca', 9000, null], ['raid_ca_repair_2', 'ca', 12000, 'raid_ca_repair'], ['raid_ca_repair_3', 'ca', 15000, 'raid_ca_repair_2'],
      ['raid_ca_repair_4', 'ca', 18000, 'raid_ca_repair_3'], ['raid_ca_repair_5', 'ca', 21000, 'raid_ca_repair_4'],
      ['raid_bb_radar', 'bb', 15000, null], ['raid_bb_radar_2', 'bb', 18000, 'raid_bb_radar'], ['raid_bb_radar_3', 'bb', 21000, 'raid_bb_radar_2'],
      ['raid_bb_repair', 'bb', 12000, null], ['raid_bb_repair_2', 'bb', 15000, 'raid_bb_repair'], ['raid_bb_repair_3', 'bb', 18000, 'raid_bb_repair_2'],
      ['raid_bb_repair_4', 'bb', 21000, 'raid_bb_repair_3'], ['raid_bb_repair_5', 'bb', 24000, 'raid_bb_repair_4'],
      ['raid_av_cats', 'av', 12000, null], ['raid_av_cats_2', 'av', 15000, 'raid_av_cats'], ['raid_av_cats_3', 'av', 18000, 'raid_av_cats_2'],
      ['raid_av_cats_4', 'av', 21000, 'raid_av_cats_3'], ['raid_av_cats_5', 'av', 24000, 'raid_av_cats_4'],
      ['raid_av_repair', 'av', 9000, null], ['raid_av_repair_2', 'av', 12000, 'raid_av_repair'], ['raid_av_repair_3', 'av', 15000, 'raid_av_repair_2'],
      ['raid_av_repair_4', 'av', 18000, 'raid_av_repair_3'], ['raid_av_repair_5', 'av', 21000, 'raid_av_repair_4'],
    ]);
    const f = (head: string, n: number, e: (k: number) => object) => lvIds(head, n).map((id, k) => [id, e(k)]);
    const hull = [1.5, 2, 2.5, 3, 3.5];
    expect(rows.map((a) => [a.id, a.effect])).toEqual([
      ...f('raid_cl_rapid', 3, (k) => ({ kind: 'ally_gun_rate', gunId: 'main_152mm', factor: [1.125, 1.25, 1.5][k] })),
      ...f('raid_cl_repair', 5, (k) => ({ kind: 'ally_hull_factor', factor: hull[k] })),
      ...f('raid_ca_shell', 3, (k) => ({ kind: 'ally_gun_damage', gunId: 'main_203mm', factor: [1.1, 1.2, 1.3][k] })),
      ...f('raid_ca_repair', 5, (k) => ({ kind: 'ally_hull_factor', factor: hull[k] })),
      ...f('raid_bb_radar', 3, (k) => ({ kind: 'ally_gun_dispersion', gunId: 'main_406mm', factor: [0.9, 0.8, 0.7][k] })),
      ...f('raid_bb_repair', 5, (k) => ({ kind: 'ally_hull_factor', factor: hull[k] })),
      ...f('raid_av_cats', 5, (k) => ({ kind: 'ally_black_cats', count: k + 3 })),
      ...f('raid_av_repair', 5, (k) => ({ kind: 'ally_hull_factor', factor: hull[k] })),
    ]);
    // 名「軽巡の速射 Lv1」・短い名「軽巡 速射 Lv1」・dock 0
    expect([ally('raid_cl_rapid').nameJa, ally('raid_cl_rapid').shortJa, ally('raid_av_cats_5').nameJa, ally('raid_bb_radar_3').shortJa]).toEqual(['軽巡の速射 Lv1', '軽巡 速射 Lv1', '水上機母艦の搭載機数 Lv5', '戦艦 射撃レーダー Lv3']);
    for (const a of rows) expect(a.dock, a.id).toBe(0);
    // 駆逐艦の補強 6 品は tier dd
    expect(ALLIES.filter((a) => a.tier === 'dd').map((a) => a.id)).toEqual(DD_UPS);
    expect(ALLIES.length).toBe(67);
    expect(rows.reduce((s, a) => s + a.price, 0)).toBe(525000);
    expect(ALLIES.reduce((s, a) => s + a.price, 0)).toBe(1234500);
    expect(ALLIES.filter((a) => a.kind !== 'upgrade' && a.kind !== 'refit').reduce((s, a) => s + a.price, 0)).toBe(183500);
    // 1 段ごとの値上がりは +3,000（設計の既定）・特別の強化は同じ艦級の応急修理 Lv2 の値段から
    for (const chain of raidUpgradeChains(ALLIES).filter((c) => c[0]!.tier !== 'dd')) for (let k = 1; k < chain.length; k++) expect(chain[k]!.price - chain[k - 1]!.price, chain[k]!.id).toBe(3000);
    for (const [sp, rep] of [['raid_cl_rapid', 'raid_cl_repair_2'], ['raid_ca_shell', 'raid_ca_repair_2'], ['raid_bb_radar', 'raid_bb_repair_2'], ['raid_av_cats', 'raid_av_repair_2']] as const) expect(ally(sp).price).toBe(ally(rep).price);
  });
  it('説明: 日本語は 3 行まで（22 px・832 px）・英語の表に全部あり、日本語の数を全部含み 3 行まで・英語の字だけ', () => {
    for (const id of CLASS_IDS) {
      const ja = ally(id).descJa;
      const en = RAID_ALLY_EN[id];
      expect(en, id).toBeDefined();
      expect(wrapLines(ja, STORE_DESC_PX, STORE_DESC_WRAP), `${id} ${ja}`).toBeLessThanOrEqual(3);
      for (const run of ja.split(' ')) expect(textWidthPx(run, STORE_DESC_PX), `${id} ${run}`).toBeLessThanOrEqual(STORE_DESC_WRAP);
      expect(wrapLines(en!.desc, STORE_DESC_PX, STORE_DESC_WRAP), `${id} ${en!.desc}`).toBeLessThanOrEqual(3);
      for (const t of [en!.name, en!.short, en!.desc]) expect(/^[\x20-\x7e·×—→←−✓°\u00a0]*$/.test(t), `${id} ${t}`).toBe(true);
      const left = digits(en!.desc);
      for (const d of digits(ja)) {
        const k = left.indexOf(d);
        expect(k, `${id}: ${d} が無い ${en!.desc}`).toBeGreaterThanOrEqual(0);
        left.splice(k, 1);
      }
      expect(digits(en!.name), id).toEqual(digits(ally(id).nameJa));
    }
    expect(RAID_ALLY_EN['raid_cl_repair_2']!.desc).toBe('Every light cruiser in your docks: hull ×2 of stock (Lv1 1,350 → 1,800). 2 Type 93 torpedoes still sink one. Always active once owned');
    expect(ally('raid_cl_repair_2').descJa).toBe('ドックの軽巡の船体を元の 2 倍にする（Lv1 の 1,350 → 1,800）。 九三式は今と同じく 2 本で沈む。 どのドックの軽巡にも効く・持っていればいつも効く');
  });
});

describe('壊れた表は Boot で止まる（V-S5・V-S8・V-S10）', () => {
  it('艦級と効きの形・砲・倍率・機の数・前の品・強さ（V-S8）と tier の鍵（V-S5）', () => {
    const cases: [string, (l: Rec[]) => Rec[] | void][] = [
      ['V-S8', (l) => void (row(l, 'raid_cl_rapid')['tier'] = 'ca')], // 速射は軽巡だけ
      ['V-S8', (l) => void (row(l, 'raid_av_cats')['tier'] = 'bb')],
      ['V-S8', (l) => void (row(l, 'raid_dd_far')['tier'] = 'cl')],
      ['V-S8', (l) => void (row(l, 'raid_cl_rapid')['tier'] = 'xx')],
      ['V-S8', (l) => void (row(l, 'raid_cl_rapid')['tier'] = null)],
      ['V-S5', (l) => void delete row(l, 'raid_cl_rapid')['tier']],
      ['V-S5', (l) => void delete row(l, 'raid_dd_repair')['tier']],
      ['V-S8', (l) => void (eff(l, 'raid_cl_rapid')['gun_id'] = 'main_406mm')], // クリーブランド級に無い砲
      ['V-S8', (l) => void delete eff(l, 'raid_cl_rapid')['gun_id']],
      ['V-S8', (l) => void (eff(l, 'raid_cl_rapid')['factor'] = 1)],
      ['V-S8', (l) => void (eff(l, 'raid_cl_rapid')['factor'] = 3.5)],
      ['V-S8', (l) => void (eff(l, 'raid_ca_shell')['factor'] = 1.004)], // 95 × 1.004 の四捨五入は 95
      ['V-S8', (l) => void (eff(l, 'raid_bb_radar')['factor'] = 1)],
      ['V-S8', (l) => void (eff(l, 'raid_bb_radar')['factor'] = 0.999)], // 300 × 0.999 の四捨五入は 300
      ['V-S8', (l) => void (eff(l, 'raid_bb_radar')['factor'] = 0)],
      ['V-S8', (l) => void (eff(l, 'raid_av_cats')['count'] = 2)],
      ['V-S8', (l) => void (eff(l, 'raid_av_cats_5')['count'] = RAID_BLACK_CATS_MAX + 1)],
      ['V-S8', (l) => void (eff(l, 'raid_av_cats')['count'] = 3.5)],
      ['V-S8', (l) => void (eff(l, 'raid_av_repair')['factor'] = 1)],
      ['V-S8', (l) => void (row(l, 'raid_cl_repair')['requires'] = 'raid_destroyer_1')], // 軽巡から上の最初の段は null
      ['V-S8', (l) => void (row(l, 'raid_cl_repair_3')['requires'] = 'raid_cl_repair')],
      ['V-S8', (l) => void (eff(l, 'raid_bb_radar_2')['factor'] = 0.95)], // 散布が Lv1（0.9）より広い＝弱い
      ['V-S8', (l) => void (eff(l, 'raid_av_cats_3')['count'] = 4)],
      ['V-S8', (l) => void (eff(l, 'raid_ca_repair_5')['factor'] = 3)],
    ];
    for (const [code, mut] of cases) expect(() => getRaidAllyCatalogue(withAllies(mut)), `${code} ${mut.toString()}`).toThrow(code);
  });
  it('艦級ごとの鎖はちょうど 特別の強化 → 応急修理 の 2 本・1 本は 5 段まで（V-S10）', () => {
    const cases: ((l: Rec[]) => Rec[] | void)[] = [
      (l) => l.filter((a) => !String(a['id']).startsWith('raid_cl_rapid')), // 軽巡の鎖が 1 本
      (l) => l.filter((a) => !String(a['id']).startsWith('raid_av_')), // 水上機母艦の鎖が無い
      (l) => {
        const rep = l.filter((a) => String(a['id']).startsWith('raid_cl_repair'));
        const rest = l.filter((a) => !rep.includes(a));
        const at = rest.findIndex((a) => a['id'] === 'raid_cl_rapid');
        return [...rest.slice(0, at), ...rep, ...rest.slice(at)]; // 応急修理が速射の前
      },
      (l) => [...l, { ...row(l, 'raid_av_cats_5'), id: 'raid_av_cats_6', requires: 'raid_av_cats_5', price: 27000, effect: { kind: 'ally_black_cats', count: 8 } }], // 6 段
    ];
    for (const mut of cases) expect(() => getRaidAllyCatalogue(withAllies(mut)), mut.toString()).toThrow('V-S10');
    expect(RAID_TIER_UPGRADE_KINDS).toEqual({
      dd: ['ally_torpedo_range', 'ally_hull_factor'], cl: ['ally_gun_rate', 'ally_hull_factor'], ca: ['ally_gun_damage', 'ally_hull_factor'],
      bb: ['ally_gun_dispersion', 'ally_hull_factor'], av: ['ally_black_cats', 'ally_hull_factor'],
    });
  });
});

describe('鎖と強さ・艦級へ届いたかの門（core/raid-allies・core/raid-upgrade-tracks）', () => {
  it('鎖は (艦級, 効きの形) ごと（応急修理は艦級ごとに別の鎖）・散布は倍率が小さいほど強い・機は数', () => {
    const chains = raidUpgradeChains(ALLIES);
    expect(chains.map((c) => [c[0]!.tier, c[0]!.effect!.kind, c.length])).toEqual([
      ['dd', 'ally_torpedo_range', 1], ['dd', 'ally_hull_factor', 5], ['cl', 'ally_gun_rate', 3], ['cl', 'ally_hull_factor', 5], ['ca', 'ally_gun_damage', 3], ['ca', 'ally_hull_factor', 5],
      ['bb', 'ally_gun_dispersion', 3], ['bb', 'ally_hull_factor', 5], ['av', 'ally_black_cats', 5], ['av', 'ally_hull_factor', 5],
    ]);
    const s = (id: string) => raidUpgradeStrength(ally(id));
    expect(s('raid_bb_radar_3')).toBeGreaterThan(s('raid_bb_radar_2'));
    expect(s('raid_bb_radar_2')).toBeGreaterThan(s('raid_bb_radar'));
    expect([s('raid_av_cats'), s('raid_av_cats_5'), s('raid_cl_rapid_3'), s('raid_dd_far')]).toEqual([3, 7, 1.5, 3800]);
    // 持っている一番上の段は艦級ごと（軽巡の応急修理は駆逐艦の応急修理の段に数えない）
    expect(raidUpgradesOwned(['raid_dd_repair', 'raid_cl_repair', 'raid_cl_repair_2'], ALLIES).map((a) => a.id)).toEqual(['raid_dd_repair', 'raid_cl_repair_2']);
  });
  it('軽巡から上の Lv1 はその艦級へ 1 度でも改装すれば交換できる（重巡へ進んでも開いたまま）・allies を渡さない古い呼び方は門を見ない', () => {
    const s = { ...emptyStoreState(), points: 100000, owned: ['raid_destroyer_1', 'raid_destroyer_2'] };
    const cl = ally('raid_cl_repair');
    expect(purchaseAlly(s, cl, ALLIES)).toEqual({ ok: false, reason: 'locked' });
    expect(raidAllyLocked(s.owned, cl)).toBe(false);
    expect(raidAllyLocked(s.owned, ally('raid_av_cats'), ALLIES)).toBe(true);
    const s2 = { ...s, owned: [...s.owned, 'raid_dock_2_cl'] };
    const r = purchaseAlly(s2, cl, ALLIES);
    expect(r.ok && [r.state.points, r.state.owned.includes('raid_cl_repair')]).toEqual([94000, true]);
    const s3 = { ...s, owned: [...s2.owned, 'raid_dock_2_ca'] };
    expect(raidAllyLocked(s3.owned, cl, ALLIES)).toBe(false); // 軽巡のドックが無くなっても開いたまま
    expect(raidAllyLocked(s3.owned, ally('raid_ca_shell'), ALLIES)).toBe(false);
    expect(raidAllyLocked(s3.owned, ally('raid_bb_radar'), ALLIES)).toBe(true);
    expect(raidAllyLocked(s3.owned, ally('raid_cl_repair_2'), ALLIES)).toBe(true); // 2 段目からは前の段
    // 駆逐艦の段は今までどおり駆逐艦 1 番艦の後（門は駆逐艦の品）
    expect(raidAllyLocked([], ally('raid_dd_far'), ALLIES)).toBe(true);
    expect(raidAllyLocked(['raid_destroyer_1'], ally('raid_dd_far'), ALLIES)).toBe(false);
    expect(RAID_TIER_IDS.map((t) => raidTierReached(s3.owned, ALLIES, t))).toEqual([true, true, true, false, false]);
  });
  it('艦級の行（raidUpgradeTracks）: 10 本・艦級の順・持っている段と次の段と門・ドックの番号と初めの艦級', () => {
    const owned = ['raid_destroyer_1', 'raid_destroyer_2', 'raid_dock_1_cl', 'raid_dock_2_cl', 'raid_dock_2_ca', 'raid_cl_repair', 'raid_cl_repair_2', 'raid_dd_repair'];
    const t = raidUpgradeTracks(owned, ALLIES);
    expect(t.map((x) => [x.tier, x.slot, x.level, x.next?.id ?? null, x.open, x.chain.length])).toEqual([
      ['dd', 0, 0, 'raid_dd_far', true, 1], ['dd', 1, 1, 'raid_dd_repair_2', true, 5],
      ['cl', 0, 0, 'raid_cl_rapid', true, 3], ['cl', 1, 2, 'raid_cl_repair_3', true, 5],
      ['ca', 0, 0, 'raid_ca_shell', true, 3], ['ca', 1, 0, 'raid_ca_repair', true, 5],
      ['bb', 0, 0, 'raid_bb_radar', false, 3], ['bb', 1, 0, 'raid_bb_repair', false, 5],
      ['av', 0, 0, 'raid_av_cats', false, 5], ['av', 1, 0, 'raid_av_repair', false, 5],
    ]);
    const all = raidUpgradeTracks(ALLIES.map((a) => a.id), ALLIES);
    expect(all.every((x) => x.next === null && x.level === x.chain.length && x.open)).toBe(true);
    expect(raidUpgradeTracks([], ALLIES).every((x) => x.level === 0 && !x.open)).toBe(true);
    const docks = raidDocksOfStore(owned, ALLIES);
    expect([raidTierDocks(docks, 'cl'), raidTierDocks(docks, 'ca'), raidTierDocks(docks, 'dd')]).toEqual([[1], [2], []]);
    expect([raidStoreDefaultTier(docks), raidStoreDefaultTier(raidDocksOfStore([], ALLIES)), raidStoreDefaultTier(raidDocksOfStore(['raid_destroyer_1'], ALLIES))]).toEqual(['ca', 'dd', 'dd']);
  });
});

describe('出撃の写し（config/raid-class-upgrades・raid-loadout の applyRaidUpgrades）', () => {
  const hullOf = (ids: readonly string[], t: RaidTierId): number => raidHullHp(applyRaidUpgrades(FROZEN, ids), raidTierRecordId(RULES, t));
  it('応急修理 Lv1〜5 は艦級の記録の船体（元の 1.5〜3.5 倍・四捨五入）。駆逐艦には効かない', () => {
    const want: Record<Exclude<RaidTierId, 'dd'>, number[]> = { cl: [1350, 1800, 2250, 2700, 3150], ca: [1650, 2200, 2750, 3300, 3850], bb: [3300, 4400, 5500, 6600, 7700], av: [1200, 1600, 2000, 2400, 2800] };
    for (const t of ['cl', 'ca', 'bb', 'av'] as const) {
      expect(lvIds(`raid_${t}_repair`, 5).map((id) => hullOf([id], t)), t).toEqual(want[t]);
      expect(hullOf(lvIds(`raid_${t}_repair`, 5), t), t).toBe(want[t][4]); // 重ねて掛けない
      expect(hullOf(lvIds(`raid_${t}_repair`, 5), 'dd'), t).toBe(300); // v0.13.1 IP3 の前は us_destroyer に掛かっていた
    }
    expect(hullOf(['raid_dd_repair_3', 'raid_cl_repair_5'], 'dd')).toBe(750);
    expect(hullOf(['raid_dd_repair_3', 'raid_cl_repair_5'], 'cl')).toBe(3150);
  });
  it('速射・超重量弾・射撃レーダー・搭載機数（ほかの砲と値はそのまま）', () => {
    const rof = (id: string, gun: string) => gunOf(applyRaidUpgrades(FROZEN, [id]), 'us_cruiser_cleveland', gun)['rof_per_min'];
    expect(lvIds('raid_cl_rapid', 3).map((id) => rof(id, 'main_152mm'))).toEqual([9, 10, 12]);
    expect(rof('raid_cl_rapid_3', 'sec_127mm')).toBe(10);
    const dmg = (id: string) => gunOf(applyRaidUpgrades(FROZEN, [id]), 'us_cruiser_baltimore', 'main_203mm')['damage'];
    expect(lvIds('raid_ca_shell', 3).map(dmg)).toEqual([105, 114, 124]);
    const disp = (id: string) => gunOf(applyRaidUpgrades(FROZEN, [id]), 'us_battleship_north_carolina', 'main_406mm')['dispersion_m'];
    expect(lvIds('raid_bb_radar', 3).map(disp)).toEqual([270, 240, 210]);
    expect(gunOf(applyRaidUpgrades(FROZEN, ['raid_bb_radar_3']), 'us_battleship_north_carolina', 'main_406mm')['damage']).toBe(150);
    for (const [k, id] of lvIds('raid_av_cats', 5).entries()) {
      const r = getRaidRules(applyRaidUpgrades(FROZEN, [id])).allies.refits;
      expect([r.av.blackCats, r.blackCat.staggerS], id).toEqual([k + 3, (12 * 2) / (k + 3)]);
      expect(r.blackCat.launchS).toBe(20);
    }
    // 値の読み口（ストアの行が使う）
    expect([raidUpgradeBase(gameData, RULES, ally('raid_cl_rapid')), raidUpgradeValue(gameData, RULES, ally('raid_cl_rapid_2'))]).toEqual([8, 10]);
    expect([raidUpgradeBase(gameData, RULES, ally('raid_bb_radar')), raidUpgradeValue(gameData, RULES, ally('raid_bb_radar_3'))]).toEqual([300, 210]);
    expect([raidUpgradeBase(gameData, RULES, ally('raid_av_cats')), raidUpgradeValue(gameData, RULES, ally('raid_av_cats_5'))]).toEqual([2, 7]);
    expect([raidUpgradeBase(gameData, RULES, ally('raid_dd_far')), raidUpgradeValue(gameData, RULES, ally('raid_dd_far'))]).toEqual([3300, 3800]);
    expect([raidUpgradeBase(gameData, RULES, ally('raid_ca_repair')), raidUpgradeValue(gameData, RULES, ally('raid_ca_repair_5'))]).toEqual([1100, 3850]);
  });
  it('copy-on-write: base（深く freeze）は書き換えない・替えない記録は同じ物・駆逐艦の補強が無ければ us_destroyer も同じ物・検査を通る', () => {
    const d = applyRaidUpgrades(FROZEN, CLASS_IDS);
    const classRecs = (['cl', 'ca', 'bb', 'av'] as const).map((t) => raidTierRecordId(RULES, t));
    expect(classRecs).toEqual(['us_cruiser_cleveland', 'us_cruiser_baltimore', 'us_battleship_north_carolina', 'us_seaplane_tender_curtiss']);
    (FROZEN.enemies.enemies as readonly Rec[]).forEach((r, i) => {
      const got = (d.enemies.enemies as readonly Rec[])[i]!;
      if (classRecs.includes(r['id'] as string)) expect(got, String(r['id'])).not.toBe(r);
      else expect(got, String(r['id'])).toBe(r); // us_destroyer も同じ物（駆逐艦の補強が無い）
    });
    // 替えた砲の外の砲は同じ物
    expect(gunOf(d, 'us_cruiser_cleveland', 'sec_127mm')).toBe(gunOf(FROZEN, 'us_cruiser_cleveland', 'sec_127mm'));
    expect(d.boats).toBe(FROZEN.boats);
    expect(() => validateRaid(d)).not.toThrow();
    // 船体だけなら raid.json は同じ物・搭載機数だけなら enemies は同じ物
    const hullOnly = applyRaidUpgrades(FROZEN, ['raid_ca_repair']);
    expect(hullOnly.raid).toBe(FROZEN.raid);
    const catsOnly = applyRaidUpgrades(FROZEN, ['raid_av_cats_2']);
    expect(catsOnly.enemies).toBe(FROZEN.enemies);
    expect(applyRaidClassUpgrades(FROZEN, [])).toBe(FROZEN);
    // 艦級の補強は id の表にある（?debug&custom=all・scripts の UPS）
    expect(raidUpgradeIds(gameData, CLASS_IDS)).toEqual(CLASS_IDS);
  });
  it('駆逐艦の補強だけの写しは前（v0.13.1 IP2）と同じ当て方＝同じ JSON（艦級の補強を足しても駆逐艦の値は同じ）', () => {
    for (const ids of [['raid_dd_far'], ['raid_dd_repair_3'], DD_UPS, ['raid_dd_far', 'raid_dd_repair']]) {
      const got = applyRaidUpgrades(gameData, ids);
      // 前の当て方（v0.13.0 IP2 の applyRaidUpgrades の本体＝一番遠い距離と一番大きい倍率を us_destroyer へ）
      const ups = ALLIES.filter((a) => ids.includes(a.id));
      let range = 0;
      let factor = 1;
      for (const u of ups) {
        const e = u.effect!;
        if (e.kind === 'ally_torpedo_range') range = Math.max(range, e.rangeM);
        else if (e.kind === 'ally_hull_factor') factor = Math.max(factor, e.factor);
      }
      const raid0 = gameData.raid as unknown as Rec;
      let allies = raid0['allies'] as Rec;
      if (range > 0) allies = { ...allies, lit_torpedo_range_m: range };
      const enemies = (gameData.enemies.enemies as readonly Rec[]).map((r) => (factor > 1 && r['id'] === allies['enemy_id'] ? { ...r, hull_hp: Math.round((r['hull_hp'] as number) * factor) } : r));
      const want = { ...gameData, raid: { ...raid0, allies }, enemies: { ...gameData.enemies, enemies } };
      expect(JSON.stringify(got), ids.join(',')).toBe(JSON.stringify(want));
      const withClass = applyRaidUpgrades(gameData, [...ids, ...CLASS_IDS]);
      expect(enemyOf(withClass, 'us_destroyer')).toEqual(enemyOf(got, 'us_destroyer'));
      expect(getRaidRules(withClass).allies.litTorpedoRangeM).toBe(getRaidRules(got).allies.litTorpedoRangeM);
    }
  });
  it('ストアの説明の値（raidStoreShipStats）は出撃の写しの値と同じ（200 の持ち物）', () => {
    const rng = new SeededRng(13);
    const ups = ALLIES.filter((a) => a.kind === 'upgrade').map((a) => a.id);
    for (let i = 0; i < 200; i++) {
      const owned = ups.filter(() => rng.next() < 0.3);
      const d = applyRaidUpgrades(gameData, owned);
      const st = raidStoreShipStats(gameData, owned, ALLIES, RULES);
      const r = getRaidRules(d);
      for (const t of RAID_TIER_IDS) expect(st.hull[t], `${t} ${owned.join(',')}`).toBe(raidHullHp(d, raidTierRecordId(r, t)));
      expect(st.cats, owned.join(',')).toBe(r.allies.refits.av.blackCats);
    }
    expect(raidStoreShipStats(gameData, [], ALLIES, RULES)).toEqual({ hull: { dd: 300, cl: 900, ca: 1100, bb: 2200, av: 800 }, cats: 2 });
  });
});

describe('夜の設定と世界（世界のコードは変えない）', () => {
  it('軽巡の主砲は毎分 12 発/門・戦艦の主砲の散布 210 m（観測の下 157.5 m）・母艦 1 隻の機 7・軽巡の船体 3,150', () => {
    const d = applyRaidUpgrades(gameData, ['raid_cl_rapid_3', 'raid_bb_radar_3', 'raid_av_cats_5', 'raid_cl_repair_5']);
    const s = buildRaidSetup(d, 1);
    const g = (k: number, id: string) => s.allyKits[k]!.gunnery.guns.find((x) => x.id === id)!;
    expect([g(RAID_TIER_CL, 'main_152mm').roundsPerMinPerGun, g(RAID_TIER_CL, 'sec_127mm').roundsPerMinPerGun]).toEqual([12, 10]);
    expect(g(RAID_TIER_BB, 'main_406mm').dispersionM).toBe(210);
    expect(s.allySpotted[RAID_TIER_BB]!.guns.find((x) => x.id === 'main_406mm')!.dispersionM).toBeCloseTo(157.5, 9);
    expect(g(RAID_TIER_CA, 'main_203mm').damage).toBe(95);
    expect(s.allyTiers[RAID_TIER_AV]!.blackCats).toBe(7);
    expect(s.allyKits[RAID_TIER_CL]!.hullHp).toBe(3150);
    const w = createRaidWorld(s, raidForceOf(1, 1, 'auto', [1], [RAID_TIER_CL]), 1);
    expect(w.allies[0]!.maxHp).toBe(3150);
  });
  it('搭載機数 Lv5: 母艦 1 隻は 20 + k·24/7 秒・母艦 t の最初の機は今と同じ 20 + 24t 秒', () => {
    const s = buildRaidSetup(applyRaidUpgrades(gameData, ['raid_av_cats_5']), 1);
    const one = createRaidWorld(s, raidForceOf(1, 1, 'auto', [1], [RAID_TIER_AV]), 5);
    expect(one.cats!.cats.length).toBe(7);
    one.cats!.cats.forEach((c, k) => expect(c.launchS, `${k}`).toBeCloseTo(20 + (k * 24) / 7, 9));
    const two = createRaidWorld(s, raidForceOf(1, 2, 'auto', [1, 2], [RAID_TIER_AV, RAID_TIER_AV]), 5);
    expect(two.cats!.cats.length).toBe(14);
    expect([two.cats!.cats[0]!.launchS, two.cats!.cats[7]!.launchS, two.cats!.cats[7]!.tender]).toEqual([20, expect.closeTo(44, 9), 1]);
    expect(two.cats!.perTender).toBe(7);
    const base = createRaidWorld(buildRaidSetup(gameData, 1), raidForceOf(1, 2, 'auto', [1, 2], [RAID_TIER_AV, RAID_TIER_AV]), 5);
    expect(base.cats!.cats.map((c) => c.launchS)).toEqual([20, 32, 44, 56]);
  });
  it('駆逐艦だけの夜は艦級の補強を全部持っても 1 ビットも同じ（1・10・18 面・4 隊＋駆逐艦 2・8 隊＋駆逐艦 4・3 夜）', () => {
    const d = applyRaidUpgrades(gameData, CLASS_IDS);
    for (const stage of [1, 10, 18]) {
      const a = buildRaidSetup(gameData, stage);
      const b = buildRaidSetup(d, stage);
      expect([b.allyKits[RAID_TIER_CL]!.hullHp, b.allyTiers[RAID_TIER_AV]!.blackCats, b.allyKits[0]!.hullHp]).toEqual([3150, 7, a.allyKits[0]!.hullHp]); // 写しは替わっている（駆逐艦の段だけ同じ）
      for (const [sq, dd] of [[4, 2], [8, 4]] as const) {
        const force = raidForceOf(sq, dd, 'auto', Array.from({ length: dd }, (_, k) => k + 1), Array.from({ length: dd }, () => 0));
        for (const seed of [1, 2, 3]) expect(JSON.stringify(runRaidNight(b, force, seed)), `${stage} ${sq}+${dd} ${seed}`).toBe(JSON.stringify(runRaidNight(a, force, seed)));
      }
    }
  }, 600000);
  it('母艦の夜も搭載機数と母艦の応急修理が無ければ同じ（軽巡・重巡・戦艦の補強は効かない）', () => {
    const d = applyRaidUpgrades(gameData, CLASS_IDS.filter((id) => !id.startsWith('raid_av_')));
    for (const stage of [1, 10]) {
      const a = buildRaidSetup(gameData, stage);
      const b = buildRaidSetup(d, stage);
      const force = raidForceOf(4, 2, 'auto', [1, 2], [0, RAID_TIER_AV]);
      for (const seed of [1, 2]) expect(JSON.stringify(runRaidNight(b, force, seed)), `${stage} ${seed}`).toBe(JSON.stringify(runRaidNight(a, force, seed)));
    }
  }, 600000);
});
