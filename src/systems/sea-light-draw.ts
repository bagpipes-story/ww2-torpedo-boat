// 灯りの絵の描き方（systems/sea-light が使う）: 探照灯の扇・光の溜まり・火に照らされた海の「形」を、数個の四角で海の面に重ねる（systems/sea-pipeline の灯りの描画）。
// 明るさの断面・縁の落ち方・岸への消え方は画素ごとの式（GLSL の systems/sea-shader）＝格子を細かく割らない・縁に帯や段が出ない。ここの beamLight・poolLight・softLight は同じ式の CPU の側（船体の長い影が、描いている灯りと同じ所・同じ強さで読む）。
// §7: 描く間に確保しない。
import { FLIP_PLACES } from '../assets/water-art';
import {
  BEAM_EDGE, BEAM_HAZE_ALPHA, BEAM_HAZE_TINT, BEAM_ROW_M, BEAM_WATER_ALPHA, BEAM_WATER_TINT, FIRE_CREST_GAIN, FIRE_CREST_SPAN, FIRE_LOBE_GAIN, FIRE_LOBE_REACH, FIRE_SEA_GLOW, FIRE_SEA_SECTORS, FLIP_SHEET, FLIP_TEX_H, FLIP_TEX_W,
  LAND_GLOW, LAND_GLOW_TINT, POOL_EDGE, POOL_FAR, POOL_GLOW, POOL_GLOW_M, POOL_SECTORS, POOL_WATER_ALPHA,
} from '../config/water-art-config';
import { packGlow, packTint, type QuadPen } from './quad-pen';
import type { LightSlots } from './light-slots';
import type { SeaPen } from './sea-pen';
import { KIND_BEAM, KIND_FIRE, KIND_POOL, KIND_SOFT } from './sea-shader';
import { seaPhase } from './sea-phase';
import { shipDay } from './ship-lights';

const GU0 = FLIP_PLACES.glow[0]! / FLIP_TEX_W;
const GV0 = FLIP_PLACES.glow[1]! / FLIP_TEX_H;
const GU1 = GU0 + FLIP_SHEET.glow.w / FLIP_TEX_W;
const GV1 = GV0 + FLIP_SHEET.glow.h / FLIP_TEX_H;
const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

const step = (a: number, b: number, x: number): number => {
  const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a);
  return t * t * (3 - 2 * t);
};
/** GLSL の fall と同じ、exp(−x) に近いなめらかな落ち方 */
const fall = (x: number): number => 1 / (1 + 0.25 * x) ** 4;
/** 探照灯の扇の中の明るさ 0〜1（d＝射程の割合・s＝扇の縁を 1 とした横の位置）。射程と縁でちょうど 0 */
export function beamLight(d: number, s: number): number {
  return d <= 0 || d >= 1 ? 0 : step(0, 0.05, d) * (1 - 0.42 * d * d) * (1 - step(0.78, 1, d)) * (1 - 0.16 * s * s) * (1 - step(1 - BEAM_EDGE, 1, Math.abs(s)));
}
/** 星弾・照明弾の溜まりの中の明るさ 0〜1（r＝照明半径の割合）。照明半径でちょうど 0・縁のすぐ手前までは見える明るさ */
export function poolLight(r: number): number {
  return (0.5 + 0.5 * fall(7.5 * r * r)) * (1 - step((1 - POOL_EDGE) ** 2, 1, r * r));
}
/** 縁の無いやわらかい溜まりの明るさ */
export function softLight(r: number): number {
  return fall(2.7 * r * r) * Math.max(0, 1 - r * r);
}

/** 縁の溶ける光の玉（足し算の光。灯と落下傘の玉） */
export function drawGlow(pen: QuadPen, x: number, y: number, d: number, rgb: number, a: number): void {
  pen.sprite(x, y, d, d, 1, 0, GU0, GV0, GU1, GV1, packTint(rgb, a));
}

