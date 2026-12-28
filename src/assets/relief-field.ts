// 艦と艇の絵の「高さの地図」（Phaser にも Canvas にも依らない純粋な計算）: 1 画素ごとに水面からの高さ z・地の色とつや c・素材の番号 m を持つ。
// 部品は立体（箱・角柱・円柱・筒）として置き、同じ画素では高い方が勝つ＝背負い式の砲身が下の砲塔の屋根を越える・塔の段が重なる、が描く順に依らず正しく出る。
// 部品の縁の画素は被りの割合で高さと色を混ぜる（斜めの縁が階段にならない）。縁は丸み（bevel）か平らな面取り（facet＝装甲の割れた面。1 枚ずつ月の当たり方が違う）。
// 法線・環境の遮り・影は assets/relief-bake がこの地図から作る。単位は世界の単位（1 単位 ＝ 実寸 0.5 m）。乱数は使わない（ハッシュだけ）。
import type { MatColor } from '../config/relief-art-config';
import type { Solid } from './relief-mat';
import { albedoTable } from './relief-shade';

export { MAT, type Solid } from './relief-mat';

/** 使い回す作業の配列（1 隻ごとに何 MB も確保し直さない）。艦を作り終えたら releaseScratch で捨てる */
const pool: Float32Array[] = [];
export function scratch(slot: number, n: number, zero = true): Float32Array {
  let a = pool[slot];
  if (a === undefined || a.length < n) a = pool[slot] = new Float32Array(n);
  else if (zero) a.fill(0, 0, n);
  return a;
}
let bytes = new Uint8Array(0);
export function releaseScratch(): void {
  pool.length = 0;
  bytes = new Uint8Array(0);
}

export class ReliefField {
  readonly z: Float32Array;
  readonly m: Uint8Array;
  /** 地の色 R・G・B（assets/relief-shade の albedoTable の値 × むら）とつや */
  readonly c: Float32Array;
  readonly alb: Float32Array;

  /** w × h は画素・d は 1 単位の画素・pad は船体の枠の外の余白（画素。影と泡を落とす海の分）・pal は陣営の素材の色 */
  constructor(readonly w: number, readonly h: number, readonly d: number, readonly pad: number, readonly pal: readonly MatColor[]) {
    const n = w * h;
    if (bytes.length < n) bytes = new Uint8Array(n);
    else bytes.fill(0, 0, n);
    this.z = scratch(0, n);
    this.m = bytes;
    this.c = scratch(1, n * 4);
    this.alb = albedoTable(pal);
  }

  px(x: number): number {
    return x * this.d + this.pad;
  }
  /** 点 (x, y) の今の高さ（部品をその上に載せる時に読む） */
  at(x: number, y: number): number {
    const i = Math.min(this.w - 1, Math.max(0, Math.floor(this.px(x))));
    const j = Math.min(this.h - 1, Math.max(0, Math.floor(this.px(y))));
    return this.z[j * this.w + i]!;
  }

  /** 画素 k を、被り a（0〜1）で高さ t・素材 mat・明るさの倍 v に（1 未満は下の物と混ぜる） */
  set(k: number, t: number, mat: number, v: number, a = 1): void {
    const { z, c, alb } = this;
    const o = k * 4;
    const p = mat * 3;
    if (a >= 1) {
      z[k] = t;
      c[o] = alb[p]! * v;
      c[o + 1] = alb[p + 1]! * v;
      c[o + 2] = alb[p + 2]! * v;
      c[o + 3] = this.pal[mat]![3];
      this.m[k] = mat;
      return;
    }
    z[k]! += (t - z[k]!) * a;
    c[o]! += (alb[p]! * v - c[o]!) * a;
    c[o + 1]! += (alb[p + 1]! * v - c[o + 1]!) * a;
    c[o + 2]! += (alb[p + 2]! * v - c[o + 2]!) * a;
    c[o + 3]! += (this.pal[mat]![3] - c[o + 3]!) * a;
    if (a > 0.5) this.m[k] = mat;
  }

