// 砲のほかの部品を立体で置く（高さの地図 relief-field へ）: 塔の艦橋（段の積み重ね・窓・測距儀・方位盤）・駆逐艦の艦橋・煙突（傾いた筒と暗い口・蒸気管）・探照灯・マスト・短艇・カタパルト・クレーン・
// 飛行甲板・水上機（assets/relief-plane）。位置と大きさは assets/destroyer-plan・capital-plan の部品のまま。Phaser に依らない。
import type { DestroyerPart } from './destroyer-plan';
import { MAT, type ReliefField } from './relief-field';
import { placeAa, placeCasemate, placeTubes } from './relief-guns';
import { placePlane } from './relief-plane';
import { lamp, placeFunnel, placeMast, placeStack, placeTower } from './relief-tower';
import { placeGun, type PartScale } from './relief-turret';

type Part<K extends DestroyerPart['t']> = Extract<DestroyerPart, { t: K }>;

/** 駆逐艦の艦橋: 陽炎型は段の艦橋（前の丸い操舵室・測距儀・方位盤）・フレッチャー級は四角い艦橋と Mk 37・睦月型と駆潜艇は小さな箱（屋根は帆布） */
function placeBridge(F: ReliefField, p: Part<'bridge'>, k: PartScale): void {
  const { u } = k;
  const z = F.at(p.cx, p.cy);
  const y0 = p.cy - p.len / 2;
  const at = (f: number): number => y0 + p.len * f;
  const small = p.style === 'ijnSmall';
  const H = { z0: z - 0.4, facet: true, bevel: 0.6, drop: 0.8, edge: 0.22 } as const;
  if (p.style === 'usn') {
    F.block(p.cx, at(0.5), p.w * 0.94, p.len * 0.94, { ...H, h: 3 * u, mat: MAT.house, v: 0.96 }, 0, 2);
    F.block(p.cx, at(0.42), p.w * 0.78, p.len * 0.66, { ...H, h: 6.2 * u, mat: MAT.roof, v: 0.78 }, 0, 2.6);
    F.block(p.cx, at(0.2), p.w * 0.54, p.len * 0.18, { ...H, h: 7.4 * u, mat: MAT.glass, v: 1.7 }, 0, 0.9);
    F.line(p.cx - p.w * 0.2, at(0.115), p.cx + p.w * 0.2, at(0.115), 0.7, 1, -0.3, -1, false, MAT.window);
    F.block(p.cx, at(0.52), p.w * 0.38, p.w * 0.34, { ...H, h: 10.6 * u, mat: MAT.turret, v: 0.98 }, 0, 0.8); // Mk 37
    F.rod(p.cx - p.w * 0.36, at(0.5), p.cx + p.w * 0.36, at(0.5), 0.72, 0.72, z + 8.8 * u, z + 8.8 * u, MAT.turret, 0.92);
    for (const s of [-1, 1]) lamp(F, p.cx + s * p.w * 0.34, at(0.86), 1.25, z + 3 * u);
    return;
  }
  F.block(p.cx, at(0.54), p.w * (small ? 0.86 : 0.96), p.len * 0.9, { ...H, h: 2.8 * u, mat: MAT.house, v: 0.92 }, 0, 1.8);
  F.block(p.cx, at(0.4), p.w * (small ? 0.72 : 0.76), p.len * (small ? 0.62 : 0.68), { ...H, h: 6 * u, mat: MAT.roof, v: small ? 0.92 : 0.82 }, 0, p.w * 0.2);
  F.line(p.cx - p.w * 0.22, at(0.115), p.cx + p.w * 0.22, at(0.115), 0.7, 1, -0.3, -1, false, MAT.window);
  if (small) {
    F.block(p.cx, at(0.42), p.w * 0.5, p.len * 0.34, { ...H, h: 7 * u, mat: MAT.canvas, v: 0.84 }, 0, 0.8);
    F.rod(p.cx - p.w * 0.3, at(0.7), p.cx + p.w * 0.3, at(0.7), 0.55, 0.55, z + 7 * u, z + 7 * u, MAT.turret, 0.92);
    return;
  }
  F.block(p.cx, at(0.76), p.w * 0.98, p.len * 0.16, { ...H, h: 4.4 * u, mat: MAT.house, v: 1.1 }, 0, 0.8); // 探照灯と信号の台
  for (const s of [-1, 1]) lamp(F, p.cx + s * p.w * 0.36, at(0.76), 1.3, z + 4 * u);
  F.block(p.cx, at(0.42), p.w * 0.5, p.len * 0.36, { ...H, h: 8 * u, mat: MAT.roof, v: 0.98 }, 0, p.w * 0.14);
  F.rod(p.cx - p.w * 0.44, at(0.46), p.cx + p.w * 0.44, at(0.46), 0.82, 0.82, z + 9 * u, z + 9 * u, MAT.turret, 0.96); // 3 m の測距儀
  F.disc(p.cx, at(0.46), p.w * 0.17, p.w * 0.17, { z0: z, h: 11 * u, mat: MAT.turret, bevel: 0.7, dome: 0.5 });
}

