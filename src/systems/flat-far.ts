// 引いた画面用の、縮めた船体の絵（絵の重さの段 2＝焼いた 1 枚の絵で描く間だけ）: 鍵の絵は 2 の累乗の大きさでない＝GPU に縮んだ段（mipmap）が無く、見張りの引いた画面では白い艇が白黒の縞に、艦の縁の細い線が点々に割れた。
// 鍵の絵を 2 の累乗へ平均で縮め、まわりに余白を付け（縁がなめらかに消える）、光の描画と同じ引きの決め（config/relief-art-config の RimLook: 縁の帯・小さな艇は 1 つの明るい形）を焼き込む。1 枚 4〜350 KB。
// 画素は船体の絵と一緒に、仕事の列（assets/relief-texture。Title の裏）で作っておく＝戦闘の途中で段が下がっても止まらない。GPU へは初めて描く時に上げ、世界の絵を捨てる時に下ろす（systems/lit-textures と同じ列）。型だけ phaser を import する。§7: 描く間に確保しない。
import type Phaser from 'phaser';
import { farPixels, farSize, type FarSize } from '../assets/far-shape';
import { FAR_MARGIN, type RimLook } from '../config/relief-art-config';
import { keepLit, type GlTexture, type LitGl } from './lit-textures';
import { QuadPen, packTint } from './quad-pen';

type Lent = { readonly gl: { readonly LINEAR: number; readonly LINEAR_MIPMAP_LINEAR: number; readonly CLAMP_TO_EDGE: number; readonly RGBA: number } };

/** 1 つの鍵の、縮めた絵の持ち主 */
export class FarSource {
  readonly size: FarSize;
  private tex: GlTexture | null = null;
  private px: Uint8Array | null = null;

  constructor(private readonly r: LitGl, private readonly L: number, private readonly B: number, private readonly rim: RimLook) {
    this.size = farSize(L, B);
  }

  /** 鍵の絵の画素から作る（仕事の列の 1 つ。まだの間は use が null） */
  bake(img: { readonly data: ArrayLike<number>; readonly width: number; readonly height: number }): void {
    this.px = farPixels(img.data, img.width, img.height, this.L, this.B, this.rim);
  }

  use(): GlTexture | null {
    if (this.tex !== null || this.px === null) return this.tex;
    const { gl } = this.r as unknown as Lent;
    this.tex = this.r.createTexture2D(0, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE, gl.CLAMP_TO_EDGE, gl.RGBA, this.px, this.size.w, this.size.h, false, true, false);
    keepLit(this);
    return this.tex;
  }

  drop(): void {
    if (this.tex === null) return;
    this.r.deleteTexture(this.tex);
    this.tex = null;
  }
}

type Img = Phaser.GameObjects.Image & { isCropped?: boolean; _crop?: { x: number; y: number; width: number; height: number } };
const PEN = new QuadPen();
/** 船体の枠の割合 → 縮めた絵の中の場所（余白つき） */
const at = (share: number, inner: number, whole: number): number => (FAR_MARGIN + share * inner) / whole;

/** 縮めた絵 tex を、obj の位置・向き・大きさ・切り抜き・色で描く（share は farShare） */
export function drawFar(pipe: unknown, obj: Img, camera: Phaser.Cameras.Scene2D.Camera, { w, h, iw, ih }: FarSize, tex: GlTexture, share: number): void {
  const fw = obj.width;
  const fh = obj.height;
  const cut = obj.isCropped === true ? obj._crop! : null;
  const mx = (FAR_MARGIN * fw) / iw;
  const my = (FAR_MARGIN * fh) / ih;
  const x0 = cut ? cut.x : -mx;
  const y0 = cut ? cut.y : -my;
  const x1 = cut ? cut.x + cut.width : fw + mx;
  const y1 = cut ? cut.y + cut.height : fh + my;
  const cos = Math.cos(obj.rotation);
  const sin = Math.sin(obj.rotation);
  const lx = ((x0 + x1) / 2 - fw * obj.originX) * obj.scaleX;
  const ly = ((y0 + y1) / 2 - fh * obj.originY) * obj.scaleY;
  PEN.begin(pipe as Parameters<QuadPen['begin']>[0], obj, camera as unknown as Parameters<QuadPen['begin']>[2]);
  PEN.use(tex);
  PEN.sprite(obj.x + lx * cos - ly * sin, obj.y + lx * sin + ly * cos, (x1 - x0) * obj.scaleX, (y1 - y0) * obj.scaleY, cos, sin, at(x0 / fw, iw, w), at(y0 / fh, ih, h), at(x1 / fw, iw, w), at(y1 / fh, ih, h), packTint(obj.tintTopLeft, camera.alpha * obj.alpha * share));
}
