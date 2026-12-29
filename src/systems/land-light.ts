// 灯りと火に照らされた陸（v0.13.17。前は波の無い淡い光を岸に置いていた）: 焼いてある手前の段の絵（systems/land-fx が置いた切れ）を、星弾・照明弾・探照灯・火の形の中だけもう 1 回、足し算で塗る（GLSL は land-light-shader）。
// 新しい絵は作らない・陸に掛かる灯りが無ければ何も描かない・名の字と上陸の帯（深さ 1〜）の下。塗るのは灯りの形を LAND_LIT_ROW_M の段ごとに切った四角だけ。§7: 描く間に確保しない。
import type Phaser from 'phaser';
import { mixRgb } from '../assets/sea-shape';
import { LAND_LIT_BEAM, LAND_LIT_DAY, LAND_LIT_FIRE, LAND_LIT_FIRE_REACH, LAND_LIT_HIGH_M, LAND_LIT_LOW_M, LAND_LIT_POOL, LAND_LIT_ROW_M, LAND_LIT_TINT } from '../config/land-light-config';
import type { LightSlots } from './light-slots';
import { LIGHT_KIND } from './light-slots';
import { packTint } from './quad-pen';
import type { LitBeam, LitPool } from './sea-light-probe';
import { radiusOf } from './sea-light-probe';
import type { SeaPen } from './sea-pen';
import { KIND_BEAM, KIND_FIRE, KIND_POOL, KIND_SOFT } from './sea-shader';
import { shipDay } from './ship-lights';

/** 置いてある手前の段の 1 枚: 世界の四角 m・絵の中の場所の 1 次式（u ＝ u0 ＋ (x − x0) ku）・岸の線の y と陸の向き */
export interface LitTile {
  readonly img: Phaser.GameObjects.Image;
  readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number;
  readonly u0: number; readonly ku: number; readonly v0: number; readonly kv: number;
  readonly shoreY: number; readonly sign: number;
  /** 灯りを受ける割合（左の辺・右の辺。上に別の絵が溶けて重なる所は減る） */
  readonly litL: number; readonly litR: number;
}
/** 今の任務の手前の段の絵（書くのは systems/land-fx だけ） */
export const litLand: LitTile[] = [];

const smooth = (a: number, b: number, v: number): number => {
  const t = v <= a ? 0 : v >= b ? 1 : (v - a) / (b - a);
  return t * t * (3 - 2 * t);
};

/** 今描いている灯り 1 つ。場所の 1 次式 loc ＝ [u の定数, x の係数, y の係数, v の定数, x, y] */
const loc = new Float64Array(6);
let kind = 0, rgb = 0, power = 0, fade = LAND_LIT_HIGH_M;
/** 形の外枠 */
let bx0 = 0, bx1 = 0, by0 = 0, by1 = 0;
/** 円（中心・半径）か、扇の 3 つの角 */
let cx = 0, cy = 0, cr = 0;
const tri = new Float64Array(6);
/** 段の中の形の横の範囲 */
let sx0 = 0, sx1 = 0;

function edge(ax: number, ay: number, bx: number, by: number, y0: number, y1: number): void {
  if ((ay < y0 && by < y0) || (ay > y1 && by > y1)) return;
  const dy = by - ay;
  let a = 0, b = 1;
  if (Math.abs(dy) > 1e-6) {
    const p = (y0 - ay) / dy, q = (y1 - ay) / dy;
    a = Math.max(0, Math.min(p, q));
    b = Math.min(1, Math.max(p, q));
  }
  const xa = ax + (bx - ax) * a, xb = ax + (bx - ax) * b;
  sx0 = Math.min(sx0, xa, xb);
  sx1 = Math.max(sx1, xa, xb);
}
/** 段 y0〜y1 に掛かる形の横の範囲を sx0・sx1 へ（無ければ偽） */
function span(y0: number, y1: number): boolean {
  if (kind !== KIND_BEAM) {
    const dy = Math.max(0, y0 - cy, cy - y1);
    if (dy >= cr) return false;
    const h = Math.sqrt(cr * cr - dy * dy);
    sx0 = cx - h;
    sx1 = cx + h;
    return true;
  }
  sx0 = Infinity;
  sx1 = -Infinity;
  edge(tri[0]!, tri[1]!, tri[2]!, tri[3]!, y0, y1);
  edge(tri[2]!, tri[3]!, tri[4]!, tri[5]!, y0, y1);
  edge(tri[4]!, tri[5]!, tri[0]!, tri[1]!, y0, y1);
  return sx1 > sx0;
}