/** 扇の形を、射程に沿って BEAM_ROW_M ごとの四角で（模様の曲がりは頂点で決まる＝長い四角 1 枚では曲がらない） */
function fan(pen: SeaPen, x: number, y: number, fx: number, fy: number, len: number, tan: number, tint: number): void {
  const n = Math.max(3, Math.ceil(len / BEAM_ROW_M));
  pen.kind = KIND_BEAM;
  pen.cut();
  for (let j = 0; j <= n; j++) {
    const f = j / n;
    const w = f * len * tan;
    const px = x + fx * f * len;
    const py = y + fy * f * len;
    pen.row(px + fy * w, py - fx * w, f, -f, tint, px - fy * w, py + fx * w, f, f, tint);
  }
}

/** 探照灯に照らされた海と光の筋: 光源 (x, y)・向き 度・射程 m・扇の半角の tan・明るさ 0〜1（煙幕で遮られていれば小さい）。land は陸の上の淡い光（扇が海の外へ出る時だけ） */
export function drawBeam(pen: SeaPen, x: number, y: number, deg: number, len: number, tan: number, power: number, land: boolean): void {
  const fx = Math.sin(deg * DEG);
  const fy = -Math.cos(deg * DEG);
  if (power <= 0 || !pen.near(x + (fx * len) / 2, y + (fy * len) / 2, len * 0.56)) return;
  if (land) {
    const w = len * tan;
    const ex = x + fx * len;
    const ey = y + fy * len;
    if (inSea(ex, ey) && inSea(ex - fy * w, ey + fx * w) && inSea(ex + fy * w, ey - fx * w)) return;
    pen.glow = packGlow(LAND_GLOW_TINT, LAND_GLOW[0] * power);
  } else pen.glow = packGlow(BEAM_HAZE_TINT, BEAM_HAZE_ALPHA * power * (1 + 0.06 * Math.sin(seaPhase.t * 0.9 + x * 0.01)));
  pen.reach = shipDay.t; // 昼の光の中では、波頭を拾わない淡く平らな扇になる
  fan(pen, x, y, fx, fy, len, tan, packTint(BEAM_WATER_TINT, BEAM_WATER_ALPHA * power));
}

const GROW = 1 / Math.cos(Math.PI / POOL_SECTORS);
/** 円（真ん中 → 半分 → 縁の外側に接する多角形。GROW は多角形の角が円の外へ出る倍）を積む。円の中の場所は −1〜1 */
function disc(pen: SeaPen, x: number, y: number, R: number, tint: number): void {
  for (let ring = 0; ring < 2; ring++) {
    const r0 = ring === 0 ? 0 : 0.5;
    const r1 = ring === 0 ? 0.5 : GROW;
    pen.cut();
    for (let j = 0; j <= POOL_SECTORS; j++) {
      const c = Math.cos((j / POOL_SECTORS) * TAU);
      const s = Math.sin((j / POOL_SECTORS) * TAU);
      pen.row(x + c * r0 * R, y + s * r0 * R, c * r0, s * r0, tint, x + c * r1 * R, y + s * r1 * R, c * r1, s * r1, tint);
    }
  }
}

/** 陸の上に残る、溜まりの波の無い淡い光: 中心 (x, y)・半径 m・色・明るさ。soft は縁の無い溜まり。溜まりが海の内に収まっていれば何も描かない */
export function drawLandPool(pen: SeaPen, x: number, y: number, R: number, glowRgb: number, power: number, soft: boolean): void {
  if (power <= 0 || !pen.near(x, y, R) || (x > R && y > R && x < 2 * seaPhase.halfW - R && y < 2 * seaPhase.halfH - R)) return;
  pen.kind = soft ? KIND_SOFT : KIND_POOL;
  pen.glow = packGlow(glowRgb, LAND_GLOW[1] * power);
  disc(pen, x, y, R, 0);
}

