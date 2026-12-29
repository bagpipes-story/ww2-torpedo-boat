// ノルマンディーの畑と湿地の地の絵（v0.13.17。us_07。値は config/land-bocage-config・区画の割り方は land-parcels・爆弾の穴は land-craters。Phaser に依らない）。
// 砂丘の後ろは岸に直角の細長い牧場で、低い所から浅く冠水し（空を映す水面は区画をまたいで 1 つ）、水路と土手道が仕切る。その奥は生け垣の畑。色（地の絵）と木の置き方（land-veg-bocage）が同じ区画を読む。
import { BLOCK_D, CAUSEWAY_M, DITCH_M, FLOOD_FROM_M, FLOOD_LOW_M, GUN_COMMON_M, LANE_M, MARSH_RGB, NAME_DRY_M, PARCEL_WARP, TRACK_M, type BocageSpec } from '../config/land-bocage-config';
import { BATTERY_GROUNDS, BATTERY_LOOKS } from '../config/battery-art-config';
import { LAND_BANDS, LAND_HILL_GRID_M } from '../config/land-art-config';
import { avoidGap, type LandAvoid } from './land-avoid';
import type { LandBrush } from './land-brush';
import { CraterField } from './land-craters';
import { LandGrid } from './land-grid';
import { lerp, Noise2, smooth, wrapDx } from './land-noise';
import { EDGE_NO, ParcelMap, type Parcel } from './land-parcels';
import type { LandShore } from './land-source';

/** 行の中の節 px */
const NODE = 8;
/** 風の筋の傾き（岸の 1 周 6,000 m で乱れの表がちょうど戻る） */
const WIND_M = 7, WIND_SLANT = (64 * WIND_M * 3) / 6000;
/** 垣の無い細い道（農家と砲台から一番近い小道へ）: 折れ線 */
interface Track { readonly p: readonly (readonly [number, number])[]; readonly x0: number; readonly x1: number; readonly d0: number; readonly d1: number }

export class BocageMap {
  readonly map: ParcelMap;
  craters!: CraterField;
  private readonly tracks: Track[] = [];
  private readonly guns: readonly LandAvoid[];
  private readonly names: readonly LandAvoid[];
  /** 曲がりの [横, 奥へ] m と、冠水のしやすさ m（LAND_HILL_GRID_M の格子に 1 回だけ求める） */
  private readonly bx: LandGrid;
  private readonly bd: LandGrid;
  private readonly lake: LandGrid;
  private readonly P: number;
  private readonly rag: Noise2;
  private readonly wind: Noise2;
  private readonly shoal: Noise2;
  /** 直前に問うた点の答え: 冠水の深さ（0 より大きければ水）・砲台の広場の近さ 0〜1 */
  wet = 0;
  common = 0;
  /** 行の中に細い道があるか */
  private anyTrack = false;
  /** 行の節の値: 曲げた座標 2 つ・冠水のしやすさ・砲台の広場 */
  private U = new Float32Array(0);
  private V = this.U;
  private L = this.U;
  private C = this.U;

