// 沈む船体が海に呑まれる線の泡（v0.13.16）: 水柱の泡の輪のこま（tex-water-flip の foam）を 2 枚、交互に湧かせて広げる。沈没の段（systems/sink-fx）が線の今の点を毎フレーム置き、絵は水の側のここが描く
// （前は火の束に別の泡の絵を持っていて、航跡や水柱の泡と違って見えた）。§7: 確保は constructor だけ。乱数なし。
import type Phaser from 'phaser';
import { ensureFxArt } from '../assets/fx-art-queue';
import { FX_DEPTH } from '../config/fx-depth-config';
import { WATER_FLIP_KEY, WRECK_FOAM_ALPHA, WRECK_FOAM_BEAMS, WRECK_FOAM_FRAMES, WRECK_FOAM_S, WRECK_FOAM_TINT } from '../config/water-art-config';
import { addQuadLayer, glTextureOf, type QuadPen } from './quad-pen';
import { drawFlip } from './water-spouts';

export class WreckFoam {
  private readonly layer: Phaser.GameObjects.Image;
  private readonly x: Float32Array;
  private readonly y: Float32Array;
  private readonly rot: Float32Array;
  private readonly beam: Float32Array;
  private readonly level: Float32Array;
  private t = 0;

  constructor(scene: Phaser.Scene, private readonly slots: number) {
    ensureFxArt(scene);
    this.x = new Float32Array(slots);
    this.y = new Float32Array(slots);
    this.rot = new Float32Array(slots);
    this.beam = new Float32Array(slots);
    this.level = new Float32Array(slots);
    const tex = glTextureOf(scene, WATER_FLIP_KEY);
    this.layer = addQuadLayer(scene, FX_DEPTH.wreckFoam, (pen) => {
      if (tex === null) return;
      pen.use(tex);
      for (let i = 0; i < this.slots; i++) if (this.level[i]! > 0) this.draw(pen, i);
    });
  }

  /** 枠 i の線の点（向きは艇首のラジアン・船幅 m・濃さ 0〜1。0 で消える） */
  put(i: number, x: number, y: number, rot: number, beamM: number, level: number): void {
    this.x[i] = x;
    this.y[i] = y;
    this.rot[i] = rot;
    this.beam[i] = beamM;
    this.level[i] = level;
  }

  clear(i: number): void {
    this.level[i] = 0;
  }

  update(realDt: number): void {
    this.t += realDt;
  }

  private draw(pen: QuadPen, i: number): void {
    const B = this.beam[i]!;
    if (!pen.near(this.x[i]!, this.y[i]!, B * 2)) return;
    for (let k = 0; k < 2; k++) {
      const q = (this.t / WRECK_FOAM_S + k * 0.5 + i * 0.13) % 1; // 2 枚が交互に湧いて広がる
      const d = B * (WRECK_FOAM_BEAMS[0] + (WRECK_FOAM_BEAMS[1] - WRECK_FOAM_BEAMS[0]) * q);
      const a = this.rot[i]! + k * 2.1 + i;
      drawFlip(pen, 'foam', WRECK_FOAM_FRAMES[0] + (WRECK_FOAM_FRAMES[1] - WRECK_FOAM_FRAMES[0]) * q, this.x[i]!, this.y[i]!, d, d * 0.8, Math.cos(a), Math.sin(a), WRECK_FOAM_TINT, WRECK_FOAM_ALPHA * this.level[i]! * Math.sin(Math.PI * q));
    }
  }

  destroy(): void {
    this.layer.destroy();
  }
}
