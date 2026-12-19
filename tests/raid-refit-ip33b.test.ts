// v0.13.1 IP3-3b: ユーザーの決め U-A24（2026-12-19「砲撃と爆弾も数える（推奨）」＝殴り込みの夜の点に、味方の艦の砲とブラックキャットの爆弾が旗艦に当てた魚雷 1 本ぶんも
// 1 命中 100 点）と U-A25（同「魚雷にも耐える（推奨）」＝水上機母艦の応急修理の段で母艦を沈める九三式の本数 Lv1・2 は 2 本・Lv3・4 は 3 本・Lv5 は 4 本）。
// 駆逐艦だけの夜の点は前と同じ（旗艦を撃つ艦もブラックキャットもいない）・夜の終わりの板の旗艦への命中は魚雷 ＋ 砲爆撃でちょうど旗艦の命中（前は砲爆撃を 2 度足していた）・
// 九三式の本数は data（store.json の応急修理の effect.torpedo_hits_to_sink）から出撃の写しへ・壊れた表は Boot で止まる（V-S8）。
import { describe, expect, it } from 'vitest';
import { gameData, type GameData } from '../src/config/game-data';
import { getRaidRules } from '../src/config/raid-data';
import { applyRaidUpgrades } from '../src/config/raid-loadout';
import { getRaidAllyCatalogue } from '../src/config/raid-store-data';
import { raidAllyDamageShip } from '../src/core/raid-ally';
import { raidNightCountsOf, raidNightScore } from '../src/core/raid-allies';
import { stepRaidEnemyTorpedoes } from '../src/core/raid-enemy-torpedoes';
import { RAID_TIER_AV, RAID_TIER_BB } from '../src/core/raid-refit';
import { RAID_END_NONE, RAID_END_WIN, RAID_FLAGSHIP, type RaidWorld } from '../src/core/raid-types';
import { createRaidWorld, stepRaidWorld } from '../src/core/raid-world';
import { launchTorpedo } from '../src/core/torpedo';
import { buildRaidSetup, raidForceOf } from '../src/systems/raid-setup';
import { raidEndCountsOf, raidEndLinesJa } from '../src/ui/raid-lines';
import { raidEndLinesEn } from '../src/ui/raid-lines-en';
import { raidSetup } from './raid-kit';
import { ALLIES, lvIds, type Rec } from './raid-class-kit';

const P = getRaidAllyCatalogue(gameData).points;
const run = (w: RaidWorld): RaidWorld => {
  while (stepRaidWorld(w) === RAID_END_NONE);
  return w;
};
/** 前（U-A7 のまま）の点: 魚雷の命中 × hit ＋ 撃沈した護衛 × escort_sunk ＋ 勝ち */
const oldScore = (w: RaidWorld): number => w.torpedoHits * P.hit + w.escortsSunk * P.escortSunk + (w.end === RAID_END_WIN ? P.win : 0);

