// Canvas のレンダラーでの色と濃さの手当て（v0.13.17。陸 systems/land-fx と浅瀬 systems/shoal-fx）: Phaser の Canvas は Image の tint と四隅の α を読まない＝夜の陸と浅瀬が昼の色で光り、縁の外が四角く切れる。
// 代わりに、絵の canvas そのものへ色を掛けて焼き直す（元の絵の写しを 1 枚持つ。同じ色なら何もしない＝夜明けの段が変わった時だけ）・四隅の α は平均の 1 つにする。WebGL では何もしない。
import type Phaser from 'phaser';
import { RENDERER_WEBGL } from '../config/sea-art-config';

/** Canvas のレンダラーか（試験の偽の画面は WebGL とみなす） */
export function flatRenderer(scene: Phaser.Scene): boolean {
  const type = scene.sys?.game?.renderer?.type;
  return type !== undefined && type !== RENDERER_WEBGL;
}

interface Baked { readonly raw: ImageData; readonly out: ImageData; rgb: number }
const baked = new WeakMap<object, Baked>();

/** 絵 key に色 rgb を掛けた姿にする（掛け算・元の α のまま。canvas の合成の multiply は、薄い画素の色が掛ける色へ寄って縁が白く浮くので、画素ごとに掛ける） */
export function bakeTint(scene: Phaser.Scene, key: string, rgb: number): void {
  const src = scene.textures.get(key).getSourceImage() as HTMLCanvasElement;
  const ctx = typeof src.getContext === 'function' ? src.getContext('2d') : null;
  if (!ctx) return;
  let b = baked.get(src);
  if (!b) baked.set(src, (b = { raw: ctx.getImageData(0, 0, src.width, src.height), out: ctx.createImageData(src.width, src.height), rgb: 0xffffff }));
  if (b.rgb === rgb) return;
  b.rgb = rgb;
  const { data: from } = b.raw, { data: to } = b.out, r = (rgb >> 16) / 255, g = ((rgb >> 8) & 255) / 255, bl = (rgb & 255) / 255;
  for (let i = 0; i < from.length; i += 4) { to[i] = from[i]! * r; to[i + 1] = from[i + 1]! * g; to[i + 2] = from[i + 2]! * bl; to[i + 3] = from[i + 3]!; }
  ctx.putImageData(b.out, 0, 0);
}

/** 四隅の濃さ（flat は平均の 1 つ） */
export function cornerAlpha(img: Phaser.GameObjects.Image, flat: boolean, a: number, b: number, c: number, d: number): void {
  if (flat) img.setAlpha((a + b + c + d) / 4);
  else img.setAlpha(a, b, c, d);
}
