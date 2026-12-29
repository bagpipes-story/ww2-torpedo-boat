// ドックの上の物（v0.13.17 IP1。jp_03。Phaser に依らない）: 巻き上げ小屋・起重機・燃料のドラム缶・魚雷の台車・偽装の網・材木・箱・修理小屋・石段・係船柱・防舷材。置き場と種類は config/evac-dock-art-config の DOCKS（物は想定）。
// 高さのある物は岩の紙へ置き（光と影は紙が付ける）、綱と起重機の腕（宙にある細い物）は光の後に線で引き、影を右下へずらして落とす。
import { APRON_Z, DOCK_COLOR as C, NET_COLOR as N, PORTAL, QUAY_COPE_M, QUAY_FRONT_M, type DockSpec } from '../config/evac-dock-art-config';
import { EVAC_RAMP_W_M } from '../config/evac-config';
import { PIECE_SHADOW_RGB } from '../config/land-kit-config';
import type { LandRgb } from '../config/land-palette-config';
import { MOON_DIR } from '../config/relief-art-config';
import type { SeededRng } from '../core/rng';
import type { RockSheet } from './evac-rock';
import { clamp01, lerp, smooth } from './land-noise';

const W = EVAC_RAMP_W_M / 2;

/** 向き deg の四角（長さ L・幅 B）の中を u（長い向き −L/2〜L/2）・v で塗る */
function* turned(sh: RockSheet, x: number, y: number, deg: number, L: number, B: number, f: (u: number, v: number, o: number, a: number) => void): Generator<void> {
  const c = Math.cos((deg * Math.PI) / 180), s = Math.sin((deg * Math.PI) / 180), ex = (Math.abs(c) * L + Math.abs(s) * B) / 2 + 1, ey = (Math.abs(s) * L + Math.abs(c) * B) / 2 + 1;
  yield* sh.each(x - ex, y - ey, x + ex, y + ey, (px, py, o) => {
    const dx = px - x, dy = py - y, u = dx * c + dy * s, v = -dx * s + dy * c, e = Math.min(L / 2 - Math.abs(u), B / 2 - Math.abs(v));
    if (e > -0.5) f(u, v, o, clamp01(e * sh.s + 0.5));
  });
}
/** 宙の線（綱・起重機の腕）: 幅 w m */
function line(sh: RockSheet, ax: number, ay: number, bx: number, by: number, w: number, c: LandRgb, a: number, l = 1): void {
  const { s, x0, y0 } = sh, L = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / L, uy = (by - ay) / L, r = w / 2 + 1 / s, col: LandRgb = [c[0] * l, c[1] * l, c[2] * l];
  const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - r - x0) * s)), i1 = Math.min(sh.w - 1, Math.ceil((Math.max(ax, bx) + r - x0) * s)), j0 = Math.max(0, Math.floor((Math.min(ay, by) - r - y0) * s)), j1 = Math.min(sh.h - 1, Math.ceil((Math.max(ay, by) + r - y0) * s));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const px = x0 + (i + 0.5) / s - ax, py = y0 + (j + 0.5) / s - ay, t = Math.max(0, Math.min(L, px * ux + py * uy)), d = Math.hypot(px - ux * t, py - uy * t);
    sh.over(j * sh.w + i, col, a * clamp01((w / 2 - d) * s + 0.5));
  }
}
/** 高さ z の物の影のずれ */
const SX = -MOON_DIR[0] / MOON_DIR[2], SY = -MOON_DIR[1] / MOON_DIR[2];

