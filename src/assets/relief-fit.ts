// 甲板の決まった物を立体で置く（高さの地図 relief-field へ）: 錨鎖と揚錨機・防波堤の壁、甲板室（艦橋・煙突・高角砲の足元の一段高い床）、昇降口・格子・筏・軌条・爆雷など（置き方は config/relief-fit-config・relief-houses-config）。
// 甲板の高さのままの所にだけ置く（砲塔・塔・飛行甲板の上へは載せない）。小さな点は散らさない。Phaser に依らない。乱数なし。
import { RELIEF_FITS, type ReliefFit } from '../config/relief-fit-config';
import { RELIEF_HOUSES } from '../config/relief-houses-config';
import type { DestroyerPlan } from './destroyer-plan';
import { hullHalfWidthAt } from './boat-shape';
import { MAT, type ReliefField } from './relief-field';
import { placeAa } from './relief-guns';
import type { HullSpec } from './relief-hull';
import type { PartScale } from './relief-turret';

/** 甲板の上を這う鎖や索: 甲板の丸みと反りに沿わせる（1 本の筒だと途中が甲板に沈む） */
function cable(F: ReliefField, x0: number, y0: number, x1: number, y1: number, r: number, v: number): void {
  const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 4));
  const P = (i: number): [number, number] => [x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n];
  const h = Array.from({ length: n + 1 }, (_, i) => F.at(...P(i)) + 0.25);
  for (let i = 0; i < n; i++) F.rod(...P(i), ...P(i + 1), r, r, h[i]!, h[i + 1]!, MAT.house, v);
  // 鎖の環の切れ目（寄った時だけ読める細かさ）
  for (let i = 1; i < n * 2; i++) F.line(x0 + ((x1 - x0) * i) / (n * 2) - r, y0 + ((y1 - y0) * i) / (n * 2), x0 + ((x1 - x0) * i) / (n * 2) + r, y0 + ((y1 - y0) * i) / (n * 2), 0.45, 0.62, 0, MAT.house);
}

/** 甲板の決まった物: 船首楼の段・錨鎖（錨孔 → 揚錨機 → 鎖庫）・防波堤 */
export function dressDeck(F: ReliefField, h: HullSpec, o: { breakwater: readonly [number, number, number] | null; anchorF: number; wheel: number }): void {
  const { L, B } = h;
  const cx = B / 2;
  const half = (f: number): number => hullHalfWidthAt(h.deckEdge, f, B) - h.sideW;
  if (h.step) {
    const y = h.step[0] * L;
    F.line(cx - half(h.step[0]), y - 0.5, cx + half(h.step[0]), y - 0.5, 0.7, 1.35);
  }
  const yh = o.anchorF * 0.42 * L;
  const yw = o.anchorF * L;
  const r = o.wheel;
  for (const s of [1, -1]) {
    const xw = cx + s * r * 1.75;
    const xh = cx + s * Math.max(0.9, half(o.anchorF * 0.42) - 0.6);
    F.line(xh, yh, xw, yw, r * 0.95, 0.62); // 鎖の下の暗い板
    cable(F, xh, yh, xw, yw, r * 0.27, 1.3);
    cable(F, xw, yw, xw - s * r * 0.6, yw + r * 2.2, r * 0.25, 1.2);
    F.disc(xh, yh, r * 0.42, r * 0.6, { z0: F.at(xh, yh) - 1, h: 1.7, mat: MAT.dark, bevel: 0.3 });
    F.disc(xw, yw, r * 1.2, r * 1.2, { z0: F.at(xw, yw) - 0.6, h: 1.2, mat: MAT.house, v: 0.86, bevel: 0.35 });
    F.disc(xw, yw, r * 0.78, r * 0.78, { z0: F.at(xw, yw), h: 2.2, mat: MAT.roof, v: 1, bevel: 0.6, drop: 0.7, edge: 0.2 });
  }
  if (!o.breakwater) return;
  const [fa, fe, ws] = o.breakwater;
  const e = hullHalfWidthAt(h.deckEdge, fe, B) * ws;
  const t = Math.max(0.55, h.deckH * 0.075);
  for (const s of [1, -1]) {
    const [x0, y0, x1, y1] = [cx, fa * L, cx + s * e, fe * L];
    const l = Math.hypot(x1 - x0, y1 - y0);
    const [nx, ny] = [(-(y1 - y0) / l) * t, ((x1 - x0) / l) * t];
    F.prism([[x0 - nx, y0 - ny], [x1 - nx, y1 - ny], [x1 + nx, y1 + ny], [x0 + nx, y0 + ny]], { z0: F.at(x1, y1) - 1, h: 3.3, mat: MAT.roof, v: 0.8, bevel: 0.35 });
  }
}