/** 短艇: 甲板から浮いた架台・舷の丸みと、半分は帆布の覆い・半分は開いた中（腰掛け） */
function placeBoat(F: ReliefField, p: Part<'boat'>, k: PartScale): void {
  const z = F.at(p.cx, p.cy) + 1.1 * k.u;
  const cover = Math.round(p.cx * 7 + p.cy) % 2 === 0;
  const [rx, ry] = [p.w / 2, p.len / 2];
  if (cover) F.disc(p.cx, p.cy, rx, ry, { z0: z, h: 2 * k.u, mat: MAT.canvas, bevel: rx * 0.9, drop: 1.4 * k.u, dome: 0.4 });
  else {
    F.disc(p.cx, p.cy, rx, ry, { z0: z, h: 2 * k.u, mat: MAT.canvas, bevel: 0.35, wall: 0.55, floor: 0.7 * k.u, floorMat: MAT.boatWood });
    for (const q of [-0.45, 0, 0.42]) F.rod(p.cx - rx * 0.7, p.cy + ry * q, p.cx + rx * 0.7, p.cy + ry * q, 0.32, 0.32, z + 1.3 * k.u, z + 1.3 * k.u, MAT.canvas, 0.85);
  }
}

/** カタパルト: 旋回の台・暗い骨組みの桁・両縁の明るい軌条と斜めの筋・後ろの端の滑走車 */
function placeCatapult(F: ReliefField, p: Part<'catapult'>, k: PartScale): void {
  const { u } = k;
  const z = F.at(p.cx, p.cy);
  const r = (p.ang * Math.PI) / 180;
  const [c, s] = [Math.cos(r), Math.sin(r)];
  const P = (a: number, b: number): [number, number] => [p.cx + a * c - b * s, p.cy + a * s + b * c];
  F.disc(p.cx, p.cy, p.cw * 0.95, p.cw * 0.95, { z0: z, h: 1.2 * u, mat: MAT.house, bevel: 0.4 });
  F.block(p.cx, p.cy, p.cw, p.cl, { z0: z + 0.8, h: 1.7 * u, mat: MAT.dark, v: 1.5, bevel: 0.3 }, p.ang);
  const zt = z + 0.8 + 1.7 * u;
  const n = Math.round(p.cl / (p.cw * 1.05));
  for (let i = 0; i < n; i++) {
    const [t0, t1] = [(i / n - 0.5) * p.cl, ((i + 1) / n - 0.5) * p.cl];
    const [a, b] = i % 2 === 0 ? [-1, 1] : [1, -1];
    const [ax, ay] = P(a! * p.cw * 0.36, t0);
    const [dx, dy] = P(b! * p.cw * 0.36, t1);
    F.rod(ax, ay, dx, dy, 0.26, 0.26, zt - 0.1, zt - 0.1, MAT.house, 1.1);
  }
  for (const e of [-0.4, 0.4]) {
    const [ax, ay] = P(p.cw * e, -p.cl * 0.49);
    const [dx, dy] = P(p.cw * e, p.cl * 0.49);
    F.rod(ax, ay, dx, dy, 0.44, 0.44, zt, zt, MAT.roof, 0.96);
  }
}

/** 飛行甲板・航空機の甲板: 一段高い板・レールと回転台 */
function placeFlightDeck(F: ReliefField, p: Part<'deck'>, k: PartScale): void {
  const { u } = k;
  const [y0, y1] = [p.cy - p.len / 2, p.cy + p.len / 2];
  const [a, b] = [p.w / 2, p.wAft / 2];
  const z = k.deckAt(p.cy);
  F.prism([[p.cx - a, y0 + 1], [p.cx - a + 1, y0], [p.cx + a - 1, y0], [p.cx + a, y0 + 1], [p.cx + b, y1 - 1], [p.cx + b - 1, y1], [p.cx - b + 1, y1], [p.cx - b, y1 - 1]], { z0: z, h: 2.8 * u, mat: MAT.steelDeck, v: 1.16, bevel: 0.7, edge: 0.5 });
  for (let y = y0 + 6; y < y1 - 2; y += 6) F.line(p.cx - a, y, p.cx + a, y, 0.3, 0.8, 0, MAT.steelDeck);
  const gap = (p.wAft * 0.62) / Math.max(1, p.rails - 1);
  const yr = y0 + 4.4;
  const zt = z + 2.8 * u;
  for (let j = 0; j < p.rails; j++) {
    const x = p.cx + (j - (p.rails - 1) / 2) * gap;
    F.line(x, yr, x, y1 - 2, 2.6, 0.62, 0, MAT.steelDeck);
    for (const e of [-0.72, 0.72]) F.line(x + e, yr, x + e, y1 - 2, 0.6, 2.1);
    F.disc(x, yr, 2.9, 2.9, { z0: zt - 0.5, h: 0.8, mat: MAT.house, v: 0.8, bevel: 0.3, edge: 0.3 });
  }
}

