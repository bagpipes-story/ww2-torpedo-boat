// 殴り込みの艦の縁の回避（v0.13.1 IP1・v0.13.20 IP1 で作り直し。Phaser 非依存・乱数なし・毎ステップ確保しない）。
// ユーザーの感想（2026-12-17）「戦艦が隅っこを船首こすりながら進んでいるのは挙動としてしょうがないのかな？」: 艦の輪（hold_range_m）は艦隊の正横で海の縁の外に出ることがあり、
//   輪へ向かう針路が縁へ向いたまま clampToBounds（core/boat-motion）が位置だけ止めるので、艦首を縁へ向けて縁を滑っていた。IP1 は縁の手前で外へ向かう分を捨てた。
// ユーザーの感想（2026-12-31）「距離を指定して砲撃する設定なので仕方ないと思いますが味方の艦艇が壁にしばらくぶつかり続けます」: まだ押していた訳は 2 つ。
//   ① 輪の上で折り返す時に、操舵（steerShip）は近い回り方を選ぶ＝縁の側へ回る U ターン（旋回半径の 2 倍、戦艦で約 1.8 km）で壁に当たり、回り切るまで押し続けた
//      → 縁の側を通って回ると当たる時は、遠くても内側を回る。
//   ② 輪の点が縁の真向かいにある間は、縁に沿う側が左右に細かく入れ替わって回り切らなかった → 沿う側は、行きたい向きがはっきりしていなければ今の艦首の側に決める。
//   駆逐艦の段・水上機母艦・敵の艦も同じ規則を通す（前は軽巡・重巡・戦艦だけ）。
import type { BoatState, SeaBounds } from './boat-motion';
import { degToRad, wrapDeg180, wrapDeg360 } from './units';

/** 行きたい向きの縁に沿う分がこれより小さければ、沿う側は今の艦首で決める */
const EDGE_SIDE = 0.35;
/** 縁に沿いつつ内へ向ける分 */
export const EDGE_INWARD = 0.35;
/** 艦首が縁の真向かいからこの度の内なら、どちらへ回っても同じ深さ＝近い方のまま */
const EDGE_HEAD_ON_DEG = 20;
/** 内側を回る時に命じる、今の艦首からの度（毎ステップ取り直す） */
const EDGE_TURN_DEG = 100;

/** 縁に沿う側（＋1・−1）: 行きたい向き want・今の艦首 now の縁に沿う分から。どちらも縁へ真っ直ぐなら海の真ん中 mid の側 */
const sideOf = (want: number, now: number, mid: number): number => {
  const v = Math.abs(want) >= EDGE_SIDE ? want : Math.abs(now) >= 0.05 ? now : mid;
  return v < 0 ? -1 : 1;
};

/**
 * 縁から margin m の内で外へ向かう針路を、縁に沿って内へ EDGE_INWARD だけ向けた針路に（度。0＝北・時計回り）。外へ向かっていなければそのまま。角で両方の縁へ向かっていれば角の反対へ。
 * headingDeg は行きたい向き・nowDeg は今の艦首・w・h は海の幅と高さ m（南北の縁だけ余白が違う時は marginY）
 */
export function raidEdgeHeading(x: number, y: number, headingDeg: number, nowDeg: number, w: number, h: number, margin: number, marginY = margin): number {
  const r = degToRad(headingDeg);
  const vx = Math.sin(r);
  const vy = -Math.cos(r);
  const ox = x < margin && vx < 0 ? -1 : x > w - margin && vx > 0 ? 1 : 0;
  const oy = y < marginY && vy < 0 ? -1 : y > h - marginY && vy > 0 ? 1 : 0;
  if (ox === 0 && oy === 0) return headingDeg;
  const n = degToRad(nowDeg);
  let tx = -ox;
  let ty = -oy;
  if (oy === 0) {
    tx = -ox * EDGE_INWARD;
    ty = sideOf(vy, -Math.cos(n), h / 2 - y);
  } else if (ox === 0) {
    tx = sideOf(vx, Math.sin(n), w / 2 - x);
    ty = -oy * EDGE_INWARD;
  }
  return wrapDeg360((Math.atan2(tx, -ty) * 180) / Math.PI);
}

