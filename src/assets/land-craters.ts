// 爆弾の穴（v0.13.17。Phaser に依らない）: 重い砲台（21 cm）のまわりの畑に、並んで落ちた列で散らす。場所は砲台の位置から決まる＝切れや夜に依らない。すり鉢の明暗は艦の絵と同じ月の向き。
// 砲台のすぐまわりの穴は砲台の地面の絵（assets/battery-ground）が持つ＝ここはその外だけ。
import { BOMBS, CRATER_RGB } from '../config/land-bocage-config';
import { MOON_DIR } from '../config/relief-art-config';
import { SeededRng } from '../core/rng';
import type { LandBrush } from './land-brush';
import { lerp, smooth, wrapDx } from './land-noise';
import type { LandShore } from './land-source';

const CELL = 40;
/** 穴の縁の盛り土と、飛んだ土の届く所（半径の倍） */
const RIM = 1.75, THROW = 2.7;
const [LX, LY, LZ] = MOON_DIR;

export class CraterField {
  /** x・d・半径 */
  readonly list: [number, number, number][] = [];
  private readonly cells = new Map<number, number[]>();
  private readonly n: number;
  private readonly P: number;
  constructor(shore: LandShore, free: (x: number, d: number, r: number) => boolean) {
    const P = (this.P = shore.period);
    this.n = Math.ceil(P / CELL);
    for (const g of shore.avoid) {
      if (g.kind !== 'gun' || g.d < 300) continue; // 畑の中の重い砲台だけ
      const rng = new SeededRng(shore.seed + Math.round(g.x) * 13), run = rng.nextRange(-0.5, 0.5);
      for (let s = 0; s < BOMBS.sticks; s++) {
        const a = (s / BOMBS.sticks) * 6.283 + rng.nextRange(-0.3, 0.3), q = lerp(BOMBS.outM[0], BOMBS.outM[1], rng.next() ** 1.3), dir = run + rng.nextRange(-0.25, 0.25);
        const k0 = Math.floor(rng.nextRange(0, 3)), m = BOMBS.each - Math.floor(rng.nextRange(0, 4));
        for (let k = 0; k < m; k++) {
          const t = (k + k0 - m / 2) * rng.nextRange(...BOMBS.gapM), r = lerp(BOMBS.r[0], BOMBS.r[1], rng.next() ** 1.3);
          const x = g.x + Math.cos(a) * q + Math.cos(dir) * t + rng.nextRange(-16, 16), d = g.d + Math.sin(a) * q + Math.sin(dir) * t + rng.nextRange(-16, 16);
          if (Math.hypot(x - g.x, d - g.d) < BOMBS.keepM + r * 2 || !free(x, d, r) || this.list.some(([x1, d1, r1]) => Math.hypot(wrapDx(x - x1, P), d - d1) < (r + r1) * 1.25)) continue;
          this.add(((x % P) + P) % P, d, r);
        }
      }
    }
  }
  private add(x: number, d: number, r: number): void {
    const id = this.list.push([x, d, r]) - 1, w = r * THROW;
    for (let j = Math.floor((d - w) / CELL); j * CELL < d + w; j++) for (let i = Math.floor((x - w) / CELL); i * CELL < x + w; i++) {
      const key = (((i % this.n) + this.n) % this.n) + (j + 9) * this.n, q = this.cells.get(key);
      if (q) q.push(id); else this.cells.set(key, [id]);
    }
  }
  private at(x: number, d: number): number[] | undefined {
    if (this.list.length === 0) return undefined;
    let i = Math.floor(x / CELL) % this.n;
    if (i < 0) i += this.n;
    return this.cells.get(i + (Math.floor(d / CELL) + 9) * this.n);
  }
  /** 木と垣が吹き飛んだ所か */
  hit(x: number, d: number): boolean {
    for (const k of this.at(x, d) ?? []) { const [cx, cd, r] = this.list[k]!; if (Math.hypot(wrapDx(x - cx, this.P), d - cd) < r * RIM) return true; }
    return false;
  }
  /** 画素に重ねる（sign は陸の奥が画面の下か） */
  paint(b: LandBrush, sign: number): void {
    const near = this.at(b.x, b.d);
    if (!near) return;
    for (const k of near) {
      const [cx, cd, r0] = this.list[k]!, dx = wrapDx(b.x - cx, this.P), dy = (b.d - cd) * sign, m = Math.hypot(dx, dy) || 1e-3;
      const r = r0 * (1 + 0.3 * b.e + 0.05 * b.gr), q = m / r;
      if (q > THROW) continue;
      const soil = 1 - smooth(1.05, 1.7 + 1.5 * (b.gr * 0.5 + b.e + 0.3), q);
      b.mix(CRATER_RGB.scorch, 0.4 * (1 - smooth(1.4, THROW, q)));
      b.mix(CRATER_RGB.soil, 0.92 * soil);
      b.mix(CRATER_RGB.deep, 0.8 * (1 - smooth(0.25, 0.95, q)));
      const rise = q < 1 ? 0.95 * q + 0.35 * q ** 4 : q < RIM ? -0.42 * (1 - (q - 1) / (RIM - 1)) : 0; // 外へ向かう傾き
      const g = rise / m, gx = dx * g, gy = dy * g, l = 1 / Math.sqrt(1 + gx * gx + gy * gy);
      b.lit = lerp(b.lit, 0.4 + 0.6 * (Math.max(0, (-gx * LX - gy * LY + LZ) * l) / LZ) + b.bu * 0.1, q < RIM ? 1 : Math.max(0, soil));
    }
  }
}