/** 波板の屋根の小屋（棟は長い向き） */
function* hut(sh: RockSheet, x: number, y: number, deg: number, L: number, B: number, roof: LandRgb, z: number): Generator<void> {
  yield* turned(sh, x, y, deg, L, B, (u, v, o, a) => {
    const rib = (((u + 90) % 2) + 2) % 2 < 0.9, f = sh.fine.at(u + x, v + y), q = smooth(0.55, 0.8, sh.soft.at(u * 2 + x, v + y)), l = (rib ? 0.88 : 1.04) * (0.92 + 0.16 * f) * (Math.abs(v) < 0.6 ? 1.12 : 1);
    sh.put(o, APRON_Z + z + 3.4 * (1 - Math.abs(v) / (B / 2)), a, lerp(roof[0], C.rust[0], q) * l, lerp(roof[1], C.rust[1], q) * l, lerp(roof[2], C.rust[2], q) * l);
  });
}
/** 丸い物 1 つ（ドラム缶・係船柱・綱を巻いた胴） */
function* disc(sh: RockSheet, x: number, y: number, r: number, z: number, c: LandRgb, rim = 0.75): Generator<void> {
  yield* sh.each(x - r - 1, y - r - 1, x + r + 1, y + r + 1, (px, py, o) => {
    const d = Math.hypot(px - x, py - y), l = d > r * 0.72 ? rim : 1.08;
    sh.put(o, z, clamp01((r - d) * sh.s + 0.5), c[0] * l, c[1] * l, c[2] * l);
  });
}
/** 魚雷 1 本（頭は真ちゅう色）と受け台 */
function* torpedo(sh: RockSheet, x: number, y: number, deg: number): Generator<void> {
  yield* turned(sh, x, y, deg, 17, 2.2, (u, v, o, a) => {
    const nose = smooth(8.5, 5.4, Math.abs(u)), r = 1.1 * (0.45 + 0.55 * nose), c = u > 4.6 ? C.brass : C.torp, l = u < -6.6 ? 0.7 : 1.05;
    sh.put(o, APRON_Z + 3 + Math.sqrt(Math.max(0, r * r - v * v)) * 1.4, a * clamp01((r - Math.abs(v)) * sh.s + 0.6), c[0] * l, c[1] * l, c[2] * l);
  });
}

