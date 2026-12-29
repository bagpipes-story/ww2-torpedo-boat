// 運天港のドックの坑口（v0.13.17 IP1。jp_03。Phaser に依らない）: 控え壁・土留めの壁・形ごとの屋根（かまぼこ・厚い壁・岩の下）・アーチの巻き立て・斜路の上をまっすぐ渡る口の梁と、艇の上に重ねる「屋根の 1 枚」。
// 屋根の 1 枚が暗がりを持つ: 梁の下からレールと枕木が数 m だけ見えて急に暗くなり、奥のあばら（巻き立ての段・木の枠）が 3 本ほの暗く遠のき、その先は真っ暗＝艇は梁の下をくぐって消える。地面の側（assets/evac-dock-paint）には暗がりを塗らない（重ねて 2 度暗くしない）。
import { DOCK_COLOR as C, DOCK_PX_PER_M as S, PORTAL as A, type DockSpec } from '../config/evac-dock-art-config';
import type { LandRgb } from '../config/land-palette-config';
import type { RockSheet } from './evac-rock';
import { clamp01, lerp, smooth } from './land-noise';
import { landPixels, type LandPixels } from './land-sprite';

/** 外のアーチの半分の幅と高さ */
export const OX = A.inX + A.ring;
const OY = A.inY + A.ring;
/** 崖の足元の線（坑口の脇から左右へ少しずつ奥へ） */
export const foot = (ax: number): number => 27 + 0.16 * Math.max(0, ax - OX);
/** 厚い壁の奥の端（真ん中ほど高い段） */
export const headBack = (ax: number): number => (ax < 26 ? 51 : ax < 33 ? 46 : 41);
/** 内のアーチと外のアーチからの遠さ（1 が縁。床の線より手前は横の幅だけ） */
const arch = (x: number, y: number, rx: number, ry: number): number => Math.hypot(x / rx, Math.max(0, y - A.y) / ry);
/** 口の梁: 左右の端の受けの柱まで */
const LIP_HALF_M = OX + 2.4;
const inLip = (x: number, y: number): number => clamp01(Math.min(LIP_HALF_M - Math.abs(x), y - A.lip[0], A.lip[1] - y) * S + 0.5);

/** 坑口: 控え壁と土留めの壁 → 形ごとの屋根 → アーチの巻き立て → 口の梁 */
export function* portal(sh: RockSheet, d: DockSpec): Generator<void> {
  const T = new Float32Array(3), wood = d.portal === 'rock';
  const put = (o: number, z: number, c: LandRgb, l: number, a = 1): void => sh.put(o, z, a, c[0] * l, c[1] * l, c[2] * l);
  yield* sh.each(-70, 10, 70, 62, (x, y, o) => {
    const ax = Math.abs(x), f = sh.fine.at(x, y), m = sh.soft.at(x + 80, y), l = 0.9 + 0.12 * f - 0.22 * smooth(0.55, 0.85, m), base = foot(ax);
    // 土留めの壁（足元の線に沿って・笠石は明るい）
    const wall = Math.min(y - base + 3.4, base + 1.6 - y, 66 - ax);
    if (ax > OX && wall > -0.4) {
      const top = clamp01((y - base + 1.2) * S + 0.5), k = l * ((ax % 11) < 0.7 ? 0.76 : 1);
      for (let e = 0; e < 3; e++) T[e] = lerp(C.wall[e]! * 0.86, C.cope[e]!, top) * k;
      sh.put(o, 13, clamp01(wall * S * 0.8 + 0.4), T[0]!, T[1]!, T[2]!);
    }
    const inner = arch(x, y, A.inX, A.inY), outer = arch(x, y, OX, OY);
    if (d.portal === 'head') {
      const step = headBack(ax);
      if (ax < 38 && y > 25 && y < step && inner > 1) put(o, y > step - 3 ? 20 : 17.4, y > step - 3 ? C.cope : C.wall, l * (Math.abs(y - 35) < 0.35 ? 0.8 : 1));
      if (ax > 26 && ax < 32 && y > 15 && y < 43) put(o, 18.4, C.cope, l * 0.97);
    } else if (d.portal === 'vault' && ax < OX && outer > 1 && y < A.back && y > A.y) {
      const rib = Math.abs((((y + 1) % 9) + 9) % 9 - 4.5) > 3.6, z = 8 + 13 * Math.sqrt(Math.max(0, 1 - (x / OX) ** 2));
      put(o, z + (rib ? 1.1 : 0), C.wall, l * (rib ? 1.08 : 0.94) * (1 - 0.25 * smooth(48, 60, y)) * (1.12 - 0.56 * smooth(-10, OX, x) - 0.14 * smooth(-16, -OX, x))); // かまぼこの丸み
    }
    // 巻き立て: 正面の輪（明るい）と、石を積んだ目地
    if (outer <= 1.02 && inner > 0.985 && ax < OX && y > A.lip[0]) {
      const q = Math.atan2(Math.max(0, y - A.y) / OY, x / OX) * 57.3, seam = y > A.y && Math.abs((((q + 7.5) % 15) + 15) % 15 - 7.5) > 6.7;
      put(o, d.portal === 'vault' ? 23 : 21.6, C.cope, l * (seam ? 0.74 : 1.05) * (inner < 1.07 ? 0.78 : 1), clamp01((1.02 - outer) * OX * 2));
    }
    // 口の梁（岩の坑口は木）と受けの柱
    const post = ax > OX - 4.6 && ax < LIP_HALF_M && y > A.lip[0] - 1.6 && y < A.lip[1] + 1.6, lip = inLip(x, y), v = (y - A.lip[0]) / (A.lip[1] - A.lip[0]);
    if (post) put(o, 26, wood ? C.tie : C.cope, l * (wood ? 1.15 : 1));
    else if (lip > 0) put(o, 24.6 - 1.4 * v, wood ? C.timber : C.cope, l * (1.12 - 0.3 * v) * (wood ? 0.98 + 0.34 * sh.fine.at(x * 0.3, y * 2.6) : (((x + 90) % 9) + 9) % 9 < 0.6 ? 0.74 : 1), lip);
  });
}