  // 今置いている立体の値（Solid の形はまちまちなので、輪の中では同じ形の数の欄だけを読む＝速い）
  private s = { top: 0, bevel: 0.6, inv: 1, drop: 0, facet: false, dome: 0, domeInv: 0, slope: 0, at: 0, cap: 1e9, wall: 1e9, floor: 0, mat: 0, floorMat: 0, v: 1, edge: 0, rim: 1 };
  private load(q: Solid): void {
    const s = this.s;
    s.bevel = q.bevel ?? 0.6;
    s.inv = 1 / Math.max(1e-6, s.bevel);
    s.drop = q.drop ?? s.bevel;
    s.facet = q.facet ?? false;
    s.top = q.z0 + q.h;
    s.dome = q.dome ?? 0;
    s.domeInv = 1 / (s.bevel * 3 + 1);
    s.slope = q.slope ?? 0;
    s.at = q.slopeAt ?? 0;
    s.cap = q.cap ?? 1e9;
    s.wall = q.wall ?? 1e9;
    s.floor = q.z0 + (q.floor ?? 0);
    s.mat = q.mat;
    s.floorMat = q.floorMat ?? q.mat;
    s.v = q.v ?? 1;
    s.edge = q.edge ?? 0;
    s.rim = Math.max(0.42, 0.75 / this.d);
  }
  /** sd は縁までの距離（内が正。単位。縁の画素では −0.5 画素まで） */
  private put(k: number, sd: number, y: number): void {
    const s = this.s;
    const a = sd * this.d + 0.5;
    let t = s.top;
    if (s.slope !== 0) {
      t += (y - s.at) * s.slope;
      if (t > s.cap) t = s.cap;
    }
    if (sd < s.bevel) {
      const q = 1 - (sd > 0 ? sd : 0) * s.inv;
      t -= s.drop * (s.facet ? q : q * q);
    }
    if (s.dome !== 0) {
      const q = sd * s.domeInv;
      t += s.dome * (q < 1 ? (q > 0 ? q : 0) : 1);
    }
    if (sd > s.wall - 0.5 / this.d) {
      // 壁の内（銃座の中・煙突の口）: 壁と床の境も混ぜる。床は下の物より低くてよい
      const b = (sd - s.wall) * this.d + 0.5;
      if (b < 1 && t > this.z[k]!) this.set(k, t, s.mat, s.v);
      this.set(k, s.floor, s.floorMat, s.v, b);
      return;
    }
    if (t <= this.z[k]!) return;
    let v = s.v;
    if (s.edge !== 0) {
      const q = 1 - Math.abs(sd - s.bevel - s.rim * 0.4) / s.rim;
      if (q > 0) v *= 1 + s.edge * q;
    }
    this.set(k, t, s.mat, v, a);
  }