/** 今見ている切れの四隅の濃さ × 灯りを受ける割合（浮かんでいる途中・縁の外で海へ溶ける所は、その濃さの分だけ照らす。Phaser の setAlpha(4 つ) は alpha を書かない） */
let aTL = 0, aTR = 0, aBL = 0, aBR = 0;
function corners(t: LitTile): boolean {
  const { img } = t;
  aTL = img.alphaTopLeft * t.litL;
  aTR = img.alphaTopRight * t.litR;
  aBL = img.alphaBottomLeft * t.litL;
  aBR = img.alphaBottomRight * t.litR;
  return Math.max(aTL, aTR, aBL, aBR) * power > 0.004;
}
/** 切れの中の場所 u・v（0〜1）の光の色。k は奥への薄れ */
function lightAt(u: number, v: number, k: number): number {
  const top = aTL + (aTR - aTL) * u, low = aBL + (aBR - aBL) * u;
  return packTint(rgb, power * k * (top + (low - top) * v));
}

/** 今の灯りを 1 枚の切れの上に（段ごとの四角。奥へ薄れる） */
function onTile(pen: SeaPen, t: LitTile): void {
  if (t.x1 < bx0 || t.x0 > bx1 || t.y1 < by0 || t.y0 > by1 || !t.img.visible || !corners(t)) return;
  const w = t.x1 - t.x0, h = t.y1 - t.y0;
  let near = Math.max(0, t.sign > 0 ? Math.max(t.y0, by0) - t.shoreY : t.shoreY - Math.min(t.y1, by1));
  const deep = Math.min(fade[1], t.sign > 0 ? Math.min(t.y1, by1) - t.shoreY : t.shoreY - Math.max(t.y0, by0));
  let first = true;
  while (near < deep) {
    const far = Math.min(deep, near + LAND_LIT_ROW_M);
    const ya = t.shoreY + t.sign * near, yb = t.shoreY + t.sign * far, y0 = Math.min(ya, yb), y1 = Math.max(ya, yb);
    if (span(y0, y1)) {
      const x0 = Math.max(t.x0, sx0), x1 = Math.min(t.x1, sx1);
      if (x1 > x0) {
        if (first) pen.picture((t.img.frame as unknown as { glTexture: unknown }).glTexture);
        first = false;
        const kn = 1 - smooth(fade[0], fade[1], near), kf = 1 - smooth(fade[0], fade[1], far), k0 = t.sign > 0 ? kn : kf, k1 = t.sign > 0 ? kf : kn;
        const l = (x0 - t.x0) / w, r = (x1 - t.x0) / w, v0 = (y0 - t.y0) / h, v1 = (y1 - t.y0) / h;
        pen.patch(x0, y0, x1, y1, t.u0 + (x0 - t.x0) * t.ku, t.v0 + (y0 - t.y0) * t.kv, t.u0 + (x1 - t.x0) * t.ku, t.v0 + (y1 - t.y0) * t.kv, loc, lightAt(l, v0, k0), lightAt(r, v0, k0), lightAt(l, v1, k1), lightAt(r, v1, k1));
      }
    }
    near = far;
  }
}
function draw(pen: SeaPen): void {
  pen.kind = kind;
  for (let i = 0; i < litLand.length; i++) onTile(pen, litLand[i]!);
}
/** 岸の内だけの灯り（どの切れにも届かない）か */
function reaches(): boolean {
  for (let i = 0; i < litLand.length; i++) {
    const t = litLand[i]!;
    if (t.x1 >= bx0 && t.x0 <= bx1 && t.y1 >= by0 && t.y0 <= by1) return true;
  }
  return false;
}

