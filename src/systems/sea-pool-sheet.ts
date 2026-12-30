// 光の溜まり（星弾・照明弾。縁のある物）に照らされた海を、いくつ重なっても画面いっぱいの 1 回の塗りで（1 つずつ塗ると、同じ艦の上に 4 つ重なる夜の初めに塗りが 4 倍になる）。いつもの海と一緒に塗る（systems/sea-shader の LIT_FS）。
// 陸の見える任務だけは、岸の陰（海の上）と陸の間に別の 1 回で（POOL_FS）。
// 海と同じ格子の升ごとに積む: 溜まりの中の升は、明るさがゆっくり変わる＝升の角で足しておく（画素ごとの仕事は海の絵 1 回だけ）。縁の通る升と小さい溜まりの升だけ、その溜まりを画素ごとの式で（縁は照明半径でちょうど 0・ぎざぎざにならない）。
// 重ね方は 1 つずつ塗った時と同じになるように、足した明るさを「同じ強さが何枚か」の割合（heap）で画素ごとに抑える。真下の照り返しと、縁の無い溜まりは sea-light-draw。§7: 描く間に確保しない。
import { POOL_BY_PIXEL_M, POOL_EDGE, POOL_FAR, POOL_WATER_ALPHA, SEA_SHORE_FADE_M } from '../config/water-art-config';
import { GRID_MAX, gridLines, seaStepM } from './sea-grid';
import type { SeaPen } from './sea-pen';
import { seaPhase } from './sea-phase';
import { KIND_BARE } from './sea-shader';

/** 集める数の上限（海の戦いで同時に見えるのは 10 ほど） */
const MAX = 24;
const byte = (v: number): number => (v >= 1 ? 255 : v <= 0 ? 0 : (v * 255 + 0.5) | 0);
/** 溜まりの断面（縁の落ち方を除く。POOL_FS と sea-light-draw の poolLight と同じ式） */
const body = (r2: number): number => {
  const g = 1 / (1 + 1.875 * r2);
  return 0.5 + 0.5 * g * g * g * g;
};

export class PoolSheet {
  private readonly x = new Float64Array(MAX);
  private readonly y = new Float64Array(MAX);
  private readonly r = new Float64Array(MAX);
  /** 波頭の色 0〜1 と、濃さ */
  private readonly c = new Float64Array(MAX * 3);
  private readonly k = new Float64Array(MAX);
  private n = 0;
  private readonly v = new Float64Array(4);
  private readonly gx = new Float64Array(GRID_MAX);
  private readonly gy = new Float64Array(GRID_MAX);
  /** 今の升で画素ごとに塗る溜まり */
  private readonly px = new Int32Array(MAX);
  private pn = 0;

  /** 1 つ: 中心 (x, y)・半径 m・波頭の色・明るさ 0〜1。引いた画面では柔らかく */
  add(pen: SeaPen, x: number, y: number, R: number, rgb: number, power: number): void {
    if (power <= 0 || !pen.near(x, y, R)) return;
    if (this.n === MAX) return;
    const i = this.n++;
    this.x[i] = x;
    this.y[i] = y;
    this.r[i] = R;
    this.c[i * 3] = ((rgb >> 16) & 255) / 255;
    this.c[i * 3 + 1] = ((rgb >> 8) & 255) / 255;
    this.c[i * 3 + 2] = (rgb & 255) / 255;
    this.k[i] = POOL_WATER_ALPHA * power * (POOL_FAR[1] + (1 - POOL_FAR[1]) * Math.min(1, Math.max(0, pen.scale / POOL_FAR[0] - 1)));
  }

  /** 升がどれかの溜まりに掛かるか（掛からない升は、いつもの海だけの軽い塗り。systems/sea-surface） */
  touches(x0: number, y0: number, x1: number, y1: number): boolean {
    for (let i = 0; i < this.n; i++) {
      const dx = Math.max(x0 - this.x[i]!, 0, this.x[i]! - x1);
      const dy = Math.max(y0 - this.y[i]!, 0, this.y[i]! - y1);
      if (dx * dx + dy * dy < this.r[i]! * this.r[i]!) return true;
    }
    return false;
  }

  /** 集めた溜まりの掛かる升を塗る。sea＝その升のいつもの海も一緒に */
  draw(pen: SeaPen, sea: boolean): void {
    const v = this.v;
    pen.seenInto(v);
    const W = 2 * seaPhase.halfW;
    const H = 2 * seaPhase.halfH;
    const nx = this.n === 0 ? 0 : gridLines(this.gx, v[0]!, v[2]!, W, SEA_SHORE_FADE_M, seaStepM(pen.scale));
    const ny = gridLines(this.gy, v[1]!, v[3]!, H, SEA_SHORE_FADE_M, seaStepM(pen.scale));
    for (let i = 0; i + 1 < nx; i++) {
      const x0 = this.gx[i]!;
      const x1 = this.gx[i + 1]!;
      let run = -1; // 前の升の溜まり（画素ごとの溜まりが無い時だけ。上の辺を積み直さない）
      for (let j = 0; j + 1 < ny; j++) {
        const y0 = this.gy[j]!;
        const y1 = this.gy[j + 1]!;
        const inside = this.sort(x0, y0, x1, y1);
        const out = x0 < 0 || x1 > W || y0 < 0 || y1 > H; // 世界の縁の外: 海は無い
        if (inside === 0 && this.pn === 0) {
          run = -1;
          continue;
        }
        this.cell(pen, x0, y0, x1, y1, inside, this.pn > 0 ? this.px[0]! : -1, sea && out, run === inside && this.pn === 0);
        for (let q = 1; q < this.pn; q++) this.cell(pen, x0, y0, x1, y1, 0, this.px[q]!, sea, false);
        run = this.pn === 0 ? inside : -1;
      }
    }
    this.n = 0;
  }

