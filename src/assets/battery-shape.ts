// 沿岸砲の Phaser に依らない形（真上から・海＝北が上・中心が砲の回り軸）: 砲の向き（狙う時は艇へ・ふだんは海へゆっくり首を振る・射界の内に限る）と回る速さの式、椰子と切った葉の置き場、
// 射界の輪の網の目（systems/battery-arc が描く）。砲台の立体は assets/relief-battery*・地面の絵は assets/battery-ground。tests/battery-art が確かめる。
import { BATTERY_AIM_LIMIT_DEG, BATTERY_ARC_ART, BATTERY_IDLE_PERIOD_S, BATTERY_IDLE_SWING_DEG } from '../config/battery-art-config';

/** 方位（度・0＝北＝海・時計回り）→ 中心からの向き（x 東・y 南が正） */
export function batteryDir(deg: number): [number, number] {
  const r = (deg * Math.PI) / 180;
  return [Math.sin(r), -Math.cos(r)];
}

/** 椰子 1 本: 方位・中心からの距離・葉の長さ・種（海の側は広く空ける。大きさは陸の林の椰子〔land-kit-config の palm〕と同じくらい・輪に並べず 2〜3 本ずつ） */
export const BATTERY_PALMS: readonly (readonly [number, number, number, number])[] = [
  [84, 47, 9.5, 3], [97, 43, 11.5, 11], [139, 45, 10.5, 23], [152, 50, 8.6, 29], [213, 46, 11, 37], [244, 43, 10, 41], [251, 51, 8.4, 53], [272, 45, 11.4, 59],
];
/** 切って堤に掛けた葉: 方位・距離・長さ・向きのずれ 度 */
export const BATTERY_CUT_FRONDS: readonly (readonly [number, number, number, number])[] = [
  [-58, 38, 14, 24], [-45, 40, 12, -14], [-31, 39, 13, 18], [-17, 40, 11, -20], [15, 40, 12, 22], [29, 39, 13, -12], [43, 40, 12, 16], [57, 38, 14, -22], [104, 35, 13, 50], [134, 35, 13, -40], [218, 35, 13, 45], [248, 35, 13, -50],
];

/**
 * 砲の向きの的（度・0＝北＝海・時計回り）: 艇に気づいて射界の中なら艇の方位（射界の限り ±BATTERY_AIM_LIMIT_DEG に収める）、ふだんは海へ ±BATTERY_IDLE_SWING_DEG をゆっくり（周期 BATTERY_IDLE_PERIOD_S）首振り
 */
export function batteryAimDeg(tracking: boolean, dx: number, dy: number, t: number): number {
  if (tracking) {
    const deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
    return Math.max(-BATTERY_AIM_LIMIT_DEG, Math.min(BATTERY_AIM_LIMIT_DEG, deg));
  }
  return BATTERY_IDLE_SWING_DEG * Math.sin((2 * Math.PI * t) / BATTERY_IDLE_PERIOD_S);
}

/** 今の向きから的へ、1 回に maxStep 度まで回す（射界の内なので ±180° の折り返しは無い） */
export function turnToward(cur: number, target: number, maxStep: number): number {
  const d = target - cur;
  return Math.abs(d) <= maxStep ? target : cur + Math.sign(d) * maxStep;
}

/** 反動の戻り（0〜1。撃った瞬間に 1 まで下がり、ゆっくり前へ戻る） */
export function recoilAt(age: number, total: number): number {
  if (age >= total) return 0;
  const q = age / total;
  return q < 0.08 ? q / 0.08 : (1 - (q - 0.08) / 0.92) ** 2;
}

/** 射界の輪の 1 つの三角の頂点: x・y（砲から）・α */
export type ArcVertex = readonly [number, number, number];

