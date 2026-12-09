// 画面の端の印を縁に沿って並べ直す（v0.10.3 IP2。殴り込みの隊が 8 つになり、同じ方位にいる隊の端の印「第2隊」「第8隊」が重なった＝実機の画面写し 2026-12-08。ui/raid-markers が使う）。
// ui/marker-separation の 2 本ずつのずらし（先の印から 1 回ずつ離す）は、3 本以上が同じ所に集まると離した先がまた別の印に重なった。ここでは印の点を表示の矩形の周の座標に写し、使える区間
// （右下の角の HUD の後ろ＝下の縁の keepLeft から時計回りに 左の縁 → 上の縁 → 右の縁の keepTop まで。角の両脇 cornerPx は使わない）をつないだ 1 本の道の上で、周の順に並べ、隣どうしが gapPx
// 以上離れる並べ方のうち元の点からのずれ（重みつき）の二乗の和が最小になるもの（単調回帰＝pool adjacent violators。動かしたくない印は重みを大きく）にして、道の両端の内へ寄せる。
// 角の両脇を空けるのは、左右の縁の印のラベル（矢印の上に出て横に広がる。左の縁では画面の枠の内へ寄せられて右へ出る）が、角を回った上下の縁の矢印やラベルに掛からないため
// （ヘッドレスの raid-smoke の markers が見つけた）。左上の一時停止と衛星の塊の左と上も使わない（印の矢印とラベルがボタンに重ならない＝任務の ui/pause-cluster と同じ考え）。
// 使わない所の点は道のりで一番近い区間の端へ。Phaser 非依存・作る時だけ確保（印の数 cap まで）・毎フレームは確保なし。
import { EDGE_EPS_PX } from './marker-separation';

/**
 * 印を止める矩形（ui/edge-marker の縁）と、使わない右下の角（x > keepLeft かつ y > keepTop。ui/marker-separation の avoidCorner と同じ）・角の両脇の使わない長さ px・
 * 左上の HUD の塊（一時停止と衛星）を避ける上の縁の頭の x と左の縁の上の端の y（塊が無ければ left・top）
 */
export interface EdgePackRect {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly keepLeft: number;
  readonly keepTop: number;
  readonly cornerPx: number;
  readonly keepTopLeftX: number;
  readonly keepTopLeftY: number;
}

/** 道の区間の数（下・左・上・右の縁）と、区間のつなぎ目の道のり px（前の区間の終わりと次の区間の頭を別の道の座標にする＝角の両脇の点がどちらの縁へ寄ったかを戻す時に取り違えない） */
const SEGMENTS = 4;
const JOIN_PX = 0.5;

/** 重なりを無くす並べ方（印ごとに add して solve。結果は outX・outY の add の順） */
export class EdgePack {
  private n = 0;
  /** add の順: 道の座標・重み */
  private readonly u: Float64Array;
  private readonly weight: Float64Array;
  /** 道の座標の順に並べた add の番号と、塊（pool adjacent violators）の重みの和・重み × 値の和・頭の番目・長さ */
  private readonly order: Int32Array;
  private readonly bw: Float64Array;
  private readonly bwv: Float64Array;
  private readonly bStart: Int32Array;
  private readonly bLen: Int32Array;
  /** 並べ直した点（論理画面 px。add の順） */
  readonly outX: Float64Array;
  readonly outY: Float64Array;
  /** 矩形の周（左上から時計回り。s' は keepLeft の点 sKl より前を 1 周足して単調に）と、使える区間の s' の始めと終わり・道の座標の始め */
  private w = 0;
  private h = 0;
  private per = 0;
  private sKl = 0;
  private readonly segStart = new Float64Array(SEGMENTS);
  private readonly segEnd = new Float64Array(SEGMENTS);
  private readonly segU = new Float64Array(SEGMENTS);
  private len = 0;

  constructor(readonly cap: number) {
    this.u = new Float64Array(cap);
    this.weight = new Float64Array(cap);
    this.order = new Int32Array(cap);
    this.bw = new Float64Array(cap);
    this.bwv = new Float64Array(cap);
    this.bStart = new Int32Array(cap);
    this.bLen = new Int32Array(cap);
    this.outX = new Float64Array(cap);
    this.outY = new Float64Array(cap);
  }

  /** 何本足したか */
  get count(): number {
    return this.n;
  }

  /** 矩形を決めて空にする（毎フレームの頭） */
  begin(r: EdgePackRect): void {
    this.n = 0;
    const w = (this.w = r.right - r.left);
    const h = (this.h = r.bottom - r.top);
    const p = (this.per = 2 * (w + h));
    const c = r.cornerPx;
    const kl = Math.min(Math.max(r.keepLeft, r.left), r.right);
    const kt = Math.min(Math.max(r.keepTop, r.top), r.bottom);
    this.sKl = w + h + r.right - kl;
    // 下の縁（keepLeft → 左の角の手前）・左の縁（下の角の上 → 上の角の下か左上の塊の下）・上の縁（左の角の右か左上の塊の右 → 右の角）・右の縁（上の角の下 → keepTop）
    this.segStart[0] = this.sKl;
    this.segEnd[0] = 2 * w + h - c;
    this.segStart[1] = 2 * w + h + c;
    this.segEnd[1] = p - Math.max(c, r.keepTopLeftY - r.top);
    this.segStart[2] = p + Math.max(c, r.keepTopLeftX - r.left);
    this.segEnd[2] = p + w;
    this.segStart[3] = p + w + c;
    this.segEnd[3] = p + w + kt - r.top;
    let acc = 0;
    for (let k = 0; k < SEGMENTS; k++) {
      if (this.segEnd[k]! < this.segStart[k]!) this.segEnd[k] = this.segStart[k]!;
      this.segU[k] = acc;
      acc += this.segEnd[k]! - this.segStart[k]! + (k < SEGMENTS - 1 ? JOIN_PX : 0);
    }
    this.len = acc;
  }

