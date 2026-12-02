// 殴り込みモードの模擬（v0.10.0 S0）: 陽動の効き（D1・D2）と方針の違い（P1・P2・P4）を軽い組 N 60（seed 1〜60）で、同じ seed の表が同じ（決定性）ことを見る。
// P3（陽動なしの 4 隊は強襲が奇襲より勝つ）は 4 隊 2 行で重いので表（scripts/raid-sim の TABLE=2）だけ。
import { describe, expect, it } from 'vitest';
import { raidBandChecks } from '../src/systems/raid-calibration';
import { RAID_SETUP, raidLightCells } from './raid-kit';

const SEEDS = Array.from({ length: 60 }, (_, i) => 1 + i);

describe('殴り込みの陽動の効きと方針の違い（軽い組 N 60）', () => {
  it('陽動で奇襲の隊の命中と勝ちが上がる（D1・D2）・手持ち 1 隊はどの方針でも勝てない（P1）・陽動つきは奇襲が強襲より勝つ（P2）・強襲は奇襲より艇を失う（P4）', () => {
    const cells = raidLightCells(['assault×1', 'stealth×1', 'assault×2', 'stealth×2', 'decoy+stealth×2', 'decoy+assault×2'], SEEDS);
    const checks = raidBandChecks(RAID_SETUP.rules, cells);
    expect(checks.map((x) => x.id)).toEqual(['D1', 'D2', 'P2', 'P4', 'P1']);
    expect(checks.filter((x) => !x.ok).map((x) => `${x.id} ${x.text}`)).toEqual([]);
  }, 120_000);

  it('同じ seed の集計は 2 回回しても同じ', () => {
    const seeds = SEEDS.slice(0, 8);
    expect(raidLightCells(['R3'], seeds)).toEqual(raidLightCells(['R3'], seeds));
  }, 60_000);
});
