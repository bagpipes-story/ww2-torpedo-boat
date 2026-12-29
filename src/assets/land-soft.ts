// ゆるい値の行（v0.13.17）: NODE px おきの節で値を求め、間は直線で補う（1 画素ごとに乱れを引かない）。節は切れの左上から数える＝切れの幅が NODE の倍数なら隣の切れと同じ節。
export class SoftRow {
  readonly out: Float32Array;
  private a: Float32Array;
  private b: Float32Array;
  private band = -2;
  /** w は切れの幅 px・fn(px, 行) は節の値 */
  constructor(private readonly w: number, private readonly node: number, private readonly fn: (px: number, row: number) => number) {
    const n = Math.ceil(w / node) + 2;
    this.out = new Float32Array(w + node);
    this.a = new Float32Array(n);
    this.b = new Float32Array(n);
  }
  load(j: number): void {
    const N = this.node, k = Math.floor(j / N), t = (j - k * N) / N;
    if (k !== this.band) {
      if (k === this.band + 1) [this.a, this.b] = [this.b, this.a];
      else this.fill(this.a, k);
      this.fill(this.b, k + 1);
      this.band = k;
    }
    let p = this.a[0]! + (this.b[0]! - this.a[0]!) * t;
    for (let i = 0, x = 0; x < this.w; i++, x += N) {
      const q = this.a[i + 1]! + (this.b[i + 1]! - this.a[i + 1]!) * t, d = (q - p) / N;
      for (let m = 0; m < N; m++) this.out[x + m] = p + d * m;
      p = q;
    }
  }
  private fill(v: Float32Array, k: number): void {
    for (let i = 0; i < v.length; i++) v[i] = this.fn(i * this.node, k * this.node);
  }
}
