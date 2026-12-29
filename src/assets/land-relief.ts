// 丘の高さと明暗（v0.13.17。形の値は config/land-relief-config。Phaser に依らない）: 場所の丘の種類ごとの高さを混ぜ、艦の絵と同じ月の向きで、光の側・陰の側・落ちる長い影を LAND_HILL_GRID_M の格子に。
import { LAND_HILL_GRID_M } from '../config/land-art-config';
import { LAND_CAST, LAND_LIGHT_FLAT, LAND_LIGHT_RANGE, LAND_RELIEFS, type LandRelief } from '../config/land-relief-config';
import { MOON_DIR } from '../config/relief-art-config';
import { LandGrid } from './land-grid';
import type { LandLooks } from './land-looks';
import { clamp01, lerp, Noise2, smooth, wrapDx } from './land-noise';
import type { LandShape } from './land-shape';
import { KnollField, SpineField } from './land-spine';

class ReliefField {
  private readonly a: Noise2;
  private readonly b: Noise2;
  private readonly spine: SpineField | null;
  private readonly knolls: KnollField | null;
  /** 直前の点が 0（谷）〜1（尾根の頂）のどこか（枝分かれする尾根の丘だけ。ほかは 0.5） */
  crest = 0.5;
  constructor(readonly r: LandRelief, seed: number, P: number, private readonly warp: Noise2) {
    this.spine = r.spine ? new SpineField(r.spine, r.skew, r.rise, seed, P) : null;
    this.knolls = r.knolls ? new KnollField(r.knolls, seed, P) : null;
    this.a = new Noise2(seed + 51, P, r.ridgeM[0], r.ridgeM[1]);
    this.b = new Noise2(seed + 52, P, r.spurM[0], r.spurM[1]);
  }
  height(x: number, d: number, D: number): number {
    const { r, warp } = this;
    const k = d * r.skew;
    const wx = x + k + 130 * (warp.at(x, d) - 0.5), wd = d + 130 * (warp.at(x + 900, d + 700) - 0.5);
    const crest = 1 - Math.abs(2 * this.a.at(wx, wd) - 1), n = this.b.at(wx + 0.4 * k, wd);
    let z = smooth(r.rise[0], r.rise[1], D) * (r.ridge * crest * crest + r.spur * n * (0.4 + 0.6 * crest));
    if (r.step > 0) {
      const t = D + 70 * (warp.at(x + 300, 40) - 0.5) + 40 * (n - 0.5);
      for (const q of r.steps) z += r.step * smooth(q - 10, q + 10, t);
    }
    if (this.knolls) { const n = this.knolls.height(x, d) / r.knolls!.height, up = smooth(r.rise[0], r.rise[1], D); z += n * r.knolls!.height * up; this.crest = lerp(0.5, 0.2 + 0.8 * n, up); }
    if (this.spine) { z += this.spine.height(x, d, D); this.crest = this.spine.crest; }
    return z;
  }
}

/** 明暗の格子（平らな所は LAND_LIGHT_FLAT・砂浜は 1）と、尾根のどこか（0 谷〜1 頂）の格子 */
export function* hillLight(shape: LandShape, looks: LandLooks, dist: LandGrid): Generator<void, { light: LandGrid; crest: LandGrid }> {
  const { period: P, seed, sign, avoid } = shape.shore;
  const S = LAND_HILL_GRID_M, nx = Math.round(P / S), nd = Math.ceil((dist.nd * dist.step + dist.d0) / S);
  const warp = new Noise2(seed + 54, P, 420);
  const own = looks.looks.map((l, k) => looks.looks.findIndex((q, i) => i <= k && q.relief === l.relief)); // 同じ丘の種類の区間は同じ尾根が続く
  const fields = own.map((k) => new ReliefField(LAND_RELIEFS[looks.looks[k]!.relief], seed + 7 * k, P, warp));
  const ridge = new LandGrid(nx, nd, S, 0, P), SX = ridge.stepX;
  const h = new Float32Array(nx * nd), gain = new Float32Array(nx);
  const guns = avoid.filter((a) => a.kind === 'gun');
  yield;
  for (let i = 0; i < nx; i++) {
    const [k, w] = looks.mixAt(i * SX);
    gain[i] = lerp(fields[0]!.r.light, fields[k]!.r.light, w);
  }
  for (let j = 0; j < nd; j++) {
    const d = j * S;
    for (let i = 0; i < nx; i++) {
      const x = i * SX, D = dist.at(x, d);
      const [p, q] = looks.mixAt(x), k = own[p]!, w = k > 0 ? q : 0;
      let z = w < 1 ? fields[0]!.height(x, d, D) : 0;
      if (w > 0 && k > 0) z = lerp(z, fields[k]!.height(x, d, D), w);
      z *= 0.3 + 0.7 * smooth(6, 170, shape.river(x, d) + 110 * (warp.at(x * 3, d * 3) - 0.5)); // 川は谷を刻む
      for (const c of guns) z = lerp(z, 24, 0.8 * (1 - smooth(c.hw, c.hw * 2.2, Math.hypot(wrapDx(x - c.x, P), d - c.d))));
      h[j * nx + i] = z;
      ridge.v[j * nx + i] = w > 0.5 ? fields[k]!.crest : fields[0]!.crest;
    }
    yield;
  }
  const out = new LandGrid(nx, nd, S, 0, P);
  const [lx, ly, lz] = MOON_DIR;
  const H = Math.hypot(lx, ly), slope = (lz / H) * LAND_CAST[0] * S;
  const at = (i: number, j: number): number => h[Math.max(0, Math.min(nd - 1, j)) * nx + (((i % nx) + nx) % nx)]!;
  const steps = [2, 4, 7, 11, 16].map((t) => [Math.round((lx / H) * t), Math.round((ly / H) * sign * t), slope * t] as const);
  for (let j = 0; j < nd; j++) {
    for (let i = 0; i < nx; i++) {
      const o = h[j * nx + i]!;
      const gx = (at(i + 1, j) - at(i - 1, j)) / (2 * S), gd = (at(i, j + 1) - at(i, j - 1)) / (2 * S);
      const nl = Math.max(0, (-gx * lx - gd * ly * sign + lz) / Math.sqrt(1 + gx * gx + gd * gd)) / lz;
      let over = 0;
      for (const [di, dj, up] of steps) over = Math.max(over, at(i + di, j + dj) - o - up);
      const m = 1 + (nl - 1) * LAND_CAST[2] - LAND_CAST[1] * clamp01(over / 60);
      const l = Math.max(LAND_LIGHT_RANGE[0], Math.min(LAND_LIGHT_RANGE[1], LAND_LIGHT_FLAT * lerp(1, m, gain[i]!)));
      out.v[j * nx + i] = lerp(1, l, smooth(4, 44, dist.at(i * SX, j * S)));
    }
    if (j % 2 === 1) yield;
  }
  for (let k = 0; k < 2; k++) { // 影の縁をやわらかく
    const v = out.v.slice();
    for (let j = 1; j < nd - 1; j++) for (let i = 0; i < nx; i++) {
      const o = j * nx + i, l = i > 0 ? o - 1 : o + nx - 1, r = i < nx - 1 ? o + 1 : o - nx + 1;
      out.v[o] = (v[o]! * 2 + v[l]! + v[r]! + v[o - nx]! + v[o + nx]!) / 6;
    }
    yield;
  }
  return { light: out, crest: ridge };
}
