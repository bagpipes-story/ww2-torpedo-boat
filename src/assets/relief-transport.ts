// 輸送船（敵の赤・味方の青）を立体で置く: 一段高い船首楼・船橋楼・船尾楼、縁の高い船倉口（帆布の覆いと押さえの木・大発・木箱・ドラム缶）、門形の柱と、船倉口の両脇に寝かせた荷役の腕、段の船橋と両翼・救命艇 4、
// 傾いた煙突と通風筒、艦首と艦尾の備砲の台。戦う艦と見分けがつくように砲塔は無く、積み荷と腕で「荷を運ぶ船」に見せる。暗い甲板の上で一番明るいのは船橋。位置は config/ship-art-config の SHIP_ART_LAYOUTS.transport のまま。Phaser に依らない。
import type { MatColor } from '../config/relief-art-config';
import type { ShipArtLayout } from '../config/ship-art-config';
import type { ReliefWork } from './relief-bake';
import { hullHalfWidthAt } from './boat-shape';
import { newDistance } from './relief-edge';
import { MAT, ReliefField } from './relief-field';
import { dressDeck } from './relief-fit';
import { carveHull, deckHeightAt, type HullSpec } from './relief-hull';
import { lamp, placeFunnel } from './relief-tower';

const K = { u: 1, deckAt: (): number => 0, ijn: true } as const;

/** 船倉口 1 つ: 縁の壁・帆布の覆い・押さえの木。load は積み荷（1 大発・2 木箱・3 ドラム缶） */
function hatch(F: ReliefField, cx: number, cy: number, w: number, l: number, z: number, load: number): void {
  F.block(cx, cy, w + 2.2, l + 2.2, { z0: z - 1, h: 3.4, mat: MAT.house, v: 0.84, bevel: 0.6, facet: true, edge: 0.3 }, 0, 0.9);
  F.block(cx, cy, w, l, { z0: z, h: 2.7, mat: load === 2 ? MAT.wood : MAT.canvas, v: load === 2 ? 1.3 : 0.86, bevel: 1.2, drop: 0.7, dome: 0.8 });
  const n = Math.round(l / 3.2);
  for (let q = 1; q < n; q++) F.line(cx - w / 2 + 0.6, cy - l / 2 + (l * q) / n, cx + w / 2 - 0.6, cy - l / 2 + (l * q) / n, 0.5, 0.68, -0.25);
  const top = z + 2.9;
  if (load === 1) {
    const [a, b] = [3.5, Math.min(8.4, l * 0.46)];
    F.prism([[cx - a * 0.74, cy - b], [cx + a * 0.74, cy - b], [cx + a, cy - b * 0.68], [cx + a, cy + b], [cx - a, cy + b], [cx - a, cy - b * 0.68]], { z0: top, h: 2.6, mat: MAT.roof, bevel: 0.5, wall: 0.8, floor: 0.7, floorMat: MAT.dark });
    F.block(cx, cy + b * 0.68, 3.8, 3.2, { z0: top, h: 3.6, mat: MAT.turret, v: 0.92, bevel: 0.4 }, 0, 0.4);
  } else if (load === 2) {
    for (const [dx, dy, bw, bl, up] of [[-3.8, -3.8, 5.4, 4.6, 2.6], [3, -4, 6, 4, 1.9], [-3, 2.8, 6.4, 5.2, 1.9], [4, 2.6, 4.8, 6, 2.8]] as const) {
      F.block(cx + dx, cy + dy, bw, bl, { z0: top - 0.4, h: up, mat: up > 2.2 ? MAT.canvas : MAT.boatWood, v: up > 2.2 ? 1 : 1.4, bevel: 0.4, edge: 0.2 });
      F.line(cx + dx - bw / 2, cy + dy, cx + dx + bw / 2, cy + dy, 0.4, 0.72);
    }
  } else if (load === 3) for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) F.disc(cx + (i - 1.5) * 2.3, cy + (j - 1) * 2.4, 1.05, 1.05, { z0: top - 0.4, h: 1.9, mat: MAT.mount, v: 0.8 + 0.12 * ((i + j) % 2), bevel: 0.35 });
}

