// 主砲塔・副砲塔・駆逐艦の砲塔を立体で置く（高さの地図 relief-field へ）。国と口径で平面形を変える: 日本の 46 cm（前が細く肩で開く）・35.6 cm（四角い箱に張り出す測距儀）・20 cm（後ろへ細る）、
// 米の 16 インチ・8 インチ・6 インチ（前の面が広く、後ろが丸い）、5 インチ連装の箱、駆逐艦の砲塔。重ね方: 台座の円筒 → 装甲の箱（前の傾いた面・四方の面取り・折れ目の明るい線）→ 屋根の板の継ぎ目と観測鏡 → 後ろの測距儀の腕。
// 砲身は前の面の暗い口から出る（根元は明るい防水布・低く寝かせて影を細く＝砲身どうしの影がくっつかない）。砲身の先の位置は config/gun-mount-art-config の砲口の表と同じ。Phaser に依らない。
import { DESTROYER_BARREL_UNITS, DESTROYER_TWIN_DX, type DestroyerGunStyle } from '../config/destroyer-art-config';
import type { DestroyerPart } from './destroyer-plan';
import { MAT, type ReliefField } from './relief-field';

export type GunPart = Extract<DestroyerPart, { t: 'gun' }>;
/** 高さの物差し（戦艦 1.3・巡洋艦 1・駆逐艦 0.78 ほど）と、甲板の高さ・日本の艦か・艦の形（高角砲の盾の有無など） */
export interface PartScale {
  readonly u: number;
  readonly deckAt: (y: number) => number;
  readonly ijn: boolean;
  readonly kind?: string;
}

/** 砲身の横の位置（砲の中心から）: 連装は ±dx・三連装は −dx・0・+dx・単装は 0 */
export function barrelOffsets(style: DestroyerGunStyle, dx: number): number[] {
  return style === 'twin' ? [-dx, dx] : style === 'triple' ? [-dx, 0, dx] : [0];
}

/** 砲身 1 本（y0 は砲塔の前の面・y1 は砲口）: 明るい防水布 → 太い筒 → 細い筒 → 砲口の太り */
export function barrel(F: ReliefField, x: number, y0: number, y1: number, r: number, z: number, rise: number, bag = true): void {
  const dy = y1 - y0;
  const len = Math.abs(dy);
  const s = Math.sign(dy);
  const zAt = (t: number): number => z + rise * t;
  F.rod(x, y0, x, y0 + dy * 0.46, r * 1.16, r * 1.04, zAt(0), zAt(0.46), MAT.barrel, 0.9);
  F.rod(x, y0 + dy * 0.44, x, y1 - s * r, r * 0.86, r * 0.72, zAt(0.44), zAt(1), MAT.barrel, 1.06);
  F.rod(x, y1 - s * Math.min(1.8, len * 0.1), x, y1 - s * r * 0.9, r * 0.98, r * 0.98, zAt(1), zAt(1), MAT.barrel, 0.6);
  if (bag) F.rod(x, y0 - s * 0.6, x, y0 + s * Math.min(len * 0.12, r * 1.9), r * 1.85, r * 1.25, zAt(0) - 0.15, zAt(0.1), MAT.bag);
}

type Plan = readonly (readonly [number, number])[];
interface Shape {
  /** 平面形（右半分の点 [半幅の倍, 前 −1 〜 後ろ 1]） */
  readonly plan: Plan;
  /** 部品の幅に対する装甲の箱の幅・後ろへ伸ばす倍（部品の半長 1 に対して） */
  readonly w: number;
  readonly aft: number;
  /** 前の傾いた面の長さ（箱の長さの割合）・面取りの幅（半幅の割合） */
  readonly glacis: number;
  readonly bev: number;
}
const IJN46: Shape = { plan: [[0.6, -1], [0.98, -0.42], [1, 0.34], [0.84, 0.8], [0.5, 1]], w: 0.88, aft: 1.1, glacis: 0.4, bev: 0.24 };
const IJN36: Shape = { plan: [[0.72, -1], [1, -0.62], [1, 0.42], [0.86, 0.8], [0.52, 1]], w: 0.78, aft: 1.34, glacis: 0.34, bev: 0.24 };
const IJN20: Shape = { plan: [[0.74, -1], [1, -0.56], [0.98, 0.24], [0.78, 0.82], [0.58, 1]], w: 0.86, aft: 1.24, glacis: 0.4, bev: 0.26 };
const USN16: Shape = { plan: [[0.86, -1], [0.97, -0.86], [1, -0.3], [1, 0.46], [0.9, 0.78], [0.66, 0.96], [0.4, 1]], w: 0.9, aft: 1.12, glacis: 0.3, bev: 0.2 };
const USN8: Shape = { plan: [[0.84, -1], [0.98, -0.8], [1, 0.3], [0.88, 0.74], [0.62, 0.95], [0.34, 1]], w: 0.9, aft: 1.18, glacis: 0.32, bev: 0.22 };
const BOX: Plan = [[0.82, -1], [1, -0.72], [1, 0.5], [0.86, 0.86], [0.56, 1]];
const DD_IJN: Plan = [[0.62, -1], [0.94, -0.62], [1, 0.1], [0.9, 0.62], [0.62, 0.94], [0.3, 1]];
const DD_USN: Plan = [[0.66, -1], [0.93, -0.72], [1, 0.05], [0.95, 0.6], [0.66, 1]];