/** 照り返しを描く広さ（POOL_GLOW_M の倍。外は見えない明るさ） */
const GLOW_REACH = 1.4;
/** 光の溜まりの真下の照り返し（足す光。海の色は systems/sea-pool-sheet）: 中心 (x, y)・溜まりの半径 m・色・明るさ 0〜1 */
export function drawPoolGlow(pen: SeaPen, x: number, y: number, R: number, glowRgb: number, power: number): void {
  const r = GLOW_REACH * Math.min(POOL_GLOW_M, R * 0.6);
  if (power <= 0 || !pen.near(x, y, r)) return;
  pen.kind = KIND_SOFT;
  pen.reach = GLOW_REACH * GLOW_REACH - 1 / 6; // 四角の縁へ向けた薄れ（1 − r²）の分だけ、断面を広げる
  pen.glow = packGlow(glowRgb, POOL_GLOW * power);
  disc(pen, x, y, r, 0);
}
/** 縁の無いやわらかい溜まり 1 つ: 波頭の色 rgb・照り返しの色 glowRgb・明るさ 0〜1。引いた画面では柔らかく */
export function drawSoftPool(pen: SeaPen, x: number, y: number, R: number, rgb: number, glowRgb: number, power: number): void {
  if (power <= 0 || !pen.near(x, y, R)) return;
  const far = POOL_FAR[1] + (1 - POOL_FAR[1]) * Math.min(1, Math.max(0, pen.scale / POOL_FAR[0] - 1));
  const q = R / Math.min(POOL_GLOW_M, R * 0.6);
  pen.kind = KIND_SOFT;
  pen.reach = q * q;
  pen.glow = packGlow(glowRgb, POOL_GLOW * power);
  disc(pen, x, y, R, packTint(rgb, POOL_WATER_ALPHA * power * far));
}

/**
 * 火に照らされた海 1 つ（長い半径の向き (dx, dy)・短い半径の割合 squash の楕円。縁で 0）: 波頭だけが火の色に光り（谷は海の青のまま。画面の下へは筋が伸びる）、火のすぐ近くには淡い照り返しを足す
 */
export function drawFireSea(pen: SeaPen, L: LightSlots, i: number): void {
  const x = L.x[i]!;
  const y = L.y[i]!;
  const R = L.r[i]!;
  if (!pen.near(x, y, R * FIRE_LOBE_REACH)) return;
  const now = L.now[i]!;
  const ax = L.dx[i]! * R;
  const ay = L.dy[i]! * R;
  const bx = -L.dy[i]! * R * L.squash[i]!;
  const by = L.dx[i]! * R * L.squash[i]!;
  const rgb = L.rgb[i]!;
  pen.kind = KIND_FIRE;
  pen.glow = packGlow(rgb, now * FIRE_SEA_GLOW);
  const crest = (now * FIRE_CREST_GAIN) / FIRE_CREST_SPAN;
  const heart = packTint(rgb, crest);
  pen.cut();
  for (let j = 0; j <= FIRE_SEA_SECTORS; j++) {
    const c = Math.cos((j / FIRE_SEA_SECTORS) * TAU);
    const s = Math.sin((j / FIRE_SEA_SECTORS) * TAU);
    const px = ax * c + bx * s;
    const py = ay * c + by * s;
    const down = py / Math.max(1, Math.hypot(px, py)); // 見る人の側（画面の下）を向くほど 1
    const lobe = down > 0.76 ? (down - 0.76) / 0.24 : 0;
    const reach = 1 + (FIRE_LOBE_REACH - 1) * lobe;
    pen.row(x, y, 0, 0, heart, x + px * reach, y + py * reach, c, s, packTint(rgb, crest * (1 + (FIRE_LOBE_GAIN - 1) * lobe)));
  }
}

/** 世界の点が海の内か */
const inSea = (x: number, y: number): boolean => Math.abs(x - seaPhase.halfW) < seaPhase.halfW && Math.abs(y - seaPhase.halfH) < seaPhase.halfH;