/** 門形の柱と、前後の船倉口の両脇へ寝かせた荷役の腕（船の軸に平行＝すっきりした 2 本ずつの線） */
function derricks(F: ReliefField, cx: number, y: number, B: number, reach: number, z: number): void {
  const px = B * 0.165;
  F.block(cx, y, B * 0.46, 4.8, { z0: z - 1, h: 3.6, mat: MAT.house, v: 0.92, bevel: 0.6, facet: true, edge: 0.24 }, 0, 0.9);
  for (const s of [-1, 1]) F.rod(cx + s * px * 0.5, y - 1, cx + s * px * 0.5, y + 1, 1, 1, z + 3.2, z + 3.2, MAT.dark, 1.4); // 揚貨機
  for (const s of [-1, 1]) for (const t of [-1, 1]) {
    F.rod(cx + s * px, y + t * 1.4, cx + s * px * 0.86, y + t * reach, 0.72, 0.5, z + 5.6, z + 4.8, MAT.barrel, 1);
    F.disc(cx + s * px * 0.86, y + t * reach, 0.8, 0.8, { z0: z + 4, h: 1.6, mat: MAT.roof, bevel: 0.3 });
  }
  F.rod(cx - px, y, cx + px, y, 0.75, 0.75, z + 7.6, z + 7.6, MAT.roof, 0.98);
  for (const s of [-1, 1]) F.disc(cx + s * px, y, 1.25, 1.25, { z0: z, h: 8.6, mat: MAT.turret, v: 0.94, bevel: 0.6, dome: 0.4 });
}

