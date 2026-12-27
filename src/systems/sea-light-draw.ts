// 灯りの絵の描き方（systems/sea-light が使う。1 つの絵につき 1 回 pen.use した後に、同じ絵を使う灯りをまとめて描く）: 照らされた海（tex-sea-lit を灯りの形の格子に貼る）・光の筋・光の玉・火に照らされた海。
// どれも α を色より小さくした絵で足す（重ね方を切り替えない）。§7: 描く間に確保しない。
import { FLIP_PLACES } from '../assets/water-art';
import {
  BEAM_ACROSS, BEAM_ALONG, BEAM_HAZE_ACROSS, BEAM_HAZE_ALPHA, BEAM_HAZE_TINT, BEAM_HAZE_WIDTH, BEAM_WATER_ALPHA, BEAM_WATER_TINT, FIRE_CREST_GAIN, FIRE_GLOW_RADIAL, FIRE_LOBE_GAIN, FIRE_LOBE_REACH, FIRE_SEA_GLOW, FIRE_SEA_RADIAL, FIRE_SEA_SECTORS,
  FLIP_SHEET, FLIP_TEX_H, FLIP_TEX_W, POOL_FAR, POOL_RADIAL, POOL_SECTORS, POOL_WATER_ALPHA, SOFT_RADIAL, stripU,
} from '../config/water-art-config';
import { packTint, type QuadPen } from './quad-pen';
import type { LightSlots } from './light-slots';
import { seaPhase, seaU, seaV } from './sea-phase';

const [HZ0, HZ1] = stripU('haze');
const HZM = (HZ0 + HZ1) / 2;
const HZW = (HZ1 - HZ0) / 2;
const GU0 = FLIP_PLACES.glow[0]! / FLIP_TEX_W;
const GV0 = FLIP_PLACES.glow[1]! / FLIP_TEX_H;
const GU1 = GU0 + FLIP_SHEET.glow.w / FLIP_TEX_W;
const GV1 = GV0 + FLIP_SHEET.glow.h / FLIP_TEX_H;
const GUC = (GU0 + GU1) / 2;
const GVC = (GV0 + GV1) / 2;
const TAU = Math.PI * 2;

/** 縁の溶ける光の玉（足し算の光） */
export function drawGlow(pen: QuadPen, x: number, y: number, d: number, rgb: number, a: number): void {
  pen.sprite(x, y, d, d, 1, 0, GU0, GV0, GU1, GV1, packTint(rgb, a));
}

/** 照らされた海を世界の点に貼る 1 行 */
function seaRow(pen: QuadPen, x0: number, y0: number, t0: number, x1: number, y1: number, t1: number): void {
  pen.row(x0, y0, seaU(x0, y0), seaV(x0, y0), t0, x1, y1, seaU(x1, y1), seaV(x1, y1), t1);
}

/** 探照灯に照らされた海（使う絵は tex-sea-lit）: 光源 (x, y)・向き 度・射程 m・扇の半角の tan・明るさ 0〜1（煙幕で遮られていれば小さい）・cut は岸で切れた所（射程の割合） */
export function drawBeamWater(pen: QuadPen, x: number, y: number, deg: number, len: number, tan: number, power: number, cut = 1): void {
  const a = (deg * Math.PI) / 180;
  const fx = Math.sin(a);
  const fy = -Math.cos(a);
  if (!pen.near(x + (fx * len) / 2, y + (fy * len) / 2, len * 0.56)) return;
  const rx = -fy;
  const ry = fx;
  const water = BEAM_WATER_ALPHA * power;
  for (let i = 0; i + 1 < BEAM_ACROSS.length; i++) {
    const [q0, b0] = BEAM_ACROSS[i]!;
    const [q1, b1] = BEAM_ACROSS[i + 1]!;
    pen.cut();
    for (let j = 0; j < BEAM_ALONG.length; j++) {
      const [at, g] = BEAM_ALONG[j]!;
      if (j > 0 && BEAM_ALONG[j - 1]![0] >= cut) break;
      const f = Math.min(at, cut);
      const d = f * len;
      const w = d * tan;
      const px = x + fx * d;
      const py = y + fy * d;
      seaRow(pen, px + rx * w * q0, py + ry * w * q0, packTint(BEAM_WATER_TINT, water * g * b0), px + rx * w * q1, py + ry * w * q1, packTint(BEAM_WATER_TINT, water * g * b1));
    }
  }
}

