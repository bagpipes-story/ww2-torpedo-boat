// 殴り込みモードの模擬（v0.10.0 S0b）: 方針の違いを軽い組 N 40（seed 1〜40）で見る（1 面・全戦力と 3 隊）と、同じ seed の集計が 2 回回して同じ（決定性）。
// 表（N 400・v0.10.1 IP1）: 1 面の全戦力は 陽動＋奇襲 72.0%・包囲連携 60.0%・波状攻撃 45.3%・強襲 23.5%（S0b は 77.3・76.3・65.5・32.5。v0.10.1 IP2 は 76.8・69.5・38.0・52.0＝駆逐艦の Mk 15 で強襲が強くなった）。ここでは余白のいらない大きな差だけを見る: 強襲は 2 つより
// 10 点以上低い（IP1 までは 20 点）・強襲は艇を多く失う。
// v0.10.3（ユーザーの決め U-A10。軽い組は装備 4 品＝raid.json の sim.gear）の表（N 400）: 1 面の全戦力は 包囲連携 89.8%・陽動＋奇襲 82.8%・強襲 72.5%・波状攻撃 39.3%。陽動＋奇襲と強襲の差は
// 10 点ほどに縮んだ（装備の速い魚雷は逃げる旗艦にも届く）ので、物差しは 包囲連携 − 強襲 ≥ 10 点・陽動＋奇襲 > 強襲。魚雷への射撃は 1 面の倍率 4 → 12 で 1 夜に壊す本数が増えたが、
// 撃った本数の 2 割に届かない（軽い組で最大 18%）。
// v0.10.3 IP1（殴り込みの魚雷は 4 本固定・装備 3 品・1 面の沈む本数 12・魚雷への射撃の倍率 8・陽動の隊は最後に強襲）の表（N 400）: 1 面の 4 隊＋駆逐艦 2 は 陽動＋奇襲 81.8%・包囲連携 78.8%・
// 強襲 57.8%・波状攻撃 29.0%。3 隊の強襲は艇を 46.7% 失い、奇襲は 21.6%。魚雷への射撃で壊されるのは撃った本数の約 16〜17%（倍率 12 のままでは約 25%）。
// v0.10.3 IP2（同じ側で待つ隊の筋・夜明けの締め切り）の表（N 400）: 陽動＋奇襲 81.3%・包囲連携 77.5%・強襲 57.8%・波状攻撃 35.0%。
import { describe, expect, it } from 'vitest';
import { raidLightCells } from './raid-kit';

const SEEDS = Array.from({ length: 40 }, (_, i) => 1 + i);

describe('殴り込みの方針の違い（軽い組 N 40・1 面）', () => {
  // v0.10.1 IP2: 味方の駆逐艦が史実の Mk 15（45 kt）を早く撃ち込み、敵の砲が駆逐艦に向く間に寄れるので強襲が強くなった（N 400: 強襲 52.0%・陽動＋奇襲 76.8%・包囲連携 69.5%。IP1 は 23.5・72.0・60.0）＝差の物差しを 20 → 10 点
  it('全戦力: 強襲は包囲連携より 10 点以上・陽動＋奇襲より低い。3 隊: 強襲は奇襲より艇を多く失い、魚雷への射撃は 1 夜に何本か壊すがまれ', () => {
    const c = raidLightCells(['S1:assault×4+DD2', 'S1:decoy_stealth×4+DD2', 'S1:envelop×4+DD2', 'S1:assault×3', 'S1:decoy_stealth×3'], SEEDS);
    const a = c.get('S1:assault×4+DD2')!;
    expect(c.get('S1:decoy_stealth×4+DD2')!.winPct).toBeGreaterThan(a.winPct);
    expect(c.get('S1:envelop×4+DD2')!.winPct).toBeGreaterThan(a.winPct + 10);
    expect(c.get('S1:assault×3')!.boatsSunkPct).toBeGreaterThan(c.get('S1:decoy_stealth×3')!.boatsSunkPct);
    for (const cell of c.values()) {
      expect(cell.shotDownMean).toBeGreaterThan(0);
      expect(cell.shotDownMean).toBeLessThan(cell.firedMean * 0.25);
    }
  }, 240_000);

  it('同じ seed の集計は 2 回回しても同じ（面と方針を替えても）', () => {
    const seeds = SEEDS.slice(0, 6);
    const ids = ['S1:auto×3', 'S3:waves×4+DD2', 'S5:envelop×4+DD2'];
    expect(raidLightCells(ids, seeds)).toEqual(raidLightCells(ids, seeds));
  }, 120_000);
});
