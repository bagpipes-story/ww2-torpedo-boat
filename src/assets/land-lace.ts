// 泡の網目（v0.13.17。Phaser に依らない）: ふぞろいの泡の部屋の境（一番近い 2 つの点までの距離の差）。寄せ波（assets/land-surf）の、沖の側へほどける泡と砕けた波の尾が使う。x は岸の 1 周で繰り返す。
import { CellRng } from './land-noise';

export class FoamLace {
  private readonly nx: number;
  private readonly cw: number;
  private readonly pts = new Map<number, Float32Array>();
  /** 部屋の幅 wM（岸に沿って）・奥行き hM */
  constructor(private readonly seed: number, P: number, wM: number, private readonly hM: number) {
    this.nx = Math.round(P / wM);
    this.cw = P / this.nx;
  }
  /** 行 j の点（[x のずれ, y のずれ] 0〜1 の並び） */
  private row(j: number): Float32Array {
    let v = this.pts.get(j);
    if (v) return v;
    v = new Float32Array(this.nx * 2);
    const r = new CellRng(this.seed);
    for (let i = 0; i < this.nx; i++) { r.set(i, j, 5); v[i * 2] = r.next(); v[i * 2 + 1] = r.next(); }
    this.pts.set(j, v);
    return v;
  }
  /** 境からの遠さ（0 は境の上・およそ 1 で部屋の真ん中） */
  at(x: number, y: number): number {
    const u = x / this.cw, w = y / this.hM, i = Math.floor(u), j = Math.floor(w), n = this.nx;
    let a = 9, b = 9;
    for (let q = -1; q <= 1; q++) {
      const v = this.row(j + q);
      for (let p = -1; p <= 1; p++) {
        const o = ((((i + p) % n) + n) % n) * 2;
        const dx = i + p + v[o]! - u, dy = j + q + v[o + 1]! - w, m = dx * dx + dy * dy;
        if (m < a) { b = a; a = m; } else if (m < b) b = m;
      }
    }
    return Math.sqrt(b) - Math.sqrt(a);
  }
}
