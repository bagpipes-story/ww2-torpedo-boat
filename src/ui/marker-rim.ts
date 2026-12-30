// 端の印の通り道（v0.13.20。純粋。tests/marker-rim）: 画面の縁と、押す物・左上の札・舵輪のすぐ外を 1 周する道。印の真ん中はいつもこの道の上（か、その 40 px 内側まで）＝海の真ん中へ入って来ない。
// 道は作る時に 1 回だけ点の列にする（8 px おき）。形が替わる時（札の幅・技能の列の長さ）だけ作り直す。
import { KEEP, PIN, RIM } from '../config/hud-sea-config';

export interface RimShape {
  readonly W: number;
  /** 左上の札の右端・技能の列のいちばん上の盤の真ん中（無ければ 720） */
  readonly cardRight: number;
  readonly columnTop: number;
}
/** 点の列（道の順）と、その点での「内へ」の向き（長さ 1） */
export interface Rim { readonly n: number; readonly x: Float32Array; readonly y: Float32Array; readonly ix: Float32Array; readonly iy: Float32Array }

/** 舵輪・丸の角をよける余白 */
const PAD = 8;

/** 舵輪の中心から向き d（度。上が 0）へ、印の箱（数字の字まで）が舵輪に掛からない一番近い点 */
function clearOfDial(d: number): [number, number] {
  const { dial } = KEEP;
  const s = Math.sin((d * Math.PI) / 180);
  const c = -Math.cos((d * Math.PI) / 180);
  for (let r: number = dial.r; ; r += 2) {
    const dx = Math.max(0, r * s - PIN.half - 4);
    const dy = Math.max(0, -(r * c + PIN.down));
    if (Math.hypot(dx, dy) >= dial.r + 4) return [dial.x + r * s, dial.y + r * c];
  }
}

/** 道の角の点（時計回り。左上の札の右から） */
export function rimCorners(s: RimShape): readonly (readonly [number, number])[] {
  const { W } = s;
  const { card, pause, dial, gun, column, build } = KEEP;
  const cx = s.cardRight + PIN.half + PAD;
  const out: [number, number][] = [[cx, RIM.top]];
  const colX = W - column.dx - PIN.half - PAD;
  const colTop = s.columnTop - column.half - PIN.down - 2;
  if (colTop > RIM.top + 20) out.push([W - RIM.side, RIM.top], [W - RIM.side, colTop], [colX, colTop]);
  else out.push([colX, RIM.top]);
  // 列の左 → 魚雷の弧の左上 → 機銃の上と左 → 下の縁
  out.push([colX, 436], [W - 204, 468], [W - gun.dx - 56, gun.y - gun.r - PIN.down], [W - gun.dx - gun.r - PIN.half - PAD, gun.y - 62], [W - gun.dx - gun.r - PIN.half - PAD, RIM.bottom]);
  const left = Math.max(dial.x + dial.r, build.x1 - 24) + PIN.half + PAD;
  out.push([left + 14, RIM.bottom], [dial.x + dial.r + PIN.half + PAD, dial.y + 30]);
  // 舵輪の右肩を回って、一時停止の塊の右 → 札の下
  for (let d = 80; d >= 12; d -= 17) out.push(clearOfDial(d));
  const px = pause.x + pause.r + PIN.half;
  out.push([px, 372], [px, card.y1 + PIN.up + PAD + 26], [px + 34, card.y1 + PIN.up + PAD], [cx, card.y1 + PIN.up + PAD]);
  return out;
}

export function buildRim(s: RimShape): Rim {
  const c = rimCorners(s);
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i < c.length; i++) {
    const [ax, ay] = c[i]!;
    const [bx, by] = c[(i + 1) % c.length]!;
    const len = Math.hypot(bx - ax, by - ay);
    const n = Math.max(1, Math.round(len / RIM.step));
    for (let k = 0; k < n; k++) {
      xs.push(ax + ((bx - ax) * k) / n);
      ys.push(ay + ((by - ay) * k) / n);
    }
  }
  const n = xs.length;
  const o = { n, x: new Float32Array(xs), y: new Float32Array(ys), ix: new Float32Array(n), iy: new Float32Array(n) };
  for (let i = 0; i < n; i++) {
    const a = (i + n - 3) % n;
    const b = (i + 3) % n;
    const dx = o.x[b]! - o.x[a]!;
    const dy = o.y[b]! - o.y[a]!;
    const len = Math.hypot(dx, dy) || 1;
    o.ix[i] = -dy / len; // 時計回りの道の右側＝内（画面の y は下向き）
    o.iy[i] = dx / len;
  }
  return o;
}

/** 自艇 (bx, by) から向き (ux, uy) へ伸ばした線が道に当たる点の番号（向きの差が一番小さい点。同じくらいなら遠い方） */
export function rimHit(r: Rim, bx: number, by: number, ux: number, uy: number): number {
  let best = -Infinity;
  let k = 0;
  for (let i = 0; i < r.n; i += 3) {
    const q = facing(r, i, bx, by, ux, uy);
    if (q > best) {
      best = q;
      k = i;
    }
  }
  for (let d = -2; d <= 2; d++) {
    const i = (k + d + r.n) % r.n;
    const q = facing(r, i, bx, by, ux, uy);
    if (q > best) {
      best = q;
      k = i;
    }
  }
  return k;
}
function facing(r: Rim, i: number, bx: number, by: number, ux: number, uy: number): number {
  const dx = r.x[i]! - bx;
  const dy = r.y[i]! - by;
  const d = Math.hypot(dx, dy);
  return d < 1 ? -1 : (dx * ux + dy * uy) / d + d * 1e-6;
}