describe('U-A24: 旗艦への砲と爆弾の魚雷 1 本ぶんも点に', () => {
  it('駆逐艦だけの夜は前と同じ点（9 つの面 × 2 つの編成 × 2 夜。旗艦への砲爆撃は 0）', () => {
    let nights = 0;
    let points = 0;
    for (const stage of [1, 3, 5, 8, 10, 12, 14, 18, 24]) {
      for (const [sq, dd] of [[4, 2], [8, 4]] as const) {
        const force = raidForceOf(sq, dd, 'auto', Array.from({ length: dd }, (_, k) => k + 1), Array.from({ length: dd }, () => 0));
        for (const seed of [1, 2]) {
          const w = run(createRaidWorld(raidSetup(stage), force, seed));
          const c = raidNightCountsOf(w);
          expect([w.flagGunTorpedoes, c.gunHits], `${stage} ${sq}+${dd} ${seed}`).toEqual([0, 0]);
          expect(raidNightScore(P, c), `${stage} ${sq}+${dd} ${seed}`).toBe(oldScore(w));
          nights++;
          points += raidNightScore(P, c);
        }
      }
    }
    expect(nights).toBe(36);
    expect(points).toBeGreaterThan(0); // 点の無い夜ばかりではない
  }, 600000);

  it('戦艦の夜: 点は（魚雷の命中 ＋ 砲の魚雷 1 本ぶん）× 100。板の旗艦への命中は魚雷 ＋ 砲撃でちょうど旗艦の命中・板の数と点の数は同じ', () => {
    const w = run(createRaidWorld(raidSetup(1), raidForceOf(1, 2, 'auto', [1, 2], [RAID_TIER_BB, RAID_TIER_BB]), 3));
    const flag = w.ships[RAID_FLAGSHIP]!;
    expect(w.flagGunTorpedoes).toBeGreaterThan(0);
    const c = raidNightCountsOf(w);
    expect(c.gunHits).toBe(w.flagGunTorpedoes);
    expect(raidNightScore(P, c)).toBe(oldScore(w) + w.flagGunTorpedoes * P.hit);
    const e = raidEndCountsOf(w, 'x');
    expect(e.flagHits + e.flagGun!).toBe(flag.hitsTaken);
    expect(e.flagHits).toBeGreaterThanOrEqual(0);
    expect(e.flagHits).toBeLessThanOrEqual(e.hits);
    expect(flag.hitsTaken).toBeLessThanOrEqual(e.flagHitsToSink);
    expect(raidEndLinesJa(e)[0]).toBe(`旗艦への命中 ${flag.hitsTaken}/${e.flagHitsToSink}（うち砲撃 ${w.flagGunTorpedoes} 本ぶん）`);
    expect(raidEndLinesEn(e, 'x')[0]).toBe(`Flagship hits ${flag.hitsTaken}/${e.flagHitsToSink} (${w.flagGunTorpedoes} by gunfire)`);
    // 板の「命中 N 本」＋「うち砲撃 K 本ぶん」＝点の命中
    expect(e.hits + e.flagGun!).toBe(c.hits + c.gunHits);
  }, 120000);

  it('ブラックキャットの爆弾が旗艦に当てた魚雷 1 本ぶんも同じ口（raidAllyDamageShip）で数える', () => {
    const w = createRaidWorld(raidSetup(1), raidForceOf(1, 1, 'auto', [1], [RAID_TIER_AV]), 5);
    const flag = w.ships[RAID_FLAGSHIP]!;
    const before = raidNightScore(P, raidNightCountsOf(w));
    raidAllyDamageShip(w, flag, w.setup.stage.flagGunPerTorpedo * 2);
    expect([w.flagGunTorpedoes, flag.hitsTaken]).toEqual([2, 2]);
    expect(raidNightScore(P, raidNightCountsOf(w)) - before).toBe(2 * P.hit);
    expect(raidEndCountsOf(w, 'x').flagHits).toBe(0);
  });
});

/** 母艦（第 1 ドック）の夜の正横から九三式を n 本当てて、浮いているか */
function tenderAfter(d: GameData, n: number): { afloat: boolean[]; need: number } {
  const s = buildRaidSetup(d, 1);
  const w = createRaidWorld(s, raidForceOf(1, 1, 'auto', [1], [RAID_TIER_AV]), 9);
  const a = w.allies[0]!;
  const tp = s.enemyTorpedo;
  const t = w.enemyTorpedoes[0]!;
  const afloat: boolean[] = [];
  for (let k = 0; k < n; k++) {
    launchTorpedo(t, a.state.x, a.state.y, 0, false, false, 0, 0, 0);
    t.runM = tp.armingM + 1;
    stepRaidEnemyTorpedoes(w, s.stepS * s.timeScale, s.stepS);
    expect(t.active, `${k}`).toBe(false); // 母艦に当たった
    afloat.push(a.afloat);
  }
  return { afloat, need: s.allyTiers[RAID_TIER_AV]!.torpedoHitsToSink };
}

