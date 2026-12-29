// 岸の形の式（v0.13.17。Phaser に依らない）: 揺れる波打ち際（長い入り江と岩の岬）・水道の両側の岬・川・水道の小島を、1 点の「陸が正の目安の値」にする。格子に解いて本当の距離にするのは assets/land-plan。
// 規則（絵だけ・論理の岸の線は海域の縁のまま）: 波打ち際は陸の側へ 0〜30 m、岩の岬だけ海の側へ 5 m まで。砲台の前・揚陸の帯・斜路・崖の陰は抑える（assets/land-avoid）。
import { LAND_COVES_M, LAND_COVE_W, LAND_GRID_M, LAND_RIVER_HIDE, LAND_RIVER_SWING_M } from '../config/land-art-config';
import type { LandPoint, LandRiver } from '../config/land-place-types';
import { avoidGap, capWander, pointAllowed } from './land-avoid';
import type { LandLooks } from './land-looks';
import { clamp01, lerp, Noise2, smooth, wrapDx } from './land-noise';
import { beyondShift, type LandShore } from './land-source';

const smin = (a: number, b: number, k: number): number => {
  const h = clamp01(0.5 + (0.5 * (b - a)) / k);
  return lerp(b, a, h) - k * h * (1 - h);
};
/** 川が見える限り: 水から遠い所の値 */
const NO_RIVER = 1e4;

export class LandShape {
  /** 波打ち際の揺れ m（LAND_GRID_M ごと。陸の側が正） */
  readonly wander: Float32Array;
  readonly rivers: readonly LandRiver[];
  readonly points: readonly LandPoint[];
  /** 表の入り江と岬（LAND_GRID_M ごと。入り江の真ん中 1・岬の先 −1。入り江の表が無い岸は null） */
  private readonly site: Float32Array | null;
  private readonly lineAt: number[] = [];
  private readonly lineX: number[] = [];
  private readonly lineH: number[] = [];
  private readonly rn: Noise2;
  private readonly rn2: Noise2;
  private readonly bn: Noise2;
  private readonly bn2: Noise2;
  private readonly isle: Noise2;

  constructor(readonly shore: LandShore, looks: LandLooks) {
    const { period: P, place, avoid, seed, width: W } = shore;
    this.rn = new Noise2(seed + 31, 4000, 210);
    this.rn2 = new Noise2(seed + 32, 4000, 90);
    this.bn = new Noise2(seed + 41, 4000, 300);
    this.bn2 = new Noise2(seed + 42, 4000, 105);
    this.isle = new Noise2(seed + 43, 4000, 26);
    this.points = (place.points ?? []).filter((p) => pointAllowed(avoid, p.x, p.halfM, P));
    // ハードで増えた砲台などの近くを通る川は描かない（ふつうの夜の表は tests/land-place が確かめる）
    this.rivers = (place.rivers ?? []).filter((r) => avoid.every((a) => a.kind === 'label' || avoidGap(a, r.x + r.lean * Math.max(0, a.d), a.d, P) > r.wM));
    const coves = place.coves ?? LAND_COVES_M;
    const ns = coves.map((l, k) => new Noise2(seed + 11 + k, P, l));
    const sum = coves.reduce((a, _, k) => a + LAND_COVE_W[k]!, 0);
    const raw = (x: number): number => {
      let v = 0;
      for (let k = 0; k < ns.length; k++) v += LAND_COVE_W[k]! * ns[k]!.at(x, 3.3);
      let w = lerp(looks.num('wander0', x), looks.num('wander1', x), smooth(0.32, 0.68, v / sum));
      for (const b of place.bays ?? []) {
        const u = Math.abs(wrapDx(x - b.x, P)) / b.halfM;
        if (u < 1) w = lerp(w, b.inM, (1 - u * u) ** 0.7);
      }
      for (const p of this.points) {
        const u = Math.abs(wrapDx(x - p.x, P)) / p.halfM;
        if (u < 1) w = lerp(w, -p.outM, (0.5 + 0.5 * Math.cos(Math.PI * u)) ** 0.8);
      }
      return capWander(avoid, x, w, P);
    };
    this.site = place.bays ? Float32Array.from({ length: Math.round(P / LAND_GRID_M) }, (_, i) => {
      const x = i * LAND_GRID_M;
      let v = 0;
      for (const b of place.bays!) v = Math.max(v, 1 - smooth(0.55, 1, Math.abs(wrapDx(x - b.x, P)) / b.halfM));
      for (const p of this.points) v = Math.min(v, v - (1 + v) * (1 - smooth(0.6, 1, Math.abs(wrapDx(x - p.x, P)) / p.halfM)));
      return v;
    }) : null;
    // 右の縁の外の続き（x − ずれ の絵）と、ここの波打ち際をそろえる（assets/land-quads が重ねて溶かす所）
    const shift = beyondShift(shore);
    this.wander = Float32Array.from({ length: Math.round(P / LAND_GRID_M) }, (_, i) => {
      const x = i * LAND_GRID_M;
      return lerp(raw(x), raw(x + W - shift), shift > 0 ? smooth(60, 160, x) * (1 - smooth(440, 560, x)) : 0);
    });
  }

