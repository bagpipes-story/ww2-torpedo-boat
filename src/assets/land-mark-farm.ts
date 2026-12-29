// 目印: ノルマンディーの石造りの農家（v 0。コの字の切り妻と中庭・菜園・干し草）と、教会のある村（v 1。十字路のまわりの家並みと裏の庭。道そのものは畑の地の絵 assets/land-bocage が引く）。
// 置き場所と形は想定。教会の塔は四角い石の塔。人も旗も描かない。
import type { LandRgb } from '../config/land-palette-config';
import type { LandMarkArt } from './land-mark';
import type { LandSheet } from './land-sheet';

const SLATE: LandRgb = [112, 118, 128];
const SLATE_B: LandRgb = [128, 130, 134];
const TILE: LandRgb = [160, 112, 84];
const THATCH: LandRgb = [150, 132, 94];
const YARD: LandRgb = [176, 162, 130];
const STONE: LandRgb = [172, 166, 148];
const HAY: LandRgb = [190, 172, 112];
const GARDEN: LandRgb = [118, 108, 74];
const GREEN: LandRgb = [122, 142, 78];
const HEDGE: LandRgb = [82, 104, 52];

type At = (u: number, v: number) => [number, number];
const frame = (x: number, y: number, k: number, deg: number): At => {
  const a = (deg * Math.PI) / 180, [c, s] = [Math.cos(a), Math.sin(a)];
  return (u, v) => [x + (u * c - v * s) * k, y + (u * s + v * c) * k];
};
/** 切り妻の家 1 軒: 軒の下の石の壁が少しのぞき、端に煙突 */
function house(s: LandSheet, x: number, y: number, len: number, wid: number, deg: number, eave: number, roof: LandRgb): void {
  const at = frame(x, y, 1, deg);
  s.slab(x, y, len + 1.4, wid + 1.4, deg, eave - 0.6, STONE);
  s.gable(x, y, len, wid, deg, eave, eave + wid * 0.38, roof);
  const [cx, cy] = at(len / 2 - 1.4, 0);
  s.slab(cx, cy, 1.8, 2.4, deg, eave + wid * 0.38 + 2, STONE);
}
function court(s: LandSheet, x: number, y: number, k: number, deg: number, roof: LandRgb): void {
  const at = frame(x, y, k, deg), other = roof === TILE ? SLATE : TILE;
  s.yard(x, y, 20 * k, 16 * k, YARD, 5 * k, 0.85);
  const put = (u: number, v: number, len: number, wid: number, turn: number, eave: number, c: LandRgb): void => { const [px, py] = at(u, v); house(s, px, py, len * k, wid * k, deg + turn, eave, c); };
  put(0, -12, 27, 8.4, 0, 5, roof);
  put(-15, 3, 19, 7.6, 90, 4, other);
  put(15, 5, 15, 7, 90, 3.6, THATCH);
  const [gx, gy] = at(-1, 24);
  s.yard(gx, gy, 15 * k, 6 * k, GARDEN, 2.5, 0.75); // 菜園と、囲む低い垣
  const c = [[-17, 31], [-17, 17], [15, 17], [15, 31]].map(([u, v]) => at(u!, v!));
  s.path([...c, c[0]!], 0.9, 2.2, HEDGE, 0.8);
}

export const FARM: LandMarkArt = {
  reach: (m) => [m.rM * 1.15, m.rM * 1.15],
  clear: (m, dx, dd) => Math.hypot(dx, dd) < m.rM * (m.v === 1 ? 0.88 : 0.76),
  pieces: ['elm'],
  draw: (s, m, sign) => {
    const deg = m.rot ?? 0, { rng } = s;
    if (m.v !== 1) {
      court(s, 0, 0, m.rM / 42, deg, m.x % 20 === 10 ? TILE : SLATE);
      const at = frame(0, 0, m.rM / 42, deg);
      for (const [u, v] of [[25, -6], [28, 3]]) { const [x, y] = at(u! + rng.nextRange(-1, 1), v!); s.mound(x, y, 4.2, 4.4, HAY); }
      return;
    }
    // 十字路 (0, 0): 縦の道は奥へ 1 m で 0.16 m 左へ・左の道は上がり、右の道も上がる（config/land-bocage-config の still と blocks の線）
    const R = m.rM, up = -sign;
    const street = (t: number): [number, number, number] => (t < 0 ? [t, up * -t * 0.147, (up * -0.147 * 180) / Math.PI] : [t, up * t * 0.116, (up * 0.116 * 180) / Math.PI]);
    s.yard(4, -up * 3, 17, 10, YARD, 5, 0.9); // 広場
    // 教会: 身廊・内陣・四角い塔。草の境内と石の塀
    const [kx, ky] = [-34, up * 40];
    s.yard(kx, ky, 31, 19, GREEN, 4, 0.95);
    s.path([[kx - 30, ky + 16], [kx - 30, ky - 17], [kx + 30, ky - 17], [kx + 30, ky + 16], [kx - 30, ky + 16]], 0.8, 1.6, STONE, 0.7);
    s.slab(kx + 1, ky, 31, 12.4, 0, 7, STONE);
    s.gable(kx + 1, ky, 30, 11, 0, 8, 13, SLATE);
    s.gable(kx + 19, ky, 10, 8, 0, 6, 9.4, SLATE_B);
    s.gable(kx + 4, ky, 21, 9, 90, 7, 11, SLATE_B);
    s.slab(kx - 17, ky, 11, 11, 0, 21, STONE);
    s.gable(kx - 17, ky, 6.6, 6.6, 0, 21, 24, SLATE_B);
    // 道に沿う家並み（表の道にそろい、裏に庭）
    for (let t = -R * 0.86, k = 0; t < R * 0.9; k++) {
      const L = rng.nextRange(12, 19), roofs = [SLATE, TILE, SLATE_B, SLATE, THATCH] as const;
      for (const side of [1, -1]) {
        const c = t + L / 2 + (side > 0 ? 0 : 5), [x, y, a] = street(c);
        if (Math.abs(c) < 13 || (side === 1 && Math.abs(c - kx) < 34) || Math.abs(c) > R * 0.86 || rng.next() < 0.16) continue; // 広場と境内の前は空ける
        const w = rng.nextRange(7.4, 9), off = side * up * (7.5 + w / 2);
        s.yard(x, y + off + side * up * (w / 2 + 6), L * 0.5, 7, rng.next() < 0.5 ? GARDEN : GREEN, 2.5, 0.7);
        house(s, x, y + off, L, w, a, 4.4, roofs[(k * 3 + (side > 0 ? 0 : 2)) % 5]!);
      }
      t += L + rng.nextRange(3, 8);
    }
    for (const v of [24, 45, 66]) { // 奥へ続く道の両側
      const [w, L] = [rng.nextRange(7, 8.6), rng.nextRange(11, 15)], x = -0.16 * v;
      for (const q of [-1, 1]) if (rng.next() < 0.85) house(s, x + q * (8 + w / 2), -up * v, L, w, 90 + 9 * sign, 4.2, q > 0 ? TILE : SLATE);
    }
  },
  passes: (m) => [{ id: `farm-${Math.round(m.x)}`, layer: 2, cell: 12, jitter: 0.9, long: true, D: [6, 5000], rule: (x, d, _D, r) => {
    const q = Math.hypot(x - m.x, d - m.d) / (m.rM * (m.v === 1 ? 0.88 : 0.76));
    return q > 0.94 && q < 1.16 && d > m.d - m.rM * 0.4 && r.next() < 0.3 ? 'elm' : null;
  } }],
};