  /** 升の溜まりを分ける: 戻り＝升がすっかり中にある大きい溜まりのビット・px[0..pn)＝画素ごとに塗る溜まり */
  private sort(x0: number, y0: number, x1: number, y1: number): number {
    let inside = 0;
    this.pn = 0;
    for (let i = 0; i < this.n; i++) {
      const cx = this.x[i]!;
      const cy = this.y[i]!;
      const r = this.r[i]!;
      const nx = Math.max(x0 - cx, 0, cx - x1);
      const ny = Math.max(y0 - cy, 0, cy - y1);
      if (nx * nx + ny * ny >= r * r) continue;
      const fx = Math.max(cx - x0, x1 - cx);
      const fy = Math.max(cy - y0, y1 - cy);
      const e = r * (1 - POOL_EDGE);
      if (r >= POOL_BY_PIXEL_M && fx * fx + fy * fy <= e * e) inside |= 1 << i;
      else this.px[this.pn++] = i;
    }
    return inside;
  }

  /** 升 1 つ: 中にある溜まり inside の和と、画素ごとの溜まり p（−1＝無い）。bare＝光だけ（海は塗らない）・on＝上の辺は前の升と同じ */
  private cell(pen: SeaPen, x0: number, y0: number, x1: number, y1: number, inside: number, p: number, bare: boolean, on: boolean): void {
    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2;
    let e1 = 0; // 升の真ん中の濃さの和と 2 乗の和 → 重なりの割合 1 − 1/枚数
    let e2 = 0;
    for (let i = 0; i < this.n; i++) {
      if ((inside & (1 << i)) === 0) continue;
      const a = this.k[i]! * this.at(i, mx, my);
      e1 += a;
      e2 += a * a;
    }
    const heap = e1 > 0 ? 1 - e2 / (e1 * e1) : 0;
    let cx = 0;
    let cy = 0;
    let q = 0;
    pen.kind = bare ? KIND_BARE : heap;
    pen.reach = heap;
    pen.glow = 0;
    if (p >= 0) {
      const a = this.k[p]!;
      const b = a * this.at(p, mx, my);
      pen.reach = 1 - (e2 + b * b) / ((e1 + b) * (e1 + b));
      pen.glow = ((byte(a) << 24) | (byte(a * this.c[p * 3]!) << 16) | (byte(a * this.c[p * 3 + 1]!) << 8) | byte(a * this.c[p * 3 + 2]!)) >>> 0;
      q = 1 / this.r[p]!;
      cx = this.x[p]!;
      cy = this.y[p]!;
    }
    if (!on) {
      pen.cut();
      pen.row(x0, y0, (x0 - cx) * q, (y0 - cy) * q, this.sum(inside, x0, y0), x1, y0, (x1 - cx) * q, (y0 - cy) * q, this.sum(inside, x1, y0));
    }
    pen.row(x0, y1, (x0 - cx) * q, (y1 - cy) * q, this.sum(inside, x0, y1), x1, y1, (x1 - cx) * q, (y1 - cy) * q, this.sum(inside, x1, y1));
  }

  private at(i: number, x: number, y: number): number {
    const dx = (x - this.x[i]!) / this.r[i]!;
    const dy = (y - this.y[i]!) / this.r[i]!;
    return body(dx * dx + dy * dy);
  }

  /** 点 (x, y) の、溜まり inside の色 × 濃さと濃さの和の半分（頂点の色の詰め方。4 つ重なると和は 1 を超える＝そのまま詰めると頭打ちで升の段が出る。GLSL の poolOf が 2 倍に戻す） */
  private sum(inside: number, x: number, y: number): number {
    let r = 0;
    let g = 0;
    let b = 0;
    let a = 0;
    for (let i = 0; i < this.n; i++) {
      if ((inside & (1 << i)) === 0) continue;
      const k = this.k[i]! * this.at(i, x, y);
      r += k * this.c[i * 3]!;
      g += k * this.c[i * 3 + 1]!;
      b += k * this.c[i * 3 + 2]!;
      a += k;
    }
    return ((byte(a / 2) << 24) | (byte(r / 2) << 16) | (byte(g / 2) << 8) | byte(b / 2)) >>> 0;
  }
}
