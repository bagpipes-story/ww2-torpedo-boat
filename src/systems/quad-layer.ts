// systems/quad-pen のペンで中身を積む層（Image 1 つ）: 中身は draw が毎フレーム積む。Canvas のレンダラーでは何も描かない（層は空の Image のまま。HUD だけは systems/canvas-pen が描く）。
import type Phaser from 'phaser';
import { TEXTURE_KEYS } from '../config/game-config';
import { RENDERER_WEBGL } from '../config/sea-art-config';
import { QuadPen, type Cam, type Pipe } from './quad-pen';

/** 全部の層で使い回す 1 本のペン（描画は 1 つずつ順に進む） */
const PEN = new QuadPen();

type Drawable = { renderWebGL: unknown; renderCanvas: unknown };

/** 既にある Image の描き方だけを差し替える（位置・向き・濃さ・見える／見えないは持ち主のまま）。WebGL の時だけ */
export function dressImage<T extends Phaser.GameObjects.Image>(scene: Phaser.Scene, img: T, draw: (pen: QuadPen, img: T) => void): T {
  if (scene.sys?.game?.renderer?.type !== RENDERER_WEBGL) return img;
  (img as unknown as Drawable).renderWebGL = (_r: unknown, src: T, cam: Cam) => {
    cam.addToRenderList(src);
    PEN.begin((src as unknown as { pipeline: Pipe }).pipeline, src, cam);
    draw(PEN, src);
  };
  return img;
}

/** 既にある Image の絵を出さない（位置・濃さ・見える／見えないは持ち主が書き、別の層が読んで描く）。WebGL の時だけ呼ぶ */
export function muteImage(img: Phaser.GameObjects.Image): void {
  (img as unknown as Drawable).renderWebGL = MUTE;
}
const MUTE = (): void => {};
/** 描く時に on が真の間だけ、Image の絵を出さない（偽になればいつもの描き方に戻る＝戦闘の途中で絵の重さの段が替わっても付いて来る） */
export function muteImageWhile(img: Phaser.GameObjects.Image, on: () => boolean): void {
  const o = img as unknown as { renderWebGL: (r: unknown, src: unknown, cam: unknown, parent: unknown) => void };
  const draw = o.renderWebGL as (this: unknown, r: unknown, src: unknown, cam: unknown, parent: unknown) => void;
  o.renderWebGL = (r, src, cam, parent) => {
    if (!on()) draw.call(img, r, src, cam, parent); // Phaser の描き方は this（Image）を読む
  };
}

/** 中身を draw が積む層を 1 つ作る（深さ depth。位置は持たない） */
export function addQuadLayer(scene: Phaser.Scene, depth: number, draw: (pen: QuadPen) => void): Phaser.GameObjects.Image {
  const webgl = scene.sys?.game?.renderer?.type === RENDERER_WEBGL;
  const img = scene.add.image(0, 0, TEXTURE_KEYS.glint).setDepth(depth).setVisible(webgl);
  if (webgl) dressImage(scene, img, draw);
  return img;
}

/** 鍵の GPU の絵（層を作る時に 1 回引いて持つ。無ければ null） */
export function glTextureOf(scene: Phaser.Scene, key: string): unknown {
  if (scene.sys?.game?.renderer?.type !== RENDERER_WEBGL || !scene.textures?.exists(key)) return null;
  return typeof scene.textures.getFrame === 'function' ? (scene.textures.getFrame(key)?.glTexture ?? null) : null; // 試験の偽の絵の棚には無い
}
