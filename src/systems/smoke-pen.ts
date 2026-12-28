// 煙幕の玉を積むペン（描画の本体は systems/smoke-pipeline。Boot が作って setSmokePipe で渡す）と、その 1 層を持つ Image。四角の角ごとに「近いすき間（systems/smoke-gaps）の中のどこか」を添える＝画素ごとに、船体のまわりだけ煙がほどける。
// 使えない時（Canvas・作れない GPU）は smokePipeReady が偽＝持ち主は前の薄い円（中の艇が見える）で描く。Phaser は型だけ。§7: 描く間に確保しない。
import type Phaser from 'phaser';
import { TEXTURE_KEYS } from '../config/game-config';
import { GAP_NEAR } from '../config/smoke-gap-config';
import { GAP_COLS, type SmokeGaps } from './smoke-gaps';

/** 描画（systems/smoke-pipeline）から使う口だけ */
export interface SmokePipe {
  open(src: unknown, tex: unknown): void;
  shouldFlush(n: number): boolean;
  flush(): void;
  setTexture2D(t: unknown): unknown;
  /** 頂点 1 つ: 画面の点・絵の座標・色・すき間の中の場所 [4 つ × (前へ, 右へ)]（読む所）と深さ */
  vert(x: number, y: number, u: number, v: number, tint: number, near: Float32Array, at: number, depth: number): void;
}
interface Cam {
  readonly matrix: { readonly a: number; readonly b: number; readonly c: number; readonly d: number; readonly e: number; readonly f: number };
  readonly scrollX: number; readonly scrollY: number; readonly width: number; readonly height: number;
  addToRenderList(o: unknown): void;
}
let pipe: SmokePipe | null = null;
/** Boot の installSmokeVeil だけが呼ぶ */
export function setSmokePipe(p: SmokePipe): void {
  pipe = p;
}
export const smokePipeReady = (): boolean => pipe !== null;

/** 掛からないすき間の場所（遠く＝煙はそのまま） */
const FAR = 9;

export class SmokePen {
  private a = 1; private b = 0; private c = 0; private d = 1; private e = 0; private f = 0;
  private sx = 0; private sy = 0; private w = 0; private h = 0;
  private tex: unknown = null;
  private src: unknown = null;
  /** 画面の px / 世界の m */
  scale = 1;
  /** 角 4 つ × [画面 x, y, 絵 u, v]・角ごとのすき間の中の場所・すき間の深さ（4 つを 1 つの数に詰めた物） */
  private readonly p = new Float64Array(16);
  private readonly q = new Float32Array(4 * GAP_NEAR * 2);
  private depth = 0;
  private gaps: SmokeGaps | null = null;

  begin(src: unknown, cam: Cam): void {
    const m = cam.matrix;
    this.a = m.a; this.b = m.b; this.c = m.c; this.d = m.d; this.e = m.e; this.f = m.f;
    this.sx = cam.scrollX; this.sy = cam.scrollY; this.w = cam.width; this.h = cam.height;
    this.scale = Math.hypot(m.a, m.b);
    this.src = src;
  }

  use(tex: unknown): void {
    this.tex = tex;
    pipe!.open(this.src, tex);
  }

  /** この後の玉に掛かるすき間（gaps.pick の後に） */
  through(gaps: SmokeGaps): void {
    this.gaps = gaps;
    let k = 0;
    for (let i = GAP_NEAR - 1; i >= 0; i--) {
      const g = gaps.near[i]!;
      k = (k << 8) | (g < 0 ? 0 : Math.round(255 * gaps.at[g * GAP_COLS + 6]!));
    }
    this.depth = k >>> 0;
  }

  near(x: number, y: number, r: number): boolean {
    const X = this.a * (x - this.sx) + this.c * (y - this.sy) + this.e;
    const Y = this.b * (x - this.sx) + this.d * (y - this.sy) + this.f;
    const R = r * this.scale;
    return X > -R && X < this.w + R && Y > -R && Y < this.h + R;
  }

  private corner(i: number, x: number, y: number, u: number, v: number): void {
    const p = this.p;
    p[i * 4] = this.a * (x - this.sx) + this.c * (y - this.sy) + this.e;
    p[i * 4 + 1] = this.b * (x - this.sx) + this.d * (y - this.sy) + this.f;
    p[i * 4 + 2] = u;
    p[i * 4 + 3] = v;
    const { near, at } = this.gaps!;
    let o = i * GAP_NEAR * 2;
    for (let k = 0; k < GAP_NEAR; k++) {
      const g = near[k]! * GAP_COLS;
      const dx = g < 0 ? 0 : x - at[g]!;
      const dy = g < 0 ? 0 : y - at[g + 1]!;
      this.q[o++] = g < 0 ? FAR : dx * at[g + 2]! + dy * at[g + 3]!;
      this.q[o++] = g < 0 ? FAR : dx * at[g + 4]! + dy * at[g + 5]!;
    }
  }

  private vert(i: number, tint: number): void {
    const p = this.p;
    pipe!.vert(p[i * 4]!, p[i * 4 + 1]!, p[i * 4 + 2]!, p[i * 4 + 3]!, tint, this.q, i * GAP_NEAR * 2, this.depth);
  }

  /** 絵 1 枚（quad-pen の sprite と同じ並び） */
  sprite(x: number, y: number, w: number, h: number, cos: number, sin: number, u0: number, v0: number, u1: number, v1: number, tint: number): void {
    if (tint >>> 24 === 0) return;
    const ax = (w / 2) * cos;
    const ay = (w / 2) * sin;
    const bx = (h / 2) * sin;
    const by = (h / 2) * cos;
    this.corner(0, x - ax + bx, y - ay - by, u0, v0);
    this.corner(1, x + ax + bx, y + ay - by, u1, v0);
    this.corner(2, x - ax - bx, y - ay + by, u0, v1);
    this.corner(3, x + ax - bx, y + ay + by, u1, v1);
    if (pipe!.shouldFlush(6)) {
      pipe!.flush();
      pipe!.setTexture2D(this.tex);
    }
    this.vert(0, tint);
    this.vert(2, tint);
    this.vert(3, tint);
    this.vert(0, tint);
    this.vert(3, tint);
    this.vert(1, tint);
  }
}
const PEN = new SmokePen();

/** 煙幕の層を 1 つ作る。busy が偽の間は何もしない（描き方の列も切らない） */
export function addSmokeLayer(scene: Phaser.Scene, depth: number, draw: (pen: SmokePen) => void, busy: () => boolean): Phaser.GameObjects.Image {
  const img = scene.add.image(0, 0, TEXTURE_KEYS.glint).setDepth(depth);
  (img as unknown as { renderWebGL: unknown }).renderWebGL = (_r: unknown, src: unknown, cam: Cam) => {
    cam.addToRenderList(src);
    if (!busy()) return;
    PEN.begin(src, cam);
    draw(PEN);
  };
  return img;
}
