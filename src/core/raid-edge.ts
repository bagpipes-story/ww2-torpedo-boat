// 殴り込みの改装した友軍艦の縁の回避と、水上機母艦の遠巻きの輪（v0.13.1 IP1。Phaser 非依存・乱数なし・毎ステップ確保しない）。
// ユーザーの感想（2026-12-17）「戦艦が隅っこを船首こすりながら進んでいるのは挙動としてしょうがないのかな？」: 戦艦の輪（hold_range_m 4,800 m）は艦隊の正横で海の縁の外に出ることがあり、
//   輪へ向かう針路が縁へ向いたまま clampToBounds（core/boat-motion）が位置だけ止めるので、艦首を縁へ向けて縁を滑っていた。縁から margin の内では外へ向かう分を捨てて縁に沿う
//   （輪の点が縁の外なら、縁に沿って輪の正横の近くを行き来する）。駆逐艦の段は使わない（edge_margin_m 0＝今までの夜のまま）。
// ユーザーの要望（同）「戦闘中に水上機母艦が微動だにしないので戦域を遠巻きに移動するようにしてください」: 母艦は海の縁の内の 8 つの巡回点（角と辺の中点）のうち
//   旗艦から遠い点を巡る（着けば今の点を除いて一番遠い点へ＝遠い辺に沿って行き来する・艦隊が動いて別の点が十分に遠くなれば替える）。
import { bearingDeg } from './ship-ai';
import { wrapDeg360 } from './units';

/** 巡回点にこの距離まで着いたら次の点へ m */
export const TENDER_TURN_BACK_M = 400;
/** 外へ向かう分を捨てた後にほぼ真っ直ぐ縁へ向いていれば（残りの長さの 2 乗がこれ未満）海の中心へ */
const EDGE_STRAIGHT2 = 0.0025;
/** 捨てた分の代わりに内へ向ける分（縁に沿いつつ少し内へ＝向きを返す時も内側を回る。外へ回ると回る間に縁へ押し付けられた） */
export const EDGE_INWARD = 0.35;

/**
 * 縁から margin m の内で外へ向かう分を捨て、代わりに内へ EDGE_INWARD だけ向けた針路（度。0＝北・時計回り）。捨てる物が無ければそのまま。
 * 捨てた後にほぼ真っ直ぐ縁へ向いていれば（縁に沿う分が無い）海の中心へ。w・h は海の幅と高さ m
 */
export function raidEdgeHeading(x: number, y: number, headingDeg: number, w: number, h: number, margin: number): number {
  const r = (headingDeg * Math.PI) / 180;
  let vx = Math.sin(r);
  let vy = -Math.cos(r);
  let cut = false;
  if ((x < margin && vx < 0) || (x > w - margin && vx > 0)) {
    vx = 0;
    cut = true;
  }
  if ((y < margin && vy < 0) || (y > h - margin && vy > 0)) {
    vy = 0;
    cut = true;
  }
  if (!cut) return headingDeg;
  if (vx * vx + vy * vy < EDGE_STRAIGHT2) return bearingDeg(x, y, w / 2, h / 2);
  if (x < margin) vx += EDGE_INWARD;
  else if (x > w - margin) vx -= EDGE_INWARD;
  if (y < margin) vy += EDGE_INWARD;
  else if (y > h - margin) vy -= EDGE_INWARD;
  return wrapDeg360((Math.atan2(vx, -vy) * 180) / Math.PI);
}

/** 縁を避け始める余白 m: 縁を止める余白 ＋ edge_margin_m ＋ 全速の旋回半径（速さ ÷ 回る角速度。真っ直ぐ縁へ向いて入っても曲がり切れる） */
export function raidEdgeMargin(boundsMarginM: number, edgeMarginM: number, maxSpeedMps: number, turnRateDegS: number): number {
  return boundsMarginM + edgeMarginM + maxSpeedMps / ((turnRateDegS * Math.PI) / 180);
}

/**
 * 母艦の巡回点（海の縁から margin の内の長方形の 4 つの角と 4 つの辺の中点。並びは 0 北西・1 北・2 北東・3 東・4 南東・5 南・6 南西・7 西）。
 * 旗艦の輪（standoff）は 12 × 10 km の海にほぼ収まらない（v0.13.1 IP1 の見直し: 輪の点を縁へ寄せると縁を回るうちに旗艦の 2 km まで寄り、沈む夜が増えた）ので、
 * 旗艦から遠い点を巡る＝遠巻きに動きつつ、いつも艦隊から離れる
 */
export const TENDER_WAYPOINTS = 8;
/** 今の巡回点を替えるのは、ほかの点が今の点より旗艦からこの倍だけ遠い時（行ったり来たりしない） */
export const TENDER_SWITCH_RATIO = 1.25;

/** 巡回点 k の位置（out へ書く） */
export function raidTenderWaypoint(k: number, w: number, h: number, margin: number, out: { x: number; y: number }): void {
  const col = k === 0 || k === 6 || k === 7 ? 0 : k === 1 || k === 5 ? 1 : 2;
  const row = k <= 2 ? 0 : k === 3 || k === 7 ? 1 : 2;
  out.x = col === 0 ? margin : col === 1 ? w / 2 : w - margin;
  out.y = row === 0 ? margin : row === 1 ? h / 2 : h - margin;
}

/**
 * 母艦の次の巡回点: 決めていなければ旗艦から一番遠い点。今の点に着けば（TENDER_TURN_BACK_M の内）今の点を除いて一番遠い点（遠い辺に沿って隣へ行き来する）。
 * 走っている間は、ほかの点が今の点より TENDER_SWITCH_RATIO 倍遠くなった時だけ替える。scratch は位置の計算に使う
 */
export function raidTenderNext(cur: number, fx: number, fy: number, x: number, y: number, w: number, h: number, margin: number, scratch: { x: number; y: number }): number {
  let curD2 = -1;
  if (cur >= 0) {
    raidTenderWaypoint(cur, w, h, margin, scratch);
    const cx = scratch.x - x;
    const cy = scratch.y - y;
    const arrived = cx * cx + cy * cy < TENDER_TURN_BACK_M * TENDER_TURN_BACK_M;
    const fx2 = scratch.x - fx;
    const fy2 = scratch.y - fy;
    curD2 = arrived ? -1 : fx2 * fx2 + fy2 * fy2;
  }
  let best = cur;
  let bestD2 = curD2 < 0 ? -1 : curD2 * TENDER_SWITCH_RATIO * TENDER_SWITCH_RATIO;
  for (let k = 0; k < TENDER_WAYPOINTS; k++) {
    if (k === cur) continue;
    raidTenderWaypoint(k, w, h, margin, scratch);
    const dx = scratch.x - fx;
    const dy = scratch.y - fy;
    const d2 = dx * dx + dy * dy;
    if (d2 > bestD2) {
      best = k;
      bestD2 = d2;
    }
  }
  return best;
}