function pts(plan: Plan, cx: number, Y: (t: number) => number, hw: number): [number, number][] {
  const out: [number, number][] = plan.map(([a, b]) => [cx + a * hw, Y(b)]);
  for (let i = plan.length - 1; i >= 0; i--) out.push([cx - plan[i]![0] * hw, Y(plan[i]![1])]);
  return out;
}
/** 装甲の箱: 前の傾いた面から平らな屋根へ・四方は面取り・折れ目に明るい線 */
function gunhouse(F: ReliefField, plan: Plan, cx: number, y0: number, y1: number, hw: number, z0: number, H: number, glacis: number, bev: number, mat: number, v = 1): void {
  const L = y1 - y0; // 前 → 後ろ（向きつき）
  const Y = (t: number): number => y0 + (L * (t + 1)) / 2;
  F.prism(pts(plan, cx, Y, hw), { z0, h: H * 0.5, mat, v, bevel: bev, drop: Math.min(H * 0.42, bev * 0.95), facet: true, slope: (Math.sign(L) * H * 0.5) / (Math.abs(L) * glacis), slopeAt: y0, cap: z0 + H, edge: 0.2 });
}

/** 台座の円筒と、まわりの丸い踏み跡 */
function barbette(F: ReliefField, cx: number, cy: number, r: number, floor: number, top: number, u: number): void {
  F.stain(cx, cy, r * 1.5, r * 1.5, 0.74);
  F.disc(cx, cy, r, r, { z0: floor, h: top - floor + 1.1 * u, mat: MAT.house, v: 0.72, bevel: 0.6 });
}

function mainTurret(F: ReliefField, p: GunPart, k: PartScale, base: number, floor: number): void {
  const { u } = k;
  const wide = p.w > 22;
  const S = k.ijn ? (wide ? (p.style === 'triple' ? IJN46 : IJN36) : IJN20) : wide ? USN16 : USN8;
  const h = p.len / 2;
  const hw = (p.w / 2) * S.w;
  const y0 = p.cy - p.dir * h;
  const y1 = p.cy + p.dir * h * S.aft;
  const at = (t: number): number => y0 + ((y1 - y0) * (t + 1)) / 2;
  const H = (wide ? 6 : 5.2) * u;
  const z0 = base + 0.7 * u;
  const zr = z0 + H;
  const r = (p.bw ?? DESTROYER_BARREL_UNITS) / 2;
  const xs = barrelOffsets(p.style, p.dx ?? DESTROYER_TWIN_DX);
  barbette(F, p.cx, p.cy, Math.min(hw * 0.92, h * 1.08), floor, base, u);
  // 前の面の下の暗い口（砲身どうしの間が開いて見える）
  F.block(p.cx, y0 + p.dir * 0.5, xs.length > 1 ? (xs[xs.length - 1]! + r * 2) * 2 : r * 5, 1.6, { z0, h: H * 0.42, mat: MAT.dark, v: 0.8, bevel: 0.3 });
  const zb = z0 + Math.min(H * 0.42, r + 1.6 * u);
  for (const dx of xs) barrel(F, p.cx + dx, y0 + p.dir * h * 0.06, p.cy - p.dir * (h + p.barrel), r, zb, 0.5 * u);
  gunhouse(F, S.plan, p.cx, y0, y1, hw, z0, H, S.glacis, hw * S.bev, MAT.turret);
  // 屋根: 装甲板の継ぎ目・真ん中の少し高い板
  const inner = 1 - S.bev * 1.15;
  F.block(p.cx, at(0.3), hw * 0.62, Math.abs(y1 - y0) * 0.44, { z0: zr - 0.4, h: 0.4 + 0.35 * u, mat: MAT.turret, v: 1.04, bevel: 0.35 }, 0, 0.8);
  for (const t of [-0.16, 0.56]) F.line(p.cx - hw * inner, at(t), p.cx + hw * inner, at(t), 0.4, 0.66, -0.15);
  for (const s of [-1, 1]) F.line(p.cx + s * hw * 0.42, at(-0.62), p.cx + s * hw * 0.42, at(-0.16), 0.36, 0.72, -0.12);
  // 観測鏡の覆い（日本は前寄りの 3 つ・米は両肩の 2 つ）
  const hood = wide ? 1.25 : 0.95;
  for (const s of k.ijn ? [-0.64, 0, 0.64] : [-0.7, 0.7]) F.block(p.cx + s * hw, at(k.ijn ? -0.24 : -0.34), hood * 1.7, hood * 1.9, { z0: zr - 1.6, h: 1.6 + 0.9 * u, mat: MAT.roof, v: 0.84, bevel: 0.4 }, 0, 0.4);
  // 後ろの測距儀: 屋根をまたぐ腕と、箱の外へ張り出す両端の耳
  const ears = p.ears ?? 0;
  if (ears <= 0) return;
  const ye = at(k.ijn ? 0.6 : 0.5);
  const out = (p.w / 2) * (1 + ears);
  const re = Math.min(1.3 * u, h * 0.17);
  if (k.ijn) F.rod(p.cx - hw, ye, p.cx + hw, ye, re, re, zr + 0.15 * u, zr + 0.15 * u, MAT.turret, 0.94);
  for (const s of [-1, 1]) {
    F.block(p.cx + s * (hw * 0.86 + out) * 0.5, ye, out - hw * 0.86, re * 2.1, { z0: z0 + H * 0.45, h: H * 0.5, mat: MAT.turret, v: 0.96, bevel: 0.6, facet: true, edge: 0.18 }, 0, 0.5);
    F.block(p.cx + s * (out - re * 0.75), ye, re * 1.5, re * 2.9, { z0: z0 + H * 0.4, h: H * 0.66, mat: MAT.turret, bevel: 0.5, facet: true, edge: 0.2 }, 0, 0.6);
  }
}