/**
 * 今の艦首 nowDeg から turnDeg だけ回る（正は時計回り）途中で、outDeg の側の縁に当たるか。freeM は縁を止める所までの残り m・radiusM は旋回半径。
 * 真向かいを通る時の外への動きは 半径 × (1 ＋ sin〔真向かいからの角。90° まで〕)
 */
function sweepsOut(nowDeg: number, turnDeg: number, outDeg: number, freeM: number, radiusM: number): boolean {
  const a = wrapDeg180(outDeg - nowDeg);
  const off = Math.abs(a);
  if (off < EDGE_HEAD_ON_DEG || a * turnDeg <= 0 || off >= Math.abs(turnDeg)) return false;
  return freeM < radiusM * (1 + Math.sin(degToRad(Math.min(off, 90))));
}
function hitsEdge(st: BoatState, turnDeg: number, w: number, h: number, hardM: number, radiusM: number): boolean {
  const n = st.headingDeg;
  return sweepsOut(n, turnDeg, 0, st.y - hardM, radiusM) || sweepsOut(n, turnDeg, 90, w - hardM - st.x, radiusM)
    || sweepsOut(n, turnDeg, 180, h - hardM - st.y, radiusM) || sweepsOut(n, turnDeg, 270, st.x - hardM, radiusM);
}

/**
 * 縁を避けた針路（度）: 縁から marginM の内では縁に沿い（raidEdgeHeading）、近い方へ回ると縁に当たる時は内側を回る（そちらも別の縁に当たるなら近い方のまま）。
 * hardM は縁を止める余白・radiusM は全速の旋回半径（速さ ÷ 回る角速度）
 */
export function raidEdgeSteer(st: BoatState, headingDeg: number, w: number, h: number, marginM: number, hardM: number, radiusM: number, marginYM = marginM): number {
  const to = raidEdgeHeading(st.x, st.y, headingDeg, st.headingDeg, w, h, marginM, marginYM);
  const turn = wrapDeg180(to - st.headingDeg);
  if (!hitsEdge(st, turn, w, h, hardM, radiusM)) return to;
  const back = turn > 0 ? turn - 360 : turn + 360;
  return hitsEdge(st, back, w, h, hardM, radiusM) ? to : wrapDeg360(st.headingDeg + (back > 0 ? EDGE_TURN_DEG : -EDGE_TURN_DEG));
}

/** 旋回半径 m（世界の m/s ÷ 角速度） */
export const raidTurnRadius = (speedMps: number, turnRateDegS: number): number => speedMps / degToRad(turnRateDegS);

/** 縁を避け始める余白 m: 縁を止める余白 ＋ edge_margin_m ＋ 旋回半径（真っ直ぐ縁へ向いて入っても曲がり切れる） */
export function raidEdgeMargin(boundsMarginM: number, edgeMarginM: number, speedMps: number, turnRateDegS: number): number {
  return boundsMarginM + edgeMarginM + raidTurnRadius(speedMps, turnRateDegS);
}

/** 縁へ向かう割合 out（真っ直ぐで 1）の針路から、縁に平行になるまでに外へ動く分（旋回半径の割合） */
const levelOff = (out: number): number => 1 - Math.sqrt(Math.max(0, 1 - out * out));
/**
 * 余白を今の速さと向きから決めた縁の回避: 敵の艦の巡航と水上機母艦。遅いほど、縁へ浅く向かうほど縁の近くまで寄れる（母艦の向かう点は縁の余白の上にあり、
 * いつも旋回半径ぶん空けると縁のそばを遅く走って友軍から離れた）
 */
export function raidEdgeCruise(st: BoatState, headingDeg: number, b: SeaBounds, hardM: number, turnRateDegS: number): number {
  const r = raidTurnRadius(st.speedMps, turnRateDegS);
  const to = degToRad(headingDeg);
  const now = degToRad(st.headingDeg);
  const mx = hardM + r * levelOff(Math.max(Math.abs(Math.sin(to)), Math.abs(Math.sin(now))));
  const my = hardM + r * levelOff(Math.max(Math.abs(Math.cos(to)), Math.abs(Math.cos(now))));
  return raidEdgeSteer(st, headingDeg, b.width, b.height, mx, hardM, r, my);
}
