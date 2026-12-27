// 引いた画面用の、縮めた船体の絵の画素（持ち主は systems/flat-far。作るのは assets/relief-texture の仕事の列＝Title の裏。鍵の絵 → 2 の累乗の大きさ・余白つき・縁の帯と明るい形を焼き込む）。Phaser・DOM に依らない。
import { FAR_EDGE_SHADE, FAR_FROM_PX, FAR_MARGIN, FAR_TEXELS, RIM_BEAM_SHARE, type RimLook } from '../config/relief-art-config';

/** 縮めた絵の大きさと余白（画素）と、中の絵の大きさ */
export interface FarSize { readonly w: number; readonly h: number; readonly iw: number; readonly ih: number }
const pot = (n: number): number => 2 ** Math.max(4, Math.min(10, Math.round(Math.log2(n))));
export function farSize(L: number, B: number): FarSize {
  const w = pot(B * FAR_TEXELS + FAR_MARGIN * 2);
  const h = pot(L * FAR_TEXELS + FAR_MARGIN * 2);
  return { w, h, iw: w - FAR_MARGIN * 2, ih: h - FAR_MARGIN * 2 };
}

/** 鍵の絵 src（straight な RGBA・sw × sh）→ 縮めた絵（α を掛け終えた色） */
export function farPixels(src: ArrayLike<number>, sw: number, sh: number, L: number, B: number, rim: RimLook): Uint8Array {
  const S = farSize(L, B);
  const { w, h, iw, ih } = S;
  const c = new Float32Array(w * h * 4);
  const xs = new Int32Array(iw * 2); // 1 画素が覆う元の列（始め・終わり）
  for (let x = 0; x < iw; x++) {
    xs[x * 2] = Math.floor((x * sw) / iw);
    xs[x * 2 + 1] = Math.min(sw, Math.max(xs[x * 2]! + 1, Math.ceil(((x + 1) * sw) / iw)));
  }
  for (let y = 0; y < ih; y++) {
    const y0 = Math.floor((y * sh) / ih);
    const y1 = Math.min(sh, Math.max(y0 + 1, Math.ceil(((y + 1) * sh) / ih)));
    for (let x = 0; x < iw; x++) {
      const x0 = xs[x * 2]!;
      const x1 = xs[x * 2 + 1]!;
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let j = y0; j < y1; j++) for (let q = (j * sw + x0) * 4, end = (j * sw + x1) * 4; q < end; q += 4) {
        const k = src[q + 3]!;
        if (k === 0) continue;
        r += src[q]! * k;
        g += src[q + 1]! * k;
        b += src[q + 2]! * k;
        a += k;
      }
      if (a === 0) continue;
      const o = ((y + FAR_MARGIN) * w + x + FAR_MARGIN) * 4;
      c[o] = r / a;
      c[o + 1] = g / a;
      c[o + 2] = b / a;
      c[o + 3] = a / ((y1 - y0) * (x1 - x0) * 255);
    }
  }
  const out = new Uint8Array(w * h * 4);
  // 縁の帯の幅（見張りの画面＝1 px に約 1.9 単位の所の幅・船幅の割合まで）を、縮めた絵の画素で
  const units = Math.min(rim.px[1] * 1.9, Math.max(1.5 * 1.9, (RIM_BEAM_SHARE * B) / 2));
  const rx = (units * iw) / B;
  const ry = (units * ih) / L;
  const swell = rim.swell > 0 ? 1 : 0;
  const alphaAt = (x: number, y: number): number => (x < 0 || y < 0 || x >= w || y >= h ? 0 : c[(y * w + x) * 4 + 3]!);
  const nx = Math.ceil(rx);
  const ny = Math.ceil(ry);
  const near1 = new Float64Array((2 * nx + 1) * (2 * ny + 1)); // 外の画素が (i, j) にある時の近さ
  for (let j = -ny, k = 0; j <= ny; j++) for (let i = -nx; i <= nx; i++) near1[k++] = 1 - Math.max(0, Math.sqrt((i / rx) ** 2 + (j / ry) ** 2) - 0.5) / 0.7;
  // 輪郭の外の画素の数の表（四角の内の和）: 近くに外の無い画素（船体の中ほとんど）は探さない
  const W1 = w + 1;
  const holes = new Int32Array(W1 * (h + 1));
  for (let y = 0; y < h; y++) for (let x = 0, run = 0; x < w; x++) {
    if (c[(y * w + x) * 4 + 3]! < 0.5) run++;
    holes[(y + 1) * W1 + x + 1] = holes[y * W1 + x + 1]! + run;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4;
    let a = c[o + 3]!;
    const own = a > 0;
    if (swell === 1) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) a = Math.max(a, alphaAt(x + i, y + j) * (i !== 0 && j !== 0 ? 0.5 : 0.8));
    if (a <= 0) continue;
    // 輪郭からの近さ 1（縁）〜 0
    let near = own ? 0 : 1;
    if (own) {
      const x0 = x - nx;
      const x1 = x + nx + 1;
      const y0 = y - ny;
      const y1 = y + ny + 1;
      const inside = x0 >= 0 && y0 >= 0 && x1 <= w && y1 <= h && holes[y1 * W1 + x1]! - holes[y0 * W1 + x1]! - holes[y1 * W1 + x0]! + holes[y0 * W1 + x0]! === 0;
      if (!inside) for (let j = -ny, k = 0; j <= ny; j++) for (let i = -nx; i <= nx; i++, k++) if (near1[k]! > near && alphaAt(x + i, y + j) < 0.5) near = near1[k]!;
    }
    const e = near * rim.alpha[1];
    for (let k = 0; k < 3; k++) {
      const base = own ? c[o + k]! : rim.color[k]!;
      const lit = base + (Math.max(base, rim.color[k]! * 0.94) - base) * rim.fill;
      out[o + k] = Math.round((lit + (rim.color[k]! * FAR_EDGE_SHADE - lit) * e) * a);
    }
    out[o + 3] = Math.round(a * 255);
  }
  return out;
}

/** 画面の 1 px に入る世界の単位 px → 縮めた絵の濃さ 0〜1（寄った画面では鍵の絵） */
export function farShare(px: number): number {
  const u = Math.min(1, Math.max(0, (px - FAR_FROM_PX[0]) / (FAR_FROM_PX[1] - FAR_FROM_PX[0])));
  return u * u * (3 - 2 * u);
}
