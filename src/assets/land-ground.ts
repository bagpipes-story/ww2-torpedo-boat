// 陸の地の絵（v0.13.17。Phaser に依らない）: 1 画素ずつ、水からの距離と場所の乱れから 浅い水・川 → 岸の際（land-edge-*）→ 林の床や畑（land-veg-*）を塗る。木と目印は後で重なる（land-bake）。
// 水: 岸に浅瀬の絵が付いている任務は浅瀬の絵の続き（systems/shoal-fx）が透けて見えるように、波打ち際のごく近くだけ薄く塗る。どこも沖へなめらかに透け、縁の線で切れない。
import { LAND_FOAM, LAND_NODE, LAND_RIVER_LOOK, LAND_SOLID_M } from '../config/land-art-config';
import { LandBrush } from './land-brush';
import { LAND_EDGES } from './land-edge';
import { clamp01, lerp, smooth, TILE } from './land-noise';
import { SoftRow } from './land-soft';
import type { BakeRect } from './land-tiles';
import { LAND_VEGS } from './land-veg';
import type { LandZones } from './land-zones';

export class GroundPainter {
  private readonly b = new LandBrush();
  private readonly soft: readonly SoftRow[];
  private readonly inv: number;

  constructor(private readonly z: LandZones, private readonly q: BakeRect, private readonly px: Uint8ClampedArray) {
    const inv = (this.inv = 1 / q.s);
    const X = (i: number): number => q.x0 + (i + 0.5) * inv, D = (j: number): number => this.dOf(j);
    const { plan } = z;
    const fn: ((i: number, j: number) => number)[] = [
      (i, j) => plan.dist.at(X(i), D(j)), (i, j) => z.edge.at(X(i), D(j)) - 0.5, (i, j) => z.belt(X(i), D(j)), (i, j) => z.tint.at(X(i), D(j)),
      (i, j) => z.patch.at(X(i), D(j)), (i, j) => z.worn(X(i), D(j)), (i, j) => plan.shape.river(X(i), D(j)), (i) => z.beachQ(X(i)), (i, j) => z.inland(X(i), D(j)),
    ];
    const node = q.s < 0.6 ? 2 : LAND_NODE;
    this.soft = fn.map((f) => new SoftRow(q.w, node, f));
  }
  private dOf(j: number): number { return this.q.d0 + ((this.q.sign > 0 ? j : this.q.h - 1 - j) + 0.5) * this.inv; }

  /** 行 j を塗る */
  row(j: number): void {
    const { z, b, inv, px } = this, { w, x0 } = this.q;
    const { plan, fields } = z, { looks } = plan, { shoal } = plan.shore;
    const d = (b.d = this.dOf(j));
    for (const q of this.soft) q.load(j);
    const [vD, vE, vS, vT, vP, vC, vR, vQ, vI] = this.soft.map((q) => q.out) as [Float32Array, Float32Array, Float32Array, Float32Array, Float32Array, Float32Array, Float32Array, Float32Array, Float32Array];
    fields?.row(x0, d, w, inv);
    z.bocage?.row(x0, d, w, inv);
    const { grain, bump } = z.grain;
    const gy = (Math.floor((d + 4000) * 1.6) & 255) * TILE, gy2 = (Math.floor((d + 4000) * 1.2) & 255) * TILE, [kx, kx2] = z.grainX;
    const behind = smooth(-6, 26, d), seaEnd = smooth(-12, -4, d), inRiver = smooth(-2, 34, d);
    const plain = looks.looks.length === 1;
    for (let i = 0; i < w; i++) {
      const x = (b.x = x0 + (i + 0.5) * inv);
      const gr = (b.gr = grain[gy + (Math.floor(x * kx) & 255)]!), bu = (b.bu = bump[gy2 + (Math.floor(x * kx2) & 255)]!);
      const e = (b.e = vE[i]!), T = (b.T = vT[i]!), R = (b.river = vR[i]!);
      const D = (b.D = vD[i]! + e * 5 + gr * 0.7);
      const o = (j * w + i) * 4;
      const river = R < 14 ? inRiver * smooth(14, 2, R) : 0;
      const k = plain ? 0 : looks.index(x, e);
      const far = shoal ? 9 : (LAND_EDGES[looks.looks[k]!.edge].reefM ?? 10) + 34 * behind * smooth(0.3, 0.75, T); // 縁の外（水道の岸）は浅い水が広い
      if (D < -far && river <= 0) { px[o + 3] = 0; continue; }
      const look = (b.look = looks.looks[k]!), G = (b.pal = looks.palettes[k]!), edge = LAND_EDGES[look.edge];
      b.sw = vS[i]!; b.P = vP[i]!; b.q = vQ[i]!; b.i = i;
      let a = 1;
      if (D < 0) this.water(D, d, river, far, seaEnd, shoal), (a = this.a);
      else {
        if (edge.straight) b.D = Math.max(0.01, vI[i]! + e * 5 + gr * 0.7);
        const sw = Math.max(0, b.sw) + e * 7 + gr * 1.6;
        const v = smooth(sw - edge.blendM * 0.3, sw + edge.blendM * 0.7, b.D);
        b.lit = 1;
        b.hole = 0;
        if (v < 1) edge.paint(b, z);
        if (v > 0) {
          const { r, g, b: bl, lit } = b;
          LAND_VEGS[look.veg].floor(b, z);
          if (v < 1) { b.r = lerp(r, b.r, v); b.g = lerp(g, b.g, v); b.b = lerp(bl, b.b, v); b.lit = lerp(lit, b.lit, v); }
        }
        const c = vC[i]!;
        if (c > 0 && D > 4) { b.mix(G.dirt, c * 0.9); b.mix(G.grassB, c * 0.5 * smooth(0.1, 0.7, gr + e)); b.lit = lerp(b.lit, 1 + bu * 0.14, c); }
      }
      if (D >= 0) a = 1 - b.hole;
      const lit = b.lit * (1 + gr * 0.05);
      px[o] = b.r * lit; px[o + 1] = b.g * lit; px[o + 2] = b.b * lit; px[o + 3] = 255 * clamp01(a);
    }
  }
  private a = 0;

