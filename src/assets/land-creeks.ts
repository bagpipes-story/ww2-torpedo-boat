// マングローブの沼の入り組んだ水路（v0.13.17。アランデル島）: ゆるい乱れの等しい高さの線をたどる、つながった細い暗い水。岸の際（land-edge-swamp）と沼の林（land-veg-swamp）が同じ線を読む＝木は水路の上に立たない。
// 岸ごとに 1 回、格子に解く（connectCreeks。LandZones.make が呼ぶ）: ① 線からの距離 m（乱れの値を、その場の傾きで割る＝乱れの平らな所でも幅がそろう。入れる広い湾に見えない）
// ② 海から水路を伝って届く所（つながっていない切れ端は描かない＝林の中の青い点に見える）。
import { LandGrid } from './land-grid';
import { Noise2, smooth } from './land-noise';
import type { LandZones } from './land-zones';

/** 水路の [細かさ m, 奥へ続く m]・半分の幅 m [岸の近く, 河口で足す分] */
const CREEK_M: readonly [number, number] = [112, 190];
const HALF_M: readonly [number, number] = [9.5, 2];
/** 木を置かない水路の濃さ */
export const CREEK_WET = 0.3;
const GRID_M = 4;
/** 線からの距離の上限 m（格子の補間が暴れない） */
const FAR_M = 60;
interface Creeks { readonly away: LandGrid; readonly joined: LandGrid }
const made = new WeakMap<LandZones, Creeks>();
/** 下の海が透けなくなる奥行き m（ここより奥は泥の底の見える浅い水＝海に見えない・波も立たない） */
export const creekHole = (d: number): number => 1 - smooth(6, 26, d);

/** 水路の中 1 〜 外 0。奥ほど細い */
function line(z: LandZones, away: LandGrid, x: number, d: number): number {
  if (d > CREEK_M[1] + 30) return 0;
  const f = z.inland(x, d), w = HALF_M[0] * smooth(CREEK_M[1], 36, f) + HALF_M[1] * smooth(34, 4, f); // 河口は少し広がる（海との間に細い切れ端を残さない）
  return w <= 0.7 ? 0 : smooth(w, w * 0.55, away.at(x, d));
}
export function creekAt(z: LandZones, x: number, d: number): number {
  const c = made.get(z);
  if (!c) return 0;
  const v = line(z, c.away, x, d);
  return v > 0 ? v * smooth(0.2, 0.6, c.joined.at(x, d)) : 0;
}

/** 線からの距離の格子（格子の向きが見えないように、横と奥を互いに曲げた乱れ） */
function* distances(z: LandZones): Generator<void, LandGrid> {
  const { period: P, seed } = z.plan.shore, a = new Noise2(seed + 95, P, 150), b = new Noise2(seed + 96, P, 74), k = 150 / CREEK_M[0];
  const nx = Math.round(P / GRID_M), nd = Math.ceil((CREEK_M[1] + 40) / GRID_M) + 2, g = new LandGrid(nx, nd, GRID_M, 0), out = new LandGrid(nx, nd, GRID_M, 0);
  yield;
  for (let j = 0; j < nd; j++) {
    const d = j * GRID_M;
    for (let i = 0; i < nx; i++) {
      const x = i * GRID_M, u = 120 * (b.at(x, d + 500) - 0.5), v = 120 * (b.at(x + 1700, d) - 0.5);
      g.v[j * nx + i] = a.at(x + u + 0.7 * d, (d + v) * k + 40) - 0.5;
    }
    yield;
  }
  for (let j = 0; j < nd; j++) {
    const up = Math.max(0, j - 1) * nx, low = Math.min(nd - 1, j + 1) * nx, tall = (low - up) / nx;
    for (let i = 0; i < nx; i++) {
      const o = j * nx, l = (i + nx - 1) % nx, r = (i + 1) % nx;
      const gx = (g.v[o + r]! - g.v[o + l]!) / (2 * GRID_M), gd = (g.v[low + i]! - g.v[up + i]!) / (tall * GRID_M);
      out.v[o + i] = Math.min(FAR_M, Math.abs(g.v[o + i]!) / Math.max(1e-5, Math.sqrt(gx * gx + gd * gd)));
    }
    if (j % 12 === 11) yield;
  }
  return out;
}

/** 海から水路を伝って届く所（格子の 1 つぶん広げる）を覚える */
export function* connectCreeks(z: LandZones): Generator<void> {
  const away = yield* distances(z), { period: P } = z.plan.shore, nx = Math.round(P / GRID_M), nd = Math.ceil((CREEK_M[1] + 40) / GRID_M), N = nx * nd;
  const wet = new Uint8Array(N), wide = new Uint8Array(N), seen = new Uint8Array(N), queue = new Int32Array(N), near = new Int32Array(4);
  let n = 0;
  const add = (o: number): void => { seen[o] = 1; queue[n++] = o; };
  for (let j = 0; j < nd; j++) {
    for (let i = 0; i < nx; i++) {
      const x = i * GRID_M, d = j * GRID_M, o = j * nx + i;
      if (z.plan.dist.at(x, d) < 0) { wet[o] = 1; add(o); } else if (line(z, away, x, d) > 0.5) wet[o] = 1;
    }
    if (j % 3 === 2) yield;
  }
  const beside = (o: number): void => { const i = o % nx, j = (o - i) / nx; near[0] = j * nx + ((i + 1) % nx); near[1] = j * nx + ((i + nx - 1) % nx); near[2] = j > 0 ? o - nx : o; near[3] = j < nd - 1 ? o + nx : o; };
  for (let o = 0; o < N; o++) if (wet[o]) { beside(o); wide[o] = wet[near[0]!]! & wet[near[1]!]! & wet[near[2]!]! & wet[near[3]!]!; } // 木の枝の下に隠れる細い所は、つながりと見ない
  yield;
  for (let k = 0; k < n; k++) {
    beside(queue[k]!);
    for (let q = 0; q < 4; q++) if (wide[near[q]!] && !seen[near[q]!]) add(near[q]!);
    if (k % 20000 === 19999) yield;
  }
  yield;
  for (let r = 0, a = 0; r < 2; r++) for (const end = n; a < end; a++) { // 広い所の縁と、口の細い先
    beside(queue[a]!);
    for (let q = 0; q < 4; q++) if (wet[near[q]!] && !seen[near[q]!]) add(near[q]!);
  }
  yield;
  const g = new LandGrid(nx, nd, GRID_M, 0);
  for (let k = 0; k < n; k++) {
    const o = queue[k]!, i = o % nx, j = (o - i) / nx;
    for (let v = Math.max(0, j - 1); v <= Math.min(nd - 1, j + 1); v++) for (let u = -1; u <= 1; u++) g.v[v * nx + ((i + u + nx) % nx)] = 1;
  }
  made.set(z, { away, joined: g });
  yield;
}
