// 殴り込みの改装した友軍艦の縁の回避（v0.13.1 IP1。Phaser 非依存・乱数なし・毎ステップ確保しない）。
// ユーザーの感想（2026-12-17）「戦艦が隅っこを船首こすりながら進んでいるのは挙動としてしょうがないのかな？」: 戦艦の輪（hold_range_m 4,800 m）は艦隊の正横で海の縁の外に出ることがあり、
//   輪へ向かう針路が縁へ向いたまま clampToBounds（core/boat-motion）が位置だけ止めるので、艦首を縁へ向けて縁を滑っていた。縁から margin の内では外へ向かう分を捨てて縁に沿う
//   （輪の点が縁の外なら、縁に沿って輪の正横の近くを行き来する）。駆逐艦の段は使わない（edge_margin_m 0＝今までの夜のまま）。
// ユーザーの要望（同）「戦闘中に水上機母艦が微動だにしないので戦域を遠巻きに移動するようにしてください」: IP1 は母艦が海の縁の内の 8 つの巡回点のうち旗艦から遠い点を巡った。
//   v0.13.1 IP4（ユーザーの要望「ブラックキャットが一度爆撃し終わったタイミングくらいで敵艦隊に突っ込んでいくようです。あくまで遠巻きに動くように」）で core/raid-tender の
//   周の上の遠巻きの動きに替えた（巡回点は艦隊の向きと護衛を見ず、点を替える時に艦隊の中を横切った）。v0.13.1 IP5 で母艦は友軍の後ろに着いていく動きになり、点は縁の余白の内＝縁の回避を通さない。
//   縁の回避（raidEdgeHeading・raidEdgeMargin）はここのまま（改装した砲の段の艦と、友軍艦が尽きて砲撃に向かった母艦）。
import { bearingDeg } from './ship-ai';
import { wrapDeg360 } from './units';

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
