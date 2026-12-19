// 殴り込みの艦級の補強（v0.13.1 IP3。ユーザーの決め U-A22「艦級ごとの改良」＝軽巡 速射・重巡 超重量弾・戦艦 射撃レーダー・水上機母艦 搭載機数 Lv1〜5、どの艦級も応急修理。
// U-A23「艦級ごと」＝1 回買えばその艦級のどのドックの艦にも効く）: data/store.json の 34 品（値・値段・鎖）・壊れた表の検査（V-S8・V-S10）・鎖と強さ・艦級へ届いたかの門。
// 出撃の写し・ストアの説明の値・夜の設定と世界は tests/raid-class-upgrades-world、説明の数は tests/raid-class-levels（道具は tests/raid-class-kit。v0.13.1 IP3 の見直しで分けた）。
// 値段と倍率は設計の既定（CLAUDE.md §2「殴り込みモード」。v0.13.1 IP3-3 の較正で値段・応急修理の倍率・射撃レーダーの倍率を替えた）。
import { describe, expect, it } from 'vitest';
import { gameData, type GameData } from '../src/config/game-data';
import { getRaidAllyCatalogue } from '../src/config/raid-store-data';
import { STORE_DESC_PX, STORE_DESC_WRAP } from '../src/config/store-layout-config';
import {
  RAID_TIER_UPGRADE_KINDS, purchaseAlly, raidAllyLocked, raidTierReached, raidUpgradeChains, raidUpgradeStrength, raidUpgradesOwned,
} from '../src/core/raid-allies';
import { raidDocksOfStore } from '../src/core/raid-docks';
import { RAID_BLACK_CATS_MAX, RAID_TIER_IDS } from '../src/core/raid-refit';
import { emptyStoreState } from '../src/core/store';
import { raidStoreDefaultTier, raidTierDocks, raidUpgradeTracks } from '../src/core/raid-upgrade-tracks';
import { RAID_ALLY_EN } from '../src/i18n/en/store';
import { textWidthPx } from './pt-ui-kit';
import { ALLIES, CLASS_IDS, DD_UPS, ally, lvIds, type Rec } from './raid-class-kit';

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
  it('並び・艦級・名・値段・前の品・効き（値段と倍率は設計の既定）。全部で 67 品・計 1,388,500 点', () => {
    const rows = ALLIES.filter((a) => a.kind === 'upgrade' && a.tier !== 'dd');
    expect(rows.map((a) => [a.id, a.tier, a.price, a.requires])).toEqual([
      ['raid_cl_rapid', 'cl', 15000, null], ['raid_cl_rapid_2', 'cl', 18000, 'raid_cl_rapid'], ['raid_cl_rapid_3', 'cl', 21000, 'raid_cl_rapid_2'],
      ['raid_cl_repair', 'cl', 12000, null], ['raid_cl_repair_2', 'cl', 15000, 'raid_cl_repair'], ['raid_cl_repair_3', 'cl', 18000, 'raid_cl_repair_2'],
      ['raid_cl_repair_4', 'cl', 21000, 'raid_cl_repair_3'], ['raid_cl_repair_5', 'cl', 24000, 'raid_cl_repair_4'],
      ['raid_ca_shell', 'ca', 16000, null], ['raid_ca_shell_2', 'ca', 19000, 'raid_ca_shell'], ['raid_ca_shell_3', 'ca', 22000, 'raid_ca_shell_2'],
      ['raid_ca_repair', 'ca', 13000, null], ['raid_ca_repair_2', 'ca', 16000, 'raid_ca_repair'], ['raid_ca_repair_3', 'ca', 19000, 'raid_ca_repair_2'],
      ['raid_ca_repair_4', 'ca', 22000, 'raid_ca_repair_3'], ['raid_ca_repair_5', 'ca', 25000, 'raid_ca_repair_4'],
      ['raid_bb_radar', 'bb', 18000, null], ['raid_bb_radar_2', 'bb', 21000, 'raid_bb_radar'], ['raid_bb_radar_3', 'bb', 24000, 'raid_bb_radar_2'],
      ['raid_bb_repair', 'bb', 15000, null], ['raid_bb_repair_2', 'bb', 18000, 'raid_bb_repair'], ['raid_bb_repair_3', 'bb', 21000, 'raid_bb_repair_2'],
      ['raid_bb_repair_4', 'bb', 24000, 'raid_bb_repair_3'], ['raid_bb_repair_5', 'bb', 27000, 'raid_bb_repair_4'],
      ['raid_av_cats', 'av', 17000, null], ['raid_av_cats_2', 'av', 20000, 'raid_av_cats'], ['raid_av_cats_3', 'av', 23000, 'raid_av_cats_2'],
      ['raid_av_cats_4', 'av', 26000, 'raid_av_cats_3'], ['raid_av_cats_5', 'av', 29000, 'raid_av_cats_4'],
      ['raid_av_repair', 'av', 14000, null], ['raid_av_repair_2', 'av', 17000, 'raid_av_repair'], ['raid_av_repair_3', 'av', 20000, 'raid_av_repair_2'],
      ['raid_av_repair_4', 'av', 23000, 'raid_av_repair_3'], ['raid_av_repair_5', 'av', 26000, 'raid_av_repair_4'],
    ]);
    const f = (head: string, n: number, e: (k: number) => object) => lvIds(head, n).map((id, k) => [id, e(k)]);
    // 応急修理の 1 段の足し: 軽巡・重巡・戦艦は元の船体の 0.2 倍・水上機母艦は駆逐艦と同じ 0.5 倍（v0.13.1 IP3-3 の較正）
    const hull = [1.2, 1.4, 1.6, 1.8, 2];
    const hullAv = [1.5, 2, 2.5, 3, 3.5];
    expect(rows.map((a) => [a.id, a.effect])).toEqual([
      ...f('raid_cl_rapid', 3, (k) => ({ kind: 'ally_gun_rate', gunId: 'main_152mm', factor: [1.125, 1.25, 1.5][k] })),
      ...f('raid_cl_repair', 5, (k) => ({ kind: 'ally_hull_factor', factor: hull[k] })),
      ...f('raid_ca_shell', 3, (k) => ({ kind: 'ally_gun_damage', gunId: 'main_203mm', factor: [1.1, 1.2, 1.3][k] })),
      ...f('raid_ca_repair', 5, (k) => ({ kind: 'ally_hull_factor', factor: hull[k] })),
      ...f('raid_bb_radar', 3, (k) => ({ kind: 'ally_gun_dispersion', gunId: 'main_406mm', factor: [0.92, 0.86, 0.8][k] })),
      ...f('raid_bb_repair', 5, (k) => ({ kind: 'ally_hull_factor', factor: hull[k] })),
      ...f('raid_av_cats', 5, (k) => ({ kind: 'ally_black_cats', count: k + 3 })),
      ...f('raid_av_repair', 5, (k) => ({ kind: 'ally_hull_factor', factor: hullAv[k], torpedoHitsToSink: [2, 2, 3, 3, 4][k] })), // 九三式の本数は v0.13.1 IP3-3b のユーザーの決め U-A25
    ]);
    // 名「軽巡の速射 Lv1」・短い名「軽巡 速射 Lv1」・dock 0
    expect([ally('raid_cl_rapid').nameJa, ally('raid_cl_rapid').shortJa, ally('raid_av_cats_5').nameJa, ally('raid_bb_radar_3').shortJa]).toEqual(['軽巡の速射 Lv1', '軽巡 速射 Lv1', '水上機母艦の搭載機数 Lv5', '戦艦 射撃レーダー Lv3']);
    for (const a of rows) expect(a.dock, a.id).toBe(0);
    // 駆逐艦の補強 6 品は tier dd
    expect(ALLIES.filter((a) => a.tier === 'dd').map((a) => a.id)).toEqual(DD_UPS);
    expect(ALLIES.length).toBe(67);
    expect(rows.reduce((s, a) => s + a.price, 0)).toBe(679000); // v0.13.1 IP3-3b（IP3-3 の 573,000 から。U-A24 で艦級の順に）
    expect(ALLIES.reduce((s, a) => s + a.price, 0)).toBe(1388500);
    expect(ALLIES.filter((a) => a.kind !== 'upgrade' && a.kind !== 'refit').reduce((s, a) => s + a.price, 0)).toBe(183500);
    // 1 段ごとの値上がりは +3,000（設計の既定）・特別の強化は同じ艦級の応急修理 Lv2 の値段から
    for (const chain of raidUpgradeChains(ALLIES).filter((c) => c[0]!.tier !== 'dd')) for (let k = 1; k < chain.length; k++) expect(chain[k]!.price - chain[k - 1]!.price, chain[k]!.id).toBe(3000);
    for (const [sp, rep] of [['raid_cl_rapid', 'raid_cl_repair_2'], ['raid_ca_shell', 'raid_ca_repair_2'], ['raid_bb_radar', 'raid_bb_repair_2'], ['raid_av_cats', 'raid_av_repair_2']] as const) expect(ally(sp).price).toBe(ally(rep).price);
    // v0.13.1 IP3-3b（ユーザーの決め U-A24 の案の言葉「強化の値段を、上の艦級ほど高い並びに直す」）: 同じ段は 軽巡 ＜ 重巡 ＜ 水上機母艦 ＜ 戦艦
    for (const [key, n] of [['repair', 5], ['special', 3]] as const) {
      for (let k = 0; k < n; k++) {
        const price = (t: string): number => {
          const head = key === 'repair' ? `raid_${t}_repair` : `raid_${t}_${{ cl: 'rapid', ca: 'shell', bb: 'radar', av: 'cats' }[t]}`;
          return ally(lvIds(head, n)[k]!).price;
        };
        expect([price('cl') < price('ca'), price('ca') < price('av'), price('av') < price('bb')], `${key} Lv${k + 1}`).toEqual([true, true, true]);
      }
    }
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
    expect(RAID_ALLY_EN['raid_cl_repair_2']!.desc).toBe('Every light cruiser in your docks: hull ×1.4 of stock (Lv1 1,080 → 1,260). 2 Type 93 torpedoes still sink one. Always active once owned');
    expect(ally('raid_cl_repair_2').descJa).toBe('ドックの軽巡の船体を元の 1.4 倍にする（Lv1 の 1,080 → 1,260）。 九三式は今と同じく 2 本で沈む。 どのドックの軽巡にも効く・持っていればいつも効く');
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
      ['V-S8', (l) => void (eff(l, 'raid_bb_radar_2')['factor'] = 0.95)], // 散布が Lv1（0.92）より広い＝弱い
      ['V-S8', (l) => void (eff(l, 'raid_av_cats_3')['count'] = 4)],
      ['V-S8', (l) => void (eff(l, 'raid_ca_repair_5')['factor'] = 1.7)], // Lv4（1.8）より弱い
    ];
    for (const [code, mut] of cases) expect(() => getRaidAllyCatalogue(withAllies(mut)), `${code} ${mut.toString()}`).toThrow(code);
  });
  it('鎖の段はみな同じ砲・ゲームが使う四捨五入の値で 1 つ前より強い（V-S8。IP3-2c の規則の見直し）', () => {
    const cases: [string, (l: Rec[]) => void][] = [
      // 効くのは一番上の段だけ＝Lv2 が副砲なら主砲の Lv1 の速射が消える（readEffect は通る・倍率は強い）
      ['と同じ砲 main_152mm', (l) => void (eff(l, 'raid_cl_rapid_2')['gun_id'] = 'sec_127mm')],
      ['と同じ砲 main_406mm', (l) => void (eff(l, 'raid_bb_radar_3')['gun_id'] = 'sec_127mm')],
      ['の値 105 は 1 つ前の段 raid_ca_shell の 105 より強い', (l) => void (eff(l, 'raid_ca_shell_2')['factor'] = 1.101)], // 95 × 1.1・1.101 はどちらも 105
      ['の値 1080 は 1 つ前の段 raid_cl_repair の 1080 より強い', (l) => void (eff(l, 'raid_cl_repair_2')['factor'] = 1.2005)], // 900 × 1.2005 = 1,080.45
      ['の値 276 は 1 つ前の段 raid_bb_radar の 276 より強い', (l) => void (eff(l, 'raid_bb_radar_2')['factor'] = 0.919)], // 300 × 0.919 = 275.7
    ];
    for (const [msg, mut] of cases) expect(() => getRaidAllyCatalogue(withAllies(mut)), mut.toString()).toThrow(msg);
    // 今の表はどの鎖も同じ砲で、四捨五入の値が段ごとに強い（Boot が通る）
    expect(() => getRaidAllyCatalogue(withAllies(() => undefined))).not.toThrow();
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
    expect(r.ok && [r.state.points, r.state.owned.includes('raid_cl_repair')]).toEqual([88000, true]); // 軽巡の応急修理 Lv1 は 12,000 点（v0.13.1 IP3-3 の較正）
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