function round(pen: SeaPen, x: number, y: number, R: number, k: number, color: number, p: number, f: readonly [number, number]): void {
  bx0 = x - R; bx1 = x + R; by0 = y - R; by1 = y + R;
  if (p <= 0 || !reaches() || !pen.near(x, y, R)) return;
  kind = k; rgb = color; power = Math.min(1, p); fade = f;
  cx = x; cy = y; cr = R;
  loc[0] = -x / R; loc[1] = 1 / R; loc[2] = 0; loc[3] = -y / R; loc[4] = 0; loc[5] = 1 / R;
  draw(pen);
}
/** 夜明けの光の中では灯りが負ける */
const dayK = (): number => 1 + (LAND_LIT_DAY - 1) * shipDay.t;

/** 星弾・照明弾の溜まり（p は今の明るさ） */
export function landPool(pen: SeaPen, q: LitPool, p: number): void {
  round(pen, q.img.x, q.img.y, radiusOf(q), q.softM > 0 ? KIND_SOFT : KIND_POOL, LAND_LIT_TINT, p * LAND_LIT_POOL * dayK(), LAND_LIT_HIGH_M);
}
/** 探照灯の扇: 岸の木に当たり、少し奥で消える（低い所の光） */
export function landBeam(pen: SeaPen, b: LitBeam): void {
  const o = b.img, len = o.displayHeight, tan = o.displayWidth / 2 / len, a = o.rotation, fx = Math.sin(a), fy = -Math.cos(a);
  const p = Math.min(1, o.alpha / b.base) * LAND_LIT_BEAM * dayK();
  const w = len * tan, ex = o.x + fx * len, ey = o.y + fy * len;
  tri[0] = o.x; tri[1] = o.y; tri[2] = ex - fy * w; tri[3] = ey + fx * w; tri[4] = ex + fy * w; tri[5] = ey - fx * w;
  bx0 = Math.min(tri[0]!, tri[2]!, tri[4]!); bx1 = Math.max(tri[0]!, tri[2]!, tri[4]!); by0 = Math.min(tri[1]!, tri[3]!, tri[5]!); by1 = Math.max(tri[1]!, tri[3]!, tri[5]!);
  if (p <= 0 || !reaches() || !pen.near(o.x + (fx * len) / 2, o.y + (fy * len) / 2, len * 0.56)) return;
  kind = KIND_BEAM; rgb = LAND_LIT_TINT; power = p; fade = LAND_LIT_LOW_M;
  loc[0] = -(o.x * fx + o.y * fy) / len; loc[1] = fx / len; loc[2] = fy / len; // 射程の割合
  loc[3] = (o.x * fy - o.y * fx) / w; loc[4] = -fy / w; loc[5] = fx / w; // 横（扇の先の半分の幅で 1）
  draw(pen);
}
/** 燃え続ける火と大きい爆発だけ（小さい砲口と命中の瞬きでは木をちらつかせない） */
export function landFire(pen: SeaPen, L: LightSlots, i: number): void {
  const k = L.kind[i]!;
  if (k !== LIGHT_KIND.fire && k !== LIGHT_KIND.blast) return;
  round(pen, L.x[i]!, L.y[i]!, L.r[i]! * LAND_LIT_FIRE_REACH, KIND_FIRE, mixRgb(LAND_LIT_TINT, L.rgb[i]!, 0.7), L.now[i]! * LAND_LIT_FIRE * dayK(), LAND_LIT_LOW_M);
}
