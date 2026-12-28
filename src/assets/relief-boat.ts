// 魚雷艇（自艇・僚艇・隼艇・敵の米PT・S ボート）を立体で置く: 反った艇首と舷・合板の甲板・低い船室の屋根・操舵室（傾いた風防と開いた艦橋の人）・発射管か架台の魚雷・銃座・艇尾の砲・煙幕の発生機。
// 主役の絵: 画面では 80 × 21 画素ほどなので、大きな形（楔の艇首・白い船室・管・左右の連装 .50・艇尾の砲）だけを太く高く、人や舷窓は寄った時に見える細部。位置は config/boat-art-config の表のまま（砲口の表と合う）。Phaser に依らない。
import type { BoatArtLayout } from '../config/boat-art-config';
import type { BoatPaintDetail } from '../config/boat-paint-config';
import { WHITE_BOAT, type MatColor } from '../config/relief-art-config';
import type { ReliefWork } from './relief-bake';
import { boatGun, crew, launchTube, rackTorpedo } from './relief-boat-guns';
import { hullHalfWidthAt } from './boat-shape';
import { newDistance } from './relief-edge';
import { MAT, ReliefField } from './relief-field';
import { carveHull, deckHeightAt, type HullSpec } from './relief-hull';

/** 操舵室: [前, 後, 幅] を単位で。k は小さな艇の高さの倍 */
function cabin(F: ReliefField, style: BoatPaintDetail['cabin'], cx: number, y0: number, y1: number, w: number, z: number, k: number): void {
  const l = y1 - y0;
  const H = 3.5 * k;
  const E = { bevel: 0.45, edge: 0.06 } as const;
  if (style === 'elco' || style === 'higgins') {
    const elco = style === 'elco';
    // 船室の箱（Elco は前の角を大きく落とした楔・Higgins は角張る）→ 傾いた風防 → 後ろの開いた艦橋
    const c = elco ? w * 0.3 : w * 0.1;
    F.prism([[cx - w / 2 + c, y0], [cx + w / 2 - c, y0], [cx + w / 2, y0 + c * 1.1], [cx + w / 2, y1], [cx - w / 2, y1], [cx - w / 2, y0 + c * 1.1]], { z0: z, h: H, mat: MAT.roof, ...E });
    const yw = y0 + l * (elco ? 0.24 : 0.2);
    for (const s of [-1, 1]) F.prism([[cx, yw - 0.62], [cx + s * w * 0.4, yw + (elco ? 0.7 : 0)], [cx + s * w * 0.4, yw + (elco ? 1.75 : 1.1)], [cx, yw + 0.5]], { z0: z, h: H + 0.35, mat: MAT.glass, bevel: 0.25 });
    F.block(cx, y0 + l * 0.68, w * 0.74, l * 0.5, { z0: z, h: H + 0.3, mat: MAT.roof, bevel: 0.25, wall: 0.5, floor: H * 0.34, floorMat: MAT.dark }, 0, 0.5);
    crew(F, cx - w * 0.17, y0 + l * 0.62, z + H * 0.5);
    crew(F, cx + w * 0.17, y0 + l * 0.74, z + H * 0.5);
    // 倒せるマストと、頂の丸いレーダーの覆い
    F.rod(cx - 1, y1 + 1.8, cx, y1 + 0.5, 0.36, 0.36, z + 0.8, z + H + 1, MAT.roof, 0.8);
    F.rod(cx + 1, y1 + 1.8, cx, y1 + 0.5, 0.36, 0.36, z + 0.8, z + H + 1, MAT.roof, 0.8);
    F.disc(cx, y1 + 0.5, 1.05, 1.05, { z0: z, h: H + 1.8, mat: MAT.canvas, bevel: 0.7, dome: 0.3 });
    return;
  }
  if (style === 'sboat') {
    // 装甲の丸い艦橋（低い兜の形）と、開いた後ろ
    F.disc(cx, y0 + l * 0.46, w * 0.62, l * 0.5, { z0: z, h: H, mat: MAT.roof, bevel: w * 0.32, drop: H * 0.55, edge: 0.1 });
    F.block(cx, y0 + l * 0.2, w * 0.7, 0.8, { z0: z, h: H * 0.94, mat: MAT.glass, bevel: 0.2 }, 0, 0.2);
    F.block(cx, y0 + l * 0.64, w * 0.66, l * 0.42, { z0: z, h: H + 0.3, mat: MAT.roof, bevel: 0.3, wall: 0.5, floor: H * 0.34, floorMat: MAT.dark }, 0, 0.6);
    for (const s of [-1, 1]) crew(F, cx + s * w * 0.16, y0 + l * 0.62, z + H * 0.5);
    F.rod(cx, y1 + 0.4, cx, y1 + 2.6, 0.36, 0.3, z + H + 0.6, z + 1.4, MAT.roof, 0.8);
    return;
  }
  F.block(cx, (y0 + y1) / 2, w, l, { z0: z, h: H * 0.86, mat: MAT.roof, ...E }, 0, w * 0.2);
  F.block(cx, y0 + l * 0.2, w * 0.8, 0.95, { z0: z, h: H * 0.86 + 0.2, mat: MAT.glass, bevel: 0.25 }, 0, 0.2);
  F.block(cx, y1 - l * 0.12, w * 0.5, l * 0.2, { z0: z, h: H * 0.86 + 0.25, mat: MAT.roof, bevel: 0.2, wall: 0.35, floor: H * 0.3, floorMat: MAT.dark }, 0, 0.2);
  F.rod(cx, y1 + 0.3, cx, y1 + 2, 0.3, 0.26, z + H, z + 1.2, MAT.roof, 0.8);
}

