// 船体の縁までの符号つきの距離（単位。内が正・外が負）の面: 縁をどの倍率でもなめらかに切る（段々にならない）・縁の帯・水際の暗がり・舷を洗う泡を、描画の側（systems/ship-light-shader）がこの 1 つの値から作る。
// 船体の近くは輪郭の式のまま（relief-hull の carveHull・多角形の艇は polyDistance）、離れた海の側は半分の細かさの格子で距離を伝えて埋める。Phaser に依らない。
import { scratch, type ReliefField } from './relief-field';
import { drain, type Steps } from './steps';

/** まだ分からない所の印 */
export const FAR = -99;

/** 1 枚分の距離の面（全部 FAR）。作業の配列を使い回す */
export function newDistance(F: ReliefField): Float32Array {
  const n = F.w * F.h;
  return scratch(2, n, false).fill(FAR, 0, n);
}

/** 凸の多角形（点は [x, y]。時計回り・反時計回りのどちらでも）の符号つきの距離を面の全部に（小さい艇・大発） */
export function polyDistance(F: ReliefField, pts: readonly (readonly [number, number])[], dist: Float32Array): void {
  const n = pts.length;
  let area = 0;
  const E = new Float64Array(n * 5); // 辺ごとの始点 x・y・向き x・y・長さの 2 乗の逆数
  for (let i = 0; i < n; i++) {
    const p = pts[i]!;
    const q = pts[(i + 1) % n]!;
    area += p[0] * q[1] - q[0] * p[1];
    const dx = q[0] - p[0];
    const dy = q[1] - p[1];
    E.set([p[0], p[1], dx, dy, 1 / (dx * dx + dy * dy || 1e-9)], i * 5);
  }
  const sg = area > 0 ? 1 : -1;
  for (let j = 0; j < F.h; j++) {
    const y = (j + 0.5 - F.pad) / F.d;
    for (let i = 0; i < F.w; i++) {
      const x = (i + 0.5 - F.pad) / F.d;
      let best = Infinity;
      let inside = true;
      for (let e = 0; e < n * 5; e += 5) {
        const dx = E[e + 2]!;
        const dy = E[e + 3]!;
        const px = x - E[e]!;
        const py = y - E[e + 1]!;
        if ((dx * py - dy * px) * sg < 0) inside = false;
        let t = (px * dx + py * dy) * E[e + 4]!;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const qx = px - dx * t;
        const qy = py - dy * t;
        const q = qx * qx + qy * qy;
        if (q < best) best = q;
      }
      dist[j * F.w + i] = inside ? Math.sqrt(best) : -Math.sqrt(best);
    }
  }
}