  wanderAt(x: number): number {
    const n = this.wander.length, u = x / LAND_GRID_M, i = Math.floor(u);
    return lerp(this.wander[((i % n) + n) % n]!, this.wander[(((i + 1) % n) + n) % n]!, u - i);
  }
  /** 表の入り江 1 〜 岬 −1（入り江の表が無い岸は null） */
  siteAt(x: number): number | null {
    const v = this.site;
    if (!v) return null;
    const n = v.length, u = x / LAND_GRID_M, i = Math.floor(u);
    return lerp(v[((i % n) + n) % n]!, v[(((i + 1) % n) + n) % n]!, u - i);
  }
  /** 川 k の中心の x（奥 d） */
  riverMid(k: number, d: number): number {
    const r = this.rivers[k]!;
    return r.x + (r.spitM ?? 0) * smooth(24 + Math.abs(r.spitM ?? 0) * 0.9, 8, d) + smooth(-10, 260, d) * LAND_RIVER_SWING_M * 2 * (this.rn.at(d + k * 1500, 1) - 0.5) + 34 * smooth(-10, 60, d) * (this.rn2.at(d + k * 1500, 5) - 0.5) + Math.max(0, d) * r.lean;
  }
  /** 川 k の半分の幅: 河口で広がり、奥は木に隠れて細い */
  riverHalf(k: number, d: number): number {
    const r = this.rivers[k]!;
    const [h0, h1, w] = LAND_RIVER_HIDE;
    const bulge = lerp(1, 0.66 + 0.72 * this.rn2.at(d * 1.4 + k * 1500, 9), smooth(26, 80, d)); // 広い淀みと狭い所
    return (lerp(r.wM * bulge, w, smooth(h0, h1, d)) + r.mouthM * Math.exp(-Math.max(0, d) / 22)) / 2;
  }
  /** 一番近い川の水際までの距離 m（川の中は負・無い岸は大きい値） */
  river(x: number, d: number): number {
    let m = NO_RIVER;
    for (let k = 0; k < this.rivers.length; k++) {
      if (this.lineAt[k] !== d) { this.lineAt[k] = d; this.lineX[k] = this.riverMid(k, d); this.lineH[k] = this.riverHalf(k, d); } // 行ごとに 1 回
      m = Math.min(m, Math.abs(wrapDx(x - this.lineX[k]!, this.shore.period)) * 0.9 - this.lineH[k]!);
    }
    return m;
  }
  /** 水道の岸の曲がり m（切れ目の端 x から陸の側へ。k は端の番号） */
  bend(d: number, k: number): number {
    // 縁のそばは角を落とした岬、奥は斜めに張り出したり引いたりする（まっすぐな崖の辺にしない）
    return 26 + 420 * smooth(40, 300, d) * (this.bn.at(d + k * 900, 2) - 0.4) + 130 * smooth(20, 120, d) * (this.bn2.at(d + k * 900, 7) - 0.4);
  }

  /** 1 行ぶんの目安の値を out へ（x は LAND_GRID_M ごと） */
  row(d: number, out: Float32Array, o: number): void {
    const S = LAND_GRID_M, n = this.wander.length, { gaps, place } = this.shore;
    const ends = gaps.map((q, k) => [q.x0 - this.bend(d, 2 * k), q.x1 + this.bend(d, 2 * k + 1), q.x0, q.x1] as const);
    const isles = (place.islets ?? []).map((q) => ({ ...q, rn: this.isle.at(d, q.x) }));
    for (let i = 0; i < n; i++) {
      const x = i * S;
      let v = d - this.wander[i]!;
      for (const [a, b, q0, q1] of ends) if (x > q0 - 420 && x < q1 + 420) v = Math.max(smin(v, a - x, 110), smin(v, x - b, 120));
      for (const q of isles) {
        const dx = x - q.x, dd = d - q.d;
        if (Math.abs(dx) < q.rM * 3 && Math.abs(dd) < q.rM * 3) v = Math.max(v, q.rM * (0.8 + 0.4 * this.isle.at(x + q.d, d)) - Math.hypot(dx * 0.8, dd));
      }
      out[o + i] = v;
    }
    for (let k = 0; k < this.rivers.length; k++) {
      const m = this.riverMid(k, d), h = this.riverHalf(k, d), c = Math.round(m / S);
      for (let i = c - 24; i <= c + 24; i++) {
        const q = o + (((i % n) + n) % n);
        out[q] = Math.min(out[q]!, Math.abs(i * S - m) * 0.9 - h);
      }
    }
  }
}