/** 甲板室: 一段高い床（下の段は甲板に近い暗さ・上の段は構造物の色）。角を落とした縁に明るい折れ目の線 */
export function placeDeckHouses(F: ReliefField, plan: DestroyerPlan, k: PartScale): void {
  const cx = plan.B / 2;
  for (const [f0, f1, wf, h] of RELIEF_HOUSES[plan.kind] ?? []) {
    const [a, b, w] = [f0 * plan.L, f1 * plan.L, wf * plan.B];
    const upper = h > 3;
    F.block(cx, (a + b) / 2, w, b - a, { z0: k.deckAt((a + b) / 2) - 2, h: h * k.u + 2, mat: MAT.house, v: upper ? 0.86 : 0.7, bevel: 0.8, drop: 1, facet: true, edge: 0.34 }, 0, w * 0.13);
    if (k.u < 1) continue;
    // 床の継ぎ目（広い床が 1 枚の板に見えないように。横に細く、内側に 1 周の暗い溝）
    const n = Math.max(2, Math.round((b - a) / 9));
    for (let i = 1; i < n; i++) F.line(cx - w * 0.46, a + ((b - a) * i) / n, cx + w * 0.46, a + ((b - a) * i) / n, 0.34, 0.74, -0.1, MAT.house);
    for (const s of [-1, 1]) F.line(cx + s * w * 0.44, a + w * 0.13, cx + s * w * 0.44, b - w * 0.13, 0.5, 0.78, 0, MAT.house);
  }
}

/** 甲板（か甲板室の床）が平らに空いている所か */
function flat(F: ReliefField, x: number, y: number, rx: number, ry: number): number {
  const z = F.at(x, y);
  if (z < 1) return -1;
  for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) if (Math.abs(F.at(x + a * rx, y + b * ry) - z) > 0.8) return -1;
  return z;
}

