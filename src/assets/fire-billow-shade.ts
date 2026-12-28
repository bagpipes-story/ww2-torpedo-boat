// 「もくもく」の描き手（assets/fire-billow）の後半（v0.13.16。Phaser に依らない）: 渦で縁をちぎる（丸い玉の並びに見えない）・高さの面から光と溝の影と炎の色で画素にする。確保しない（描き手の面を使い回す）。
import { NONE, type BillowAge, type BillowCanvas, type BillowLook } from './fire-billow';
import { NOISE_N, curlNoise, fireRamp } from './fire-noise';

const MASK = NOISE_N - 1;
/** 光の向き（画面の上から。左右に反転して使うので横はわずか） */
const LX = -0.18;
const LY = -0.66;
const LZ = 0.73;
/** にじむ光が届く画素（熱の粗い升のぼかしの広がり）と、枠の縁で消える幅 */
const HALO_PAD = 22;
const HALO_EDGE = 14;
const RIM = 7;

/** 渦の流れに沿って 3 歩さかのぼった点の値を写す（高さ・濃さ・熱の 3 面を一緒に） */
export function twistBillow(cv: BillowCanvas, age: BillowAge): void {
  const { w, hgt } = cv;
  const curl = curlNoise();
  const pad = Math.ceil(age.swirl * 1.6);
  const xa = Math.max(0, cv.bx0 - pad);
  const xb = Math.min(w - 1, cv.bx1 + pad);
  const ya = Math.max(0, cv.by0 - pad);
  const yb = Math.min(hgt - 1, cv.by1 + pad);
  const { h: H, d: D, t: T, h2: H2, d2: D2, t2: T2 } = cv;
  H2.fill(NONE);
  D2.fill(0);
  T2.fill(0);
  const g = age.fine / age.spread;
  const step = age.swirl / 3;
  const u0 = 4096 + age.flow - age.cx * g;
  const v0 = 4096 + age.flow * 0.6 - age.cy * g;
  for (let y = ya; y <= yb; y++) {
    for (let x = xa; x <= xb; x++) {
      let px = x;
      let py = y;
      for (let k = 0; k < 3; k++) {
        const c = (((py * g + v0) & MASK) * NOISE_N + ((px * g + u0) & MASK)) * 2;
        px -= curl[c]! * step;
        py -= curl[c + 1]! * step;
      }
      if (px < 0 || py < 0 || px >= w - 1 || py >= hgt - 1) continue;
      const ix = px | 0;
      const iy = py | 0;
      const fx = px - ix;
      const fy = py - iy;
      const i = iy * w + ix;
      const d00 = D[i]!;
      const d10 = D[i + 1]!;
      const d01 = D[i + w]!;
      const d11 = D[i + w + 1]!;
      const wa = (1 - fx) * (1 - fy);
      const wb = fx * (1 - fy);
      const wc = (1 - fx) * fy;
      const wd = fx * fy;
      const d = d00 * wa + d10 * wb + d01 * wc + d11 * wd;
      if (d <= 0.002) continue;
      // 空の画素の高さと熱は混ぜない（濃さのある画素だけの重みで）
      const ha = d00 > 0 ? wa : 0;
      const hb = d10 > 0 ? wb : 0;
      const hc = d01 > 0 ? wc : 0;
      const hd = d11 > 0 ? wd : 0;
      const inv = 1 / Math.max(1e-6, ha + hb + hc + hd);
      const o = y * w + x;
      D2[o] = d;
      H2[o] = ((ha > 0 ? H[i]! * ha : 0) + (hb > 0 ? H[i + 1]! * hb : 0) + (hc > 0 ? H[i + w]! * hc : 0) + (hd > 0 ? H[i + w + 1]! * hd : 0)) * inv;
      T2[o] = (T[i]! * ha + T[i + 1]! * hb + T[i + w]! * hc + T[i + w + 1]! * hd) * inv;
    }
  }
  cv.h = H2;
  cv.d = D2;
  cv.t = T2;
  cv.h2 = H;
  cv.d2 = D;
  cv.t2 = T;
  cv.bx0 = xa;
  cv.bx1 = xb;
  cv.by0 = ya;
  cv.by1 = yb;
}

