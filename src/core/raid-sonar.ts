// 殴り込みの駆逐艦の水中聴音（v0.13.9 の追加装備。値は data/raid.json の allies.fittings の sonar_*）: 命中する道の九三式が聞こえる距離の内に来たら、雷跡と同じか反対の向き（近い方）へ
// 艦首を向けてやり過ごす。命中する道かは、艦の今の針路と速さを込めた相対の動きで一番近づく点が sonar_pass_m の内かで見る（魚雷だけの道で見ると、走る艦では気づくのが遅れて当たった）。
// 本当の転舵だけ＝くじも無敵も無い（史実の駆逐艦も聴音で気づいて舵を切った）。当たれば 1 本で沈むのは今と同じ。自分の斉射の間は針路を保つ（core/raid-ally が呼ばない）。
// 海の縁の近くでは外へ向かう分を捨てて縁に沿う（core/raid-edge。余白は縁を止める余白 ＋ 全速の旋回半径）: 駆逐艦の段はふだん縁を避けない（輪の上にいれば縁に届かない）が、魚雷と平行の
//   転舵は縁へ向くことがあり、艦首を縁に押し付けて滑る時間が 0.0 → 1.3〜2.0 % に増えた（ユーザーの感想 2026-12-17「戦艦が隅っこを船首こすりながら進んでいるのは…」と同じ見え方）。0.3〜0.6 % に戻る。
// 買っていない夜（sonarHearM 0）は呼ばれない＝1 ビットも同じ。Phaser 非依存・確保しない・乱数なし。
import { raidEdgeMargin, raidEdgeSteer, raidTurnRadius } from './raid-edge';
import type { RaidAlly, RaidWorld } from './raid-types';
import { degToRad, wrapDeg180 } from './units';

/** 前の転舵が終わってからこの実秒の内は同じ回避の続きと数える（後ろから追う魚雷へは、よけて → 戻って → またよける、を繰り返す。記録と知らせだけ＝動きは変えない） */
export const RAID_SONAR_SAME_TURN_S = 10;

/** 転舵の針路（かわす魚雷が無く、前の転舵を保つ秒も過ぎていれば NaN）。先に着く 1 本だけを見る。転舵の始まりは w.sonarTurns と fx の onSonarTurn に 1 回 */
export function raidSonarHeading(w: RaidWorld, a: RaidAlly, hearM: number): number {
  const f = w.setup.rules.allies.fittings;
  const pool = w.enemyTorpedoes;
  const h = degToRad(a.state.headingDeg);
  const vx = Math.sin(h) * a.state.speedMps;
  const vy = -Math.cos(h) * a.state.speedMps;
  const v = w.setup.enemyTorpedo.speedMps;
  const r2 = hearM * hearM;
  const pass2 = f.sonarPassM * f.sonarPassM;
  let best = -1;
  let bestT = Infinity;
  for (let i = 0; i < pool.length; i++) {
    const t = pool[i]!;
    if (!t.active) continue;
    const dx = t.x - a.state.x;
    const dy = t.y - a.state.y;
    if (dx * dx + dy * dy > r2) continue;
    const th = degToRad(t.headingDeg);
    const rx = Math.sin(th) * v - vx;
    const ry = -Math.cos(th) * v - vy;
    const rr = rx * rx + ry * ry;
    if (rr < 1e-9) continue;
    const tc = -(dx * rx + dy * ry) / rr; // 一番近づくまでの game の秒
    if (tc < 0 || tc >= bestT) continue; // 離れていく魚雷と、もっと先に着く魚雷がある時は見ない
    const cx = dx + rx * tc;
    const cy = dy + ry * tc;
    if (cx * cx + cy * cy > pass2) continue;
    best = i;
    bestT = tc;
  }
  if (best >= 0) {
    const th = pool[best]!.headingDeg;
    if (w.nowS - a.sonarUntilS > RAID_SONAR_SAME_TURN_S) {
      w.sonarTurns++;
      w.fx?.onSonarTurn?.(a.unit - w.boats.length);
    }
    a.sonarHeadingDeg = Math.abs(wrapDeg180(th - a.state.headingDeg)) <= 90 ? th : th + 180;
    a.sonarUntilS = w.nowS + f.sonarHoldS;
  }
  if (!(a.sonarUntilS > w.nowS)) return NaN;
  const b = w.setup.bounds;
  const k = a.kit;
  return raidEdgeSteer(a.state, a.sonarHeadingDeg, b.width, b.height, raidEdgeMargin(k.boundsMarginM, 0, k.ai.maxSpeedMps, k.ai.turnRateDegS), k.boundsMarginM, raidTurnRadius(k.ai.maxSpeedMps, k.ai.turnRateDegS));
}