/** 屋根の下の暗がり 0〜1: 梁の手前で少し陰り、梁の奥で急に暗く、fade の終わりで真っ暗（艇の後ろの端が消える所より手前） */
const gloom = (y: number): number => Math.max(A.shade * smooth(A.lip[0] - 6, A.lip[0], y), y < A.lip[1] ? 0 : lerp(0.36, 1, smooth(A.lip[1] - 1, A.lip[1] + A.fade, y)));

/** 屋根の 1 枚: 口の梁・暗がりと奥のあばら・アーチから奥の屋根と崖 */
export function cutRoof(sh: RockSheet, d: DockSpec): LandPixels {
  const w = A.roofHalfW * 2 * S, h = (A.roofY1 - A.roofY0) * S, out = landPixels(w, h), X = (sh.w - w) / 2, Y = Math.round((A.roofY0 - sh.y0) * S), src = sh.out.px, rib = d.portal === 'rock' ? C.timber : C.wall;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = (i + 0.5) / S - A.roofHalfW, y = A.roofY0 + (j + 0.5) / S, o = (j * w + i) * 4, p = ((Y + j) * sh.w + X + i) * 4, inner = clamp01((1 - arch(x, y, A.inX, A.inY)) * A.inX * S + 0.5);
    const over = Math.max(inLip(x, y), y > A.y ? 1 - inner : 0) * smooth(A.roofY1, A.roofY1 - 4, y) * smooth(A.roofHalfW, A.roofHalfW - 3, Math.abs(x)) * (src[p + 3]! / 255), g = gloom(y) * inner;
    let q = 0, l = 0; // あばら: 明るさと濃さ
    for (const [ry, t, tone] of A.ribs) { const k = clamp01((t / 2 - Math.abs(y - ry)) * S + 0.5); if (k > 0) { q = k; l = tone * (1.1 - 0.4 * smooth(ry - t / 2, ry + t / 2, y)) * (0.8 + 0.2 * smooth(A.inX, 0, Math.abs(x + 5))); } }
    const a = Math.max(over, g, q * inner);
    for (let e = 0; e < 3; e++) out.px[o + e] = lerp(lerp(C.dark[e]!, rib[e]! * l, q), src[p + e]!, over);
    out.px[o + 3] = 255 * a;
  }
  return out;
}
