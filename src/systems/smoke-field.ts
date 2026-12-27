// 流れて残る煙の玉の共有プール（v0.13.16）: 大砲の火薬の煙・爆発の黒煙・蒸気・燃えた油の煙。どれも同じ 1 つの風で流れ、膨らみ、縁からちぎれて薄れる（コマは assets/fire-atlas の煙の玉。上からの淡い光で描いてあるので
// 大きくは回さず、左右の反転と少しの傾きだけで別の玉に見せる）。戦いの跡が何秒も残って、どこで撃ち合ったかが読める。
// §7: 確保は constructor だけ。puff・update は書くだけ。乱数は絵だけ（呼ぶ側の rng）。
import type Phaser from 'phaser';
import { SMOKE_FRAMES } from '../assets/fire-atlas';
import { FIRE_TEX_B, SMOKE_BODY, SMOKE_FIELD_POOL, SMOKE_GUN, SMOKE_KINDS, SMOKE_N, SMOKE_PX, SMOKE_TINT_SHARE, WIND_DEG, WIND_MPS } from '../config/fire-art-config';
import { FX_DEPTH } from '../config/fx-depth-config';
import type { SeededRng } from '../core/rng';
import { FireView } from './fire-view';

const DEG = Math.PI / 180;
/** 半径 1 m の玉の絵の倍 */
export const SMOKE_PER_M = 1 / (SMOKE_PX * SMOKE_BODY);

/** 煙の玉の年の割合 u → コマ（生まれてすぐは締まった玉・後半でちぎれる） */
export function smokeFrame(u: number): number {
  const f = Math.floor(Math.pow(u, 1.25) * SMOKE_N);
  return f < 0 ? 0 : f >= SMOKE_N ? SMOKE_N - 1 : f;
}
/** 膨らみ（速く膨らんで緩む） */
export function smokeRadius(u: number, r0: number, r1: number): number {
  return r0 + (r1 - r0) * (1 - (1 - u) * (1 - u));
}
/** 濃さ（すぐ出て、寿命の後ろ半分で消える） */
export function smokeAlpha(u: number, max: number): number {
  if (u >= 1) return 0;
  const inA = u < 0.06 ? u / 0.06 : 1;
  const out = u < 0.45 ? 1 : 1 - (u - 0.45) / 0.55;
  return max * inA * out;
}

export class SmokeField {
  private readonly imgs: Phaser.GameObjects.Image[] = [];
  private readonly age: Float32Array;
  private readonly kind: Uint8Array;
  private readonly form: Uint8Array;
  private readonly x: Float32Array;
  private readonly y: Float32Array;
  private readonly vx: Float32Array;
  private readonly vy: Float32Array;
  private readonly r: Float32Array;
  private readonly life: Float32Array;
  private readonly frame: Int8Array;
  private readonly tint: Int8Array;
  /** まだ濃く見えている玉を使い直した回数（測り） */
  cut = 0;

  constructor(scene: Phaser.Scene, readonly n = SMOKE_FIELD_POOL, readonly view = new FireView(scene)) {
    this.age = new Float32Array(n).fill(Infinity);
    this.kind = new Uint8Array(n);
    this.form = new Uint8Array(n);
    this.x = new Float32Array(n);
    this.y = new Float32Array(n);
    this.vx = new Float32Array(n);
    this.vy = new Float32Array(n);
    this.r = new Float32Array(n);
    this.life = new Float32Array(n);
    this.frame = new Int8Array(n);
    this.tint = new Int8Array(n);
    for (let i = 0; i < n; i++) this.imgs.push(scene.add.image(0, 0, FIRE_TEX_B, SMOKE_FRAMES[0]![0]).setDepth(FX_DEPTH.fieldSmoke).setVisible(false));
  }

  /** 玉を 1 つ（半径 m・始まるまでの秒・初めの速さ m/秒＝すぐ風に負ける） */
  puff(rng: SeededRng, kind: number, x: number, y: number, radiusM: number, delayS = 0, vx = 0, vy = 0): void {
    if (!this.view.worth(radiusM)) return;
    const i = this.pick(kind);
    if (i < 0) return;
    const k = SMOKE_KINDS[kind]!;
    const a = (WIND_DEG + rng.nextRange(-9, 9)) * DEG;
    const w = WIND_MPS * k.wind * rng.nextRange(0.8, 1.2);
    this.age[i] = -delayS;
    this.kind[i] = kind;
    this.form[i] = Math.floor(rng.next() * SMOKE_FRAMES.length);
    // 初めの勢いは抵抗で 0.5 秒ほどで止まる＝その分だけ先の点から始める（毎フレームの抵抗の計算をしない）
    this.x[i] = x + vx * 0.4;
    this.y[i] = y + vy * 0.4;
    this.vx[i] = Math.sin(a) * w;
    this.vy[i] = -Math.cos(a) * w - k.rise;
    this.r[i] = radiusM * rng.nextRange(0.85, 1.15);
    this.life[i] = k.lifeS * rng.nextRange(0.85, 1.15);
    this.frame[i] = -1;
    this.tint[i] = -1;
    this.imgs[i]!.setRotation(rng.nextRange(-0.5, 0.5)).setFlipX(rng.next() < 0.5).setVisible(false);
  }

  /** 空いた玉。無ければ、大砲の煙は出さず（−1）、ほか（爆発・油・蒸気）は一番年を取った大砲の煙を、それも無ければ一番年を取った玉を使い直す */
  private pick(kind: number): number {
    let best = -1;
    let most = -1;
    for (let i = 0; i < this.n; i++) {
      if (this.age[i] === Infinity) return i;
      const u = this.age[i]! / this.life[i]! + (this.kind[i] === SMOKE_GUN ? 1 : 0);
      if (u > most) {
        most = u;
        best = i;
      }
    }
    if (kind === SMOKE_GUN) return -1;
    if (most < 0.7) this.cut++;
    return best;
  }

  update(dt: number): void {
    for (let i = 0; i < this.n; i++) {
      if (this.age[i] === Infinity) continue;
      const a = this.age[i]! + dt;
      this.age[i] = a;
      if (a < 0) continue;
      const img = this.imgs[i]!;
      const u = a / this.life[i]!;
      if (u >= 1) {
        this.age[i] = Infinity;
        if (img.visible) img.setVisible(false);
        continue;
      }
      const k = SMOKE_KINDS[this.kind[i]!]!;
      const f = smokeFrame(u);
      if (f !== this.frame[i]) {
        this.frame[i] = f;
        img.setFrame(SMOKE_FRAMES[this.form[i]!]![f]!, false, false);
      }
      const c = Math.min(k.tints.length - 1, Math.floor((u / SMOKE_TINT_SHARE) * k.tints.length));
      if (c !== this.tint[i]) {
        this.tint[i] = c;
        img.setTint(k.tints[c]!);
      }
      const r = smokeRadius(u, k.r0, k.r1) * this.r[i]!;
      const x = this.x[i]! + this.vx[i]! * a;
      const y = this.y[i]! + this.vy[i]! * a;
      const seen = this.view.count(x, y, r); // 画面の外の玉は隠す（年は進む）
      img.setPosition(x, y).setScale(r * SMOKE_PER_M).setAlpha(smokeAlpha(u, k.alpha));
      if (seen !== img.visible) img.setVisible(seen);
    }
  }

  get live(): number {
    let k = 0;
    for (let i = 0; i < this.n; i++) if (this.age[i] !== Infinity && this.age[i]! >= 0) k++;
    return k;
  }

  destroy(): void {
    for (const im of this.imgs) im.destroy();
    this.imgs.length = 0;
  }
}
