// 艦と艇の光の表（assets/relief-texture が焼いた画素）の GPU の絵の出し入れ: 初めて描く時に上げ、世界の絵を捨てる時（任務・殴り込みの終わり）に全部下ろす。画素は持ち続ける＝次に描く時にまた上がる。
// 全部の艦艇を上げたままだと 1 枚 1〜4 MB × 30 枚。戦いに出ている艦艇の分だけなら、その半分より少ない。型だけ phaser を import する。
import type Phaser from 'phaser';

export type GlTexture = Phaser.Renderer.WebGL.Wrappers.WebGLTextureWrapper;
export interface LitPixels { readonly data: Uint8Array; readonly w: number; readonly h: number }
export interface LitGl { readonly gl: { readonly LINEAR: number; readonly CLAMP_TO_EDGE: number; readonly RGBA: number }; createTexture2D(...p: unknown[]): GlTexture; deleteTexture(t: GlTexture): void }

/** 1 枚の表の、今の GPU の絵（無ければ null） */
export class LitSource {
  tex: GlTexture | null = null;

  constructor(private readonly r: LitGl, private readonly px: LitPixels) {}

  /** 描く時に: 無ければ上げる */
  use(): GlTexture {
    if (this.tex !== null) return this.tex;
    const { gl } = this.r;
    this.tex = this.r.createTexture2D(0, gl.LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE, gl.CLAMP_TO_EDGE, gl.RGBA, this.px.data, this.px.w, this.px.h, false, true, false);
    live.push(this);
    return this.tex;
  }

  /** GPU の絵を下ろす */
  drop(): void {
    if (this.tex === null) return;
    this.r.deleteTexture(this.tex);
    this.tex = null;
    const i = live.indexOf(this);
    if (i >= 0) live.splice(i, 1);
  }
}
const live: { drop(): void }[] = [];
/** 上げた物を、世界の絵を捨てる時に下ろす列へ（systems/flat-far の縮めた絵も） */
export function keepLit(o: { drop(): void }): void {
  live.push(o);
}

/** 上がっている物を全部下ろす（世界の絵の持ち主 raid-art・world-art の destroy） */
export function dropLitTextures(): void {
  while (live.length > 0) live.pop()!.drop();
}
