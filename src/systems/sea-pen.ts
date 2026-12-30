// 海の面と灯りの四角を積むペン（systems/sea-pipeline の描画へ）と、その 1 層を持つ Image。Phaser は型だけ（描画の本体は Boot が installSeaSurface で作って setSeaPipes で渡す）。
// 使えない時（Canvas・作れない GPU）は seaTextures が null＝持ち主は元の絵（TileSprite・灯りの Image）のまま。§7: 描く間に確保しない。
import type Phaser from 'phaser';
import { RENDER_SCALE, TEXTURE_KEYS } from '../config/game-config';
import { SEA_LEVEL_ZOOM, SEA_RELIEF_KEYS } from '../config/water-art-config';
import { glTextureOf } from './quad-layer';
import type { SeaLayer } from './sea-shader';

/** 描画（systems/sea-pipeline の SeaPipeline）から使う口だけ */
export interface SeaPipe {
  open(src: unknown, tex: unknown): void;
  shouldFlush(n: number): boolean;
  flush(): void;
  setTexture2D(t: unknown): unknown;
  sea(rgb: number, a: number): void;
  vert(x: number, y: number, wx: number, wy: number, u: number, v: number, kind: number, reach: number, tint: number, glow: number): void;
}
interface Cam {
  readonly matrix: { readonly a: number; readonly b: number; readonly c: number; readonly d: number; readonly e: number; readonly f: number };
  readonly scrollX: number; readonly scrollY: number; readonly width: number; readonly height: number;
  addToRenderList(o: unknown): void;
}

/** 帯を積むペン（quad-pen の海の版）。1 行＝左右の 2 点。前の行との間に四角を積む */
export class SeaPen {
  private pipe: SeaPipe | null = null;
  private tex: unknown | null = null;
  private src: unknown = null;
  private a = 1; private b = 0; private c = 0; private d = 1; private e = 0; private f = 0;
  private sx = 0; private sy = 0; private w = 0; private h = 0;
  /** 画面の px / 世界の m */
  scale = 1;
  /** 灯りの種類と、足す光の届く広さ（半径の割合の 2 乗の逆数）・足す光（packGlow） */
  kind = 0;
  reach = 1;
  glow = 0;
  private has = false;
  /** 前の行 [左, 右] × [画面 x, y, 世界 x, y, 場所 u, v]・色 */
  private readonly p = new Float64Array(12);
  private t0 = 0;
  private t1 = 0;

  begin(pipe: SeaPipe, tex: unknown, src: unknown, cam: Cam): void {
    const m = cam.matrix;
    this.a = m.a; this.b = m.b; this.c = m.c; this.d = m.d; this.e = m.e; this.f = m.f;
    this.sx = cam.scrollX; this.sy = cam.scrollY; this.w = cam.width; this.h = cam.height;
    this.scale = Math.hypot(m.a, m.b);
    this.pipe = pipe;
    this.tex = tex;
    this.src = src;
    this.has = false;
    this.kind = 0;
    this.glow = 0;
    pipe.open(src, tex);
  }

  /** 世界の点が画面＋余白 m に入るか */
  near(x: number, y: number, r: number): boolean {
    const X = this.a * (x - this.sx) + this.c * (y - this.sy) + this.e;
    const Y = this.b * (x - this.sx) + this.d * (y - this.sy) + this.f;
    const R = r * this.scale;
    return X > -R && X < this.w + R && Y > -R && Y < this.h + R;
  }

  cut(): void {
    this.has = false;
  }

  /** 同じ絵・同じカメラのまま、いつもの海と光の溜まりを一緒に塗る描画へ替える（海の色と濃さ。頂点の色は溜まりが使う） */
  lit(rgb: number, a: number): void {
    this.pipe = pipes!.lit;
    this.pipe.open(this.src, this.tex);
    this.pipe.sea(rgb, a);
    this.pipe.setTexture2D(this.tex);
    this.has = false;
  }

  /** 画面に見えている世界の四角 [左, 上, 右, 下] m（回さないカメラ） */
  seenInto(out: Float64Array): void {
    out[0] = this.sx - this.e / this.a;
    out[1] = this.sy - this.f / this.d;
    out[2] = out[0]! + this.w / this.a;
    out[3] = out[1]! + this.h / this.d;
  }

  /** 1 行: 左右の点の [世界 x, y・灯りの中の場所 u, v・色] */
  row(x0: number, y0: number, u0: number, v0: number, t0: number, x1: number, y1: number, u1: number, v1: number, t1: number): void {
    const p = this.p;
    const lx = this.a * (x0 - this.sx) + this.c * (y0 - this.sy) + this.e;
    const ly = this.b * (x0 - this.sx) + this.d * (y0 - this.sy) + this.f;
    const rx = this.a * (x1 - this.sx) + this.c * (y1 - this.sy) + this.e;
    const ry = this.b * (x1 - this.sx) + this.d * (y1 - this.sy) + this.f;
    if (this.has && this.seen(lx, ly, rx, ry)) {
      const k = this.pipe!;
      if (k.shouldFlush(6)) {
        k.flush();
        k.setTexture2D(this.tex);
      }
      const n = this.kind;
      const q = this.reach;
      const g = this.glow;
      k.vert(p[0]!, p[1]!, p[2]!, p[3]!, p[4]!, p[5]!, n, q, this.t0, g);
      k.vert(lx, ly, x0, y0, u0, v0, n, q, t0, g);
      k.vert(rx, ry, x1, y1, u1, v1, n, q, t1, g);
      k.vert(p[0]!, p[1]!, p[2]!, p[3]!, p[4]!, p[5]!, n, q, this.t0, g);
      k.vert(rx, ry, x1, y1, u1, v1, n, q, t1, g);
      k.vert(p[6]!, p[7]!, p[8]!, p[9]!, p[10]!, p[11]!, n, q, this.t1, g);
    }
    this.has = true;
    p[0] = lx; p[1] = ly; p[2] = x0; p[3] = y0; p[4] = u0; p[5] = v0;
    p[6] = rx; p[7] = ry; p[8] = x1; p[9] = y1; p[10] = u1; p[11] = v1;
    this.t0 = t0;
    this.t1 = t1;
  }