describe('U-A25: 水上機母艦の応急修理は九三式にも耐える', () => {
  it('段ごとの本数（data）: Lv1・2 は 2 本・Lv3・4 は 3 本・Lv5 は 4 本。ほかの艦級の応急修理は本数を持たない', () => {
    const want = [2, 2, 3, 3, 4];
    lvIds('raid_av_repair', 5).forEach((id, k) => {
      const e = ALLIES.find((a) => a.id === id)!.effect!;
      expect(e.kind === 'ally_hull_factor' && e.torpedoHitsToSink, id).toBe(want[k]);
      expect(getRaidRules(applyRaidUpgrades(gameData, [id])).allies.refits.av.torpedoHitsToSink, id).toBe(want[k]);
    });
    expect(getRaidRules(applyRaidUpgrades(gameData, lvIds('raid_av_repair', 5))).allies.refits.av.torpedoHitsToSink).toBe(4); // 一番上の段
    expect(getRaidRules(gameData).allies.refits.av.torpedoHitsToSink).toBe(2);
    for (const t of ['cl', 'ca', 'bb', 'dd'] as const) {
      for (const a of ALLIES.filter((x) => x.tier === t && x.effect?.kind === 'ally_hull_factor')) expect(a.effect!.kind === 'ally_hull_factor' && a.effect!.torpedoHitsToSink, a.id).toBeUndefined();
    }
    // 本数が今と同じ段（Lv1・2）なら raid.json は同じ物（船体だけ替わる）
    expect(applyRaidUpgrades(gameData, ['raid_av_repair_2']).raid).toBe(gameData.raid);
    expect(applyRaidUpgrades(gameData, ['raid_av_repair_3']).raid).not.toBe(gameData.raid);
    // 軽巡・重巡・戦艦の Lv5 は段の本数を替えない
    const r5 = getRaidRules(applyRaidUpgrades(gameData, ['raid_cl_repair_5', 'raid_ca_repair_5', 'raid_bb_repair_5'])).allies.refits;
    expect([r5.cl.torpedoHitsToSink, r5.ca.torpedoHitsToSink, r5.bb.torpedoHitsToSink]).toEqual([2, 2, 3]);
  });

  it('世界: 応急修理 Lv5 の母艦は九三式 3 本に耐えて 4 本目で沈む（Lv3 は 3 本目・補強なしと Lv2 は 2 本目）', () => {
    const lv5 = tenderAfter(applyRaidUpgrades(gameData, ['raid_av_repair_5']), 4);
    expect(lv5).toEqual({ afloat: [true, true, true, false], need: 4 });
    expect(tenderAfter(applyRaidUpgrades(gameData, ['raid_av_repair_3']), 3)).toEqual({ afloat: [true, true, false], need: 3 });
    expect(tenderAfter(applyRaidUpgrades(gameData, ['raid_av_repair_2']), 2)).toEqual({ afloat: [true, false], need: 2 });
    expect(tenderAfter(gameData, 2)).toEqual({ afloat: [true, false], need: 2 });
  });

  it('壊れた表は Boot で止まる（V-S8）: 駆逐艦の段・今の本数より少ない・整数でない・上限の外・段が上がって減る・抜けた段・一番上が今と同じ', () => {
    const withAllies = (mut: (list: Rec[]) => void): GameData => {
      const store = JSON.parse(JSON.stringify((gameData as unknown as Rec)['store'])) as Rec;
      mut(store['allies'] as Rec[]);
      return { ...gameData, store } as unknown as GameData;
    };
    const eff = (l: Rec[], id: string): Rec => l.find((a) => a['id'] === id)!['effect'] as Rec;
    const cases: [string, (l: Rec[]) => void][] = [
      ['軽巡から上の段だけ', (l) => void (eff(l, 'raid_dd_repair')['torpedo_hits_to_sink'] = 2)],
      ['以上 8 以下の整数', (l) => void (eff(l, 'raid_av_repair')['torpedo_hits_to_sink'] = 1)],
      ['以上 8 以下の整数', (l) => void (eff(l, 'raid_av_repair_3')['torpedo_hits_to_sink'] = 2.5)],
      ['以上 8 以下の整数', (l) => void (eff(l, 'raid_av_repair_5')['torpedo_hits_to_sink'] = 9)],
      ['以上 8 以下の整数', (l) => void (eff(l, 'raid_bb_repair')['torpedo_hits_to_sink'] = 2)], // 戦艦の今は 3 本
      ['は 1 つ前の段の 3 以上', (l) => void (eff(l, 'raid_av_repair_5')['torpedo_hits_to_sink'] = 2)],
      ['が無い', (l) => void delete eff(l, 'raid_av_repair_2')['torpedo_hits_to_sink']],
      ['一番上の段で今の本数（2）より多い', (l) => lvIds('raid_av_repair', 5).forEach((id) => void (eff(l, id)['torpedo_hits_to_sink'] = 2))],
      ['V-S8', (l) => void (eff(l, 'raid_cl_rapid')['torpedo_hits_to_sink'] = 3)], // 応急修理のほかは持てない
    ];
    for (const [msg, mut] of cases) expect(() => getRaidAllyCatalogue(withAllies(mut)), mut.toString()).toThrow(msg);
    // 軽巡の鎖に置いても通る（形は艦級を選ばない）
    expect(() => getRaidAllyCatalogue(withAllies((l) => lvIds('raid_cl_repair', 5).forEach((id, k) => void (eff(l, id)['torpedo_hits_to_sink'] = k < 4 ? 2 : 3))))).not.toThrow();
  });
});