  /** 水の画素（濃さは this.a）: 底の砂が透ける水際 → 沖へ消える浅い水。川は奥でだけ月を映す水の色、河口と縁の線の手前で海へなじむ */
  private water(D: number, d: number, river: number, far: number, seaEnd: number, shoal: boolean): void {
    const { b } = this, { pal: G, bu, gr, e } = b;
    b.set(G.shallow);
    b.mix(G.shallowSand, smooth(-7, 0, D));
    b.lit = 1 + bu * 0.05;
    b.hole = 0;
    LAND_EDGES[b.look.edge].wet(b);
    let a = (shoal ? 0.7 : 0.8) * seaEnd * smooth(-far, 0, D) ** (LAND_EDGES[b.look.edge].reefM ? 0.7 : 1.6);
    if (river > 0) { // 川: 木の下で暗い川べり・瀬の泥・真ん中に空と月を映す、流れに沿う切れ切れの筋
      const R = b.river + 1.6 * e, mid = smooth(-3, -7, R), L = LAND_RIVER_LOOK;
      b.mix(G.river, river * (0.8 + 0.2 * smooth(0, -4, D)));
      b.mix(G.wetSand, river * 0.7 * smooth(-5, -1.5, R) * smooth(0.1, 0.24, e + 0.1 * gr) * smooth(24, 60, d));
      b.mix(L.shine, river * L.shineK * mid * smooth(0.42, 0.66, b.T + 0.5 * e + 0.1 * gr) * (1 - 0.5 * smooth(-9, -13, R)));
      b.lit *= 1 - river * L.bankK * smooth(-5, 0, R) * smooth(10, 40, d);
      a = Math.max(a, river * (0.35 + 0.6 * smooth(0, -4, D)));
      a = Math.max(a, smooth(LAND_SOLID_M[0] - 50, LAND_SOLID_M[0], d)); // 奥では下の海を塗らない（systems/sea-plane）
    }
    if (d > 26 && D > -5 && river < 0.2 && b.river > 40) { // 水道の岸の小さな白波（動かない）
      const f = (1 - smooth(0.8, 2.2, Math.abs(D + 2 + 2 * e))) * smooth(-0.1, 0.5, gr + e) * (0.2 + 0.4 * b.look.surf) * smooth(26, 40, d);
      b.mix(LAND_FOAM, f);
      a = Math.max(a, f);
    }
    if (this.z.plan.shore.dark && d < 60) a *= lerp(smooth(-5, 0, D), 1, smooth(16, 60, d)); // 海の側の陰（systems/backdrop-fx）が描いた波打ち際まで続く
    this.a = a * (1 - b.hole); // 沼の岸の水は、奥へ入るまで下の海そのもの
  }
}