/** FAR の所を距離で埋める: 半分の細かさの格子で |勾配| = 1 を 4 方向に掃いて解き、なめらかに戻す */
export function fillDistance(F: ReliefField, dist: Float32Array): void {
  drain(fillDistanceSteps(F, dist));
}
/** 同じ事を、数 ms より短い切れに分けて */
export function* fillDistanceSteps(F: ReliefField, dist: Float32Array): Steps {
  const { w, h } = F;
  const sw = w >> 1;
  const sh = h >> 1;
  const step = 2 / F.d;
  const U = scratch(8, sw * sh, false);
  const fixed = new Uint8Array(sw * sh);
  for (let j = 0; j < sh; j++) {
    for (let i = 0; i < sw; i++) {
      const k = j * 2 * w + i * 2;
      const a = dist[k]!;
      const b = dist[k + 1]!;
      const c = dist[k + w]!;
      const e = dist[k + w + 1]!;
      const o = j * sw + i;
      if (a > FAR && b > FAR && c > FAR && e > FAR) {
        U[o] = -(a + b + c + e) / 4;
        fixed[o] = 1;
      } else U[o] = 1e3;
    }
  }
  for (let pass = 0; pass < 4; pass++) {
    const down = pass < 2;
    const right = pass % 2 === 0;
    for (let q = 0; q < sh; q++) {
      const j = down ? q : sh - 1 - q;
      for (let r = 0; r < sw; r++) {
        const i = right ? r : sw - 1 - r;
        const o = j * sw + i;
        if (fixed[o] === 1) continue;
        const l = i > 0 ? U[o - 1]! : 1e3;
        const g = i < sw - 1 ? U[o + 1]! : 1e3;
        const u = j > 0 ? U[o - sw]! : 1e3;
        const d = j < sh - 1 ? U[o + sw]! : 1e3;
        const a = l < g ? l : g;
        const b = u < d ? u : d;
        const s = a - b;
        const v = s >= step ? b + step : s <= -step ? a + step : (a + b + Math.sqrt(2 * step * step - s * s)) / 2;
        if (v < U[o]!) U[o] = v;
      }
    }
    yield;
  }
  for (let y = 0; y < h; y++) {
    const t = Math.min(sh - 1.001, Math.max(0, y / 2 - 0.25));
    const j0 = t | 0;
    const fv = t - j0;
    for (let x = 0; x < w; x++) {
      const k = y * w + x;
      if (dist[k]! > FAR) continue;
      const u = Math.min(sw - 1.001, Math.max(0, x / 2 - 0.25));
      const i0 = u | 0;
      const fu = u - i0;
      const o = j0 * sw + i0;
      const p = U[o]! + (U[o + 1]! - U[o]!) * fu;
      const q = U[o + sw]! + (U[o + sw + 1]! - U[o + sw]!) * fu;
      dist[k] = -(p + (q - p) * fv);
    }
    if (y % 200 === 199) yield;
  }
}

/** 1 行の、印の付いた画素までの距離の 2 乗（下から包む放物線。f は 0 か大きな値） */
function edt1(f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array): void {
  let k = 0;
  v[0] = 0;
  z[0] = -1e20;
  z[1] = 1e20;
  for (let q = 1; q < n; q++) {
    let s = (f[q]! + q * q - f[v[k]!]! - v[k]! * v[k]!) / (2 * q - 2 * v[k]!);
    while (s <= z[k]!) {
      k--;
      s = (f[q]! + q * q - f[v[k]!]! - v[k]! * v[k]!) / (2 * q - 2 * v[k]!);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = 1e20;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1]! < q) k++;
    const r = q - v[k]!;
    d[q] = r * r + f[v[k]!]!;
  }
}

/** 部品を重ねた形（機のように輪郭の式が無い物）の符号つきの距離を、素材のある画素から作る（面の全部。機 1 枚は 3 万画素ほど） */
export function maskDistance(F: ReliefField, dist: Float32Array): void {
  drain(maskDistanceSteps(F, dist));
}
export function* maskDistanceSteps(F: ReliefField, dist: Float32Array): Steps {
  const { w, h, m } = F;
  const n = Math.max(w, h);
  const [f, d, v, z] = [new Float64Array(n), new Float64Array(n), new Int32Array(n), new Float64Array(n + 1)];
  const g = new Float64Array(w * h);
  for (const side of [1, -1]) {
    // side 1: 外の画素までの距離（内が正）・−1: 船体の画素までの距離（外が負）
    for (let x = 0; x < w; x++) {
      for (let y = 0; y < h; y++) f[y] = (m[y * w + x] !== 0) === (side === 1) ? 1e12 : 0;
      edt1(f, h, d, v, z);
      for (let y = 0; y < h; y++) g[y * w + x] = d[y]!;
      if (x % 64 === 63) yield;
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) f[x] = g[y * w + x]!;
      edt1(f, w, d, v, z);
      for (let x = 0; x < w; x++) {
        const k = y * w + x;
        if ((m[k] !== 0) === (side === 1)) dist[k] = (side * (Math.sqrt(d[x]!) - 0.5)) / F.d;
      }
      if (y % 64 === 63) yield;
    }
  }
}