function fit(F: ReliefField, plan: DestroyerPlan, q: ReliefFit, u: number): void {
  const cx = plan.B / 2;
  const y = q[1] * plan.L;
  const sides = (x: number): readonly number[] => (x === 0 ? [0] : [x, -x]);
  if (q[0] === 'rail') {
    const y1 = q[2] * plan.L;
    for (const x of sides(q[3])) {
      F.line(cx + x, y, cx + x, y1, 2.6, 0.62);
      for (const e of [-0.72, 0.72]) F.line(cx + x + e, y, cx + x + e, y1, 0.62, 3.4, 0.15, MAT.steelDeck);
    }
    return;
  }
  if (q[0] === 'rack') {
    // 爆雷の軌条: 枠と、横に寝た樽の列
    for (const x of sides(q[2])) {
      const z = F.at(cx + x, y);
      F.block(cx + x, y + q[3] * 0.95 - 1, 2.8, q[3] * 1.9, { z0: z, h: 0.7, mat: MAT.dark, bevel: 0.2 });
      for (let i = 0; i < q[3]; i++) F.rod(cx + x - 0.8, y + i * 1.9, cx + x + 0.8, y + i * 1.9, 0.72, 0.72, z + 1, z + 1, MAT.mount, 0.92);
    }
    return;
  }
  if (q[0] === 'thrower') {
    for (const x of sides(q[2])) {
      const z = F.at(cx + x, y);
      F.block(cx + x, y, 1.8, 2.4, { z0: z, h: 1.2, mat: MAT.house, bevel: 0.3 });
      F.rod(cx + x - 0.7, y, cx + x + 0.7, y, 0.85, 0.85, z + 1.6, z + 1.6, MAT.mount, 1);
    }
    return;
  }
  if (q[0] === 'aa') {
    for (const x of sides(q[2])) if (flat(F, cx + x, y, 2.6, 2.6) > 0) placeAa(F, cx + x, y, q[3], 3, q[4] !== 0 ? q[4]! : x > 0 ? 1 : -1, { u, deckAt: () => 0, ijn: true });
    return;
  }
  for (const x of sides(q[2])) {
    const X = cx + x;
    const [w, l] = q[0] === 'vent' ? [q[3] * 2, q[3] * 2] : q[0] === 'winch' ? [q[3], q[3] * 0.6] : [q[3], q[4]];
    const z = flat(F, X, y, w * 0.55, l * 0.55);
    if (z < 0) continue;
    F.stain(X, y, w * 1.1, l * 1.1, 0.8);
    if (q[0] === 'hatch') {
      F.block(X, y, w, l, { z0: z, h: 1.1 * u, mat: MAT.house, v: 0.84, bevel: 0.3 }, 0, 0.4);
      F.block(X, y, w * 0.72, l * 0.72, { z0: z, h: 1.5 * u, mat: MAT.steelDeck, v: 1.3, bevel: 0.35 }, 0, 0.3);
    } else if (q[0] === 'grille') {
      F.block(X, y, w, l, { z0: z, h: 1.9 * u, mat: MAT.house, v: 0.9, bevel: 0.35, edge: 0.2 }, 0, 0.4);
      const n = Math.max(2, Math.round(l / 1.7));
      for (let i = 0; i < n; i++) F.line(X - w * 0.32, y + ((i + 0.5) / n - 0.5) * l * 0.76, X + w * 0.32, y + ((i + 0.5) / n - 0.5) * l * 0.76, 0.75, 0.4);
    } else if (q[0] === 'vent') F.disc(X, y, q[3], q[3], { z0: z, h: 2.1 * u, mat: MAT.house, v: 1.04, bevel: q[3] * 0.7, drop: 1, dome: 0.2 });
    else if (q[0] === 'raft') {
      F.disc(X, y, w / 2, l / 2, { z0: z, h: 1.5 * u, mat: MAT.canvas, v: 0.8, bevel: 0.4, wall: Math.min(0.95, w * 0.26), floor: 0.4, floorMat: MAT.hatch });
    } else if (q[0] === 'winch') {
      F.block(X, y, w, l, { z0: z, h: 1 * u, mat: MAT.dark, v: 1.3, bevel: 0.3 });
      F.rod(X - w * 0.38, y, X + w * 0.38, y, l * 0.3, l * 0.3, z + 1.6 * u, z + 1.6 * u, MAT.mount, 0.8);
    } else if (q[0] === 'box') F.block(X, y, w, l, { z0: z, h: 1.7 * u, mat: MAT.house, v: 0.9, bevel: 0.4, edge: 0.16 }, 0, 0.4);
    else if (q[0] === 'house') {
      F.block(X, y, w, l, { z0: z - 0.5, h: q[5] * u + 0.5, mat: MAT.roof, v: 0.8, bevel: 0.55, facet: true, edge: 0.24 }, 0, 0.9);
      F.line(X, y - l * 0.36, X, y + l * 0.36, 0.4, 0.74);
    }
  }
}

/** 艦の形ごとの小物を全部 */
export function placeFittings(F: ReliefField, plan: DestroyerPlan, k: PartScale): void {
  for (const q of RELIEF_FITS[plan.kind] ?? []) fit(F, plan, q, k.u);
}