  private constructor(private readonly spec: BocageSpec, private readonly shore: LandShore) {
    const { period: P, avoid } = shore, S = LAND_HILL_GRID_M, nx = Math.round(P / S), nd = Math.ceil((LAND_BANDS[1][1] + 80) / S);
    this.P = P;
    this.rag = new Noise2(shore.seed + 79, P, 95);
    this.wind = new Noise2(shore.seed + 78, P, 130, WIND_M);
    this.shoal = new Noise2(shore.seed + 82, P, 62, 44);
    this.bx = new LandGrid(nx, nd, S, -40, P);
    this.bd = new LandGrid(nx, nd, S, -40, P);
    this.lake = new LandGrid(nx, nd, S, -40, P);
    this.guns = avoid.filter((a) => a.kind === 'gun');
    this.names = avoid.filter((a) => a.kind === 'label');
    this.map = new ParcelMap(spec, P);
  }
  static *make(spec: BocageSpec, shore: LandShore): Generator<void, BocageMap> {
    const m = new BocageMap(spec, shore);
    yield;
    yield* m.build();
    return m;
  }
  private *build(): Generator<void> {
    yield* this.grids();
    const { spec, shore, P } = this, marks = shore.place.marks ?? [], orchard = spec.kinds.findIndex((q) => q.crop === 'orchard'), plain = spec.kinds.findIndex((q) => q.rowM === 0);
    yield* this.map.build(shore.seed + 77, (x, d) => {
      if (this.guns.some((g) => avoidGap(g, x, d, P) < 40)) return plain;
      for (const m of marks) if (Math.hypot(wrapDx(x - m.x, P), d - m.d) < m.rM + 90) return (Math.round(x + d) & 1) === 0 ? orchard : plain; // 農家と村のまわりは果樹園と牧場
      return null;
    });
    /** 砲台の地面の絵が持つ穴と重ならないか */
    const own = (x: number, d: number, r: number): boolean => this.guns.some((g, i) => {
      const l = BATTERY_LOOKS[i === 0 ? 'heavy' : 'pit'];
      return BATTERY_GROUNDS[l.site].craters.some(([cx, cy, cr]) => Math.hypot(wrapDx(x - g.x, P) - cx * l.scale, d - g.d - cy * l.scale * shore.sign) < (r + cr * l.scale) * 1.3);
    });
    this.craters = new CraterField(shore, (x, d, r) => !own(x, d, r) && !this.at(x, d).marsh && this.map.border > 0 && this.names.every((a) => avoidGap(a, x, d, P) > 30 + r) && marks.every((m) => Math.hypot(wrapDx(x - m.x, P), d - m.d) > m.rM + 30));
    yield;
    for (const m of marks) if (m.v !== 1) { this.track(m.x, m.d); yield; }
    this.guns.forEach((g, i) => { // 砲台の地面の絵の道の続き（絵の道の下から始める。avoid の砲台は任務の並び順）
      const l = BATTERY_LOOKS[i === 0 ? 'heavy' : 'pit'], { path } = BATTERY_GROUNDS[l.site], end = path[path.length - 2]!;
      this.track(g.x + end[0] * l.scale, g.d + end[1] * l.scale * shore.sign);
    });
  }

  /** (x, d) から一番近い小道まで、少し曲がる道を引く */
  private track(x: number, d: number): void {
    for (let r = 8; r < 420; r += 7) for (let k = 0; k < 40; k++) {
      const a = (k / 40) * 6.283, [tx, td] = [x + Math.cos(a) * r, d + Math.sin(a) * r];
      this.at(tx, td);
      if (this.map.lane > 4 || (this.common > 0.15)) continue;
      const p = Array.from({ length: 9 }, (_, i) => { const t = i / 8, s = Math.sin(t * Math.PI) * r * 0.14 * (k & 1 ? 1 : -1); return [x + (tx - x) * t - Math.sin(a) * s, d + (td - d) * t + Math.cos(a) * s] as const; });
      const xs = p.map((q) => q[0]), ds = p.map((q) => q[1]);
      this.tracks.push({ p, x0: Math.min(...xs) - 8, x1: Math.max(...xs) + 8, d0: Math.min(...ds) - 8, d1: Math.max(...ds) + 8 });
      return;
    }
  }
  /** 細い道の中心までの m */
  trackAt(x: number, d: number): number {
    let m = 99;
    for (const t of this.tracks) {
      const q = x - this.P * Math.round((x - (t.x0 + t.x1) / 2) / this.P);
      if (q < t.x0 || q > t.x1 || d < t.d0 || d > t.d1) continue;
      for (let i = 0; i + 1 < t.p.length; i++) {
        const [ax, ay] = t.p[i]!, [bx, by] = t.p[i + 1]!, dx = bx - ax, dy = by - ay;
        const k = Math.max(0, Math.min(1, ((q - ax) * dx + (d - ay) * dy) / (dx * dx + dy * dy)));
        m = Math.min(m, Math.hypot(q - ax - dx * k, d - ay - dy * k));
      }
    }
    return m;
  }

