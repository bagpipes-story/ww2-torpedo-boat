// HUD の絵の 1 層（v0.13.20）: 面・印・数字をみな 1 枚の絵から 1 回の描画で積む Image 1 つ。部品は draw(ペン) を持つだけで、add した順に重なる（字の Text はこの層の上）。
// WebGL の無い端末では systems/canvas-pen が同じ所に描く。§7: 描く間に確保しない。
import type Phaser from 'phaser';
import { ensureHudAtlas } from '../assets/hud-atlas';
import { HUD_ATLAS_KEY } from '../config/hud-atlas-config';
import { RENDERER_WEBGL } from '../config/sea-art-config';
import { CanvasPen, dressCanvas, type QuadSink } from './canvas-pen';
import { HudPen } from './hud-pen';
import { addQuadLayer, glTextureOf } from './quad-layer';

/** 層に描く部品 */
export interface HudDrawable { draw(p: HudPen): void }

export class HudLayer {
  readonly pen: HudPen;
  /** 下に敷く部品（端の印）と、その上の部品（計器と盤） */
  private readonly under: HudDrawable[] = [];
  private readonly parts: HudDrawable[] = [];
  private readonly image: Phaser.GameObjects.Image;
  /** 層の濃さ（殴り込みの夜の終わりに引っ込める）と、その間も濃いままの部品（命中の印） */
  a = 1;
  keep: HudDrawable | null = null;

  constructor(scene: Phaser.Scene, depth: number) {
    const atlas = ensureHudAtlas(scene);
    const pen = (this.pen = new HudPen(glTextureOf(scene, HUD_ATLAS_KEY), atlas.frames));
    const paint = (quad: QuadSink): void => {
      pen.begin(quad);
      for (let i = 0; i < this.under.length; i++) {
        this.under[i]!.draw(pen);
        pen.alpha = 1;
      }
      for (let i = 0; i < this.parts.length; i++) {
        const q = this.parts[i]!;
        if (this.a < 1 && q !== this.keep) {
          if (this.a <= 0) continue;
          pen.alpha = this.a;
        }
        q.draw(pen);
        pen.alpha = 1;
      }
    };
    this.image = addQuadLayer(scene, depth, paint);
    if (scene.sys?.game?.renderer && scene.sys.game.renderer.type !== RENDERER_WEBGL) dressCanvas(this.image, new CanvasPen(atlas), paint);
  }
  add<T extends HudDrawable>(part: T): T {
    this.parts.push(part);
    return part;
  }
  addUnder(part: HudDrawable): void {
    this.under.push(part);
  }
  remove(part: HudDrawable): void {
    for (const list of [this.under, this.parts]) {
      const i = list.indexOf(part);
      if (i >= 0) list.splice(i, 1);
    }
  }
  /** 見せる・隠す（殴り込みの夜の終わりの画面） */
  show(on: boolean): void {
    this.image.setVisible(on);
  }
  destroy(): void {
    this.parts.length = this.under.length = 0;
    this.image.destroy();
  }
}
