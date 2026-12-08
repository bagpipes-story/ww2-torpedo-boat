// 殴り込みモードの模擬の帯を軽い組で見る（v0.10.0 S0・S0b）: 1 面の全体方針「自動」の 4 つの編成（data/raid.json の sim.bands）を N 80（seed 1〜80）で。
// 軽い組は表（scripts/raid-sim の TABLE=2・N 400）の先頭の 80 夜。帯の端に寄った値は軽い組で裏返りうるので余白 ± 5 点を付ける（表の本番は余白なし）。つまみや規則を動かしたら表と比べ直す。
// v0.10.3 IP1 の表（N 400・装備 3 品）: 1 隊 0.0%・2 隊 16.0%・3 隊 46.5%・4 隊＋駆逐艦 2 隻 81.8%。v0.10.3 IP2（同じ側で待つ隊の筋・夜明けの締め切り）: 0.0・16.0・41.5・81.3%。
import { describe, expect, it } from 'vitest';
import { raidBandChecks } from '../src/systems/raid-calibration';
import { RAID_RULES, raidLightCells } from './raid-kit';

const SEEDS = Array.from({ length: 80 }, (_, i) => 1 + i);

describe('殴り込みの 1 面の帯（軽い組 N 80・自動）', () => {
  it('手持ち 1 隊は 3% 以下・2 隊 10〜25%・3 隊 30〜50%・4 隊＋駆逐艦 2 隻 65〜85%（± 5）。隊を足すほど勝ちが上がる', () => {
    const cells = raidLightCells(['S1:auto×1', 'S1:auto×2', 'S1:auto×3', 'S1:auto×4+DD2'], SEEDS);
    const checks = raidBandChecks(RAID_RULES, cells, 5);
    expect(checks.map((x) => x.id)).toEqual(['R1', 'R2', 'R3', 'R4']);
    expect(checks.filter((x) => !x.ok).map((x) => `${x.id} ${x.text}`)).toEqual([]);
    const wins = [...cells.values()].map((c) => c.winPct);
    expect(wins).toEqual([...wins].sort((a, b) => a - b));
  }, 180_000);
});
