// 枝分かれする長い尾根と丸い丘の高さ（v0.13.17。値は config/land-relief-tropic-config。Phaser に依らない）。x は周期で続く。crest は 0（谷）〜1（尾根の頂）＝植生の色と草の尾根（assets/land-veg-*）も読む。
import type { LandKnolls, LandSpine } from '../config/land-relief-tropic-config';
import { CellRng, clamp01, lerp, Noise2, smooth } from './land-noise';

const tri = (v: number): number => 1 - Math.abs(2 * (v - Math.floor(v)) - 1);

export class SpineField {
  private readonly n: number;
  private readonly spurs: number;
  private readonly bend: Noise2;
  private readonly fine: Noise2;
  private readonly along: Noise2;
  private readonly own = new CellRng(0);
  /** 直前の点の尾根からの位置 0〜1 */
  crest = 0.5;

  constructor(private readonly s: LandSpine, private readonly skew: number, private readonly rise: readonly [number, number], private readonly seed: number, private readonly P: number) {
    this.n = Math.max(3, Math.round(P / s.everyM));
    this.spurs = Math.max(3, Math.round(P / s.spurM));
    this.bend = new Noise2(seed + 71, P, s.axis === 'down' ? 520 : 760, 430);
    this.fine = new Noise2(seed + 72, P, 150, 130);
    this.along = new Noise2(seed + 73, P, s.axis === 'down' ? 700 : s.saddleM, s.axis === 'down' ? s.saddleM : 1);
  }
  private one(i: number, k: number): number { return this.own.set(i, k, this.seed & 65535).next(); }

  height(x: number, d: number, D: number): number {
    const { s, P } = this, sway = s.sway * ((this.bend.at(x, d) - 0.5) * 2 + 0.36 * (this.fine.at(x, d) - 0.5));
    const down = s.axis === 'down';
    const u = down ? ((x + this.skew * d) * this.n) / P + sway : d / s.everyM + sway * 1.4; // 岸に平行な尾根は岸の線から数える（水からの距離で数えると川の谷で直角に折れて、四角い入れ子になる）
    const i = Math.floor(u), a = Math.abs(2 * (u - i) - 1), side = 2 * (u - i) > 1 ? 1 : 0;
    const id = down ? ((i % this.n) + this.n) % this.n : i;
    const r = this.one(id, 1);
    const peak = down ? this.along.at(x, d + 3000 * r) : this.along.at(x + 2700 * r, i * 7 + 0.5);
    const amp = (0.72 + 0.28 * r) * (1 - s.saddle * smooth(0.7, 0.28, peak));
    const crest = 1 - Math.sqrt(a * a + 0.004) / 1.002; // 頂は少し丸い
    const run = down ? (d + a * s.lean) / s.spurM + this.one(id, 2 + side) : (x * this.spurs) / P + (side ? 1 : -1) * (a * s.lean) / s.spurM + 0.5 * this.fine.at(x, d);
    const spur = s.spur * tri(run) * 4 * a * (1 - a);
    const up = down ? smooth(this.rise[0] + 90 * r, this.rise[1] + 90 * r, D) : smooth(this.rise[0], this.rise[1], D + 130 * (this.fine.at(x + 700, d) - 0.5));
    this.crest = clamp01(lerp(0.5, crest * (0.55 + 0.45 * amp) + 0.35 * (spur / Math.max(1, s.spur)), up));
    return up * amp * (s.height * crest + spur);
  }
}

/** 丸い丘の並び: 一番高い丘の高さ m */
export class KnollField {
  private readonly nx: number;
  private readonly cw: number;
  private readonly r = new CellRng(0);
  constructor(private readonly k: LandKnolls, seed: number, P: number) {
    this.nx = Math.round(P / k.cellM);
    this.cw = P / this.nx;
    this.r = new CellRng(seed + 77);
  }
  height(x: number, d: number): number {
    const { k, nx, cw } = this, i0 = Math.floor(x / cw), j0 = Math.floor(d / k.cellM);
    let z = 0;
    for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) {
      const c = this.r.set(((i % nx) + nx) % nx, j, 5);
      const cx = (i + c.next()) * cw, cd = (j + c.next()) * k.cellM, R = lerp(k.rM[0], k.rM[1], c.next() ** 1.5), e = 0.8 + 0.4 * c.next();
      const q = ((x - cx) / R) ** 2 * e + ((d - cd) / R) ** 2 / e;
      if (q < 1) z = Math.max(z, k.height * (R / k.rM[1]) * (1 - q) ** 0.8);
    }
    return z;
  }
}
