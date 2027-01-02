// ストアの魚雷の絵（v0.13.7）: 魚雷 1 本（torpedo。艇の架台・殴り込みの強化の印も使う）と、Mk 13（転がし落としの架台に載せた太く短い 1 本）・架台 6 基（3 段 × 2 本）。
// 形は資料の見た目に寄せた推定（図面の再現ではない）。見分けの決まり: Mk 13 は太く短く頭が丸く尾に輪が付く・Mk 8 は細く長い（store-boat-paint）。箱 760 × 400・床 340。Phaser なし。
import { GEAR_FLOOR as FLOOR, INK, LAMP, MAT, TAU, box, dome, dot, lathe, line, paintLayers, plate, rgba, ring, rivets, rr, stencil, type Material, type ObjectLayers, type PenCtx, type Pt } from './store-pen';

export interface TorpedoLook {
  /** 頭（弾頭）と胴の色 */
  warhead?: Material;
  body?: Material;
  /** 弾頭の始まり（長さの割合）・頭の丸み（小さいほど角ばる）・頭の丸い所の長さ（半径の倍） */
  whAt?: number;
  nose?: number;
  noseL?: number;
  /** 尾のひれを囲む輪（Mk 13） */
  tailRing?: boolean;
  label?: string;
}

/** 魚雷 1 本（尾が 0・頭が +x の L・軸は y 0・半径 r） */
export function torpedo(ctx: PenCtx, L: number, r: number, o: TorpedoLook = {}): void {
  const warhead = o.warhead ?? MAT.yellow;
  const body = o.body ?? MAT.steel;
  const wh = L * (o.whAt ?? 0.72);
  const tail = L * 0.2;
  propellers(ctx, L, r);
  lathe(ctx, [[0, r * 0.14], [L * 0.05, r * 0.24]], MAT.dark);
  lathe(ctx, [[L * 0.05, r * 0.26], [L * 0.09, r * 0.46], [L * 0.14, r * 0.74], [tail, r * 0.96], [tail + L * 0.03, r]], body);
  for (const s of [-1, 1]) {
    plate(ctx, [[L * 0.045, s * r * 0.3], [L * 0.06, s * r * 1.12], [L * 0.115, s * r * 1.12], [L * 0.18, s * r * 0.86]], 0x55636f, { hi: s < 0 ? 0.55 : 0.05, lo: s < 0 ? 0.4 : 0.8 });
  }
  plate(ctx, [[L * 0.05, -2], [L * 0.075, -r * 0.2], [L * 0.13, -r * 0.2], [L * 0.19, 0], [L * 0.13, r * 0.14], [L * 0.07, r * 0.14]], 0x66747f, { hi: 0.4, lo: 0.6 });
  if (o.tailRing) lathe(ctx, [[L * 0.052, r * 1.15], [L * 0.083, r * 1.17]], MAT.steel);
  lathe(ctx, [[tail + L * 0.03, r], [wh, r]], body);
  lathe(ctx, [[wh, r], ...dome(L - r * (o.noseL ?? 1.15), L, r, o.nose ?? 0.62)], warhead);
  // 継ぎ目・帯・蓋
  for (const j of [tail + L * 0.03, L * 0.36, L * 0.52, wh]) {
    ctx.fillStyle = rgba(INK, 0.55);
    ctx.fillRect(j - 0.8, -r, 1.8, 2 * r);
    ctx.fillStyle = rgba(LAMP, 0.28);
    ctx.fillRect(j + 1.2, -r, 1, r * 1.2);
  }
  rivets(ctx, wh + 5, -r * 0.55, wh + 5, r * 0.7, 6, Math.max(0.8, r * 0.035));
  rr(ctx, L * 0.4, -r * 0.34, L * 0.07, r * 0.5, 3, undefined, rgba(INK, 0.5), 1.2);
  ring(ctx, L * 0.29, -r * 0.1, r * 0.17, INK, 1.2, 0.5);
  // 上の照り返し（細い光の筋）
  line(ctx, [[tail + L * 0.06, -r * 0.64], [wh - L * 0.03, -r * 0.64]], 0xfff3dc, Math.max(1, r * 0.045), 0.42, 'butt');
  if (o.label) stencil(ctx, o.label, L * 0.58, r * 0.02, r * 0.52, 0xe9f1f8, 0.72);
}
/** 尾の後ろの 2 重の推進器（真鍮） */
function propellers(ctx: PenCtx, L: number, r: number): void {
  for (const [px, s] of [[L * 0.035, 1], [L * 0.012, -1]] as const) {
    const g = ctx.createLinearGradient(px - 4, -r, px + 6, r);
    g.addColorStop(0, '#f0c878');
    g.addColorStop(0.5, '#a5742c');
    g.addColorStop(1, '#3a2812');
    ctx.fillStyle = g;
    for (let i = 0; i < 4; i++) {
      const y = Math.sin((i * TAU) / 4 + 0.5 * s) * r * 0.92;
      ctx.beginPath();
      ctx.ellipse(px, y * 0.52, r * 0.11, Math.abs(y) * 0.55 + r * 0.04, s * 0.35, 0, TAU);
      ctx.fill();
    }
  }
}

