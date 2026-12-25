// ストアの艇の絵（v0.13.7）: 桟橋に着けた米の PT を横から（艇首は右）。形の表は store-boat-plan。艇の絵は 1 回だけ描き、装備は別の小さい絵（store-boat-parts と品の絵）を
// 付く所へ重ねる＝装備を替えても描き直さない。単位は艇の長さ 800・原点は艇尾の喫水線（STORE_BOAT_BOX の (ox, oy)）。Phaser なし。
import { BOAT_PLAN, type BoatPlan } from './store-boat-plan';
import { STORE_BOAT_BOX, STORE_RACK_X, man, rackTorpedo, storeDeckTilt, storeSheer } from './store-boat-parts';
import { COOL_RIM, INK, MAT, WORK_LAMP, box, dot, flatG, glow, line, mix, poly, posterRng, rgba, rod, rr, type PenCtx, type Pt } from './store-pen';

export * from './store-boat-parts';

/** y を上へ取る表の点 → 画面の向き */
const up = (pts: readonly Pt[]): Pt[] => pts.map(([x, y]) => [x, -y]);

/** 檣と支えの索 */
function mast(ctx: PenCtx): void {
  line(ctx, [[356, -110], [378, -188]], 0x3a4753, 4);
  rod(ctx, 380, -214, 374, -106, 3.6, MAT.navy);
  line(ctx, [[352, -196], [408, -196]], 0x6b7987, 3.2);
  line(ctx, [[380, -212], [380, -238]], 0x6b7987, 2.2);
  dot(ctx, 380, -240, 6, 0xffb765, 0.35);
  dot(ctx, 380, -240, 2.6, 0xffe3b8);
  for (const [x, y] of [[470, 124], [296, 62]] as const) line(ctx, [[380, -232], [x, -y]], 0x9db4c8, 1, 0.3);
  for (const x of [354, 406]) line(ctx, [[x, -196], [x, -190]], 0x6b7987, 2);
  line(ctx, [[452, -140], [442, -244]], 0x9db4c8, 1.2, 0.45);
}

/**
 * 銃座（丸い囲いと連装の 12.7mm・中の 1 人）。艇の標準の機銃で、どの品を選んでも同じに見える（v0.13.9。ユーザーの実機の言葉「機銃があったりなかったりするので改善してください。」）。
 * v0.13.10（同 2026-12-25「…操縦席の前後にある連装の黒いやつ？ちょっと分かりづらいですね。」）: 夜の海に溶けていた黒い銃を明るい鋼の色にし、2 挺の間を空けて 1 割長く。
 * 機関部・穴の開いた太い筒・細い銃身と先の輪・真鍮の弾帯と弾の箱で機銃と分かるように。後ろの銃は寝かせる（吊った品の台と手前の魚雷の間に収まる）
 */
function tub(ctx: PenCtx, x: number, y: number, d: 1 | -1, house: number): void {
  man(ctx, x - d * 13, -(y + 21), 0.8);
  const slope = d > 0 ? 0.22 : 0.05;
  const at = (s: number, up: number): Pt => [x + d * s, -(y + 38 + up + s * slope)]; // 銃の線の上の点（先へ行くほど上がる）
  for (const [up, near] of [[10.5, false], [0, true]] as const) {
    const steel = near ? 0xa3b3c1 : 0x74848f;
    line(ctx, [at(-7, up), at(18, up)], 0x070c12, 11.4, 1, 'butt'); // 機関部
    line(ctx, [at(-5.6, up), at(16.6, up)], mix(steel, INK, 0.28), 8.6, 1, 'butt');
    line(ctx, [at(18, up), at(58, up)], 0x070c12, 8.6, 1, 'butt'); // 穴の開いた筒
    line(ctx, [at(18, up), at(57, up)], steel, 6, 1, 'butt');
    line(ctx, [at(58, up), at(80, up)], 0x070c12, 5, 1, 'butt'); // 銃身と先の輪
    line(ctx, [at(57, up), at(79, up)], steel, 2.8, 1, 'butt');
    line(ctx, [at(74.5, up), at(79, up)], steel, 4.6, 1, 'butt');
    for (let s = 22; s < 56; s += 6.4) dot(ctx, at(s, up)[0], at(s, up)[1], 1.5, 0x070c12);
    line(ctx, [at(-5, up + 3.6), at(16, up + 3.6)], 0xffdcae, 1.2, near ? 0.9 : 0.55, 'butt');
    line(ctx, [at(18, up + 2.5), at(57, up + 2.5)], 0xfff0d8, 1.1, near ? 0.9 : 0.5, 'butt');
  }
  const g = ctx.createLinearGradient(x - 19, 0, x + 19, 0);
  g.addColorStop(0, rgba(mix(house, INK, 0.4), 1));
  g.addColorStop(0.28, rgba(mix(house, WORK_LAMP, 0.42), 1));
  g.addColorStop(0.52, rgba(house, 1));
  g.addColorStop(0.86, rgba(mix(house, INK, 0.55), 1));
  g.addColorStop(1, rgba(mix(house, COOL_RIM, 0.3), 1));
  rr(ctx, x - 19, -(y + 34), 38, 36, 6, g, rgba(INK, 0.55), 1);
  line(ctx, [[x - 17, -(y + 33.4)], [x + 17, -(y + 33.4)]], WORK_LAMP, 1.8, 0.75, 'butt');
  // 囲いの外の弾の箱と、機関部へ上がる真鍮の弾帯
  box(ctx, x + d * 13 - 8, -(y + 26), 16, 13, 0x5d6b45, { r: 1.5 });
  for (let i = 0; i < 5; i++) line(ctx, [[x + d * (9 + i * 0.7) - 3.4, -(y + 27 + i * 2.7)], [x + d * (9 + i * 0.7) + 3.4, -(y + 27 + i * 2.7)]], i % 2 ? 0xe9b84e : 0xc98f2c, 1.9, 1, 'butt');
}