  /** 陸の絵に替える（systems/land-light。この後の patch が読む） */
  picture(tex: unknown): void {
    this.tex = tex;
    this.pipe!.setTexture2D(tex);
    this.has = false;
  }
  /** 絵の四角 1 つ: 世界の四角・絵の中の場所 0〜1・灯りの中の場所の 1 次式 loc（systems/land-light）・足す光の色と濃さ（左上・右上・左下・右下） */
  patch(x0: number, y0: number, x1: number, y1: number, u0: number, v0: number, u1: number, v1: number, loc: Float64Array, tl: number, tr: number, bl: number, br: number): void {
    const X0 = this.a * (x0 - this.sx) + this.e, X1 = this.a * (x1 - this.sx) + this.e, Y0 = this.d * (y0 - this.sy) + this.f, Y1 = this.d * (y1 - this.sy) + this.f; // 回さないカメラ
    if (X1 < 0 || Y1 < 0 || X0 > this.w || Y0 > this.h) return;
    const k = this.pipe!;
    if (k.shouldFlush(6)) {
      k.flush();
      k.setTexture2D(this.tex);
    }
    const n = this.kind;
    const a = loc[0]! + loc[1]! * x0, b = loc[0]! + loc[1]! * x1, c = loc[3]! + loc[4]! * x0, d = loc[3]! + loc[4]! * x1;
    const a0 = loc[2]! * y0, a1 = loc[2]! * y1, c0 = loc[5]! * y0, c1 = loc[5]! * y1;
    k.vert(X0, Y0, u0, v0, a + a0, c + c0, n, 0, 0, tl);
    k.vert(X0, Y1, u0, v1, a + a1, c + c1, n, 0, 0, bl);
    k.vert(X1, Y1, u1, v1, b + a1, d + c1, n, 0, 0, br);
    k.vert(X0, Y0, u0, v0, a + a0, c + c0, n, 0, 0, tl);
    k.vert(X1, Y1, u1, v1, b + a1, d + c1, n, 0, 0, br);
    k.vert(X1, Y0, u1, v0, b + a0, d + c0, n, 0, 0, tr);
  }

  /** 前の行との間の四角が画面に掛かるか */
  private seen(lx: number, ly: number, rx: number, ry: number): boolean {
    const p = this.p;
    if (lx < 0 && rx < 0 && p[0]! < 0 && p[6]! < 0) return false;
    if (ly < 0 && ry < 0 && p[1]! < 0 && p[7]! < 0) return false;
    if (lx > this.w && rx > this.w && p[0]! > this.w && p[6]! > this.w) return false;
    return !(ly > this.h && ry > this.h && p[1]! > this.h && p[7]! > this.h);
  }
}
const PEN = new SeaPen();

let pipes: Readonly<Record<SeaLayer, SeaPipe>> | null = null;
/** Boot の installSeaSurface だけが呼ぶ */
export function setSeaPipes(p: Readonly<Record<SeaLayer, SeaPipe>>): void {
  pipes = p;
}
/** 自前の海の描画が使えるか */
export const seaPipesReady = (): boolean => pipes !== null;

/** 起伏の絵の GPU の絵（細かい順。引いた画面ほど縮めた絵＝細かい波頭が溶け合う）。海の描画か絵が使えなければ null */
export function seaTextures(scene: Phaser.Scene): readonly unknown[] | null {
  if (pipes === null) return null;
  const t = SEA_RELIEF_KEYS.map((k) => glTextureOf(scene, k));
  return t.includes(null) ? null : t;
}

const ALWAYS = (): boolean => true;
/** Image の絵を、海のペンで積む絵に差し替える。tex は seaTextures。layer は描く時に決めてもよい。busy が偽の間は何もしない（描き方の列も切らない） */
export function dressSeaImage<T extends Phaser.GameObjects.GameObject>(img: T, tex: readonly unknown[], layer: SeaLayer, draw: (pen: SeaPen, img: T) => void, busy: () => boolean = ALWAYS): T {
  (img as unknown as { renderWebGL: unknown }).renderWebGL = (_r: unknown, src: T, cam: Cam) => {
    cam.addToRenderList(src);
    if (!busy()) return;
    const scale = Math.hypot(cam.matrix.a, cam.matrix.b);
    let k = 0;
    while (k < SEA_LEVEL_ZOOM.length && scale < SEA_LEVEL_ZOOM[k]! * RENDER_SCALE) k++;
    PEN.begin(pipes![layer], tex[k], src, cam);
    draw(PEN, src);
  };
  return img;
}

/** 灯りの層を 1 つ作る（深さ depth。位置は持たない） */
export function addSeaLightLayer(scene: Phaser.Scene, depth: number, tex: readonly unknown[], layer: SeaLayer, draw: (pen: SeaPen) => void, busy: () => boolean = ALWAYS): Phaser.GameObjects.Image {
  return dressSeaImage(scene.add.image(0, 0, TEXTURE_KEYS.glint).setDepth(depth), tex, layer, draw, busy);
}
