// 煙の玉（火の束 tex-fire-b の煙のコマ。形 × コマ）を四角のペンで描く口（v0.13.16）: 煙幕（systems/smoke-screen）と水柱の霧（systems/water-spouts）が、砲と火災の煙（systems/smoke-field）と同じ絵を使う
// ＝煙の見え方は 1 つ。玉は上からの淡い光で描いてあるので大きくは回さない（左右の反転と少しの傾きで別の玉に見せる）。隣り合う 2 コマを重ねて滑らかに進める。§7: 確保は constructor だけ。
import type Phaser from 'phaser';
import { SMOKE_FRAMES } from '../assets/fire-atlas';
import { ensureFxArt } from '../assets/fx-art-queue';
import { FIRE_B_H, FIRE_B_W, FIRE_TEX_B, SMOKE_BODY, SMOKE_N, SMOKE_PX } from '../config/fire-art-config';
import { glTextureOf, packTint, type QuadPen } from './quad-pen';

export const SMOKE_FORMS = SMOKE_FRAMES.length;

export class SmokeQuads {
  /** GPU の絵（WebGL の無い端末・試験の偽の絵の棚では null＝描かない） */
  readonly tex: unknown;
  /** [形 × コマ] の左上の座標 0〜1 */
  private readonly u = new Float32Array(SMOKE_FORMS * SMOKE_N);
  private readonly v = new Float32Array(SMOKE_FORMS * SMOKE_N);

  constructor(scene: Phaser.Scene) {
    ensureFxArt(scene);
    this.tex = glTextureOf(scene, FIRE_TEX_B);
    if (this.tex === null) return;
    for (let f = 0; f < SMOKE_FORMS; f++) {
      for (let i = 0; i < SMOKE_N; i++) {
        const fr = scene.textures.getFrame(FIRE_TEX_B, SMOKE_FRAMES[f]![i]!);
        this.u[f * SMOKE_N + i] = (fr.cutX + 0.5) / FIRE_B_W;
        this.v[f * SMOKE_N + i] = (fr.cutY + 0.5) / FIRE_B_H;
      }
    }
  }

  /** この後の玉がこの絵を使う（層の描き始めと、ほかの絵を使った後に） */
  use(pen: QuadPen): void {
    pen.use(this.tex);
  }

  /** 玉 1 つ: 形・コマ（小数）・中心・体の半径 m・傾き（cos・sin）・左右の反転・色・濃さ */
  draw(pen: QuadPen, form: number, at: number, x: number, y: number, r: number, cos: number, sin: number, flip: boolean, rgb: number, alpha: number): void {
    const f = at < 0 ? 0 : at > SMOKE_N - 1 ? SMOKE_N - 1 : at;
    const i = Math.floor(f);
    const q = f - i;
    this.one(pen, form, i, x, y, r, cos, sin, flip, packTint(rgb, alpha * Math.min(1, 2 - 2 * q)));
    if (q > 0.01 && i + 1 < SMOKE_N) this.one(pen, form, i + 1, x, y, r, cos, sin, flip, packTint(rgb, alpha * Math.min(1, 2 * q)));
  }

  private one(pen: QuadPen, form: number, i: number, x: number, y: number, r: number, cos: number, sin: number, flip: boolean, tint: number): void {
    const k = (form % SMOKE_FORMS) * SMOKE_N + i;
    const u0 = this.u[k]!;
    const v0 = this.v[k]!;
    const u1 = u0 + (SMOKE_PX - 1) / FIRE_B_W;
    const side = r / SMOKE_BODY; // 絵の一辺 m（体の半径は一辺の SMOKE_BODY 倍）
    pen.sprite(x, y, side, side, cos, sin, flip ? u1 : u0, v0, flip ? u0 : u1, v0 + (SMOKE_PX - 1) / FIRE_B_H, tint);
  }
}
