// 沿岸砲のまわりの地面の絵の画素（Phaser に依らない・乱数なし）: 踏み固めた土・草のまだら・後ろへ続く道・爆弾の穴（すり鉢の影と盛り上がった縁と飛んだ土）・砲台の落とす影。縁は薄れて、どんな陸の色の上にもなじむ。
// 昼の明るさで焼き、夜は持ち主（systems/shore-battery）が tint で落とす。光の向きは艦の絵と同じ月（config/relief-art-config の MOON_DIR）。
import { BATTERY_GROUND_PX, BATTERY_GROUNDS, type BatteryLook } from '../config/battery-art-config';
import { MOON_DIR } from '../config/relief-art-config';
import { hash2, softNoise } from './relief-noise';

const clamp = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** 点から折れ線までの距離 */
function pathDistance(pts: readonly (readonly [number, number])[], x: number, y: number): number {
  let best = 1e9;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, ay] = pts[i]!;
    const [bx, by] = pts[i + 1]!;
    const [dx, dy] = [bx - ax, by - ay];
    const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy));
    best = Math.min(best, Math.hypot(x - ax - dx * t, y - ay - dy * t));
  }
  return best;
}

/** 砲台の形の被り（一辺 n 画素。0〜255）。影を落とす */
export interface GroundMask { readonly n: number; readonly px: Uint8Array }

export const groundTexels = (l: BatteryLook): number => Math.ceil(l.groundUnits * BATTERY_GROUND_PX);