/** 探照灯の光の筋（空気の中の霞。使う絵は tex-water-strip）: 光源の近くは細く明るく、先へ薄れる。霞は風で横へ流れる */
export function drawBeamHaze(pen: QuadPen, x: number, y: number, deg: number, len: number, tan: number, power: number, cut = 1): void {
  const a = (deg * Math.PI) / 180;
  const fx = Math.sin(a);
  const fy = -Math.cos(a);
  if (!pen.near(x + (fx * len) / 2, y + (fy * len) / 2, len * 0.56)) return;
  const rx = -fy;
  const ry = fx;
  const v0 = seaPhase.t * 0.02;
  for (let b = 0; b + 1 < BEAM_HAZE_ACROSS.length; b++) { // 隣の帯とは同じ点・同じ模様・同じ濃さでつながる。真ん中は平ら（尖った断面だと芯に筋が見えた）
    const [q0, g0] = BEAM_HAZE_ACROSS[b]!;
    const [q1, g1] = BEAM_HAZE_ACROSS[b + 1]!;
    pen.cut();
    for (let j = 0; j <= 9; j++) {
      const f = (j / 9) ** 1.7 * cut;
      const d = f * len;
      const w = 5 + d * tan * BEAM_HAZE_WIDTH;
      const g = BEAM_HAZE_ALPHA * power * (0.78 * Math.exp(-f * 7) + 0.24) * (1 - f) ** 0.7;
      const px = x + fx * d;
      const py = y + fy * d;
      const v = (d / 700) * 0.8 + v0;
      pen.row(px + rx * w * q0, py + ry * w * q0, HZM + HZW * q0, v, packTint(BEAM_HAZE_TINT, g * g0), px + rx * w * q1, py + ry * w * q1, HZM + HZW * q1, v, packTint(BEAM_HAZE_TINT, g * g1));
    }
  }
}

/** 光の溜まり（使う絵は tex-sea-lit）: 中心 (x, y)・半径 m・色・明るさ。引いた画面では柔らかく（波頭が粒に見えない）。soft は縁の無い溜まり */
export function drawPool(pen: QuadPen, x: number, y: number, R: number, rgb: number, power: number, soft = false): void {
  const S = soft ? SOFT_RADIAL : POOL_RADIAL;
  if (!pen.near(x, y, R)) return;
  const far = POOL_FAR[1] + (1 - POOL_FAR[1]) * Math.min(1, Math.max(0, pen.scale / POOL_FAR[0] - 1));
  const k = POOL_WATER_ALPHA * power * far;
  for (let i = 0; i + 1 < S.length; i++) {
    const [r0, b0] = S[i]!;
    const [r1, b1] = S[i + 1]!;
    const t0 = packTint(rgb, k * b0);
    const t1 = packTint(rgb, k * b1);
    pen.cut();
    for (let j = 0; j <= POOL_SECTORS; j++) {
      const a = (j / POOL_SECTORS) * TAU;
      const c = Math.cos(a) * R;
      const s = Math.sin(a) * R;
      seaRow(pen, x + c * r0, y + s * r0, t0, x + c * r1, y + s * r1, t1);
    }
  }
}

/**
 * 火に照らされた海 1 つ（長い半径の向き (dx, dy)・短い半径の割合 squash の楕円。縁で 0）: glow が偽なら波頭だけの光（使う絵は tex-sea-crest。画面の下へは筋が伸びる）、
 * 真なら火のすぐ近くの淡い照り返し（光の玉の絵の真ん中の 1 点を格子に貼る＝形は断面の表が決める。絵の玉をそのまま伸ばすと真ん中だけが光る丸い染みに見えた）
 */
export function drawFireSea(pen: QuadPen, L: LightSlots, i: number, glow: boolean): void {
  const x = L.x[i]!;
  const y = L.y[i]!;
  const R = L.r[i]!;
  if (!pen.near(x, y, R * FIRE_LOBE_REACH)) return;
  const power = L.now[i]! * (glow ? FIRE_SEA_GLOW : FIRE_CREST_GAIN);
  const S = glow ? FIRE_GLOW_RADIAL : FIRE_SEA_RADIAL;
  const ax = L.dx[i]! * R;
  const ay = L.dy[i]! * R;
  const bx = -L.dy[i]! * R * L.squash[i]!;
  const by = L.dx[i]! * R * L.squash[i]!;
  const rgb = L.rgb[i]!;
  for (let q = 0; q + 1 < S.length; q++) {
    const [r0, b0] = S[q]!;
    const [r1, b1] = S[q + 1]!;
    pen.cut();
    for (let j = 0; j <= FIRE_SEA_SECTORS; j++) {
      const a = (j / FIRE_SEA_SECTORS) * TAU;
      const c = Math.cos(a);
      const s = Math.sin(a);
      let px = ax * c + bx * s;
      let py = ay * c + by * s;
      if (glow) {
        pen.row(x + px * r0, y + py * r0, GUC, GVC, packTint(rgb, power * b0), x + px * r1, y + py * r1, GUC, GVC, packTint(rgb, power * b1));
        continue;
      }
      const down = py / Math.max(1, Math.hypot(px, py)); // 見る人の側（画面の下）を向くほど 1
      const lobe = down > 0.76 ? (down - 0.76) / 0.24 : 0;
      const g = power * (1 + (FIRE_LOBE_GAIN - 1) * lobe);
      const reach = 1 + (FIRE_LOBE_REACH - 1) * lobe;
      px *= reach;
      py *= reach;
      seaRow(pen, x + px * r0, y + py * r0, packTint(rgb, g * b0), x + px * r1, y + py * r1, packTint(rgb, g * b1));
    }
  }
}
