// 殴り込みモードの模擬（v0.10.0 S0b）: 方針の違いを軽い組 N 40（seed 1〜40）で見る（1 面・全戦力と 3 隊）と、同じ seed の集計が 2 回回して同じ（決定性）。
// 表（N 400・v0.10.1 IP1）: 1 面の全戦力は 陽動＋奇襲 72.0%・包囲連携 60.0%・波状攻撃 45.3%・強襲 23.5%（S0b は 77.3・76.3・65.5・32.5）。ここでは余白のいらない大きな差だけを見る: 強襲は 2 つより
// 20 点以上低い・強襲は艇を多く失う。
import { describe, expect, it } from 'vitest';
import { raidLightCells } from './raid-kit';

const SEEDS = Array.from({ length: 40 }, (_, i) => 1 + i);

describe('殴り込みの方針の違い（軽い組 N 40・1 面）', () => {
  it('全戦力: 強襲は陽動＋奇襲・包囲連携より 20 点以上低い。3 隊: 強襲は奇襲より艇を多く失い、魚雷への射撃は 1 夜に何本か壊すがまれ', () => {
    const c = raidLightCells(['S1:assault×4+DD2', 'S1:decoy_stealth×4+DD2', 'S1:envelop×4+DD2', 'S1:assault×3', 'S1:decoy_stealth×3'], SEEDS);
    const a = c.get('S1:assault×4+DD2')!;
    expect(c.get('S1:decoy_stealth×4+DD2')!.winPct).toBeGreaterThan(a.winPct + 20);
    expect(c.get('S1:envelop×4+DD2')!.winPct).toBeGreaterThan(a.winPct + 20);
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
