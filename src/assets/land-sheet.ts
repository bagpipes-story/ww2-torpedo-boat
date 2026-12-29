// 目印を描く紙（v0.13.17。Phaser にも canvas にも依らない）: 世界の m で 屋根・壁・土の盛り上がり・道・広場 を置くと、部品と同じ月の光と影の付いた 1 枚の絵（land-sprite）になる。
// 高さは m。後から置いた物は、高ければ上に見える。置く口は覚えるだけで、render が数行ずつ塗る（大きい目印でも 1 回が長くない）。紙は焼く切れに掛かる窓だけ。
import type { LandRgb } from '../config/land-palette-config';
import type { SeededRng } from '../core/rng';
import { lightRelief } from './land-kit';
import { clamp01, smooth } from './land-noise';
import { spriteOf, type LandSprite } from './land-sprite';

/** 紙の窓: 目印の中心から見た範囲 m（x は東・y は画面の下） */
export interface SheetWindow { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }
interface Op { readonly x: number; readonly y: number; readonly r: number; readonly c: LandRgb; readonly f: (px: number, py: number) => number }

export class LandSheet {
  readonly w: number;
  readonly h: number;
  private readonly ops: Op[] = [];
  /** f が決める、いまの画素の高さ m */
  private z = 0;

  constructor(private readonly at: SheetWindow, readonly s: number, readonly rng: SeededRng) {
    this.w = Math.max(1, Math.round((at.x1 - at.x0) * s));
    this.h = Math.max(1, Math.round((at.y1 - at.y0) * s));
  }
  /** 中心 (x, y)・半分の広さ r の四角の中の画素へ。f の戻りが覆い 0〜1（0 は置かない） */
  private each(x: number, y: number, r: number, c: LandRgb, f: (px: number, py: number) => number): void {
    const { at } = this;
    if (x + r < at.x0 || x - r > at.x1 || y + r < at.y0 || y - r > at.y1) return;
    this.ops.push({ x, y, r, c, f });
  }

  /** 塗って、光と影を付けた 1 枚に（reach は影の長さ m）。絵の置く点は窓の真ん中 */
  *render(reach = 3): Generator<void, LandSprite> {
    const { w, h, s, at } = this, n = w * h;
    const ht = new Float32Array(n), cov = new Float32Array(n), tall = new Float32Array(n), rgb = new Float32Array(n * 3);
    let work = 0;
    for (const p of this.ops) {
      const x0 = Math.max(0, Math.floor((p.x - p.r - at.x0) * s)), x1 = Math.min(w - 1, Math.ceil((p.x + p.r - at.x0) * s));
      const y0 = Math.max(0, Math.floor((p.y - p.r - at.y0) * s)), y1 = Math.min(h - 1, Math.ceil((p.y + p.r - at.y0) * s));
      for (let j = y0; j <= y1; j++) {
        for (let i = x0; i <= x1; i++) {
          const a = p.f(at.x0 + (i + 0.5) / s, at.y0 + (j + 0.5) / s);
          if (a <= 0) continue;
          const o = j * w + i, z = this.z * s;
          if (z < ht[o]! - 0.01) continue;
          const t = cov[o]! > 0 ? a : 1;
          for (let q = 0; q < 3; q++) rgb[o * 3 + q] = rgb[o * 3 + q]! + (p.c[q]! - rgb[o * 3 + q]!) * t;
          ht[o] = Math.max(ht[o]!, z);
          cov[o] = Math.max(cov[o]!, a);
          if (this.z > 1) tall[o] = Math.max(tall[o]!, a);
        }
        work += x1 - x0;
        if (work > 8000) { work = 0; yield; }
      }
    }
    const px = new Uint8ClampedArray(n * 4);
    yield;
    yield* lightRelief(px, w, h, ht, cov, (o) => (ht[o]! > 0.02 ? 1 : 1 / 1.03), rgb);
    return yield* spriteOf(w, h, px, tall, [reach * s, reach * s]);
  }