/** 低い船室の屋根: 角を落とした長い白い箱（80 × 21 画素で「O」の形の穴に見えないように、天窓は低い段と細い継ぎ目だけ） */
function trunk(F: ReliefField, cx: number, y0: number, y1: number, w: number, z: number, h: number): void {
  F.block(cx, (y0 + y1) / 2, w, y1 - y0, { z0: z - 0.4, h: h + 0.4, mat: MAT.house, bevel: 0.6, drop: 0.6, edge: 0.05 }, 0, w * 0.24);
  F.block(cx, (y0 + y1) / 2, w * 0.4, (y1 - y0) * 0.6, { z0: z, h: h + 0.45, mat: MAT.house, v: 1.08, bevel: 0.3 }, 0, 0.35);
  for (const s of [-1, 1]) F.line(cx + s * w * 0.27, y0 + (y1 - y0) * 0.2, cx + s * w * 0.27, y1 - (y1 - y0) * 0.2, 0.42, 0.62);
}

export function reliefBoat(layout: BoatArtLayout, det: BoatPaintDetail, L: number, B: number, pal: readonly MatColor[], d: number, w: number, h: number, pad: number): ReliefWork {
  const F = new ReliefField(w, h, d, pad, pal);
  const dist = newDistance(F);
  const k = Math.min(1, B / 12);
  const white = pal[MAT.hull]![0] > 200; // 自艇（白）
  const spec: HullSpec = {
    L, B, hull: layout.hull, deckEdge: layout.hull, deckH: 3.4 * k, sideW: 1.35 * k, camber: 1 * k, sheer: 3 * k, step: null, deck: 'ply', plankZone: null, ...(white ? { gutter: WHITE_BOAT.gutter } : {}),
  };
  carveHull(F, spec, dist);
  const cx = B / 2;
  const Z = (y: number): number => deckHeightAt(spec, y) + 0.9 * k;
  const half = (f: number): number => hullHalfWidthAt(layout.hull, f, B);
  // 銃身の素材: 自艇は黒い鋼・敵は明るい砲身の色の代わりに暗い金具（明るい発射管の上で読める）
  const ink = pal[MAT.barrel]![0] > 100 ? MAT.dark : MAT.barrel;
  if (det.cabin === 'sboat') {
    // 一段高い艇首楼（発射管を包む）
    const n = 7;
    const f1 = 0.27;
    const pts: [number, number][] = [];
    for (let i = 0; i <= n; i++) pts.push([cx + Math.max(0.3, half(0.012 + (f1 * i) / n) - spec.sideW), (0.012 + (f1 * i) / n) * L]);
    for (let i = n; i >= 0; i--) pts.push([2 * cx - pts[i]![0], pts[i]![1]]);
    F.prism(pts, { z0: Z(0.15 * L) - 1, h: 2.4, mat: MAT.wood, v: 1.02, bevel: 0.5, edge: 0.7 });
  }
  // 艇尾の板
  F.line(cx - B * 0.42, L - 1.9, cx + B * 0.42, L - 1.9, 0.4, 0.62);
  for (const [f0, f1, tw] of det.trunks) trunk(F, cx, f0 * L, f1 * L, tw * Math.min(1, k * 1.15), Z(((f0 + f1) / 2) * L), 1.9 * k);
  for (const [f, hw, hl] of det.hatches) {
    F.block(cx, f * L, hw, hl, { z0: Z(f * L), h: 1, mat: MAT.house, v: 0.95, bevel: 0.35 }, 0, 0.35);
    F.line(cx, f * L - hl * 0.4, cx, f * L + hl * 0.4, 0.36, 0.55);
  }
  for (const [f, xf, rw, rl] of det.rafts) F.disc(cx + xf * B, f * L, rw / 2, rl / 2, { z0: Z(f * L), h: 1.3, mat: MAT.canvas, v: 0.94, bevel: 0.45, wall: 0.8, floor: 0.7, floorMat: MAT.hatch });
  for (const [f0, f1, xf] of det.spares) for (const s of [1, -1]) rackTorpedo(F, cx + s * xf * B, f0 * L, f1 * L, 0.86 * k, Z(((f0 + f1) / 2) * L) - 0.3);
  for (const [f0, f1, xf] of layout.tubes) {
    for (const s of [1, -1]) {
      const [y0, y1, x] = [f0 * L, f1 * L, cx + s * xf * B];
      const z = F.at(x, y0 + 1.5);
      if (det.torpedo === 'tube') launchTube(F, x, y0, y1, 1.2 * k, det.cabin === 'sboat' ? -0.3 * s : 0.5 * k * s, det.cabin === 'sboat' ? z + 0.7 : Math.min(z, Z((y0 + y1) / 2) + 1.6));
      else rackTorpedo(F, x, y0, y1, 0.98 * Math.max(0.78, k), Z((y0 + y1) / 2));
    }
  }
  if (layout.cabin) {
    const [f0, f1, wf] = layout.cabin;
    cabin(F, det.cabin, cx, f0 * L, f1 * L, wf * B * 1.06, Z(f0 * L), k);
  }
  for (let i = 0; i < layout.guns.length; i++) {
    const [f, xf, r] = layout.guns[i]!;
    const [x, y] = [cx + xf * B, f * L];
    const onRoof = layout.cabin !== null && Math.abs(xf) < 0.05 && f > layout.cabin[0] && f < layout.cabin[1];
    const g = det.guns[i] ?? 'mg13';
    // 連装 .50 は発射管の上でなく甲板から立つ（高く載せると 2 本の銃身の影がつながって 1 本の黒い帯に見える）
    const base = onRoof ? Z(y) + 2.6 * k : g === 'twin50' ? Math.min(F.at(x, y), Z(y) + 0.6) : F.at(x, y);
    boatGun(F, g, x, y, r, xf >= 0 ? 1 : -1, f > 0.6, base, ink);
  }
  // 煙幕の発生機（艇尾の横に寝た筒と帯）
  for (const [f0, f1, wf, xf] of layout.sternBoxes) {
    const y = ((f0 + f1) / 2) * L;
    const hw = (wf * B) / 2;
    F.rod(cx + xf * B - hw, y, cx + xf * B + hw, y, 0.95, 0.95, Z(y) + 0.8, Z(y) + 0.8, MAT.canvas);
    for (const s of [-1, 1]) F.line(cx + xf * B + s * hw * 0.55, y - 1, cx + xf * B + s * hw * 0.55, y + 1, 0.4, 0.55);
  }
  return white ? { F, dist, crevice: WHITE_BOAT.crevice } : { F, dist };
}
