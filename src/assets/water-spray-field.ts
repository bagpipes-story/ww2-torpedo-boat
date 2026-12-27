// 水しぶきの面: 水の塊（向きに長い柔らかい楕円）を厚みの面に積み、流れに沿う筋で縁を裂き、左上の月の陰影を付けて画素にする。水柱（assets/water-column-shape）と、魚雷の命中の根元の波（同じファイルの surgeFrames）が使う。
// 書くのは「α を掛け終えた色」。Phaser に依らない。
import { clamp01, sstep, tap, type WaterNoise } from './water-noise';

/** 1 px を書く口（色は α を掛け終えた 0〜255） */
export type PutPx = (x: number, y: number, r: number, g: number, b: number, a: number) => void;

/** 1 こまの面: 水の厚み・煤の厚み・流れの向き（厚みを掛けた和）・塊ごとの明るさ（同じ） */
export interface SprayField { readonly d: Float32Array; readonly soot: Float32Array; readonly vx: Float32Array; readonly vy: Float32Array; readonly l: Float32Array }

export function sprayField(w: number, h: number): SprayField {
  const a = (): Float32Array => new Float32Array(w * h);
  return { d: a(), soot: a(), vx: a(), vy: a(), l: a() };
}

/** 塊 1 つ（(dx, dy) の向きに長い柔らかい楕円。長い半径 L・短い半径 R px。絵は横に 1/wide 縮める） */
export function splat(F: SprayField, w: number, h: number, cx: number, cy: number, dx: number, dy: number, L: number, R: number, wide: number, k: number, soot: number, light: number): void {
  const ex = (Math.abs(dx) * L + Math.abs(dy) * R) / wide + 1;
  const ey = Math.abs(dy) * L + Math.abs(dx) * R + 1;
  const x1 = Math.min(w - 2, Math.ceil(cx + ex));
  const y1 = Math.min(h - 2, Math.ceil(cy + ey));
  for (let y = Math.max(1, Math.floor(cy - ey)); y <= y1; y++) {
    for (let x = Math.max(1, Math.floor(cx - ex)); x <= x1; x++) {
      const ox = (x - cx) * wide;
      const oy = y - cy;
      const p = (ox * dx + oy * dy) / L;
      const q = (ox * -dy + oy * dx) / R;
      const m = 1 - p * p - q * q;
      if (m <= 0) continue;
      const g = k * m * m;
      const i = y * w + x;
      F.d[i] = F.d[i]! + g;
      F.soot[i] = F.soot[i]! + g * soot;
      F.vx[i] = F.vx[i]! + g * dx;
      F.vy[i] = F.vy[i]! + g * dy;
      F.l[i] = F.l[i]! + g * light * (1 - 0.7 * (dy * p + dx * q)); // 塊の上の側を明るく
    }
  }
}

/**
 * 1 こまの見せ方: wide＝絵の横の縮み・t＝秒（雑音の流れ）・q＝寿命の割合・hot＝下からの火の光・thin＝全体の濃さ・rag＝縁の裂け具合・base＝水面の高さ px（柱だけ。0 なら上から見た面＝根元の溶けと火は無し）
 */
export interface SprayLook {
  readonly wide: number;
  readonly t: number;
  readonly q: number;
  readonly hot: number;
  readonly thin: number;
  readonly rag: number;
  readonly base: number;
}

/** 面 → 画素: 流れに沿って雑音をならした筋で縁を裂き、厚みの傾きで月（左上）の陰影を付ける */
export function develop(k: SprayLook, F: SprayField, w: number, h: number, noise: WaterNoise, out: PutPx): void {
  const { t, q, hot, thin, rag, base } = k;
  const D = F.d;
  const S = 1 / 240; // 雑音の 1 周の px
  for (let y = 0; y < h; y++) {
    const up = base > 0 ? (base - y) / base : 0.5;
    const sea = base > 0 ? sstep(-(h - base) / h, -0.004, (base - y) / h) : 1; // 根元は水面で溶ける
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const d = D[i]!;
      if (d < 0.012) continue;
      const m = Math.hypot(F.vx[i]!, F.vy[i]!) + 1e-4;
      const ux = F.vx[i]! / m;
      const uy = F.vy[i]! / m;
      const X = x * k.wide;
      let fil = 0;
      for (let j = -3; j <= 3; j++) fil += tap(noise.fine, (X + ux * j * 3.1) * S + 0.3, (y + uy * j * 3.1) * S + t * 0.21); // 流れの向きにならす＝筋
      fil = clamp01(0.5 + (fil / 7 - 0.5) * 2.1);
      const lump = tap(noise.fbm, X * S * 0.85 + 0.2, y * S * 0.85 + t * 0.17);
      const grain = tap(noise.fine, X * S * 2.3 + 0.7, y * S * 1.5 + t * 0.4);
      const body = d * (1 - rag + rag * (0.1 + 1.6 * fil * (0.4 + 0.7 * lump + 0.4 * grain)));
      const foot = up > 0.15 ? 1 : 1 - sstep(0.4, 0.8, q) * (1 - sstep(0.02, 0.15, up)) * (0.4 + 0.6 * sstep(0.7, 0.3, lump)); // 崩れる柱の根元 15% は泡に溶ける
      const a = (1 - Math.exp(-3.1 * Math.max(0, body - 0.05))) * sea * thin * foot * Math.min(1, x / 7, (w - 1 - x) / 7); // 枠の左右の端で切れない
      if (a < 0.01) continue;
      // 厚みの傾き 2 段（細かい凹凸・柱の丸み）: 上（少し左）が薄ければ日なた
      const g1 = D[Math.min(h - 1, y + 3) * w + x]! - D[Math.max(0, y - 3) * w + x]!;
      const g2 = D[Math.min(h - 1, y + 9) * w + Math.min(w - 1, x + 2)]! - D[Math.max(0, y - 9) * w + Math.max(0, x - 2)]!;
      const g3 = D[y * w + Math.min(w - 1, x + 13)]! - D[y * w + Math.max(0, x - 13)]!; // 左の側が日なた・右の側が陰＝1 本の太い塊に見える
      const own = F.l[i]! / d;
      const L = 0.95 * sstep(-0.2, 1.15, 0.53 + (0.3 * g1) / (0.4 + d) + (0.2 * g2) / (0.7 + d) + (0.2 * g3) / (0.6 + d) + 0.36 * (own - 0.62) + 1.05 * (fil - 0.5) + 0.7 * (grain - 0.5) + 0.12 * up); // 両端をなだらかに（白飛びと濃い青の切り抜きにしない）
      let r = 0.2 + 0.75 * L;
      let g = 0.3 + 0.67 * L;
      let b = 0.43 + 0.56 * L;
      const dk = clamp01((F.soot[i]! / d) * 1.35 * (0.4 + 0.9 * lump));
      if (dk > 0) {
        r += (0.1 + 0.42 * L - r) * dk;
        g += (0.095 + 0.35 * L - g) * dk;
        b += (0.105 + 0.3 * L - b) * dk;
      }
      const fire = hot * sstep(0.36, 0.02, up) * (0.25 + 0.95 * fil);
      if (fire > 0) {
        r += (1 - r) * Math.min(1, fire * 1.1);
        g += (0.62 - g) * Math.min(1, fire);
        b += (0.22 - b) * Math.min(1, fire * 0.9);
      }
      out(x, y, 255 * r * a, 255 * g * a, 255 * b * a, 255 * a);
    }
  }
}
