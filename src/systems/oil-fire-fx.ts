// 沈んだ所で燃える油（v0.13.16）: 油の膜の上の、低く平たい炎の面（assets/fire-patch-sim のコマ送り）を大きさとコマをずらして 3 枚ずつ重ね、大きい面 1 つと小さい面 2 つに。風下へゆっくり流れ、終わりの 5 秒で縮んで消える。
// 前は立った炎を海に並べていて、誕生日の蝋燭に見えた。艦は大きく長く、艇はガソリンの火が 1 つ。持ち主は systems/sink-fx（枠ごと）。§7: 確保は constructor だけ。burn は書くだけ。乱数は絵だけ。
import type Phaser from 'phaser';
import { PATCH_FRAMES } from '../assets/fire-atlas';
import { FIRE_TEX_A, PATCH_H, PATCH_LOOP_S, PATCH_N, PATCH_W, WIND_DEG } from '../config/fire-art-config';
import { OIL_FIRE_DRIFT, OIL_FIRE_FADE_S, OIL_FIRE_PATCHES, OIL_FIRE_TINTS } from '../config/sink-art-config';
import { FX_DEPTH } from '../config/fx-depth-config';
import type { SeededRng } from '../core/rng';

/** 1 つの面に重ねる枚数と、その置き方 [風下へ, 横へ（長さの割合）, 大きさ, 輪のずれ] */
const LAYERS: readonly (readonly [number, number, number, number])[] = [[0, 0, 1, 0], [0.2, 0.09, 0.68, 0.4], [-0.21, -0.08, 0.58, 0.73]];
const NP = OIL_FIRE_PATCHES;
const NL = LAYERS.length;
const ROT = ((WIND_DEG - 90) * Math.PI) / 180;
const DX = Math.cos(ROT);
const DY = Math.sin(ROT);

export class OilFireFx {
  private readonly imgs: Phaser.GameObjects.Image[] = [];
  /** 面ごと: 沈む所からのずれ m・長さ m・燃え始めと終わりの秒・輪の位相 */
  private readonly x: Float32Array;
  private readonly y: Float32Array;
  private readonly len: Float32Array;
  private readonly from: Float32Array;
  private readonly to: Float32Array;
  private readonly ph: Float32Array;
  private readonly shown: Int8Array;
  private readonly hue: Int8Array;
  private t = 0;

  constructor(scene: Phaser.Scene, readonly slots: number, private readonly rng: SeededRng) {
    const n = slots * NP;
    this.x = new Float32Array(n);
    this.y = new Float32Array(n);
    this.len = new Float32Array(n);
    this.from = new Float32Array(n);
    this.to = new Float32Array(n);
    this.ph = new Float32Array(n);
    this.shown = new Int8Array(n * NL).fill(-1);
    this.hue = new Int8Array(n * NL).fill(-1);
    for (let i = 0; i < n * NL; i++) this.imgs.push(scene.add.image(0, 0, FIRE_TEX_A, PATCH_FRAMES[0]!).setRotation(ROT + ((i % 3) - 1) * 0.12).setFlipY(i % 2 === 1).setDepth(FX_DEPTH.flame).setVisible(false));
  }

  /** 枠 s に火を起こす: 広がり（中心からのずれの上限 m）・艇首の向き・一番大きい面の長さ m・燃える秒・面の数・燃え始める秒 */
  light(s: number, spreadM: number, rot: number, lengthM: number, lastS: number, patches = NP, fromS = 0.3): void {
    const r = this.rng;
    for (let k = 0; k < NP; k++) {
      const i = s * NP + k;
      const side = k === 0 ? 0.25 : k === 1 ? -1 : 1;
      const a = side * spreadM * r.nextRange(0.7, 1);
      const b = r.nextRange(-0.25, 0.25) * spreadM;
      this.x[i] = Math.sin(rot) * a + Math.cos(rot) * b;
      this.y[i] = -Math.cos(rot) * a + Math.sin(rot) * b;
      this.len[i] = lengthM * (k === 0 ? 1 : r.nextRange(0.42, 0.62));
      this.from[i] = k < patches ? fromS + k * 0.9 + r.nextRange(0, 0.4) : Infinity;
      this.to[i] = lastS * (k === 0 ? 1 : r.nextRange(0.6, 0.85));
      this.ph[i] = r.next();
    }
  }

  update(dt: number): void {
    this.t += dt;
  }

  /** 枠 s の今（中心と、火を起こしてからの秒）。戻りは火の強さの和 0〜1（海の光に使う） */
  burn(s: number, cx: number, cy: number, a: number): number {
    let sum = 0;
    for (let k = 0; k < NP; k++) {
      const i = s * NP + k;
      const on = a >= this.from[i]! && a < this.to[i]!;
      const g = on ? Math.min(1, (a - this.from[i]!) / 1.4) * Math.min(1, (this.to[i]! - a) / OIL_FIRE_FADE_S) : 0;
      sum += g * (k === 0 ? 0.6 : 0.2);
      const L = this.len[i]! * (0.35 + 0.65 * g);
      const d = OIL_FIRE_DRIFT * a;
      const hue = Math.min(OIL_FIRE_TINTS.length - 1, Math.floor(g * OIL_FIRE_TINTS.length));
      for (let q = 0; q < NL; q++) {
        const j = i * NL + q;
        const img = this.imgs[j]!;
        if (g <= 0) {
          if (img.visible) img.setVisible(false);
          continue;
        }
        const [ax, ay, sc, ph] = LAYERS[q]!;
        const fr = Math.floor((this.t / PATCH_LOOP_S + this.ph[i]! + ph) * PATCH_N) % PATCH_N;
        if (fr !== this.shown[j]) {
          this.shown[j] = fr;
          img.setFrame(PATCH_FRAMES[fr]!, false, false);
        }
        if (hue !== this.hue[j]) {
          this.hue[j] = hue;
          img.setTint(OIL_FIRE_TINTS[hue]!);
        }
        const u = ax * L + d;
        const v = ay * L;
        img.setPosition(cx + this.x[i]! + DX * u - DY * v, cy + this.y[i]! + DY * u + DX * v).setScale((L * sc) / PATCH_W, (L * sc * 0.62) / PATCH_H).setAlpha(Math.min(1, g * 2.2));
        if (!img.visible) img.setVisible(true);
      }
    }
    return Math.min(1, sum);
  }

  /** 枠 s の一番大きい火の点（油煙の出る所） */
  seatInto(out: Float32Array, s: number, cx: number, cy: number, a: number, k: number): void {
    const i = s * NP + (k % NP);
    const d = OIL_FIRE_DRIFT * a + this.len[i]! * 0.2;
    out[0] = cx + this.x[i]! + DX * d;
    out[1] = cy + this.y[i]! + DY * d;
  }

  clear(s: number): void {
    for (let j = s * NP * NL; j < (s + 1) * NP * NL; j++) if (this.imgs[j]!.visible) this.imgs[j]!.setVisible(false);
  }

  destroy(): void {
    for (const g of this.imgs) g.destroy();
    this.imgs.length = 0;
  }
}