/** Mk 13 の色と形（大きい絵・艇の架台・殴り込みの印で同じ） */
export const MK13_LOOK: TorpedoLook = { body: MAT.steel, warhead: MAT.bronze, whAt: 0.69, nose: 0.5, tailRing: true };

/** 胴を締める帯と真鍮の留め金（魚雷の軸の上で。艇の架台も使う） */
export function strap(ctx: PenCtx, x: number, r: number): void {
  lathe(ctx, [[x - r * 0.13, r * 1.045], [x + r * 0.13, r * 1.045]], MAT.gun);
  ctx.fillStyle = rgba(LAMP, 0.3);
  ctx.fillRect(x - r * 0.13, -r * 0.92, Math.max(0.5, r * 0.022), r * 1.3);
  box(ctx, x - r * 0.17, r * 0.34, r * 0.34, r * 0.26, 0xb98634, { r: 2, hi: 0.6 });
}
/** 転がし落としの架台の足 1 組（胴を受ける皿つき） */
function rackLeg(ctx: PenCtx, x: number): void {
  plate(ctx, [[x - 46, FLOOR], [x - 14, 236], [x + 14, 236], [x + 46, FLOOR], [x + 28, FLOOR], [x, 262], [x - 28, FLOOR]], 0x52616f, { hi: 0.4 });
  plate(ctx, [[x - 40, 218], [x + 40, 218], [x + 24, 244], [x - 24, 244]], 0x66747f, { hi: 0.2, lo: 0.6 });
  box(ctx, x - 62, FLOOR - 9, 124, 10, 0x3f4b57);
  rivets(ctx, x - 31, FLOOR - 20, x - 14, 268, 4, 1.8);
  rivets(ctx, x + 31, FLOOR - 20, x + 14, 268, 4, 1.8);
}
function mk13(ctx: PenCtx): void {
  const x0 = 58;
  const r = 60;
  for (const x of [226, 510]) rackLeg(ctx, x);
  ctx.save();
  ctx.translate(x0, 188);
  ctx.rotate(-0.04);
  torpedo(ctx, 656, r, { ...MK13_LOOK, label: 'Mk 13' });
  for (const x of [226, 510]) strap(ctx, x - x0, r);
  ctx.restore();
}

/** 架台 6 基: 3 段の架台に 2 本ずつ（奥の 1 本は右上へずらす＝頭が 6 つ数えられる） */
const RACK_ROWS = [98, 190, 282] as const;
const RACK_POSTS = [214, 438] as const;
const RACK_BACK: Pt = [128, -38];
function rack6(ctx: PenCtx): void {
  for (const x of RACK_POSTS) post(ctx, x + RACK_BACK[0], 30, 0x2f3a45);
  for (const y of RACK_ROWS) {
    six(ctx, 62 + RACK_BACK[0], y + RACK_BACK[1], MAT.gun);
    for (const x of RACK_POSTS) plate(ctx, [[x - 24, y + 22], [x + 34, y + 22], [x + 22, y + 40], [x - 14, y + 40]], 0x5b6a77, { hi: 0.35 }); // 受けの皿
    six(ctx, 62, y, MAT.steel);
  }
  for (const x of RACK_POSTS) post(ctx, x, 54, 0x566572);
  box(ctx, 96, FLOOR - 9, 588, 10, 0x46535f);
}
/** 6 本のうちの 1 本 */
function six(ctx: PenCtx, x: number, y: number, body: Material): void {
  ctx.save();
  ctx.translate(x, y);
  torpedo(ctx, 526, 31, { body, warhead: MAT.bronze, whAt: 0.74, nose: 0.5, tailRing: true });
  ctx.restore();
}
/** 柱（H 形の鋼。穴の列） */
function post(ctx: PenCtx, x: number, y0: number, c: number): void {
  box(ctx, x - 9, y0, 18, FLOOR - 6 - y0, c, { r: 2, hi: 0.45, skew: 18 });
  ctx.fillStyle = rgba(INK, 0.35);
  ctx.fillRect(x + 2, y0 + 3, 4, FLOOR - 12 - y0);
  for (let y = y0 + 14; y < FLOOR - 20; y += 23) dot(ctx, x - 3, y, 2.4, INK, 0.75);
}

/** Mk 13 の層（殴り込みの強化の印も同じ絵＝assets/store-fitting-paint-boat。v0.14.0） */
export const MK13_LAYERS: ObjectLayers = { body: mk13 };
export function paintTorpMk13(ctx: PenCtx): void {
  paintLayers(ctx, MK13_LAYERS);
}
export function paintTorpRack6(ctx: PenCtx): void {
  paintLayers(ctx, { body: rack6 });
}