  /** 印の点（縁の上。上の縁より上の点は上の縁）を足す。weight は動きにくさ（動かさない印は大きく）。戻りは add の番号（cap を越えれば -1） */
  add(r: EdgePackRect, x: number, y: number, weight: number): number {
    if (this.n >= this.cap) return -1;
    const cx = Math.min(Math.max(x, r.left), r.right);
    const cy = Math.min(Math.max(y, r.top), r.bottom);
    let s: number;
    if (y <= r.top + EDGE_EPS_PX) s = cx - r.left;
    else if (Math.abs(x - r.right) < EDGE_EPS_PX) s = this.w + cy - r.top;
    else if (Math.abs(y - r.bottom) < EDGE_EPS_PX) s = this.w + this.h + r.right - cx;
    else if (Math.abs(x - r.left) < EDGE_EPS_PX) s = 2 * this.w + this.h + r.bottom - cy;
    else {
      // 縁でない点（来ないはず）: 一番近い縁へ
      const dl = cx - r.left;
      const dr = r.right - cx;
      const dt = cy - r.top;
      const db = r.bottom - cy;
      const m = Math.min(dl, dr, dt, db);
      s = m === dt ? cx - r.left : m === dr ? this.w + cy - r.top : m === db ? this.w + this.h + r.right - cx : 2 * this.w + this.h + r.bottom - cy;
    }
    const sp = s < this.sKl ? s + this.per : s;
    // 使える区間の内ならそのまま、外（角の両脇・右下の角）なら道のりで一番近い区間の端へ（右下の角は 1 周して下の縁の頭も見る）
    let u = 0;
    let best = this.sKl + this.per - sp;
    for (let k = 0; k < SEGMENTS; k++) {
      const a = this.segStart[k]!;
      const b = this.segEnd[k]!;
      if (sp >= a && sp <= b) {
        u = this.segU[k]! + sp - a;
        best = -1;
        break;
      }
      const da = Math.abs(sp - a);
      if (da < best) {
        best = da;
        u = this.segU[k]!;
      }
      const db = Math.abs(sp - b);
      if (db < best) {
        best = db;
        u = this.segU[k]! + b - a;
      }
    }
    const i = this.n++;
    this.u[i] = u;
    this.weight[i] = weight;
    return i;
  }

  /** 隣どうしを gapPx 以上離して並べ、outX・outY に書く */
  solve(r: EdgePackRect, gapPx: number): void {
    const n = this.n;
    const u = this.u;
    const ord = this.order;
    // 道の座標の順（同じなら add の順）に並べる（n は小さいので挿入）
    for (let i = 0; i < n; i++) {
      let j = i;
      while (j > 0 && u[ord[j - 1]!]! > u[i]!) {
        ord[j] = ord[j - 1]!;
        j--;
      }
      ord[j] = i;
    }
    // k 番目の印を k × gap だけ前へずらした値 v = u − k × gap を単調に（減らない）する重みつき最小二乗（pool adjacent violators）
    let nb = 0;
    for (let k = 0; k < n; k++) {
      const i = ord[k]!;
      const wt = this.weight[i]!;
      this.bw[nb] = wt;
      this.bwv[nb] = wt * (u[i]! - k * gapPx);
      this.bStart[nb] = k;
      this.bLen[nb] = 1;
      nb++;
      while (nb > 1 && this.bwv[nb - 2]! / this.bw[nb - 2]! > this.bwv[nb - 1]! / this.bw[nb - 1]!) {
        this.bw[nb - 2]! += this.bw[nb - 1]!;
        this.bwv[nb - 2]! += this.bwv[nb - 1]!;
        this.bLen[nb - 2]! += this.bLen[nb - 1]!;
        nb--;
      }
    }
    // 道の両端の内へ（v は 0 から len − (n − 1) × gap まで。入らないほど多ければ頭から詰める）
    const hi = Math.max(0, this.len - (n - 1) * gapPx);
    for (let b = 0; b < nb; b++) {
      const v = Math.min(Math.max(this.bwv[b]! / this.bw[b]!, 0), hi);
      for (let k = this.bStart[b]!; k < this.bStart[b]! + this.bLen[b]!; k++) this.place(r, ord[k]!, v + k * gapPx);
    }
  }

  /** 道の座標 uu を矩形の縁の点へ戻して add の番号 i に書く（つなぎ目の内は前の区間の終わり） */
  private place(r: EdgePackRect, i: number, uu: number): void {
    let k = SEGMENTS - 1;
    while (k > 0 && uu < this.segU[k]!) k--;
    let s = (Math.min(this.segStart[k]! + uu - this.segU[k]!, this.segEnd[k]!) + this.per) % this.per;
    if (s < 0) s += this.per;
    const w = this.w;
    const h = this.h;
    if (s < w) {
      this.outX[i] = r.left + s;
      this.outY[i] = r.top;
    } else if (s < w + h) {
      this.outX[i] = r.right;
      this.outY[i] = r.top + (s - w);
    } else if (s < 2 * w + h) {
      this.outX[i] = r.right - (s - w - h);
      this.outY[i] = r.bottom;
    } else {
      this.outX[i] = r.left;
      this.outY[i] = r.bottom - (s - 2 * w - h);
    }
  }
}
