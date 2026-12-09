// 殴り込みモードの模擬（v0.10.0 S0b）: 2〜5 面の狙い（全戦力の一番良い方針の勝ち）を軽い組 N 40（seed 1〜40）で見る。行は表（scripts/raid-sim の TABLE=2・N 400）で面ごとに一番だった方針だけ
// （v0.10.1 IP1 の隊の U ターンの直しと帯の較正の後: 2 面 包囲連携・3 面 陽動＋奇襲・4 面 陽動＋奇襲・5 面 包囲連携。S0b は 3・4 面が波状攻撃。v0.10.1 IP2 で 3 面 波状攻撃・4 面 強襲に替わった＝下の BEST）。軽い組は揺れるので狙いに ± 12 点の余白
// （表の本番は余白なし）。面ごとに難しくなる（勝ちが下がる）も余白つきで見る。
// v0.10.3（ユーザーの決め U-A10）: 帯と面の狙いは装備 4 品（raid.json の sim.gear）を持った艇で測る（tests/raid-kit の raidLightCells）。その表（N 400）で一番は 2 面 包囲連携 62.0%・3 面 包囲連携 47.8%
// （装備の速い魚雷で波状攻撃は 17.8% と一番ではなくなった）・4 面 強襲 30.0%・5 面 包囲連携 23.0%。
// v0.10.3 IP1（殴り込みの魚雷は 4 本固定・装備 3 品・沈む本数 12・7・18・19）の表（N 400・4 隊＋駆逐艦 2）で一番は 2 面 包囲連携 66.0%・3 面 陽動＋奇襲 49.8%・4 面 強襲 29.0%・5 面 包囲連携 23.3%。
// v0.10.3 IP2（同じ側で待つ隊の筋・夜明けの締め切り・4 面の沈む本数 22・自動が強襲を選ぶのは残り 60 秒から）の表で一番は 2 面 包囲連携 68.0%・3 面 陽動＋奇襲 43.3%・4 面 包囲連携 33.3%
// （締め切りで包囲連携も夜明けの前にそろって寄るようになり、強襲は 16.8%）・5 面 包囲連携 20.3%。
// v0.10.3 IP3（味方の駆逐艦は主砲 2〜3 発で沈み・砲は護衛の駆逐艦だけ・沈む本数 12・13・8・24・19）と待ち伏せの粘りの表で一番は 2 面 包囲連携 64.5%・3 面 陽動＋奇襲 49.5%（自動 49.8）・
// 4 面 包囲連携 29.0%・5 面 包囲連携 25.8%（一番の方針は IP2 と同じ）。
import { describe, expect, it } from 'vitest';
import { RAID_RULES, raidLightCells } from './raid-kit';

const SEEDS = Array.from({ length: 40 }, (_, i) => 1 + i);
const SLACK = 12;
// v0.10.3 IP2 の表（装備 3 品・4 隊＋駆逐艦 2）で一番: 2 面 包囲連携・3 面 陽動＋奇襲・4 面 包囲連携・5 面 包囲連携（v0.10.3 IP1 は 4 面が強襲・v0.10.3 は 3 面も包囲連携・v0.10.1 IP2 は 3 面が波状攻撃）
const BEST = ['S2:envelop×4+DD2', 'S3:decoy_stealth×4+DD2', 'S4:envelop×4+DD2', 'S5:envelop×4+DD2'] as const;

describe('殴り込みの 2〜5 面の狙い（軽い組 N 40・標準の戦力＝4 隊＋駆逐艦 2・表で一番だった方針）', () => {
  it('2 面 55〜70%・3 面 40〜55%・4 面 25〜40%・5 面 15〜30%（± 12）で、面ごとに下がる', () => {
    const cells = raidLightCells(BEST, SEEDS);
    const wins = BEST.map((id) => cells.get(id)!.winPct);
    const miss: string[] = [];
    wins.forEach((w, i) => {
      const sg = RAID_RULES.stages[i + 1]!;
      if (!(w >= sg.winMinPct! - SLACK && w <= sg.winMaxPct! + SLACK)) miss.push(`${BEST[i]} ${w.toFixed(1)}%（狙い ${sg.winMinPct}〜${sg.winMaxPct}% ± ${SLACK}）`);
      if (i > 0 && !(w < wins[i - 1]! + SLACK)) miss.push(`${BEST[i]} ${w.toFixed(1)}% が前の面 ${wins[i - 1]!.toFixed(1)}% より高い`);
    });
    expect(miss).toEqual([]);
    // 5 面は 2 面よりはっきり難しい
    expect(wins[3]!).toBeLessThan(wins[0]! - 15);
  }, 240_000);
});