export function reliefTransport(lay: ShipArtLayout, L: number, B: number, pal: readonly MatColor[], d: number, w: number, h: number, pad: number): ReliefWork {
  const F = new ReliefField(w, h, d, pad, pal);
  const dist = newDistance(F);
  const spec: HullSpec = { L, B, hull: lay.hull, deckEdge: lay.hull, deckH: 6.4, sideW: 2.2, camber: 1.4, sheer: 2.6, step: null, deck: 'plate', plankZone: [0.12, 0.915] };
  carveHull(F, spec, dist);
  const cx = B / 2;
  const Z = (y: number): number => deckHeightAt(spec, y) + 1.4;
  const half = (f: number): number => hullHalfWidthAt(lay.hull, f, B) - spec.sideW;
  // 船首楼・船橋楼・船尾楼（舷の内いっぱいの一段高い甲板）
  for (const [f0, f1] of [[0.012, 0.115], [0.478, 0.69], [0.915, 0.99]] as const) {
    const n = 6;
    const pts: [number, number][] = [];
    for (let i = 0; i <= n; i++) pts.push([cx + half(f0 + ((f1 - f0) * i) / n), (f0 + ((f1 - f0) * i) / n) * L]);
    for (let i = n; i >= 0; i--) pts.push([cx - half(f0 + ((f1 - f0) * i) / n), (f0 + ((f1 - f0) * i) / n) * L]);
    F.prism(pts, { z0: Z(((f0 + f1) / 2) * L) - 2, h: 4.4, mat: MAT.steelDeck, v: 1.26, bevel: 0.7, drop: 1, facet: true, edge: 0.5 });
  }
  dressDeck(F, spec, { breakwater: null, anchorF: 0.05, wheel: 1.5 });
  lay.hatches.forEach(([f0, f1, wf], i) => hatch(F, cx, ((f0 + f1) / 2) * L, wf * B, (f1 - f0) * L, Z(((f0 + f1) / 2) * L), i === 1 ? 1 : i === 2 ? 2 : 0));
  // 船橋: 中央の甲板室 → 端艇の甲板 → 操舵室と両翼 → 頂の開いた艦橋（日よけの帆布）
  {
    const [f0, f1, wf] = lay.bridge;
    const [y0, l, bw] = [f0 * L, (f1 - f0) * L, wf * B];
    const z = Z(y0) + 2.4;
    const box = (y: number, a: number, b: number, up: number, mat: number, v: number, cut: number): void => F.block(cx, y, a, b, { z0: z - 1, h: up + 1, mat, v, bevel: 0.7, drop: 0.9, facet: true, edge: 0.24 }, 0, cut);
    box(y0 + l * 0.54, bw * 1.04, l * 1.04, 3.2, MAT.house, 1.02, 1.6);
    box(y0 + l * 0.44, bw * 0.84, l * 0.72, 5.4, MAT.roof, 0.78, 1.4);
    F.block(cx, y0 + l * 0.72, bw * 0.6, l * 0.3, { z0: z, h: 5.8, mat: MAT.canvas, v: 0.98, bevel: 0.5, dome: 0.4 }, 0, 0.5);
    for (const t of [0.62, 0.72, 0.82]) F.line(cx - bw * 0.28, y0 + l * t, cx + bw * 0.28, y0 + l * t, 0.4, 0.76);
    box(y0 + l * 0.15, B * 0.86, 4, 7, MAT.roof, 0.96, 1);
    for (const s of [-1, 1]) lamp(F, cx + s * B * 0.37, y0 + l * 0.15, 1.3, z + 7);
    box(y0 + l * 0.24, bw * 0.6, l * 0.34, 9, MAT.turret, 0.94, 1.4);
    F.line(cx - bw * 0.2, y0 + l * 0.09, cx + bw * 0.2, y0 + l * 0.09, 0.8, 1, -0.3, -1, false, MAT.window);
    F.block(cx, y0 + l * 0.27, bw * 0.34, l * 0.18, { z0: z, h: 10.2, mat: MAT.canvas, v: 1.1, bevel: 0.6, dome: 0.3 }, 0, 0.6);
    // 救命艇 4（帆布の覆い）とダビット
    for (const f of [0.543, 0.602]) for (const s of [-1, 1]) {
      const [x, y] = [cx + s * B * 0.395, f * L];
      for (const t of [-3.4, 3.4]) F.rod(cx + s * B * 0.31, y + t, x + s * 1.2, y + t, 0.42, 0.36, z + 3.4, z + 4.2, MAT.dark, 2);
      F.disc(x, y, 1.9, 5.4, { z0: z + 0.4, h: 2.8, mat: MAT.canvas, v: 1.16, bevel: 1.5, drop: 1.5, dome: 0.3 });
      F.line(x, y - 4.2, x, y + 4.2, 0.4, 0.74);
    }
  }
  for (const [f, wf, lf] of lay.funnels) {
    const [rx, ry, y] = [(wf * B) / 2, (lf * L) / 2, f * L];
    const z = Z(y) + 2.4;
    F.block(cx, y + ry * 0.7, rx * 2.6, ry * 3.2, { z0: z - 1, h: 3, mat: MAT.house, v: 0.92, bevel: 0.6, facet: true, edge: 0.24 }, 0, 1);
    placeFunnel(F, cx, y, rx * 1.12, ry * 1.08, K, 10);
    for (const [dx, dy] of [[-0.28, -0.014], [0.28, -0.014], [-0.28, 0.016], [0.28, 0.016]] as const) F.disc(cx + dx * B, (f + dy) * L, 1.25, 1.25, { z0: z, h: 3.4, mat: MAT.roof, bevel: 0.8, dome: 0.4 });
  }
  for (const f of lay.masts) derricks(F, cx, f * L, B, L * 0.088, Z(f * L));
  // 前と後ろの甲板の舷ぎわの荷（ドラム缶と箱の組）
  for (const [f, s] of [[0.2, 1], [0.41, -1], [0.735, -1], [0.88, 1]] as const) {
    const [x, y] = [cx + s * (half(f) - 3), f * L];
    for (let i = 0; i < 3; i++) F.disc(x, y + (i - 1) * 2.3, 1, 1, { z0: Z(y) - 0.6, h: 2.2, mat: MAT.mount, v: 0.74 + 0.1 * (i % 2), bevel: 0.35 });
  }
  // 備砲（艦首と艦尾の丸い台。砲口の表の位置）
  for (const [f, dir] of [[0.06, -1], [0.95, 1]] as const) {
    const y = f * L;
    const z = F.at(cx, y);
    F.disc(cx, y, 3, 3, { z0: z, h: 1.5, mat: MAT.house, v: 1.06, bevel: 0.3, wall: 0.55, floor: 0.8, floorMat: MAT.dark });
    F.rod(cx, y, cx, y + dir * 5, 0.62, 0.46, z + 2.8, z + 3.2, MAT.barrel);
    F.block(cx, y + dir * 0.7, 3, 1.8, { z0: z, h: 3.3, mat: MAT.turret, bevel: 0.4, facet: true }, 0, 0.5);
  }
  return { F, dist };
}