/** 光の前に置く物 */
export function* dockProps(sh: RockSheet, d: DockSpec, rng: SeededRng): Generator<void> {
  yield* quayFittings(sh, d);
  for (const [kind, x, y, deg = 0, p = 0, q = 0] of d.props) {
    if (kind === 'winch') {
      yield* hut(sh, x, y + 4, deg, 22, 14, C.roof, 5);
      const side = x < 0 ? 1 : -1;
      yield* turned(sh, x + side * 16, y - 3, 0, 9, 9, (_u, _v, o, a) => sh.put(o, APRON_Z + 0.8, a, C.wall[0], C.wall[1], C.wall[2])); // 胴の台
      yield* turned(sh, x + side * 16, y - 3, 0, 5.4, 6.6, (u, v, o, a) => { const l = Math.abs(v) > 2.6 ? 0.8 : (((v + 9) % 1.2) < 0.55 ? 1.9 : 1.4); sh.put(o, APRON_Z + 2 + 1.8 * Math.sqrt(Math.max(0, 1 - (u / 2.8) ** 2)), a, C.iron[0] * l, C.iron[1] * l, C.iron[2] * l); });
    } else if (kind === 'shed') yield* hut(sh, x, y, deg, p * 2, q * 2, C.rust, 6);
    else if (kind === 'crane') {
      yield* disc(sh, x, y, 5.6, APRON_Z + 1.2, C.wall, 0.86);
      yield* turned(sh, x - 2.4 * Math.cos((deg * Math.PI) / 180), y - 2.4 * Math.sin((deg * Math.PI) / 180), deg, 9, 6, (u, _v, o, a) => { const l = u < -2 ? 0.8 : 1; sh.put(o, APRON_Z + 6, a, C.steel[0] * l, C.steel[1] * l, C.steel[2] * l); });
    } else if (kind === 'drums') for (let i = 0; i < p; i++) for (let j = 0; j < q; j++) {
      if (rng.next() > 0.1) yield* disc(sh, x + (i - (p - 1) / 2) * 3.7, y + (j - (q - 1) / 2) * 3.7, 1.75, APRON_Z + 3, i % 3 === 1 ? C.rust : C.drum, 0.7);
    } else if (kind === 'torps') {
      for (const v of [-6, 6]) yield* turned(sh, x + v, y, deg + 90, 12, 1.6, (_u, _v, o, a) => sh.put(o, APRON_Z + 1.6, a, C.tie[0], C.tie[1], C.tie[2]));
      for (const v of [-4, 0, 4]) yield* torpedo(sh, x, y + v, deg);
    } else if (kind === 'timber') for (let k = -2; k <= 2; k++) { const l = 0.85 + 0.3 * rng.next(), z = APRON_Z + 1.6 + (k === 0 ? 0.8 : 0); yield* turned(sh, x + (deg ? k * 2 : rng.nextRange(-1, 1)), y + (deg ? rng.nextRange(-1, 1) : k * 2), deg, 16, 1.7, (_u, _v, o, a) => sh.put(o, z, a, C.timber[0] * l, C.timber[1] * l, C.timber[2] * l)); }
    else if (kind === 'crates') for (const [dx, dy, z] of [[-3, -2, 3], [2.4, -2.4, 3], [-0.6, 2.6, 3], [-2.8, -1.8, 5.4]] as const) yield* turned(sh, x + dx, y + dy, 0, 4.6, 4.2, (u, v, o, a) => { const l = Math.abs(u) > 1.7 || Math.abs(v) > 1.5 ? 0.82 : 1.02; sh.put(o, APRON_Z + z, a, C.timber[0] * l, C.timber[1] * l, C.timber[2] * l); });
  }
  if (d.net) yield* net(sh, d.net);
}
/** 崖に垂らした偽装の網: 4 つの角の間に張り、縁は支えの間でたるむ。まだらの布切れ・斜めの網の目・縁の綱・角の支柱 */
function* net(sh: RockSheet, p: NonNullable<DockSpec['net']>): Generator<void> {
  const xs = p.map((v) => v[0]), ys = p.map((v) => v[1]), mesh = (v: number): number => Math.abs((((v % 4) + 4) % 4) - 2), Z = 27;
  yield* sh.each(Math.min(...xs) - 2, Math.min(...ys) - 2, Math.max(...xs) + 2, Math.max(...ys) + 2, (x, y, o) => {
    let e = 99;
    for (let i = 0; i < 4; i++) {
      const [ax, ay] = p[i]!, [bx, by] = p[(i + 1) & 3]!, ex = bx - ax, ey = by - ay, l = Math.hypot(ex, ey), u = ((x - ax) * ex + (y - ay) * ey) / l;
      e = Math.min(e, ((y - ay) * ex - (x - ax) * ey) / l - 2.6 * Math.sin(Math.PI * clamp01(u / l) * Math.max(1, Math.round(l / 15))) ** 2);
    }
    const k = clamp01(e * sh.s + 0.5);
    if (k <= 0) return;
    const m = sh.soft.at(x * 1.9, y * 1.9), f = sh.fine.at(x, y), v = m + 0.22 * (f - 0.5), c = v > 0.62 ? N.c : v > 0.44 ? N.a : N.b, l = (0.84 + 0.3 * f) * (1 - 0.3 * smooth(0.55, 0.15, Math.min(mesh(x + y), mesh(x - y)))), r = 0.9 * smooth(1.3, 0.7, e);
    sh.put(o, Z + 1.2 * smooth(0, 7, e) + 0.9 * (m - 0.5) + 0.35 * (f - 0.5), k * 0.97, lerp(c[0] * l, N.rope[0], r), lerp(c[1] * l, N.rope[1], r), lerp(c[2] * l, N.rope[2], r));
  });
  for (const [x, y] of p) yield* disc(sh, x, y, 1.2, Z + 3, C.timber);
}
/** 岸壁の前の面: 防舷材・係船柱・石段 */
function* quayFittings(sh: RockSheet, d: DockSpec): Generator<void> {
  const stairs = d.props.filter((p) => p[0] === 'stairs').map((p) => p[1]), F = QUAY_FRONT_M;
  for (const x of stairs) yield* sh.each(x - 7, F, x + 7, F + 11, (px, py, o) => {
    const wall = Math.abs(px - x) > 5.4, k = Math.floor((py - F) / 2.2), l = 0.72 + 0.08 * k;
    if (wall) return;
    const q = o * 3, z = 0.4 + 0.8 * k - ((py - F) % 2.2 < 0.5 ? 0.5 : 0);
    sh.ht[o] = z; sh.rgb[q] = C.cope[0] * l; sh.rgb[q + 1] = C.cope[1] * l; sh.rgb[q + 2] = C.cope[2] * l; // 笠石を掘り下げる
  });
  const clear = (x: number, r: number): boolean => Math.abs(x) > W + r && x > d.x0 + 3 && x < d.x1 - 3 && stairs.every((q) => Math.abs(x - q) > 6 + r);
  for (let x = -96; x <= 96; x += 8) if (clear(x, 3)) yield* turned(sh, x, F - 0.8, 0, 2.4, 2.4, (_u, _v, o, a) => sh.put(o, 3.4, a, C.fender[0], C.fender[1], C.fender[2]));
  for (let x = -92; x <= 92; x += 16) if (clear(x, 4)) yield* disc(sh, x, F + QUAY_COPE_M / 2 + 1.4, 1.35, APRON_Z + 2.6, C.iron, 0.8);
}