/** 5 インチ連装（米）・盾つきの 12.7 cm 連装（大和型）: 舷の張り出しの上の小さな箱 */
function dualPurpose(F: ReliefField, p: GunPart, k: PartScale, floor: number, ring = 1.1): void {
  const { u } = k;
  const h = p.len / 2;
  const hw = p.w / 2;
  const r = (p.bw ?? 1) / 2;
  const xs = barrelOffsets(p.style, p.dx ?? 1.4);
  const z0 = floor + 0.9 * u;
  F.disc(p.cx, p.cy, hw * ring, hw * ring, { z0: floor, h: 1.1 * u, mat: MAT.house, v: 0.8, bevel: 0.35 });
  for (const dx of xs) barrel(F, p.cx + dx, p.cy - p.dir * h * 0.8, p.cy - p.dir * (h + p.barrel), r, z0 + 1.7 * u, 0.6 * u, false);
  gunhouse(F, BOX, p.cx, p.cy - p.dir * h * 0.94, p.cy + p.dir * h * 0.94, hw * 0.84, z0, 3.7 * u, 0.42, hw * 0.24, MAT.mount, 1.08);
  F.block(p.cx, p.cy + p.dir * h * 0.3, hw * 0.5, h * 0.44, { z0: z0 + 3 * u, h: 1.15 * u, mat: MAT.mount, v: 0.9, bevel: 0.3 }, 0, 0.3);
}

/** 盾の無い 12.7 cm 連装の高角砲（89 式）: 丸い台・2 門の砲尾・左右の照準手の席・細い 2 本の砲身 */
function openTwin(F: ReliefField, p: GunPart, k: PartScale, floor: number): void {
  const { u } = k;
  const h = p.len / 2;
  const hw = p.w / 2;
  const r = (p.bw ?? 1) / 2;
  const R = hw * 1.12;
  F.disc(p.cx, p.cy, R, R, { z0: floor, h: 1.7 * u, mat: MAT.house, v: 0.92, bevel: 0.35, wall: 0.6, floor: 0.7 * u, floorMat: MAT.steelDeck, edge: 0.2 });
  const z = floor + 2.4 * u;
  for (const dx of [-(p.dx ?? 1.5), p.dx ?? 1.5]) {
    F.rod(p.cx + dx, p.cy + p.dir * h * 0.7, p.cx + dx, p.cy - p.dir * h * 0.2, r * 1.9, r * 1.6, z, z, MAT.mount, 1.1);
    barrel(F, p.cx + dx, p.cy - p.dir * h * 0.15, p.cy - p.dir * (h + p.barrel), r * 1.12, z, 0.8 * u, false);
  }
  F.block(p.cx, p.cy + p.dir * h * 0.08, hw * 1.5, h * 0.42, { z0: floor, h: 2.9 * u, mat: MAT.mount, v: 0.86, bevel: 0.4 }, 0, 0.4);
}

