// 殴り込みの重巡の VT 信管（v0.13.9 の追加装備。値は data/raid.json の allies.fittings の aa_*）: 段の aa_range_m の内を飛ぶ敵の水上機（core/raid-air の飛んでいる機の枠 targets）を、
// 1 機 1 隻ごとに実秒あたり aa_rate_per_s の割合で撃ち落とす＝照明弾と爆弾から艇を守る。艦には効かない（史実も対空の信管）・水上機のいない面（1〜9 面）では何もしない。
// 開戦の open_fire_s 秒は撃たない。乱数は seed+66（届く機がある重巡がいる時だけ、1 機に 1 回引く）。買っていない夜は 1 回も引かない＝1 ビットも同じ。
// 撃墜は凍結の core/air-down（乗っている隊の機銃＝core/raid-air-aa と同じ。先に機銃が撃つ）。Phaser 非依存・確保しない。
import { downSeaplane } from './air-down';
import type { RaidAir } from './raid-air';
import type { RaidWorld } from './raid-types';

/** 重巡みなの 1 ステップ（core/raid-air の stepAa の後に 1 回。targets は同じステップの枠） */
export function stepRaidShipAa(w: RaidWorld, air: RaidAir, realDt: number): void {
  const t = air.targets;
  if (t.n === 0 || w.nowS < w.setup.rules.enemy.openFireS) return;
  const f = w.setup.rules.allies.fittings;
  for (let k = 0; k < w.allies.length; k++) {
    const a = w.allies[k]!;
    const r = w.setup.allyTiers[a.tier]!.fit.aaRangeM;
    if (r <= 0 || !a.afloat || a.gone) continue;
    const p = 1 - Math.exp(-f.aaRatePerS * realDt);
    for (let i = 0; i < t.n; i++) {
      if (!t.live[i]) continue;
      const dx = t.x[i]! - a.state.x;
      const dy = t.y[i]! - a.state.y;
      if (dx * dx + dy * dy > r * r || w.rng.allyAa.next() >= p) continue;
      t.live[i] = false;
      if (downSeaplane(air.sorties[t.idx[i]!]!.state)) {
        air.downed++;
        w.shipAaDowned++;
        air.fx?.onAirDown(t.idx[i]!, t.x[i]!, t.y[i]!);
      }
    }
  }
}