  /** 曲がり（村の十字路では止まる）と、冠水のしやすさ（砂丘の後ろの線・名の字のまわり・目印の敷地から離れるほど大きい。区画ごとの低さと乱れは locate が足す） */
  private *grids(): Generator<void> {
    const { seed } = this.shore, { still } = this.spec, { P, bx, bd, lake } = this, S = bx.step;
    const [a, b, a2, b2] = PARCEL_WARP.flatMap(([, l], k) => [new Noise2(seed + 71 + k * 2, P, l), new Noise2(seed + 72 + k * 2, P, l)]) as [Noise2, Noise2, Noise2, Noise2];
    const pond = new Noise2(seed + 76, P, 260, 150), cove = new Noise2(seed + 80, P, 74, 62), [[big], [small]] = PARCEL_WARP, marks = this.shore.place.marks ?? [];
    for (let j = 0; j < bx.nd; j++) {
      const d = j * S - 40;
      for (let i = 0; i < bx.nx; i++) {
        const x = i * bx.stepX, o = j * bx.nx + i;
        const f = 2 * smooth(still.r, still.r * 3, Math.hypot(wrapDx(x - still.x, P), d - still.d));
        bx.v[o] = f * (big * (a.at(x, d) - 0.5) + small * (a2.at(x, d) - 0.5));
        bd.v[o] = f * (big * (b.at(x, d) - 0.5) + small * (b2.at(x, d) - 0.5));
        if (d > BLOCK_D + 120) { lake.v[o] = -999; continue; }
        let v = d - FLOOD_FROM_M;
        for (const q of this.names) { // 名の字の下は乾いた静かな牧場。その上と下の帯もほとんど乾く
          const gx = Math.abs(wrapDx(x - q.x, P)) - q.hw;
          v = Math.min(v, avoidGap(q, x, d, P) - NAME_DRY_M) - 70 * (1 - smooth(-90, 60, gx));
        }
        for (const m of marks) v = Math.min(v, Math.hypot(wrapDx(x - m.x, P), d - m.d) - m.rM);
        lake.v[o] = v + 130 * (pond.at(x, d) - 0.5) + 58 * (cove.at(x, d) - 0.5);
      }
      yield;
    }
  }
  private commonAt(x: number, d: number): number {
    let v = 0;
    for (const g of this.guns) {
      const q = avoidGap(g, x, d, this.P);
      if (q < GUN_COMMON_M[1] + 60) v = Math.max(v, 1 - smooth(GUN_COMMON_M[0], GUN_COMMON_M[1], q + 120 * (this.rag.at(x, d) - 0.5))); // 丸い広場に見えない縁
    }
    return v;
  }
  /** 1 点（部品の置き方が使う）: 答えは map と wet・common */
  at(x: number, d: number): Parcel { return this.locate(x + this.bx.at(x, d), d + this.bd.at(x, d), this.lake.at(x, d), this.commonAt(x, d)); }
  private locate(u: number, v: number, lake: number, common: number): Parcel {
    const { map } = this;
    map.find(u, v);
    const q = map.parcels[map.id]!;
    this.common = common;
    // 水面は 1 つ（区画の低さは小さい差だけ）。奥の端と、名の字のまわりは乾く
    this.wet = q.marsh ? 0.009 * (Math.min(lake, map.rim * 1.3 - 18) - FLOOD_LOW_M * (0.6 + 0.8 * q.low)) : -1;
    return q;
  }
  /** 行の用意（land-ground が行ごとに呼ぶ） */
  row(x0: number, d: number, w: number, inv: number): void {
    const n = Math.floor(w / NODE) + 2;
    if (this.U.length < n) { this.U = new Float32Array(n); this.V = new Float32Array(n); this.L = new Float32Array(n); this.C = new Float32Array(n); }
    this.anyTrack = this.tracks.some((t) => d > t.d0 && d < t.d1 && Math.abs(wrapDx((t.x0 + t.x1) / 2 - x0 - (w * inv) / 2, this.P)) < (t.x1 - t.x0 + w * inv) / 2 + 4);
    const { U: u, V: v, L: l, C: c } = this;
    for (let k = 0; k < n; k++) {
      const x = x0 + (k * NODE + 0.5) * inv;
      u[k] = x + this.bx.at(x, d); v[k] = d + this.bd.at(x, d); l[k] = this.lake.at(x, d); c[k] = this.commonAt(x, d);
    }
  }