/** 向きの光・溝の影・炎の色で 1 コマの画素に（掛け済みの α） */
export function shadeBillow(cv: BillowCanvas, look: BillowLook, age: BillowAge): void {
  const { w, hgt, h: H, d: D, t: T, px, glow, gw } = cv;
  const lut = fireRamp();
  const [sr, sg, sb] = look.smoke;
  const flat = 1.3 * age.soft;
  const thick = look.opacity * age.opacity;
  px.fill(0);
  if (look.halo) haloBillow(cv, look.halo * age.veil);
  for (let y = cv.by0; y <= cv.by1; y++) {
    const yu = y > 0 ? -w : 0;
    const yd = y < hgt - 1 ? w : 0;
    const yu3 = y > 2 ? -3 * w : 0;
    const yd3 = y < hgt - 3 ? 3 * w : 0;
    for (let x = cv.bx0; x <= cv.bx1; x++) {
      const i = y * w + x;
      const o = i * 4;
      const dens = D[i]!;
      if (dens <= 0.002) continue;
      const h = H[i]!;
      const low = h - 7; // 絵の外の高さ（縁の傾きの上限）
      const xl = x > 0 ? -1 : 0;
      const xr = x < w - 1 ? 1 : 0;
      const ul = Math.max(low, H[i + yu + xl]!);
      const ur = Math.max(low, H[i + yu + xr]!);
      const bl0 = Math.max(low, H[i + yd + xl]!);
      const br = Math.max(low, H[i + yd + xr]!);
      const nx = (ul + bl0 - ur - br + 2 * (Math.max(low, H[i + xl]!) - Math.max(low, H[i + xr]!))) * 0.125;
      const ny = (ul + ur - bl0 - br + 2 * (Math.max(low, H[i + yu]!) - Math.max(low, H[i + yd]!))) * 0.125;
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + flat * flat);
      const dif = Math.max(0, (nx * LX + ny * LY + flat * LZ) * inv);
      const a3 = Math.max(h - 6, x > 2 ? H[i - 3]! : h) + Math.max(h - 6, x < w - 3 ? H[i + 3]! : h) + Math.max(h - 6, H[i + yu3]!) + Math.max(h - 6, H[i + yd3]!);
      const cre = Math.max(-1, Math.min(1, (a3 * 0.25 - h) * 0.3)); // ＋は谷・−は峰
      const ao = 1 - Math.max(0, cre) * 0.75;
      const lit = look.ambient * ao + look.key * dif * dif * ao;
      const full = dens * thick > 1.6 ? 1 : (dens * thick) / 1.6; // 薄い縁では谷の熱を足さず、少し冷ます（縁に明るい線が出ない）
      const heat = Math.min(1, Math.max(0, T[i]! * (0.8 + 0.2 * full) + (T[i]! > 0.02 ? cre * look.crack * full * full * Math.min(1, T[i]! * 6) : 0)));
      const l = (heat * 255) | 0;
      const cover = lut[l * 4 + 3]!;
      const shade = 0.72 + 0.42 * dif; // 炎の中にも形を残す
      let bl = 0;
      if (look.bleed > 0) {
        const gx = x / 8 + 0.5;
        const gy = y / 8 + 0.5;
        const g = (gy | 0) * gw + (gx | 0);
        const tx = gx - (gx | 0);
        const ty = gy - (gy | 0);
        bl = (glow[g]! * (1 - tx) + glow[g + 1]! * tx) * (1 - ty) + (glow[g + gw]! * (1 - tx) + glow[g + gw + 1]! * tx) * ty;
        bl *= look.bleed * (0.35 + 0.9 * (1 - dif)) * (1 - cover); // 光の来ない側ほど内の火の色
      }
      const rim = Math.min(x, w - 1 - x, y, hgt - 1 - y); // 枠の縁に届いた火は手前で薄れる（切れ目が見えない・隣のコマがにじまない）
      const a = age.veil * (rim < RIM ? rim / RIM : 1) * (1 - Math.exp(-dens * thick));
      const back = 1 - a; // 体の外ほど、にじむ光がそのまま残る
      px[o] = a * (sr * lit * (1 - cover) + lut[l * 4]! * shade + 235 * bl) + px[o]! * back;
      px[o + 1] = a * (sg * lit * (1 - cover) + lut[l * 4 + 1]! * shade + 74 * bl) + px[o + 1]! * back;
      px[o + 2] = a * (sb * lit * (1 - cover) + lut[l * 4 + 2]! * shade + 18 * bl) + px[o + 2]! * back;
      px[o + 3] = 255 * a * (1 - look.glow * cover);
    }
  }
}

/** 火の周りの暖かいにじみ（熱の粗い升を広げて足す。α は 0 のまま＝光だけ）。枠の縁の手前で 0 に */
function haloBillow(cv: BillowCanvas, k: number): void {
  const { w, hgt, px, glow, gw } = cv;
  const xa = Math.max(0, cv.bx0 - HALO_PAD);
  const xb = Math.min(w - 1, cv.bx1 + HALO_PAD);
  const ya = Math.max(0, cv.by0 - HALO_PAD);
  const yb = Math.min(hgt - 1, cv.by1 + HALO_PAD);
  for (let y = ya; y <= yb; y++) {
    const ey = Math.min(1, Math.min(y, hgt - 1 - y) / HALO_EDGE);
    const gy = y / 8 + 0.5;
    const g0 = (gy | 0) * gw;
    const ty = gy - (gy | 0);
    for (let x = xa; x <= xb; x++) {
      const gx = x / 8 + 0.5;
      const g = g0 + (gx | 0);
      const tx = gx - (gx | 0);
      const v = ((glow[g]! * (1 - tx) + glow[g + 1]! * tx) * (1 - ty) + (glow[g + gw]! * (1 - tx) + glow[g + gw + 1]! * tx) * ty) * k;
      if (v <= 0.004) continue;
      const e = v * ey * Math.min(1, Math.min(x, w - 1 - x) / HALO_EDGE);
      const o = (y * w + x) * 4;
      px[o] = 255 * e;
      px[o + 1] = 112 * e;
      px[o + 2] = 30 * e;
    }
  }
}
