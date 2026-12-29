// 岸に沿った見せ方（v0.13.17。Phaser に依らない）: 場所の表の区間（parts）を LAND_HILL_GRID_M ごとの列に解く。数の値は境で混ざり、種類（岸の際・植生・色・丘）は境の幅の中で乱れにより入れ替わる。
import { LAND_HILL_GRID_M } from '../config/land-art-config';
import { LAND_GROUND, type LandPalette } from '../config/land-palette-config';
import type { LandLook, LandShorePlace } from '../config/land-place-types';
import { lerp, smooth, wrapDx } from './land-noise';

/** 列ごとに混ぜる数の値 */
export type LookNum = 'beach0' | 'beach1' | 'wander0' | 'wander1' | 'rocks' | 'open' | 'surf';
const READ: Readonly<Record<LookNum, (l: LandLook) => number>> = {
  beach0: (l) => l.beachM[0], beach1: (l) => l.beachM[1], wander0: (l) => l.wanderM[0], wander1: (l) => l.wanderM[1], rocks: (l) => l.rocks, open: (l) => l.open, surf: (l) => l.surf,
};
const BLEND_M = 120;

export class LandLooks {
  /** 0 は岸の全体の見せ方・1〜は区間 */
  readonly looks: readonly LandLook[];
  readonly palettes: readonly LandPalette[];
  private readonly part: Uint8Array;
  private readonly weight: Float32Array;
  private readonly nums = new Map<LookNum, Float32Array>();
  private readonly n: number;
  /** 列の間隔 m（岸の 1 周がちょうど割り切れる） */
  private readonly step: number;

  constructor(place: LandShorePlace, readonly period: number) {
    const parts = place.parts ?? [];
    this.looks = [place.look, ...parts.map((p) => ({ ...place.look, ...p.look, colors: { ...place.look.colors, ...p.look.colors } }))];
    this.palettes = this.looks.map((l) => ({ ...LAND_GROUND, ...l.colors }));
    const n = (this.n = Math.round(period / LAND_HILL_GRID_M));
    this.step = period / n;
    this.part = new Uint8Array(n);
    this.weight = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      parts.forEach((p, k) => {
        const b = p.blendM ?? BLEND_M;
        const w = smooth(-b, b, (p.x1 - p.x0) / 2 - Math.abs(wrapDx(i * this.step - (p.x0 + p.x1) / 2, period)));
        if (w > this.weight[i]!) { this.weight[i] = w; this.part[i] = k + 1; }
      });
    }
    for (const key of Object.keys(READ) as LookNum[]) this.nums.set(key, Float32Array.from({ length: n }, (_, i) => lerp(READ[key](this.looks[0]!), READ[key](this.looks[this.part[i]!]!), this.weight[i]!)));
  }

  /** 混ざった数の値（x は周期で続く） */
  num(key: LookNum, x: number): number {
    const u = x / this.step, i = Math.floor(u), v = this.nums.get(key)!, n = this.n;
    return lerp(v[((i % n) + n) % n]!, v[(((i + 1) % n) + n) % n]!, u - i);
  }
  /** x の見せ方の番号。jitter −0.5〜0.5 で境を乱す */
  index(x: number, jitter: number): number {
    if (this.looks.length === 1) return 0;
    const i = Math.round(x / this.step), o = ((i % this.n) + this.n) % this.n;
    const u = x / this.step, j = Math.floor(u), a = ((j % this.n) + this.n) % this.n; // 重みは列の間もなめらかに（境が 8 m の階段にならない）
    return lerp(this.weight[a]!, this.weight[a + 1 === this.n ? 0 : a + 1]!, u - j) + jitter * 0.6 > 0.5 ? this.part[o]! : 0;
  }
  /** x の所の [区間の番号, その重み]（丘の高さを混ぜる） */
  mixAt(x: number): readonly [number, number] {
    const i = Math.round(x / this.step), o = ((i % this.n) + this.n) % this.n;
    return [this.part[o]!, this.weight[o]!];
  }
}