/** クレーン: 旋回の台・根元が太い骨組みの腕（2 本の縁と斜めの筋）・先の滑車 */
function placeCrane(F: ReliefField, p: Part<'crane'>, k: PartScale): void {
  const { u } = k;
  const [dx, dy] = [p.x1 - p.x0, p.y1 - p.y0];
  const l = Math.hypot(dx, dy) || 1;
  const [nx, ny] = [-dy / l, dx / l];
  const z0 = F.at(p.x0, p.y0);
  const [za, zb] = [z0 + 4.6 * u, Math.max(z0, F.at(p.x1, p.y1)) + 5 * u];
  const w = 1.15;
  F.disc(p.x0, p.y0, 1.9, 1.9, { z0, h: 5.4 * u, mat: MAT.roof, v: 0.9, bevel: 0.6, dome: 0.4 });
  const n = Math.max(3, Math.round(l / 3.4));
  for (let i = 0; i < n; i++) {
    const [t0, t1] = [i / n, (i + 1) / n];
    const [a, b] = [(i % 2 ? w : -w) * (1 - t0 * 0.7), (i % 2 ? -w : w) * (1 - t1 * 0.7)];
    F.rod(p.x0 + dx * t0 + nx * a, p.y0 + dy * t0 + ny * a, p.x0 + dx * t1 + nx * b, p.y0 + dy * t1 + ny * b, 0.26, 0.26, za + (zb - za) * t0, za + (zb - za) * t1, MAT.roof, 0.8);
  }
  for (const s of [-1, 1]) F.rod(p.x0 + nx * s * w, p.y0 + ny * s * w, p.x1 + nx * s * w * 0.3, p.y1 + ny * s * w * 0.3, 0.46, 0.4, za, zb, MAT.barrel, 1.05);
}

/** 部品 1 つを地図へ */
export function placePart(F: ReliefField, p: DestroyerPart, k: PartScale): void {
  const { u } = k;
  if (p.t === 'gun') placeGun(F, p, k);
  else if (p.t === 'tubes') placeTubes(F, p, k);
  else if (p.t === 'pagoda') placeTower(F, p, k);
  else if (p.t === 'bridge') placeBridge(F, p, k);
  else if (p.t === 'funnel') placeFunnel(F, p.cx, p.cy, p.w / 2, p.len / 2, k, 9.5);
  else if (p.t === 'stack') placeStack(F, p, k);
  else if (p.t === 'mast') placeMast(F, p, k);
  else if (p.t === 'boat') placeBoat(F, p, k);
  else if (p.t === 'casemate') placeCasemate(F, p, k);
  else if (p.t === 'aa') placeAa(F, p.cx, p.cy, p.w / 2, p.n, p.side, k);
  else if (p.t === 'tub') placeAa(F, p.cx, p.cy, p.w / 2, 3, p.cx > F.w / F.d / 2 ? 1 : -1, k);
  else if (p.t === 'locker') {
    if (u < 1) F.block(p.cx, p.cy, p.w, p.len * 1.4, { z0: F.at(p.cx, p.cy), h: 1.7 * u, mat: MAT.house, bevel: 0.35 }, 0, 0.3); // 大きな艦では 3 画素に満たない点になる
  } else if (p.t === 'davit') F.rod(p.cx, p.cy, p.cx - p.side * p.w, p.cy, 0.32, 0.28, F.at(p.cx, p.cy) + 3 * u, F.at(p.cx, p.cy) + 3.8 * u, MAT.barrel, 1.4);
  else if (p.t === 'catapult') placeCatapult(F, p, k);
  else if (p.t === 'deck') placeFlightDeck(F, p, k);
  else if (p.t === 'plane') placePlane(F, p.cx, p.cy, p.ang, p.span, p.plen, p.bi, F.at(p.cx, p.cy) + 1.4 * u, k.ijn);
  else placeCrane(F, p, k);
}
