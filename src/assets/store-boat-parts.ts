// ストアの艇に重ねる小さい絵と、艇の上の置き場（v0.13.7）: 手前の舷の魚雷（発射管・Mk 8・Mk 13）・開いた船腹・檣のレーダーの覆い・金の縁の乗員。艇そのものは store-boat-paint。
// どの箱も単位は艇の長さ 800、(ox, oy) は箱の左上から基準の点まで: 艇は艇尾の喫水線・魚雷は甲板の縁・船腹は輪の中心・覆いは付く所・乗員は 2 人の足元の中央。
// 人は影だけ（顔も服も描かない）。Phaser なし。
import type { StoreBoatId } from '../config/store-gear-config';
import { BOAT_PLANS } from './store-boat-plan';
import { MK13_LOOK, strap, torpedo } from './store-gear-torpedo';
import { COOL_RIM, INK, MAT, WORK_LAMP, box, flatG, glow, lathe, line, mix, paintLayers, plate, rgba, type PenCtx } from './store-pen';

/** 絵の箱（単位は艇の長さ 800）と基準の点 */
export interface StorePaintBox {
  readonly w: number;
  readonly h: number;
  readonly ox: number;
  readonly oy: number;
}
export const STORE_BOAT_BOX: StorePaintBox = { w: 832, h: 256, ox: 14, oy: 250 };
export const STORE_TORP_BOX: StorePaintBox = { w: 208, h: 52, ox: 104, oy: 46 };
export const STORE_CUT_BOX: StorePaintBox = { w: 122, h: 56, ox: 61, oy: 28 };
export const STORE_DOME_BOX: StorePaintBox = { w: 60, h: 48, ox: 34, oy: 36 };
export const STORE_CREW_BOX: StorePaintBox = { w: 72, h: 60, ox: 36, oy: 54 };

/** 甲板の縁の高さ（艇首へ反り上がる） */
export function storeSheer(x: number): number {
  return 50 + 47 * (x / 800) ** 2.1;
}
/** 甲板の傾き（ラジアン。艇首上がりが正）＝架台の魚雷を甲板に沿わせる */
export function storeDeckTilt(x: number): number {
  return Math.atan((storeSheer(x + 4) - storeSheer(x - 4)) / 8);
}
/** 手前の舷の魚雷の置き場（4 本の艇は 1 つ目と 3 つ目、6 本なら全部） */
export const STORE_RACK_X = [204, 380, 556] as const;
/** 艦橋の 2 人の基準の点（STORE_CREW_BOX を置く所）: 1 人目の足元 */
export function storeCrewSpot(type: StoreBoatId): { x: number; y: number } {
  const [a, b] = BOAT_PLANS[type].men;
  return { x: (a![0] + b![0]) / 2, y: a![1] };
}

/** 人の影（足元が 0・縁に灯り。gold は歴戦の乗員） */
export function man(ctx: PenCtx, x: number, y: number, k: number, gold = false): void {
  const shape = (c: string): void => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(-7, 0);
    ctx.lineTo(-8, -20);
    ctx.bezierCurveTo(-9, -29, -5, -31, -3, -32);
    ctx.lineTo(3, -32);
    ctx.bezierCurveTo(6, -31, 9, -28, 8, -18);
    ctx.lineTo(7, 0);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -37, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -38, 7.4, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(-8.4, -39, 16.8, 2.2);
  };
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  for (const [dx, dy, c] of [[-0.9, -1.3, gold ? rgba(0xffd76a, 1) : rgba(0xffcf90, 0.65)], [0, 0, rgba(0x0b1118, 1)]] as const) {
    ctx.save();
    ctx.translate(dx, dy);
    shape(c);
    ctx.restore();
  }
  ctx.restore();
}