  /** 画素 b.i の色と明るさ（行は row で用意した物） */
  paint(b: LandBrush): void {
    const { i, e, gr, bu, T, pal: G } = b, k = Math.floor(i / NODE), t = (i - k * NODE) / NODE;
    const { U, V, L, C } = this;
    const u = lerp(U[k]!, U[k + 1]!, t), v = lerp(V[k]!, V[k + 1]!, t), q = this.locate(u, v, lerp(L[k]!, L[k + 1]!, t), lerp(C[k]!, C[k + 1]!, t));
    const { map, common } = this, F = this.spec.kinds[q.kind]!, across = map.u * q.nx + v * q.nd, M = MARSH_RGB;
    b.lit = 1 + bu * 0.09;
    if (q.marsh) {
      b.set(M.dry);
      b.mix(M.dryB, smooth(0.25, 0.75, T + 0.35 * e + (q.tone - 0.5) * 0.6));
      b.mix(M.damp, 0.75 * smooth(-0.3, -0.02, this.wet + 0.08 * e));
    } else {
      b.set(F.a);
      b.mix(F.b, F.rowM > 0 ? smooth(0.2, 0.8, T) * (1 - F.rows) + F.rows * (0.5 + 0.5 * Math.sin((across * 6.283) / F.rowM)) : smooth(0.25, 0.75, T + gr * 0.25 + e * 0.3));
      const tone = 0.92 + 0.16 * q.tone;
      b.r *= tone * (0.97 + 0.08 * q.hue); b.g *= tone; b.b *= tone * (1.04 - 0.1 * q.hue);
      if (common > 0) { b.mix(M.dry, 0.85 * common); b.mix(G.grassB, 0.5 * common * smooth(0.3, 0.7, T + 0.4 * e)); }
    }
    this.water(b, this.wet);
    this.edges(b, map.border + e * 1.2, map.edgeOf[map.line]!, map.lane + e * 1.4, q);
    this.craters.paint(b, this.shore.sign);
    if (b.river < 9) { const k = b.river + 2.4 * gr; b.mix(G.floodEdge, 0.9 * (1 - smooth(3.4, 5, k))); b.mix(MARSH_RGB.soak, 0.8 * (1 - smooth(0.6, 1.8, k))); } // 川の草の土手（水際は濡れて暗い）
  }
  /**
   * 冠水: 濡れて暗い草 → 株の残る浅瀬（草が透ける）→ 空を映す水 → 少し暗い深み。水面は区画をまたいで 1 つ（岸の線は区画の境で折れない）。
   * 風の細い筋だけを明るくし、細かいまだらは付けない（石の板に見える）
   */
  private water(b: LandBrush, wet: number): void {
    const { e, gr, T } = b, M = MARSH_RGB;
    if (wet < -0.4) return;
    const w = Math.min(wet, 0.2 + 0.25 * wet) + 0.72 * (this.shoal.at(b.x + 0.5 * b.d, b.d) - 0.46) + 0.12 * e + 0.034 * gr; // 牧場の低い起伏: 浅い水から草の島が出る
    if (w < -0.14) return;
    b.mix(M.soak, 0.62 * smooth(-0.14, 0.01, w));
    const tuft = smooth(0.05, 0.4, gr + 0.9 * e) * (1 - smooth(0.03, 0.2, w)), f = smooth(-0.004, 0.022, w) * (1 - 0.92 * tuft);
    if (f <= 0) return;
    const sky = smooth(0.2, 0.8, T + 0.25 * e), wind = smooth(0.6, 0.86, this.wind.at(b.x + 0.4 * b.d, b.d - WIND_SLANT * b.x));
    b.mix(M.drowned, f);
    b.mix(M.waterB, f * smooth(0.02, 0.27, w + 0.03 * gr));
    b.mix(M.water, f * (0.75 * sky + 0.22 * wind) * smooth(0.05, 0.3, w));
    b.mix(M.deep, f * 0.6 * smooth(0.3, 0.7, w) * (1 - 0.6 * sky));
    b.lit = lerp(b.lit, 1, f);
  }
  /** 境: 水路・小道・土手道・畑の端の草。冠水していない所の生け垣の根元は暗い */
  private edges(b: LandBrush, border: number, kind: number, lane: number, q: Parcel): void {
    const { pal: G, gr } = b, E = EDGE_NO, M = MARSH_RGB, dry = 1 - smooth(-0.02, 0.05, this.wet), out = 1 - 0.8 * this.common;
    if (kind === E.ditch && q.marsh) {
      const thick = this.map.thick[this.map.line]!, faint = this.calm(b.x, b.d) ? 0.4 : 1, wide = DITCH_M * (0.5 + 0.6 * thick);
      b.mix(M.bank, (0.3 + 0.55 * (1 - dry)) * faint * (1 - smooth(wide + 0.6, wide + 3.4, border + 1.4 * gr)) * smooth(-0.2, 0.3, gr + 2.4 * b.e + 0.4 * (1 - this.wet))); // 沈んだ土手の草が、深い所ほど切れ切れに水から出る
      b.mix(M.waterB, 0.85 * faint * (1 - smooth(wide - 0.8, wide + 0.3, border)));
      if (dry < 0.5 && thick < 0.42 && q.hue < 0.4) b.mix(M.post, 0.5 * (1 - smooth(0.4, 1.1, Math.abs(border - wide - 1.4))) * smooth(0.6, 0.95, Math.sin(b.d * 0.7))); // 水の中に立つ柵の杭
    } else if (kind === E.hedge && !q.marsh) b.mix(G.grassB, 0.6 * out * (1 - smooth(2.5, 8, border + gr)));
    const half = q.marsh && kind !== E.lane ? CAUSEWAY_M : LANE_M;
    if (lane < half + 5) {
      b.mix(G.marram, (q.marsh ? 0.9 : 0.5) * (1 - smooth(half + 1.6, half + (q.marsh ? 4 : 2.6), lane + gr * 0.5)) * Math.max(out, 1 - dry));
      const r = (1 - smooth(half - 1.1, half + 0.3, lane + gr * 0.5)) * (1 - smooth(0.12, 0.45, this.common)); // 砲台の広場の中には通さない
      b.mix(G.lane, r);
      b.lit = lerp(b.lit, 1 - 0.07 * (1 - smooth(0.4, 1.1, Math.abs(lane - half * 0.42))), r); // わだち
    }
    const track = this.anyTrack ? this.trackAt(b.x, b.d) : 99;
    if (track < 6) b.mix(G.dirt, 0.85 * (1 - smooth(TRACK_M - 1, TRACK_M + 0.8, track + gr * 0.7)));
  }
  /** 名の字の下（垣も木も置かない・水路は淡い） */
  calm(x: number, d: number): boolean {
    for (const a of this.names) if (avoidGap(a, x, d, this.P) < 26) return true;
    return false;
  }
}
