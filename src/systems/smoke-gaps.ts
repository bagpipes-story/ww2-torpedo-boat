// 煙幕の中の「すき間」の持ち主（規則は 1 つ）: 煙幕の下に入った船体（自艇・隊の艇・僚艇・敵の艦。systems/wake-fx が登録した一覧）と印（水路のブイ・機雷・生存者の群・味方の艇。systems/rescue-view が登録）のまわりで、煙が船体に沿ってほどける。
// 見えない物（α 0・隠した絵）にはすき間を開けない＝見つかっていない敵を教えない。Phaser は型だけ。§7: 確保は constructor と登録の時だけ。
import type Phaser from 'phaser';
import { GAP_AHEAD, GAP_D2, GAP_MAX, GAP_NEAR, GAP_OUT_M, GAP_OUT_PX, GAP_REST, GAP_SHIP_FROM_M, GAP_SHIP_K, GAP_SHIP_OUT_M } from '../config/smoke-gap-config';
import type { SmokePuff } from '../core/smoke';
import { hullsOf } from './hull-near';

/** 船体の一覧に無い、煙幕の下でも見えていてほしい絵（Phaser の Image が満たす img・半分の長さと幅 m・絵の中心から下への寄せ m・すき間の深さ） */
export interface SmokeMark {
  readonly img: { readonly x: number; readonly y: number; readonly visible: boolean; readonly alpha: number; readonly rotation: number };
  readonly halfL: number;
  readonly halfB: number;
  readonly dy: number;
  readonly k: number;
}
/** 船体の外への m と深さ（艇と艦で違う） */
const outOf = (lenM: number, i: 0 | 1): number => (lenM >= GAP_SHIP_FROM_M ? GAP_SHIP_OUT_M : GAP_OUT_M[i]);
const deepOf = (lenM: number): number => (lenM >= GAP_SHIP_FROM_M ? GAP_SHIP_K : 1);
/** 印 1 つ: 絵の中心から outM まで（丸い印）か、船体の絵 w × h（縦が前後）のまわり */
export const roundMark = (img: SmokeMark['img'], outM: number, dy = 0, tallM = outM, k = 1): SmokeMark => ({ img, halfL: tallM, halfB: outM, dy, k });
export const hullMark = (img: SmokeMark['img'] & { readonly displayWidth: number; readonly displayHeight: number }): SmokeMark => {
  const len = img.displayHeight;
  return { img, halfL: len / 2 + outOf(len, 0), halfB: img.displayWidth / 2 + outOf(len, 1), dy: 0, k: deepOf(len) };
};
const marks = new WeakMap<Phaser.Scene, readonly SmokeMark[]>();
const NONE: readonly SmokeMark[] = [];
/** 戻り＝一覧を捨てる口（場面は任務ごとに使い回される＝消した絵を次の任務まで持たない） */
export function registerSmokeMarks(scene: Phaser.Scene, list: readonly SmokeMark[]): () => void {
  marks.set(scene, list);
  return () => {
    if (marks.get(scene) === list) marks.delete(scene);
  };
}

/** 楕円の中の場所の 2 乗 d2（1＝すき間の線）での、残る煙の割合（GLSL の式と同じ。縁の崩しは別） */
export function gapKeep(d2: number, k = 1): number {
  const t = Math.min(1, Math.max(0, (d2 - GAP_D2[0]) / (GAP_D2[1] - GAP_D2[0])));
  const s = t * t * (3 - 2 * t);
  return 1 - k * (1 - GAP_REST) * (1 - s * s * s);
}

/** すき間 1 つの数: 中心 x・y、前の向き / 長い半径、右の向き / 短い半径、深さ、長い半径 */
export const GAP_COLS = 8;

export class SmokeGaps {
  readonly at = new Float64Array(GAP_MAX * GAP_COLS);
  n = 0;
  /** 今の玉に近いすき間の番（近い順。無ければ −1） */
  readonly near = new Int16Array(GAP_NEAR).fill(-1);
  private readonly d = new Float64Array(GAP_NEAR);

  constructor(private readonly scene: Phaser.Scene) {}

  /** 煙の玉の並び（体の半径 r m）に掛かる船体と印を集める。scale は画面の px / m */
  gather(puffs: readonly SmokePuff[], r: number, scale: number): void {
    this.n = 0;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (let i = 0; i < puffs.length; i++) {
      const p = puffs[i]!;
      if (!p.active) continue;
      x0 = Math.min(x0, p.x);
      y0 = Math.min(y0, p.y);
      x1 = Math.max(x1, p.x);
      y1 = Math.max(y1, p.y);
    }
    const out = Math.max(0, GAP_OUT_PX / scale - GAP_OUT_M[1]);
    const hulls = hullsOf(this.scene);
    for (let i = 0; i < hulls.length; i++) {
      const h = hulls[i]!;
      const a = h.len / 2 + outOf(h.len, 0) + out;
      if (h.alpha <= 0 || h.x < x0 - r - a || h.x > x1 + r + a || h.y < y0 - r - a || h.y > y1 + r + a) continue;
      const s = h.len >= GAP_SHIP_FROM_M ? 0 : h.len * GAP_AHEAD;
      this.add(h.x + h.fx * s, h.y + h.fy * s, h.fx, h.fy, a, h.beam / 2 + outOf(h.len, 1) + out, h.alpha * deepOf(h.len));
    }
    const list = marks.get(this.scene) ?? NONE;
    for (let i = 0; i < list.length; i++) {
      const m = list[i]!;
      const g = m.img;
      const a = m.halfL + out;
      const y = g.y + m.dy;
      if (!g.visible || g.x < x0 - r - a || g.x > x1 + r + a || y < y0 - r - a || y > y1 + r + a) continue;
      const q = m.halfL === m.halfB ? g.x * 1.7 + g.y : g.rotation; // 丸い印のすき間は 1 つずつ回す（同じ形の穴が並ばない）
      this.add(g.x, y, Math.sin(q), -Math.cos(q), a, m.halfB + out, Math.min(1, g.alpha * 2) * m.k);
    }
  }

  private add(x: number, y: number, fx: number, fy: number, a: number, b: number, k: number): void {
    if (this.n >= GAP_MAX) return;
    const g = this.at;
    let o = this.n++ * GAP_COLS;
    g[o++] = x;
    g[o++] = y;
    g[o++] = fx / a;
    g[o++] = fy / a;
    g[o++] = -fy / b;
    g[o++] = fx / b;
    g[o++] = k;
    g[o] = a;
  }

  /** 中心 (x, y)・届く半径 r の玉に掛かるすき間を near へ（近い順） */
  pick(x: number, y: number, r: number): void {
    const { near, d, at } = this;
    near.fill(-1);
    for (let i = 0; i < this.n; i++) {
      const o = i * GAP_COLS;
      const reach = r + at[o + 7]! * 1.4;
      const q = (at[o]! - x) * (at[o]! - x) + (at[o + 1]! - y) * (at[o + 1]! - y);
      if (q > reach * reach) continue;
      let k = GAP_NEAR;
      while (k > 0 && (near[k - 1]! < 0 || q < d[k - 1]!)) k--;
      if (k >= GAP_NEAR) continue;
      for (let j = GAP_NEAR - 1; j > k; j--) {
        near[j] = near[j - 1]!;
        d[j] = d[j - 1]!;
      }
      near[k] = i;
      d[k] = q;
    }
  }
}