  /** 切り妻の屋根: 中心・長さ・幅・棟の向き（度。0 は東西）・軒の高さ・棟の高さ・色 */
  gable(x: number, y: number, len: number, wid: number, deg: number, eave: number, ridge: number, color: LandRgb): void {
    const a = (deg * Math.PI) / 180, [ca, sa] = [Math.cos(a), Math.sin(a)];
    this.each(x, y, Math.hypot(len, wid) / 2 + 1, color, (px, py) => {
      const u = Math.abs((px - x) * ca + (py - y) * sa), v = Math.abs((py - y) * ca - (px - x) * sa);
      this.z = eave + (ridge - eave) * (1 - (2 * v) / wid);
      return clamp01((len / 2 - u) * this.s + 0.5) * clamp01((wid / 2 - v) * this.s + 0.5);
    });
  }
  /** 平らな屋根か箱 */
  slab(x: number, y: number, len: number, wid: number, deg: number, z: number, color: LandRgb, alpha = 1): void {
    const a = (deg * Math.PI) / 180, [ca, sa] = [Math.cos(a), Math.sin(a)];
    this.each(x, y, Math.hypot(len, wid) / 2 + 1, color, (px, py) => {
      this.z = z;
      return alpha * clamp01((len / 2 - Math.abs((px - x) * ca + (py - y) * sa)) * this.s + 0.5) * clamp01((wid / 2 - Math.abs((py - y) * ca - (px - x) * sa)) * this.s + 0.5);
    });
  }
  /** 盛り土・干し草の山 */
  mound(x: number, y: number, r: number, z: number, color: LandRgb): void {
    this.each(x, y, r + 1, color, (px, py) => {
      const q = Math.hypot(px - x, py - y) / r;
      this.z = z * Math.max(0, 1 - q * q);
      return smooth(1, 0.82, q);
    });
  }
  /** 掘れた穴: 縁が低く盛り上がり、外へなだらかに消える */
  bowl(x: number, y: number, r: number, z: number, color: LandRgb, deep: LandRgb): void {
    const ph = this.rng.nextRange(0, 6.28), q = (px: number, py: number): number => (Math.hypot(px - x, py - y) / r) * (1 + 0.09 * Math.sin(2 * Math.atan2(py - y, px - x) + ph) + 0.05 * Math.sin(5 * Math.atan2(py - y, px - x) + 2 * ph) + 0.05 * Math.sin(9 * Math.atan2(py - y, px - x) + 4 * ph));
    this.each(x, y, r * 2.6, color, (px, py) => {
      const u = q(px, py);
      this.z = z * (u < 1 ? smooth(0, 1, u) : 0.8 * smooth(2.5, 1, u) + 0.2 * smooth(1.3, 1, u));
      return 0.85 * smooth(2.5, 1.1, u);
    });
    this.each(x, y, r * 1.1, deep, (px, py) => { const u = q(px, py); this.z = z * smooth(0, 1, u); return 0.85 * smooth(1, 0.35, u); });
  }
  /** 平らな広場（soft m で溶ける縁。乱れ rough m） */
  yard(x: number, y: number, rx: number, ry: number, color: LandRgb, soft: number, alpha = 1): void {
    const ph = this.rng.nextRange(0, 6.28), r = Math.max(rx, ry);
    this.each(x, y, r + soft, color, (px, py) => {
      this.z = 0;
      const a = Math.atan2(py - y, px - x), q = Math.hypot((px - x) / rx, (py - y) / ry) * r * (1 + 0.09 * Math.sin(3 * a + ph) + 0.05 * Math.sin(7 * a + 2 * ph));
      return alpha * smooth(r, r - soft, q);
    });
  }
  /** 折れ線の道か土手（半分の幅・高さ m。0 は平らな道） */
  path(pts: readonly (readonly [number, number])[], half: number, z: number, color: LandRgb, soft = 1.2, alpha = 1): void {
    for (let k = 0; k + 1 < pts.length; k++) {
      const [[x0, y0], [x1, y1]] = [pts[k]!, pts[k + 1]!];
      const [dx, dy] = [x1 - x0, y1 - y0], L2 = dx * dx + dy * dy || 1;
      this.each((x0 + x1) / 2, (y0 + y1) / 2, Math.sqrt(L2) / 2 + half + soft + 1, color, (px, py) => {
        const t = clamp01(((px - x0) * dx + (py - y0) * dy) / L2), q = Math.hypot(px - x0 - dx * t, py - y0 - dy * t);
        this.z = z * Math.max(0, 1 - (q / (half + soft)) ** 2);
        return alpha * smooth(half + soft, Math.max(0, half - soft), q);
      });
    }
  }
}
