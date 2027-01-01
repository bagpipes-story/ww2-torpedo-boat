// 沈む船体が海に呑まれる線の泡（v0.13.16）: 水柱の泡の輪のこま（tex-water-flip の foam）を 2 枚、交互に湧かせて広げる。沈没の段（systems/sink-fx）が線の今の点を毎フレーム置き、絵は水の側のここが描く
// （前は火の束に別の泡の絵を持っていて、航跡や水柱の泡と違って見えた）。§7: 確保は constructor だけ。乱数なし。
import type Phaser from 'phaser';
import { ensureFxArt } from '../assets/fx-art-queue';
import { FX_DEPTH } from '../config/fx-depth-config';
import { WATER_FLIP_KEY, WATER_STRIP_KEY, WRECK_FOAM_ALPHA, WRECK_FOAM_BEAMS, WRECK_FOAM_FRAMES, WRECK_FOAM_OUT_S, WRECK_FOAM_S, WRECK_FOAM_TINT } from '../config/water-art-config';
import { addQuadLayer, glTextureOf } from './quad-layer';
import type { QuadPen } from './quad-pen';
import { drawFlip } from './water-spouts';
import { drawWreckLine } from './wreck-line';

export class WreckFoam {
  private readonly layer: Phaser.GameObjects.Image;
  private readonly x: Float32Array;
  private readonly y: Float32Array;
  private readonly rot: Float32Array;
  private readonly beam: Float32Array;
  private readonly level: Float32Array;
  /** 線での船体の半幅 m・残っている船体の向き（艇首へ 1・船尾へ −1）・線がもう無い（泡だけが消えていく）か */
  private readonly half: Float32Array;
  private readonly dir: Int8Array;
  private readonly over: Uint8Array;
  private t = 0;

  constructor(scene: Phaser.Scene, private readonly slots: number) {
    ensureFxArt(scene);
    this.x = new Float32Array(slots);
    this.y = new Float32Array(slots);
    this.rot = new Float32Array(slots);
    this.beam = new Float32Array(slots);
    this.level = new Float32Array(slots);
    this.half = new Float32Array(slots);
    this.dir = new Int8Array(slots).fill(1);
    this.over = new Uint8Array(slots);
    const tex = glTextureOf(scene, WATER_FLIP_KEY);
    const strip = glTextureOf(scene, WATER_STRIP_KEY);
    this.layer = addQuadLayer(scene, FX_DEPTH.wreckFoam, (pen) => {
      if (tex === null) return;
      let any = false;
      for (let i = 0; i < this.slots; i++) if (this.level[i]! > 0) any = true;
      if (!any) return;
      pen.use(tex);
      for (let i = 0; i < this.slots; i++) if (this.level[i]! > 0) this.draw(pen, i);
      if (strip === null) return;
      pen.use(strip);
      for (let i = 0; i < this.slots; i++) {
        if (this.level[i]! <= 0 || this.over[i] === 1 || !pen.near(this.x[i]!, this.y[i]!, this.beam[i]! * 1.5)) continue;
        const d = this.dir[i]!;
        drawWreckLine(pen, this.x[i]!, this.y[i]!, Math.sin(this.rot[i]!) * d, -Math.cos(this.rot[i]!) * d, this.half[i]!, this.beam[i]!, this.level[i]!, this.t, i * 1.7);
      }
    });
  }

  /** 枠 i の線の点（向きは艇首のラジアン・船幅 m・濃さ 0〜1。0 で消える・線での船体の半幅 m・残っている船体は艇首の側 1 か船尾の側 −1） */
  put(i: number, x: number, y: number, rot: number, beamM: number, level: number, halfM: number, dir: number): void {
    this.x[i] = x;
    this.y[i] = y;
    this.rot[i] = rot;
    this.beam[i] = beamM;
    this.level[i] = level;
    this.half[i] = halfM;
    this.dir[i] = dir;
    this.over[i] = 0;
  }

  /** 切れ端が沈み切った: 線は無くなり、湧いた泡だけがゆっくり消える */
  settle(i: number): void {
    this.over[i] = 1;
  }

  update(realDt: number): void {
    this.t += realDt;
    for (let i = 0; i < this.slots; i++) if (this.over[i] === 1 && this.level[i]! > 0) this.level[i] = Math.max(0, this.level[i]! - realDt / WRECK_FOAM_OUT_S);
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