/** 操舵室と艦橋 */
function house(ctx: PenCtx, p: BoatPlan): void {
  for (const b of p.blocks) {
    const top = Math.max(...b.map(([, y]) => y));
    poly(ctx, up(b), flatG(ctx, -top, -52, p.house), rgba(mix(p.house, INK, 0.75), 0.8), 1);
    // 面の左右をわずかに暗く（丸みと奥行き）
    const x0 = Math.min(...b.map(([x]) => x));
    const x1 = Math.max(...b.map(([x]) => x));
    const g = ctx.createLinearGradient(x0, 0, x1, 0);
    for (const [t, a] of [[0, 0.3], [0.2, 0], [0.7, 0], [1, 0.42]] as const) g.addColorStop(t, rgba(INK, a));
    poly(ctx, up(b), g);
  }
  for (const [a, b] of p.eaves) line(ctx, up([a, b]), WORK_LAMP, 1.9, 0.8, 'butt');
  for (const [x, y, w, h] of p.windows) {
    rr(ctx, x, -y, w, h, 2, rgba(0x0a1017, 1), rgba(mix(p.house, WORK_LAMP, 0.3), 0.7), 1);
    ctx.fillStyle = rgba(0xffb765, 0.34);
    ctx.fillRect(x + 1.5, -y + h * 0.35, w - 3, h * 0.65 - 1.5);
    ctx.fillStyle = rgba(0xffe3b8, 0.7);
    ctx.fillRect(x + 1.5, -y + 1, w - 3, 1.3);
  }
  // 手すり
  const [f, t] = p.eaves[0]!;
  for (let x = f[0] + 4; x < t[0]; x += 17) line(ctx, [[x, -f[1]], [x, -f[1] - 12]], 0xb9cde0, 1, 0.4);
  line(ctx, [[f[0] + 4, -f[1] - 12], [t[0], -t[1] - 11]], 0xb9cde0, 1.2, 0.5);
}