/** 前の切れの最後の行の高さ（続けて塗る時に 2 度求めない） */
export interface GroundCarry { y: number; h: Float32Array | null }
/** 行 y0〜y1 を out（RGBA）に */
export function paintGroundRows(look: BatteryLook, out: Uint8ClampedArray, y0: number, y1: number, mask: GroundMask | null, carry: GroundCarry = { y: -1, h: null }): void {
  const G = BATTERY_GROUNDS[look.site];
  const n = groundTexels(look), U = look.artUnits;
  const half = n / 2;
  const R = look.groundUnits / 2;
  const ll = Math.hypot(...MOON_DIR);
  const [lx, ly, lz] = [MOON_DIR[0] / ll, MOON_DIR[1] / ll, MOON_DIR[2] / ll];
  const T = G.trench, tx = T.map((p) => p[0]), ty = T.map((p) => p[1]);
  const box = T.length > 0 ? [Math.min(...tx) - 6, Math.max(...tx) + 6, Math.min(...ty) - 6, Math.max(...ty) + 6] as const : null;
  const trenchAt = (x: number, y: number): number => (box && x > box[0] && x < box[1] && y > box[2] && y < box[3] ? pathDistance(T, x, y) : 99);
  /** 地の高さ: 細かなでこぼこ・穴のすり鉢と縁 */
  const height = (x: number, y: number): number => {
    let h = softNoise(x * 0.22 + 40, y * 0.22 + 9) * 1.5 + softNoise(x * 0.7 + 3, y * 0.7 + 77) * 0.55;
    for (const [cx, cy, r] of G.craters) {
      if (Math.abs(x - cx) > r * 2.1 || Math.abs(y - cy) > r * 2.1) continue;
      const a = Math.atan2(y - cy, x - cx);
      const q = Math.hypot(x - cx, y - cy) / (r * (0.94 + 0.12 * softNoise(a * 1.6 + r * 9, r)));
      if (q < 1) h += r * (-0.42 * (1 - q * q) + 0.16 * q ** 4);
      else if (q < 1.9) h += r * 0.16 * (1 - (q - 1) / 0.9) ** 2;
    }
    const t = trenchAt(x, y);
    if (t < 5) h += t < 1.5 ? -3.4 * (1 - (t / 1.5) ** 4) : 1.1 * (1 - Math.abs(t - 2.8) / 2.2);
    return h;
  };
  const pathBox = [Math.min(...G.path.map((p) => p[0])) - 12, Math.max(...G.path.map((p) => p[0])) + 12] as const;
  const maskAt = (x: number, y: number): number => {
    if (mask === null) return 0;
    const i = Math.floor(((x + U / 2) / U) * mask.n);
    const j = Math.floor(((y + U / 2) / U) * mask.n);
    return i < 0 || j < 0 || i >= mask.n || j >= mask.n ? 0 : mask.px[j * mask.n + i]! / 255;
  };
  // 高さは隣と使い回す（1 画素に 1 回だけ計算）
  const H = new Float32Array((n + 1) * (y1 - y0 + 1));
  const known = carry.h !== null && carry.y === y0;
  if (known) H.set(carry.h!);
  for (let j = known ? y0 + 1 : y0; j <= y1; j++) for (let i = 0; i <= n; i++) H[(j - y0) * (n + 1) + i] = height((i + 0.5 - half) / BATTERY_GROUND_PX, (j + 0.5 - half) / BATTERY_GROUND_PX);
  carry.y = y1;
  carry.h = H.slice((y1 - y0) * (n + 1));
  for (let j = y0; j < y1; j++) {
    const y = (j + 0.5 - half) / BATTERY_GROUND_PX;
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5 - half) / BATTERY_GROUND_PX;
      const o = (j * n + i) * 4;
      const d = Math.hypot(x, y);
      const wob = softNoise(x * 0.06 + 11, y * 0.06 + 5);
      const fine = softNoise(x * 0.3 + 31, y * 0.3 + 2);
      // 濃さ: 砲台のまわりは濃く、外へ薄れる。穴と道は自分の濃さを持つ
      const rag = (wob - 0.5) * R * 0.46 + (softNoise(x * 0.13 + 61, y * 0.13 + 8) - 0.5) * 22 + (fine - 0.5) * 10; // 丸い島に見えない縁
      let a = 0.94 * (1 - smooth(G.fade[0], G.fade[1], d + rag));
      const road = y < 10 || x < pathBox[0] || x > pathBox[1] ? 99 : pathDistance(G.path, x, y) + (fine - 0.5) * 2.4;
      const onRoad = 1 - smooth(G.pathHalf * 0.6, G.pathHalf * 1.5, road);
      const edge = 1 - smooth(R * 0.8, R * 0.98, d);
      a = Math.max(a * (1 - smooth(R * 0.7, R * 0.92, d)), onRoad * (1 - smooth(R * 0.94, R, d)));
      let bare = 1 - smooth(G.bare[0], G.bare[1], d + rag * 0.8); // 土が出ている割合
      let pit = 0;
      for (const [cx, cy, r] of G.craters) {
        const q = Math.hypot(x - cx, y - cy) / r;
        if (q > 2.9) continue;
        const ray = 0.7 + 0.6 * softNoise(Math.atan2(y - cy, x - cx) * 3.2 + r, 4);
        const throwOut = 1 - smooth(1, 2.1 * ray, q);
        a = Math.max(a, (1 - smooth(1.1, 2.2 * ray, q)) * edge);
        bare = Math.max(bare, throwOut);
        pit = Math.max(pit, 1 - smooth(0.2, 1, q));
      }
      const ditch = trenchAt(x, y), spoil = 1 - smooth(2.6, 5.4, ditch + (fine - 0.5) * 2);
      a = Math.max(a, spoil * edge);
      bare = Math.max(bare, spoil);
      pit = Math.max(pit, 1.5 * (1 - smooth(0.9, 1.7, ditch)));
      if (look.kind === 'field') a *= smooth(-50, -36, y + (fine - 0.5) * 8); // 浜と波打ち際には掛からない
      if (a <= 0.004) continue;
      bare = Math.max(bare, onRoad);
      const worn = Math.max(onRoad * 0.8, 1 - smooth(8, 22, Math.hypot(x, y - 34)));
      const k0 = (j - y0) * (n + 1) + i;
      const gx = (H[k0 + 1]! - H[k0]!) * BATTERY_GROUND_PX;
      const gy = (H[k0 + n + 1]! - H[k0]!) * BATTERY_GROUND_PX;
      const l = 1 / Math.sqrt(1 + gx * gx + gy * gy);
      let lit = 0.42 + 0.58 * (Math.max(0, (-gx * lx - gy * ly + lz) * l) / lz);
      let sh = 0; // 砲台の影（光の来る側へ 4 歩）と、根元の暗がり
      for (let k = 1; k <= 4; k++) sh = Math.max(sh, maskAt(x + lx * k * 2, y + ly * k * 2) * (1.1 - k * 0.14));
      const around = (maskAt(x + 3, y) + maskAt(x - 3, y) + maskAt(x, y + 3) + maskAt(x, y - 3)) / 4;
      lit *= (1 - 0.5 * Math.min(1, sh)) * (1 - 0.3 * around) * (1 - 0.32 * pit);
      const tuft = 0.86 + 0.28 * hash2(Math.floor(x * 0.9), Math.floor(y * 0.9)) * (1 - bare) + 0.14 * fine;
      for (let c = 0; c < 3; c++) {
        const earth = G.earth[c]! + (G.worn[c]! - G.earth[c]!) * worn;
        out[o + c] = (G.grass[c]! + (earth - G.grass[c]!) * bare) * lit * tuft;
      }
      out[o + 3] = 255 * a;
    }
  }
}