/** 射界の輪の三角（3 つずつ）: 半径 r・岸の線は砲の北 shore m（陸の中の砲）。塗りは海の上だけ（陸へ landFade で消える）・線は陸の上で薄れる */
export function batteryArcMesh(r: number, shore: number): ArcVertex[] {
  const S = r < BATTERY_ARC_ART.smallM ? BATTERY_ARC_ART.small : 1;
  const A = { ...BATTERY_ARC_ART, line: BATTERY_ARC_ART.line * S, glow: [BATTERY_ARC_ART.glow[0] * S, BATTERY_ARC_ART.glow[1] * S], tickLen: [BATTERY_ARC_ART.tickLen[0] * S, BATTERY_ARC_ART.tickLen[1] * S], tickWidth: BATTERY_ARC_ART.tickWidth * S } as const;
  const out: ArcVertex[] = [];
  const quad = (a: ArcVertex, b: ArcVertex, c: ArcVertex, d: ArcVertex): void => void out.push(a, b, c, b, d, c);
  /** 陸の上の濃さの倍（線だけ）: 岸の線から砲の高さまで */
  const land = (y: number): number => (shore <= 0 || -y >= shore ? 1 : A.landLine + (1 - A.landLine) * Math.max(0, -y / shore) ** 1.5);
  const at = (sx: number, sy: number, q: number, a: number): ArcVertex => [sx * q, sy * q, a * land(sy * q)];
  const fade = Math.min(A.landFade, Math.max(1, shore));
  const h = A.line / 2;
  const inner = r - h - A.soft;
  const band = r - Math.min(r * A.band[0], A.band[1]);
  /** 線の側の輪 [半径, α]（内から外へ） */
  const rim: readonly (readonly [number, number])[] = [[r - h, A.lineAlpha], [r + h, A.lineAlpha], [r + h + A.soft, A.glow[1]], [r + h + A.glow[0], 0]];
  for (let i = 0; i < A.sectors; i++) {
    const [s0, s1] = [i, i + 1].map((k) => batteryDir(-90 + (180 * k) / A.sectors)) as [[number, number], [number, number]];
    // 塗り: 陸で消える所 → 岸 → 帯の始め → 線の内（どれも線の内に収める）
    const radii = ([, sy]: [number, number]): number[] => {
      const up = Math.max(1e-6, -sy);
      const b = Math.min(inner, Math.max(shore, 0) / up);
      return [Math.min(inner, Math.max(0, shore - fade) / up), b, Math.max(b, band), inner];
    };
    const [p, q] = [radii(s0), radii(s1)];
    /** 塗りの α: 縁へ濃く × 陸の上では岸の線から landFade で消える */
    const fillAt = (sy: number, x: number): number => {
      const sea = shore <= 0 ? 1 : Math.max(0, Math.min(1, (-sy * x - shore) / fade + 1));
      return sea * (A.fill[0] + (A.fill[1] - A.fill[0]) * Math.max(0, Math.min(1, (x - band) / (inner - band))) ** 1.5);
    };
    const v = (s: [number, number], x: number): ArcVertex => [s[0] * x, s[1] * x, fillAt(s[1], x)];
    for (let k = 0; k < 3; k++) if (p[k + 1]! - p[k]! >= 0.01 || q[k + 1]! - q[k]! >= 0.01) quad(v(s0, p[k]!), v(s1, q[k]!), v(s0, p[k + 1]!), v(s1, q[k + 1]!));
    // 線の内の柔らかい縁（塗りの濃さから線の濃さへ）
    quad(v(s0, inner), v(s1, inner), at(...s0, r - h, A.lineAlpha), at(...s1, r - h, A.lineAlpha));
    for (let k = 0; k < rim.length - 1; k++) quad(at(...s0, rim[k]![0], rim[k]![1]), at(...s1, rim[k]![0], rim[k]![1]), at(...s0, rim[k + 1]![0], rim[k + 1]![1]), at(...s1, rim[k + 1]![0], rim[k + 1]![1]));
  }
  // 目盛り（内へ向く。30° ごとに長い。陸の上には置かない）
  for (let d = -90 + A.tickDeg; d < 90; d += A.tickDeg) {
    const [sx, sy] = batteryDir(d);
    const len = A.tickLen[d % 30 === 0 ? 1 : 0];
    if (-sy * (r - len) < shore) continue;
    const [nx, ny] = [-sy * (A.tickWidth / 2), sx * (A.tickWidth / 2)];
    const [r0, r1] = [r - h - len, r - h];
    quad([sx * r0 - nx, sy * r0 - ny, 0.1], [sx * r0 + nx, sy * r0 + ny, 0.1], [sx * r1 - nx, sy * r1 - ny, A.tickAlpha], [sx * r1 + nx, sy * r1 + ny, A.tickAlpha]);
  }
  return out;
}
