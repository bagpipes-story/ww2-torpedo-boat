// 撃った魚雷が「どの艦を狙ったか」（v0.13.20）: 撃った瞬間の艇首の向きと、見えている艦それぞれの当たる向きの差が一番小さい艦。当たるかどうかは言わない（AIM_AWAY_DEG までの差なら必ず選ぶ）。
// それより外れて、どの見えている艦からも離れていく向きに撃った時だけ「狙った艦は無い」＝艦と反対へ走る魚雷に、着くまでの秒を出さない。
// 印（海の上の 4 つの弧と秒）と、「今撃てば当たる」の合図が読む。Phaser 非依存・確保なし（結果は渡した入れ物へ）。
import { interceptHeadingDeg } from './torpedo-solver';
import { degToRad } from './units';

interface AimShip { readonly x: number; readonly y: number; readonly headingDeg: number; readonly speedMps: number }

/** 狙った艦があるとする向きの差の上限（度）: 目の前（150 m）の艦の、当たりの大きさの船体の端と扇の半分を足しても届かない広さ＝当たりうる 1 本を外れと言わない */
export const AIM_AWAY_DEG = 45;

/** 会合点に着くまでのゲームの秒（魚雷の速さ v。解けなければ NaN） */
export function meetS(x: number, y: number, v: number, s: AimShip): number {
  const h = degToRad(s.headingDeg);
  const vx = Math.sin(h) * s.speedMps;
  const vy = -Math.cos(h) * s.speedMps;
  const dx = s.x - x;
  const dy = s.y - y;
  const a = vx * vx + vy * vy - v * v;
  const b = 2 * (dx * vx + dy * vy);
  const c = dx * dx + dy * dy;
  if (Math.abs(a) < 1e-9) return NaN;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return NaN;
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  return t > 0 ? t : NaN;
}

/** 艇首の向き headingDeg から、艦 s に当たる向きまでの差（度 0〜180。解けなければ艦の方位との差） */
export function aimMissDeg(x: number, y: number, headingDeg: number, v: number, s: AimShip): number {
  const h = degToRad(s.headingDeg);
  const want = interceptHeadingDeg(x, y, v, s.x, s.y, Math.sin(h) * s.speedMps, -Math.cos(h) * s.speedMps);
  const to = want ?? (Math.atan2(s.x - x, -(s.y - y)) * 180) / Math.PI;
  return Math.abs(((((to - headingDeg) % 360) + 540) % 360) - 180);
}