/** 駆逐艦の砲塔: 陽炎型の 12.7 cm 連装（丸みのある背）と、フレッチャー級の 5 インチ単装 */
function destroyerTurret(F: ReliefField, p: GunPart, k: PartScale, floor: number, base: number): void {
  const { u } = k;
  const h = p.len / 2;
  const hw = p.w / 2;
  const twin = p.style === 'twin';
  const xs = barrelOffsets(p.style, twin ? hw * 0.36 : 0);
  barbette(F, p.cx, p.cy, hw * 0.94, floor, base, u);
  const z0 = base + 0.7 * u;
  const H = 5 * u;
  for (const dx of xs) barrel(F, p.cx + dx, p.cy - p.dir * h * 0.9, p.cy - p.dir * (h + p.barrel), 0.62, z0 + 2 * u, 0.6 * u);
  gunhouse(F, twin ? DD_IJN : DD_USN, p.cx, p.cy - p.dir * h, p.cy + p.dir * h, hw * 0.98, z0, H, 0.42, hw * 0.3, MAT.turret);
  if (twin) {
    F.line(p.cx, p.cy - p.dir * h * 0.3, p.cx, p.cy + p.dir * h * 0.78, 0.36, 0.66, -0.12);
    for (const s of [-1, 1]) F.block(p.cx + s * hw * 0.42, p.cy, 1.3, 1.6, { z0: z0 + H - 1, h: 1 + 0.8 * u, mat: MAT.roof, v: 0.86, bevel: 0.35 }, 0, 0.3);
  } else {
    F.block(p.cx - hw * 0.36, p.cy - p.dir * h * 0.05, 1.5, 1.9, { z0: z0 + H - 1, h: 1 + 0.8 * u, mat: MAT.roof, v: 0.86, bevel: 0.35 }, 0, 0.3);
    F.line(p.cx - hw * 0.62, p.cy + p.dir * h * 0.42, p.cx + hw * 0.62, p.cy + p.dir * h * 0.42, 0.36, 0.7, -0.12);
  }
}

/** 盾つきの単装（睦月型の 12 cm・長良型の 14 cm・駆潜艇の 8 cm）: 丸い台・砲尾と砲手の立つ所・前の割れた盾（後ろは開く） */
function shielded(F: ReliefField, p: GunPart, k: PartScale, floor: number, base: number): void {
  const { u } = k;
  const h = p.len / 2;
  const hw = p.w / 2;
  const Y = (v: number): number => p.cy + p.dir * v;
  const r = p.bw ? (p.bw / 2) * 1.1 : 0.6;
  F.disc(p.cx, p.cy, hw * 1.02, Math.max(h, hw) * 1.02, { z0: floor, h: base - floor + 1 * u, mat: MAT.house, v: 0.62, bevel: 0.4 });
  const z = base + 1 * u;
  const zb = z + 1.9 * u;
  F.rod(p.cx, Y(h * 0.86), p.cx, Y(-h * 0.3), r * 1.7, r * 1.5, zb, zb, MAT.barrel, 0.66);
  barrel(F, p.cx, Y(-h * 0.7), Y(-h - p.barrel), r, zb, 0.6 * u);
  // 盾: 前の割れた面と、後ろへ回り込む側板（中央は砲身の隙間・後ろは開いて砲尾が見える）
  F.prism([[p.cx - hw * 0.6, Y(-h)], [p.cx + hw * 0.6, Y(-h)], [p.cx + hw, Y(-h * 0.42)], [p.cx + hw * 0.96, Y(h * 0.24)], [p.cx - hw * 0.96, Y(h * 0.24)], [p.cx - hw, Y(-h * 0.42)]],
    { z0: z, h: 4.3 * u, mat: MAT.turret, bevel: hw * 0.26, drop: 1.8 * u, facet: true, edge: 0.2 });
  F.line(p.cx, Y(-h), p.cx, Y(-h * 0.2), r * 2.6, 0.45, -0.8);
  F.rod(p.cx, Y(-h * 0.95), p.cx, Y(-h * 0.2), r * 0.95, r * 1.05, zb + 2.2 * u, zb + 2.4 * u, MAT.barrel, 1);
}

/** 砲 1 つ */
export function placeGun(F: ReliefField, p: GunPart, k: PartScale): void {
  const main = p.lift !== undefined;
  const floor = main ? k.deckAt(p.cy) : F.at(p.cx, p.cy);
  const base = floor + (main ? p.lift! * 6.2 * k.u : 0);
  if (p.style === 'single12') shielded(F, p, k, floor, base);
  else if (main && p.style !== 'single5') {
    if (p.w > 11.5 || p.style === 'triple' || k.ijn) mainTurret(F, p, k, base, floor);
    else {
      barbette(F, p.cx, p.cy, (p.w / 2) * 0.9, floor, base, k.u);
      dualPurpose(F, p, k, base + 0.6 * k.u, 0.86);
    }
  } else if (!main && k.u >= 1) {
    if (!k.ijn || k.kind === 'yamato') dualPurpose(F, p, k, floor);
    else openTwin(F, p, k, floor);
  } else destroyerTurret(F, p, k, floor, base);
}