  /** 凸の多角形の柱（点は [x, y]。どちら回りでもよい） */
  prism(pts: readonly (readonly [number, number])[], q: Solid): void {
    this.load(q);
    const n = pts.length;
    let area = 0;
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (let i = 0; i < n; i++) {
      const [ax, ay] = pts[i]!;
      const [bx, by] = pts[(i + 1) % n]!;
      area += ax * by - bx * ay;
      if (ax < x0) x0 = ax;
      if (ax > x1) x1 = ax;
      if (ay < y0) y0 = ay;
      if (ay > y1) y1 = ay;
    }
    const sg = area > 0 ? 1 : -1;
    const nx = new Float32Array(n);
    const ny = new Float32Array(n);
    const nc = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const [ax, ay] = pts[i]!;
      const [bx, by] = pts[(i + 1) % n]!;
      const l = Math.hypot(bx - ax, by - ay) || 1;
      nx[i] = (sg * -(by - ay)) / l;
      ny[i] = (sg * (bx - ax)) / l;
      nc[i] = nx[i]! * ax + ny[i]! * ay;
    }
    const out = -0.499 / this.d;
    const [i0, i1, j0, j1] = this.box(x0, x1, y0, y1);
    for (let j = j0; j < j1; j++) {
      const y = (j + 0.5 - this.pad) / this.d;
      for (let i = i0; i < i1; i++) {
        const x = (i + 0.5 - this.pad) / this.d;
        let sd = Infinity;
        for (let e = 0; e < n; e++) {
          const r = nx[e]! * x + ny[e]! * y - nc[e]!;
          if (r < sd) sd = r;
          if (sd < out) break;
        }
        if (sd >= out) this.put(j * this.w + i, sd, y);
      }
    }
  }

  /** 箱（中心・幅・長さ・度）。角は落とす（cut） */
  block(cx: number, cy: number, w: number, l: number, q: Solid, ang = 0, cut = 0): void {
    const [a, b] = [w / 2, l / 2];
    const e = Math.min(cut, a * 0.9, b * 0.9);
    const r = (ang * Math.PI) / 180;
    const [co, si] = [Math.cos(r), Math.sin(r)];
    const loc: [number, number][] = e > 0
      ? [[-a + e, -b], [a - e, -b], [a, -b + e], [a, b - e], [a - e, b], [-a + e, b], [-a, b - e], [-a, -b + e]]
      : [[-a, -b], [a, -b], [a, b], [-a, b]];
    this.prism(loc.map(([u, v]) => [cx + u * co - v * si, cy + u * si + v * co] as [number, number]), q);
  }

  /** 楕円の柱 */
  disc(cx: number, cy: number, rx: number, ry: number, q: Solid): void {
    this.load(q);
    const [i0, i1, j0, j1] = this.box(cx - rx, cx + rx, cy - ry, cy + ry);
    const rm = Math.min(rx, ry);
    const out = 1 + 0.499 / (this.d * rm);
    const lim = out * out;
    for (let j = j0; j < j1; j++) {
      const y = (j + 0.5 - this.pad) / this.d;
      const v = (y - cy) / ry;
      for (let i = i0; i < i1; i++) {
        const u = ((i + 0.5 - this.pad) / this.d - cx) / rx;
        const e = u * u + v * v;
        if (e > lim) continue;
        this.put(j * this.w + i, (1 - Math.sqrt(e)) * rm, y);
      }
    }
  }

  /** 横に寝た筒（砲身・管・マストの桁）: 両端の半径 r0 → r1・軸の高さ z0 → z1 */
  rod(x0: number, y0: number, x1: number, y1: number, r0: number, r1: number, z0: number, z1: number, mat: number, v = 1): void {
    const [dx, dy] = [x1 - x0, y1 - y0];
    const l2 = dx * dx + dy * dy || 1e-6;
    const r = Math.max(r0, r1) + 0.5 / this.d;
    const [i0, i1, j0, j1] = this.box(Math.min(x0, x1) - r, Math.max(x0, x1) + r, Math.min(y0, y1) - r, Math.max(y0, y1) + r);
    for (let j = j0; j < j1; j++) {
      const y = (j + 0.5 - this.pad) / this.d;
      for (let i = i0; i < i1; i++) {
        const x = (i + 0.5 - this.pad) / this.d;
        const t = Math.min(1, Math.max(0, ((x - x0) * dx + (y - y0) * dy) / l2));
        const [ex, ey] = [x - x0 - dx * t, y - y0 - dy * t];
        const e = Math.sqrt(ex * ex + ey * ey);
        const rr = r0 + (r1 - r0) * t;
        const a = (rr - e) * this.d + 0.5;
        if (a <= 0) continue;
        const top = z0 + (z1 - z0) * t + (e < rr ? Math.sqrt(rr * rr - e * e) : 0);
        const k = j * this.w + i;
        if (top > this.z[k]!) this.set(k, top, mat, v, a);
      }
    }
  }

  /** 線の模様（板の継ぎ目・手すり・錆の筋）: 明るさに mul を掛け、高さを dz だけ動かす。only は掛ける素材（省けば全部）。細い線は濃さで薄める。mat を渡せば素材も替える（窓の灯） */
  line(x0: number, y0: number, x1: number, y1: number, w: number, mul: number, dz = 0, only = -1, fade = false, mat = -1): void {
    const [dx, dy] = [x1 - x0, y1 - y0];
    const l2 = dx * dx + dy * dy || 1e-6;
    const hw = w / 2;
    const aa = 0.5 / this.d;
    const r = hw + aa;
    const [i0, i1, j0, j1] = this.box(Math.min(x0, x1) - r, Math.max(x0, x1) + r, Math.min(y0, y1) - r, Math.max(y0, y1) + r);
    for (let j = j0; j < j1; j++) {
      const y = (j + 0.5 - this.pad) / this.d;
      for (let i = i0; i < i1; i++) {
        const k = j * this.w + i;
        if (this.m[k] === 0 || (only >= 0 && this.m[k] !== only)) continue;
        const x = (i + 0.5 - this.pad) / this.d;
        const t = Math.min(1, Math.max(0, ((x - x0) * dx + (y - y0) * dy) / l2));
        const e = Math.hypot(x - x0 - dx * t, y - y0 - dy * t);
        let a = Math.min(1, Math.max(0, (r - e) / (2 * aa))) * Math.min(1, w * this.d);
        if (fade) a *= 1 - t;
        if (a <= 0) continue;
        if (mat >= 0) this.set(k, this.z[k]! + dz, mat, mul, a);
        else {
          this.shade(k, 1 + (mul - 1) * a);
          this.z[k]! += dz * a;
        }
      }
    }
  }

  /** やわらかい染み（煤・水の跡） */
  stain(cx: number, cy: number, rx: number, ry: number, mul: number, only = -1): void {
    const [i0, i1, j0, j1] = this.box(cx - rx, cx + rx, cy - ry, cy + ry);
    for (let j = j0; j < j1; j++) {
      const v = ((j + 0.5 - this.pad) / this.d - cy) / ry;
      for (let i = i0; i < i1; i++) {
        const k = j * this.w + i;
        if (this.m[k] === 0 || (only >= 0 && this.m[k] !== only)) continue;
        const u = ((i + 0.5 - this.pad) / this.d - cx) / rx;
        const q = 1 - (u * u + v * v);
        if (q > 0) this.shade(k, 1 + (mul - 1) * q * q);
      }
    }
  }
  private shade(k: number, f: number): void {
    const o = k * 4;
    this.c[o]! *= f;
    this.c[o + 1]! *= f;
    this.c[o + 2]! *= f;
  }

  private box(x0: number, x1: number, y0: number, y1: number): [number, number, number, number] {
    return [
      Math.max(0, Math.floor(this.px(x0)) - 1), Math.min(this.w, Math.ceil(this.px(x1)) + 2),
      Math.max(0, Math.floor(this.px(y0)) - 1), Math.min(this.h, Math.ceil(this.px(y1)) + 2),
    ];
  }
}