/** 光の後に引く綱と起重機の腕 */
export function* dockRigging(sh: RockSheet, d: DockSpec): Generator<void> {
  for (const [kind, x, y, deg = 0] of d.props) {
    if (kind === 'winch') { // 胴 → 口の梁の柱の滑車
      const s = x < 0 ? -1 : 1, ax = x - s * 18, bx = s * (PORTAL.inX + PORTAL.ring - 0.6), by = (PORTAL.lip[0] + PORTAL.lip[1]) / 2;
      line(sh, ax + 1, y - 2, bx + 1, by + 1, 0.9, PIECE_SHADOW_RGB, 0.5);
      line(sh, ax, y - 3, bx, by, 0.8, C.cable, 0.95, 1.1);
      line(sh, bx, by, bx + 0.1, by, 2.6, C.iron, 1);
    } else if (kind === 'crane') {
      const c = Math.cos((deg * Math.PI) / 180), s = Math.sin((deg * Math.PI) / 180), L = 31, z = 9, nx = -s, ny = c;
      const jib = (k: number, w: number): void => { // k 0 影・1 腕
        const ox = k ? 0 : SX * z, oy = k ? 0 : SY * z, col = k ? C.steel : PIECE_SHADOW_RGB, a = k ? 1 : 0.42;
        const at = (t: number, v: number): [number, number] => [x + c * t + nx * v + ox * (0.5 + t / L / 2), y + s * t + ny * v + oy * (0.5 + t / L / 2)];
        const seg = (t0: number, v0: number, t1: number, v1: number, l: number): void => { const p = at(t0, v0), q = at(t1, v1); line(sh, p[0], p[1], q[0], q[1], w, col, a, l); };
        for (let t = 2, i = 0; t < L - 4; t += 3.6, i++) seg(t, i % 2 ? 2 : -2, t + 3.6, i % 2 ? -1.8 : 1.8, 0.72);
        seg(1, -2.2, L, -0.7, 1.12); seg(1, 2.2, L, 0.7, 0.86);
        const e = at(L, 0);
        if (k) { line(sh, e[0], e[1], e[0] + 0.1, e[1], 3, C.iron, 1); line(sh, e[0], e[1], e[0] + 0.1, e[1], 1.4, C.brass, 1); }
      };
      jib(0, 1.7);
      jib(1, 1.6);
    }
  }
  yield;
}
