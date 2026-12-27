// 水と光の絵の描き手: 四角（帯・こま送り・灯りの格子）を、Phaser のいつもの描き方の列へ直に積む口と、その 1 層を持つ Image（中身は draw が毎フレーム積む）。
// 帯や格子を物（GameObject）の数で作らずに済み、重ね方も切り替えない（足し算の光は「α を色より小さくした絵」で描く）＝層がいくつでも描画の回数がほとんど増えない。
// Canvas のレンダラーでは何も描かない（層は空の Image のまま）。§7: 描く間に何も確保しない。
import type Phaser from 'phaser';
import { TEXTURE_KEYS } from '../config/game-config';
import { RENDERER_WEBGL } from '../config/sea-art-config';

/** Phaser の描き方の列（WebGLPipeline）から使う口だけ */
interface Pipe {
  readonly manager: { set(p: Pipe, o: unknown): unknown };
  shouldFlush(n: number): boolean;
  flush(): void;
  setTexture2D(t: unknown): number;
  batchVert(x: number, y: number, u: number, v: number, unit: number, effect: number, tint: number): void;
}
interface Cam {
  readonly matrix: { readonly a: number; readonly b: number; readonly c: number; readonly d: number; readonly e: number; readonly f: number };
  readonly scrollX: number;
  readonly scrollY: number;
  readonly width: number;
  readonly height: number;
  readonly zoom: number;
  addToRenderList(o: unknown): void;
}

/** 色 0xrrggbb と濃さ 0〜1 を頂点の色に（Phaser の詰め方） */
export function packTint(rgb: number, a: number): number {
  const k = a <= 0 ? 0 : a >= 1 ? 255 : (a * 255) | 0;
  return ((k << 24) | rgb) >>> 0;
}

/** 足す光の色（濃さを掛け終えた 0xrrggbb） */
export function packGlow(rgb: number, a: number): number {
  const k = a <= 0 ? 0 : a >= 1 ? 1 : a;
  return (Math.round(((rgb >> 16) & 255) * k) << 16) | (Math.round(((rgb >> 8) & 255) * k) << 8) | Math.round((rgb & 255) * k);
}

export class QuadPen {
  private pipe: Pipe | null = null;
  private tex: unknown = null;
  private unit = 0;
  private a = 1;
  private b = 0;
  private c = 0;
  private d = 1;
  private e = 0;
  private f = 0;
  private sx = 0;
  private sy = 0;
  private w = 0;
  private h = 0;
  /** カメラの拡大（描く側が細部を省く目安。画面の px / 世界の m） */
  scale = 1;
  /** 積んだ四角の数（道具が読む） */
  quads = 0;
  // 帯の前の行（画面の座標・絵の座標・色）
  private has = false;
  private lx = 0;
  private ly = 0;
  private rx = 0;
  private ry = 0;
  private lu = 0;
  private lv = 0;
  private ru = 0;
  private rv = 0;
  private lt = 0;
  private rt = 0;

  begin(pipe: Pipe, src: unknown, cam: Cam): void {
    pipe.manager.set(pipe, src);
    this.pipe = pipe;
    this.tex = null;
    const m = cam.matrix;
    this.a = m.a;
    this.b = m.b;
    this.c = m.c;
    this.d = m.d;
    this.e = m.e;
    this.f = m.f;
    this.sx = cam.scrollX;
    this.sy = cam.scrollY;
    this.w = cam.width;
    this.h = cam.height;
    this.scale = Math.hypot(m.a, m.b);
    this.has = false;
  }

  /** この後の四角が使う絵 */
  use(tex: unknown): void {
    this.tex = tex;
    this.unit = this.pipe!.setTexture2D(tex);
    this.has = false;
  }

  /** 世界の点が画面＋余白 m に入るか（遠い帯・灯りを丸ごと省く） */
  near(x: number, y: number, r: number): boolean {
    const X = this.a * (x - this.sx) + this.c * (y - this.sy) + this.e;
    const Y = this.b * (x - this.sx) + this.d * (y - this.sy) + this.f;
    const R = r * this.scale;
    return X > -R && X < this.w + R && Y > -R && Y < this.h + R;
  }

  /** 帯の始まり（前の行を忘れる） */
  cut(): void {
    this.has = false;
  }

  /** 帯の 1 行（左の点と右の点。世界の座標・絵の座標 0〜1・色）: 前の行との間に四角を積む */
  row(x0: number, y0: number, u0: number, v0: number, t0: number, x1: number, y1: number, u1: number, v1: number, t1: number): void {
    const px = x0 - this.sx;
    const py = y0 - this.sy;
    const qx = x1 - this.sx;
    const qy = y1 - this.sy;
    const lx = this.a * px + this.c * py + this.e;
    const ly = this.b * px + this.d * py + this.f;
    const rx = this.a * qx + this.c * qy + this.e;
    const ry = this.b * qx + this.d * qy + this.f;
    if (this.has && (t0 | t1 | this.lt | this.rt) >>> 24 !== 0 && this.onScreen(lx, ly, rx, ry)) {
      const p = this.pipe!;
      if (p.shouldFlush(6)) {
        p.flush();
        this.unit = p.setTexture2D(this.tex);
      }
      const k = this.unit;
      p.batchVert(this.lx, this.ly, this.lu, this.lv, k, 0, this.lt);
      p.batchVert(lx, ly, u0, v0, k, 0, t0);
      p.batchVert(rx, ry, u1, v1, k, 0, t1);
      p.batchVert(this.lx, this.ly, this.lu, this.lv, k, 0, this.lt);
      p.batchVert(rx, ry, u1, v1, k, 0, t1);
      p.batchVert(this.rx, this.ry, this.ru, this.rv, k, 0, this.rt);
      this.quads++;
    }
    this.has = true;
    this.lx = lx;
    this.ly = ly;
    this.rx = rx;
    this.ry = ry;
    this.lu = u0;
    this.lv = v0;
    this.ru = u1;
    this.rv = v1;
    this.lt = t0;
    this.rt = t1;
  }

  private onScreen(lx: number, ly: number, rx: number, ry: number): boolean {
    const W = this.w;
    const H = this.h;
    if (lx < 0 && rx < 0 && this.lx < 0 && this.rx < 0) return false;
    if (ly < 0 && ry < 0 && this.ly < 0 && this.ry < 0) return false;
    if (lx > W && rx > W && this.lx > W && this.rx > W) return false;
    return !(ly > H && ry > H && this.ly > H && this.ry > H);
  }

  /** 絵 1 枚（世界の中心 x・y、幅 w・高さ h m、向きの cos・sin、絵の px の枠 → 0〜1 の座標、色） */
  sprite(x: number, y: number, w: number, h: number, cos: number, sin: number, u0: number, v0: number, u1: number, v1: number, tint: number): void {
    if (tint >>> 24 === 0) return;
    const ax = (w / 2) * cos;
    const ay = (w / 2) * sin;
    const bx = (h / 2) * sin;
    const by = (h / 2) * cos;
    this.has = false;
    this.row(x - ax + bx, y - ay - by, u0, v0, tint, x + ax + bx, y + ay - by, u1, v0, tint);
    this.row(x - ax - bx, y - ay + by, u0, v1, tint, x + ax - bx, y + ay + by, u1, v1, tint);
    this.has = false;
  }
}

/** 全部の層で使い回す 1 本のペン（描画は 1 つずつ順に進む） */
const PEN = new QuadPen();
export function penQuads(): number {
  return PEN.quads;
}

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
