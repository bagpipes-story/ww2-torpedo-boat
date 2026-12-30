// 爆風が海に残す跡（v0.13.16）: 主砲の砲口の前で押しつぶされた水面・大きい艦の爆発の衝撃のうねり・沈んだ所に湧く広い泡。絵は水柱の輪と泡のこま（tex-water-flip の ripple・foam）を借りる
// ＝水柱と同じ水に見える。細い線の輪は使わない（画面の印に見えた）。1 枚の層にまとめて描く（航跡の下）。§7: 確保は constructor だけ。put・update・描く口は数を書くだけ。
import type Phaser from 'phaser';
import { ensureFxArt } from '../assets/fx-art-queue';
import { SEA_SHOCK_SLOTS } from '../config/fire-art-config';
import { FX_DEPTH } from '../config/fx-depth-config';
import { FLIP_SHEET, WATER_FLIP_KEY } from '../config/water-art-config';
import { addQuadLayer, glTextureOf } from './quad-layer';
import type { QuadPen } from './quad-pen';
import { drawFlip } from './water-spouts';

const N = SEA_SHOCK_SLOTS;

export class SeaShock {
  private readonly layer: Phaser.GameObjects.Image;
  private readonly foam = new Uint8Array(N);
  private readonly age = new Float32Array(N).fill(Infinity);
  private readonly life = new Float32Array(N);
  private readonly x = new Float32Array(N);
  private readonly y = new Float32Array(N);
  private readonly w = new Float32Array(N);
  private readonly h = new Float32Array(N);
  private readonly from = new Float32Array(N);
  private readonly cos = new Float32Array(N);
  private readonly sin = new Float32Array(N);
  private readonly alpha = new Float32Array(N);
  private readonly rgb = new Uint32Array(N);
  private next = 0;

  constructor(scene: Phaser.Scene) {
    ensureFxArt(scene);
    const tex = glTextureOf(scene, WATER_FLIP_KEY);
    this.layer = addQuadLayer(scene, FX_DEPTH.ripple, (pen) => {
      if (tex === null) return;
      let any = false;
      for (let i = 0; i < N; i++) {
        if (this.age[i] === Infinity || this.age[i]! < 0) continue;
        if (!any) pen.use(tex);
        any = true;
        this.draw(pen, i);
      }
    });
  }

  /** 跡を 1 つ: 泡（foam）か、うねりの輪か・中心・広がり切った幅と高さ m・向き（幅の向きのラジアン）・秒・濃さ・色・始まりの大きさの割合・遅れ */
  put(foam: boolean, x: number, y: number, w: number, h: number, rot: number, lifeS: number, alpha: number, rgb: number, from: number, delayS = 0): void {
    const i = this.next;
    this.next = (i + 1) % N;
    this.foam[i] = foam ? 1 : 0;
    this.age[i] = -delayS;
    this.life[i] = lifeS;
    this.x[i] = x;
    this.y[i] = y;
    this.w[i] = w;
    this.h[i] = h;
    this.from[i] = from;
    this.cos[i] = Math.cos(rot);
    this.sin[i] = Math.sin(rot);
    this.alpha[i] = alpha;
    this.rgb[i] = rgb;
  }

  update(dt: number): void {
    for (let i = 0; i < N; i++) {
      if (this.age[i] === Infinity) continue;
      this.age[i] = this.age[i]! + dt;
      if (this.age[i]! >= this.life[i]!) this.age[i] = Infinity;
    }
  }

  private draw(pen: QuadPen, i: number): void {
    const u = this.age[i]! / this.life[i]!;
    const x = this.x[i]!;
    const y = this.y[i]!;
    const w = this.w[i]!;
    if (!pen.near(x, y, Math.max(w, this.h[i]!) / 2)) return;
    const g = this.from[i]! + (1 - this.from[i]!) * (1 - (1 - u) * (1 - u));
    const a = this.alpha[i]! * Math.min(1, u * 12) * (1 - u) * (this.foam[i] === 1 ? 1 : 1 - 0.4 * u);
    if (this.foam[i] === 1) drawFlip(pen, 'foam', 1 + u * (FLIP_SHEET.foam.n - 3), x, y, w * g, this.h[i]! * g, this.cos[i]!, this.sin[i]!, this.rgb[i]!, a);
    else drawFlip(pen, 'ripple', 0, x, y, w * g, this.h[i]! * g, this.cos[i]!, this.sin[i]!, this.rgb[i]!, a);
  }

  destroy(): void {
    this.layer.destroy();
  }
}
