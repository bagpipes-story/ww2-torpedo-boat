// 殴り込みモードの模擬の帯を軽い組で見る（v0.10.0 S0）: 全隊が方針「自動」の 4 つの編成（data/raid.json の sim.bands）を N 80（seed 1〜80）で。
// 軽い組の選び方: 表（scripts/raid-sim の TABLE=2・N 400）の 400 夜を 80 夜ずつ 5 つに割ると R1 0〜1.3・R2 15.0〜23.8・R3 40.0〜46.3・R4 68.8〜78.8%（400 夜は 0.5・20.0・43.5・73.3）で
// どの組も帯の内。先頭の組（seed 1〜80: 0・20.0・43.8・71.3）を使い、余白は付けない。つまみや規則を動かしたら 5 組をもう一度比べる。本数の表は scripts/raid-sim の TABLE=2。
import { describe, expect, it } from 'vitest';
import { raidBandChecks } from '../src/systems/raid-calibration';
import { RAID_SETUP, raidLightCells } from './raid-kit';

const SEEDS = Array.from({ length: 80 }, (_, i) => 1 + i);

describe('殴り込みの帯（軽い組 N 80・自動）', () => {
  it('手持ち 1 隊は 3% 以下・2 隊 10〜25%・3 隊 30〜50%・4 隊＋駆逐艦 2 隻 65〜85%。隊を足すほど勝ちが上がる', () => {
    const cells = raidLightCells(['R1', 'R2', 'R3', 'R4'], SEEDS);
    const checks = raidBandChecks(RAID_SETUP.rules, cells);
    expect(checks.map((x) => x.id)).toEqual(['R1', 'R2', 'R3', 'R4']);
    expect(checks.filter((x) => !x.ok).map((x) => `${x.id} ${x.text}`)).toEqual([]);
    const wins = [...cells.values()].map((c) => c.winPct);
    expect(wins).toEqual([...wins].sort((a, b) => a - b));
  }, 120_000);
});