/** 架台に載せた魚雷 1 本（基準の点は甲板の縁）。short は Mk 13（太く短い）・ほかは Mk 8（細く長い） */
export function rackTorpedo(ctx: PenCtx, short: boolean): void {
  const L = short ? 146 : 184;
  const r = short ? 12.5 : 9.5;
  for (const s of [-0.27, 0.27]) {
    const x = s * L;
    plate(ctx, [[x - 10, 1], [x - 6, -17], [x + 6, -17], [x + 10, 1]], 0x46525e, { hi: 0.4 });
    line(ctx, [[x - 6, -17.4], [x + 6, -17.4]], WORK_LAMP, 1.4, 0.6);
  }
  box(ctx, -L * 0.36, -3.4, L * 0.72, 4.8, 0x3f4b57, { r: 1.5 });
  ctx.save();
  ctx.translate(-L / 2, -16 - r * 0.62);
  torpedo(ctx, L, r, short ? MK13_LOOK : { warhead: MAT.gun, nose: 0.8, whAt: 0.76 });
  for (const s of [0.23, 0.77]) strap(ctx, s * L, r);
  ctx.restore();
}
/** 発射管 1 本（Elco 77。口は艇首＝右） */
export function tube(ctx: PenCtx): void {
  const y = -20;
  for (const x of [-60, 60]) plate(ctx, [[x - 11, 1], [x - 6, -10], [x + 6, -10], [x + 11, 1]], 0x46525e, { hi: 0.35 });
  lathe(ctx, [[-98, 7], [-92, 11], [-86, 12]], MAT.gun, y);
  lathe(ctx, [[-86, 12], [92, 12]], MAT.steel, y);
  for (const x of [-88, -50, -6, 40, 88]) lathe(ctx, [[x, 13.6], [x + 5, 13.6]], MAT.gun, y);
  ctx.fillStyle = '#070b10';
  ctx.beginPath();
  ctx.ellipse(93, y, 2.4, 10.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = rgba(0xcfe0ee, 0.7);
  ctx.lineWidth = 1;
  ctx.stroke();
  box(ctx, -34, y - 18, 20, 6, 0xb98634, { r: 2 });
}

/** 手前の舷の魚雷の絵（tube ＝ 発射管・long ＝ Mk 8・short ＝ Mk 13）。ctx は STORE_TORP_BOX の左上が原点 */
export type StoreTorpLook = 'tube' | 'long' | 'short';
export function paintStoreTorp(ctx: PenCtx, look: StoreTorpLook): void {
  ctx.save();
  ctx.translate(STORE_TORP_BOX.ox, STORE_TORP_BOX.oy);
  if (look === 'tube') tube(ctx);
  else rackTorpedo(ctx, look === 'short');
  ctx.restore();
}

/** 開いた船腹: 肋材・床・灯り（中に機関や燃料タンクの絵を重ねる）。ctx は STORE_CUT_BOX の左上が原点・中心が付く所の輪の中心 */
export function paintStoreHullCut(ctx: PenCtx): void {
  const w = 110;
  const h = 46;
  const path = (): void => {
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 9, -h / 2 + 1);
    ctx.lineTo(w / 2 - 14, -h / 2 - 1);
    ctx.quadraticCurveTo(w / 2, -h / 2, w / 2 + 1, -4);
    ctx.lineTo(w / 2 - 3, h / 2 - 6);
    ctx.quadraticCurveTo(w / 2 - 6, h / 2, w / 2 - 18, h / 2);
    ctx.lineTo(-w / 2 + 6, h / 2 - 1);
    ctx.quadraticCurveTo(-w / 2 - 1, h / 2 - 3, -w / 2, h / 2 - 14);
    ctx.lineTo(-w / 2 + 1, -h / 2 + 9);
    ctx.closePath();
  };
  ctx.save();
  ctx.translate(STORE_CUT_BOX.ox, STORE_CUT_BOX.oy);
  path();
  ctx.fillStyle = '#1c130a';
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, 0, -h * 0.4, w * 0.62, 0xffa048, 0.66, h * 0.95);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = flatG(ctx, -h / 2, h / 2, 0x6b4c2c);
  for (let x = -w / 2 + 12; x < w / 2; x += 21) ctx.fillRect(x, -h / 2, 4, h);
  ctx.fillStyle = rgba(0x2a1c0e, 0.95);
  ctx.fillRect(-w / 2, h / 2 - 7, w, 8);
  ctx.restore();
  for (const [c, a, lw] of [[0x05080c, 0.9, 4], [0xffdcae, 0.8, 1.7]] as const) {
    path();
    ctx.strokeStyle = rgba(c, a);
    ctx.lineWidth = lw;
    ctx.stroke();
  }
  ctx.restore();
}

/** 檣の横に出たレーダーの覆い（基準の点は付く所。左の腕が檣へ届く） */
export function paintStoreDome(ctx: PenCtx): void {
  paintLayers(ctx, {
    rim: 0.7,
    body: (c) => {
      c.translate(STORE_DOME_BOX.ox, STORE_DOME_BOX.oy);
      line(c, [[-28, 7], [0, 3]], 0x6b7987, 4.4);
      line(c, [[-26, 1], [-8, 5]], 0x3a4753, 2.4);
      const g = c.createLinearGradient(-16, 0, 16, 0);
      for (const [t, q] of [[0, mix(0xaebac6, INK, 0.45)], [0.3, mix(0xaebac6, WORK_LAMP, 0.6)], [0.55, 0xaebac6], [0.9, mix(0xaebac6, INK, 0.6)], [1, mix(0xaebac6, COOL_RIM, 0.3)]] as const) g.addColorStop(t, rgba(q, 1));
      c.beginPath();
      c.moveTo(-16, 3);
      c.lineTo(-16, -14);
      c.bezierCurveTo(-16, -36, 16, -36, 16, -14);
      c.lineTo(16, 3);
      c.closePath();
      c.fillStyle = g;
      c.fill();
      c.strokeStyle = rgba(INK, 0.7);
      c.lineWidth = 1;
      c.stroke();
      c.fillStyle = rgba(INK, 0.5);
      c.fillRect(-16, -4, 32, 1.8);
    },
  });
}

/** 金の縁の艦橋の 2 人（歴戦の乗員を積んだ時に艇の 2 人へ重ねる。基準の点は 2 人の足元の中央） */
export function paintStoreCrew(ctx: PenCtx, type: StoreBoatId): void {
  const spot = storeCrewSpot(type);
  ctx.save();
  ctx.translate(STORE_CREW_BOX.ox, STORE_CREW_BOX.oy);
  for (const [x, y, k] of BOAT_PLANS[type].men) man(ctx, x - spot.x, spot.y - y, k, true);
  ctx.restore();
}