/** 船体の輪郭（甲板の縁の並びは 1 回だけ作る） */
const EDGE: readonly Pt[] = Array.from({ length: 41 }, (_, i): Pt => { const x = 2 + (796 * i) / 40; return [x, -storeSheer(x)]; });
function hullPath(ctx: PenCtx, p: BoatPlan): void {
  const [a, b, c] = p.stem;
  ctx.beginPath();
  ctx.moveTo(10, 2);
  for (const [x, y] of EDGE) ctx.lineTo(x, y);
  ctx.bezierCurveTo(a[0], -a[1], b[0], -b[1], c[0], -c[1] + 2);
  ctx.closePath();
}
/** 甲板の縁に沿った線（dy だけ下げる） */
function edgeLine(ctx: PenCtx, dy: number, c: number, w: number, a: number): void {
  ctx.strokeStyle = rgba(c, a);
  ctx.lineWidth = w;
  ctx.beginPath();
  for (const [x, y] of EDGE) ctx.lineTo(x, y + dy);
  ctx.stroke();
}
function hull(ctx: PenCtx, p: BoatPlan): void {
  const H = p.hull;
  hullPath(ctx, p);
  const g = ctx.createLinearGradient(0, -97, 0, 0);
  g.addColorStop(0, rgba(mix(H, WORK_LAMP, 0.45), 1));
  g.addColorStop(0.3, rgba(mix(H, WORK_LAMP, 0.16), 1));
  g.addColorStop(0.6, rgba(H, 1));
  g.addColorStop(1, rgba(mix(H, 0x000000, 0.74), 1));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // 作業灯 3 つの照り
  ctx.globalCompositeOperation = 'lighter';
  for (const [x, w] of [[130, 150], [420, 170], [690, 150]] as const) glow(ctx, x, -68, w, 0xffb765, 0.2, 52);
  ctx.globalCompositeOperation = 'source-over';
  // 折れ線（チャイン）より下は暗い・その縁に細い照り
  ctx.beginPath();
  ctx.moveTo(0, -15);
  ctx.bezierCurveTo(400, -20, 640, -30, 796, -74);
  ctx.lineTo(800, 2);
  ctx.lineTo(0, 2);
  ctx.closePath();
  ctx.fillStyle = rgba(0x05090e, 0.5);
  ctx.fill();
  ctx.strokeStyle = rgba(0xffd6a0, 0.3);
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(0, -15.8);
  ctx.bezierCurveTo(400, -20.8, 640, -30.8, 796, -74.8);
  ctx.stroke();
  // 外板の継ぎ目
  ctx.lineWidth = 1;
  for (const q of [0.34, 0.6, 0.82]) {
    for (const [d, c, a] of [[0, 0x000000, 0.24], [1.1, WORK_LAMP, 0.09]] as const) {
      ctx.strokeStyle = rgba(c, a);
      ctx.beginPath();
      for (let x = 0; x <= 800; x += 20) {
        const low = 16 + 45 * (x / 800) ** 2.6;
        ctx.lineTo(x, d - (low + (storeSheer(x) - low) * q));
      }
      ctx.stroke();
    }
  }
  // 雨と塩の筋
  const r = posterRng(31);
  for (let i = 0; i < 130; i++) {
    ctx.fillStyle = rgba(i % 2 ? 0x000000 : 0xffe0b8, 0.04 + 0.05 * r());
    ctx.fillRect(800 * r(), -(6 + 74 * r()), 0.7 + 1.8 * r(), 8 + 26 * r());
  }
  // 艇尾の排気の口・喫水線の赤い帯
  for (let i = 0; i < 3; i++) { dot(ctx, 26 + i * 17, -31, 4.6, 0x8b98a4, 0.7); dot(ctx, 26.6 + i * 17, -30.6, 3.4, 0x05080c); }
  ctx.fillStyle = rgba(0x8a3024, 0.42);
  ctx.fillRect(0, -5, 800, 7);
  ctx.restore();
  // 防舷の帯と、甲板の縁に当たる灯り
  edgeLine(ctx, 7, 0x0a0f15, 3, 0.85);
  edgeLine(ctx, 5, mix(H, WORK_LAMP, 0.5), 1.2, 0.6);
  edgeLine(ctx, 0, 0xffdcae, 2, 0.9);
  // 艇首の線の冷たい縁
  const [a, b, c] = p.stem;
  ctx.strokeStyle = rgba(COOL_RIM, 0.55);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(797, -96);
  ctx.bezierCurveTo(a[0], -a[1], b[0], -b[1], c[0], -c[1] + 1);
  ctx.stroke();
}
/** 甲板の小物: 艇首の柵・錨の巻き上げ・綱止め・通風筒 */
function deck(ctx: PenCtx): void {
  for (let x = 704; x < 796; x += 30) line(ctx, [[x, -storeSheer(x)], [x, -storeSheer(x) - 22]], 0xb9cde0, 1.2, 0.42);
  for (const d of [21, 11]) line(ctx, [704, 734, 764, 794].map((x): Pt => [x, -storeSheer(x) - d]), 0xb9cde0, 1.1, d > 15 ? 0.45 : 0.25);
  box(ctx, 734, -storeSheer(740) - 8, 18, 9, 0x55636f, { r: 2 });
  for (const x of [22, 640, 776]) { // 綱止め
    const y = -storeSheer(x);
    for (const q of [-3, 3]) line(ctx, [[x + q, y], [x + q, y - 4]], 0x5d6b78, 2.4);
    line(ctx, [[x - 7, y - 4.6], [x + 7, y - 4.6]], 0x9aa9b7, 2.4);
  }
  for (const x of [156, 250]) { // 機関室の通風筒
    const y = -storeSheer(x);
    rod(ctx, x, y - 14, x, y + 1, 4.2, MAT.navy);
    dot(ctx, x + 1.5, y - 16, 6.4, 0x64737f);
    dot(ctx, x + 3.4, y - 16, 4, 0x0b1118);
  }
}

/** 艇（装備なし）。ctx は STORE_BOAT_BOX の左上が原点 */
export function paintStoreBoat(ctx: PenCtx): void {
  const p = BOAT_PLAN;
  ctx.save();
  ctx.translate(STORE_BOAT_BOX.ox, STORE_BOAT_BOX.oy);
  mast(ctx);
  // 向こう舷の魚雷（暗く、少し奥）
  for (const x of [STORE_RACK_X[0], STORE_RACK_X[2]]) {
    ctx.save();
    ctx.globalAlpha = 0.36;
    ctx.translate(x + 14, -storeSheer(x + 14) - 4);
    ctx.rotate(-storeDeckTilt(x));
    ctx.scale(0.94, 0.94);
    rackTorpedo(ctx, false);
    ctx.restore();
  }
  for (const [x, y, k] of p.men) man(ctx, x, -y, k);
  house(ctx, p);
  poly(ctx, up(p.screen), rgba(0x9fd0f0, 0.34), rgba(0xcfe6f8, 0.55), 1);
  for (const [x, y, d] of p.tubs) tub(ctx, x, y, d, p.house);
  deck(ctx);
  hull(ctx, p);
  ctx.restore();
}
