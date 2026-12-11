// 殴り込みの夜の水上機（core/raid-air）の、隊の側の口（v0.10.4 S2b で core/raid-air から分けた）: 乗っている隊の機銃の対空（stepAa・raidAaAim）と AI の隊の回避（raidAirDodge）。
// 対空（ユーザーの要望 2026-12-10「機銃の優先順位は水上機にしてください」「水上機を撃てるようにお願いします」）: ［機銃］を押している人の操縦の隊（aaSquad）の戦える艇ごとに、
// 任務の対空と同じ core/aa-fire の stepAaFire（1 発 0.5% ÷ 速力帯の散布・射程 650 m・艇首と艇尾の死角・発の間隔は艇の砲の組。殴り込みに弾倉は無い）。撃墜は凍結の core/air-down。
// 乱数は +64（撃った 1 発に 1 回。押していなければ引かない）。Phaser 非依存・毎ステップ確保しない。
import { AA_FIRING, AA_SRC_SEAPLANE, pushAaTarget, stepAaFire } from './aa-fire';
import { downSeaplane } from './air-down';
import type { BoatInput } from './boat-motion';
import type { RaidAir } from './raid-air';
import type { RaidWorld } from './raid-types';
import { raidBoatActive } from './raid-units';
import { seaplaneActive, seaplanePose } from './seaplane';

/**
 * v0.10.4 S2b: 対空。飛んでいる機（接近〜去る）の位置を枠へ入れ、［機銃］を押している隊の戦える艇ごとに任務の stepAaFire（押していない艇と隊は呼ばない＝乱数を引かない）。
 * 撃墜は downSeaplane（落下中の爆弾と照明弾はそのまま）。艇の target は枠の番号のまま残る（絵の曳光弾が機へ向く＝systems/raid-mg-view）
 */
export function stepAa(w: RaidWorld, air: RaidAir, realDt: number): void {
  const t = air.targets;
  t.n = 0;
  const p = air.setup.plane;
  for (let i = 0; i < air.sorties.length; i++) {
    const o = air.sorties[i]!;
    if (!o.launched || !seaplaneActive(o.state)) continue;
    const q = seaplanePose(o.state, p, air.pose);
    if (q.alpha <= 0) continue;
    pushAaTarget(t, o.check.boat.x + q.dx, o.check.boat.y + q.dy, AA_SRC_SEAPLANE, i);
  }
  const s = air.aaSquad;
  const sq = s >= 0 ? w.squads[s] : undefined;
  if (sq === undefined || !sq.manual) return;
  const su = air.setup;
  for (let k = 0; k < sq.boats.length; k++) {
    const b = sq.boats[k]!;
    const st = air.aaStates[b.unit]!;
    const live = raidBoatActive(b);
    const before = st.rounds;
    const hit = stepAaFire(st, su.gun, su.aa, null, null, true, live, b.band, b.state, t, air.aaRng, realDt);
    air.aaRounds += st.rounds - before;
    if (hit < 0) continue;
    const sortie = t.idx[hit]!;
    const x = t.x[hit]!;
    const y = t.y[hit]!;
    t.live[hit] = false;
    if (downSeaplane(air.sorties[sortie]!.state)) {
      air.downed++;
      air.fx?.onAirDown(sortie, x, y);
    }
  }
}

/** v0.10.4 S2b: 艇 u の機銃が今撃っている水上機の位置（撃っていなければ null。絵の曳光弾の向き） */
export function raidAaAim(air: RaidAir, u: number, out: { x: number; y: number }): { x: number; y: number } | null {
  const st = air.aaStates[u];
  if (st === undefined || st.status !== AA_FIRING || st.target < 0 || st.target >= air.targets.n || !air.targets.live[st.target]) return null;
  out.x = air.targets.x[st.target]!;
  out.y = air.targets.y[st.target]!;
  return out;
}

/** AI の隊の回避（core/raid-squads が方針の指令の後に呼ぶ。人が乗った隊と撃つ段は呼ばない）: 反応の後の振っている間は振った針路と速さの下限 */
export function raidAirDodge(air: RaidAir, q: number, out: BoatInput): void {
  if (!(air.dodgeLeftS[q]! > 0 && air.dodgeDelayS[q]! <= 0) || Number.isNaN(air.dodgeHeadingDeg[q]!)) return;
  out.headingDeg = air.dodgeHeadingDeg[q]!;
  if (out.speed01 < air.setup.dodgeSpeed01) out.speed01 = air.setup.dodgeSpeed01;
}
