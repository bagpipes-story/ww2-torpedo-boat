// 出撃準備の絵のテクスチャ（v0.13.5）: 海図の 4 枚（下地・輪・自分の側・敵）・印と艦影のシート・暗がり・板の地・「出撃」の灯り・距離の棒。どれも 1 回だけ Canvas に描き、画面を出る時に全部消す
// （dropBriefTextures。装備の切り替えの作り直しでは残して使い回す＝同じ中身の鍵なら描き直さない）。1 コマに 1 枚ずつ作るのは呼ぶ側（ui/briefing-view の仕事の列）。
import type Phaser from 'phaser';
import { RENDER_SCALE } from '../config/game-config';
import { paintCanvas } from './sea-art';

type Ctx = CanvasRenderingContext2D;
const PREFIX = 'tex-brief-';
/** 印のシートの幅（論理 px）と印の間 */
const SHEET_W = 480;
const SHEET_GAP = 3;

/** 今あるテクスチャの中身の鍵（装備の切り替えで同じ中身なら使い回す） */
let contentKey = '';

/** 中身の鍵が違えば前のテクスチャを消して始める */
export function beginBriefTextures(scene: Phaser.Scene, key: string): void {
  if (key !== contentKey) dropBriefTextures(scene);
  contentKey = key;
}

export function dropBriefTextures(scene: Phaser.Scene): void {
  contentKey = '';
  for (const k of scene.textures.getTextureKeys()) if (k.startsWith(PREFIX)) scene.textures.remove(k);
}

/** w × h（論理 px）の絵を 1 枚作り、左上 (x, y) に置く。scale は論理 1 px あたりの画素（省けば端末の倍率） */
export function briefImage(scene: Phaser.Scene, name: string, x: number, y: number, w: number, h: number, paint: (ctx: Ctx) => void, scale: number = RENDER_SCALE): Phaser.GameObjects.Image {
  const key = PREFIX + name;
  paintCanvas(scene, key, Math.max(1, Math.ceil(w * scale)), Math.max(1, Math.ceil(h * scale)), (ctx) => {
    ctx.scale(scale, scale);
    paint(ctx);
  });
  return scene.add.image(x, y, key).setOrigin(0, 0).setDisplaySize(w, h);
}

interface SheetItem {
  w: number;
  h: number;
  x: number;
  y: number;
  paint: (ctx: Ctx, cx: number, cy: number) => void;
}

/** 小さい印を 1 枚にまとめるシート: 使う印を先に全部入れて（add）、1 回だけ描き（build）、中心で置く（put） */
export class GlyphSheet {
  private readonly items = new Map<string, SheetItem>();
  private x = 0;
  private y = 0;
  private row = 0;
  private readonly key: string;

  constructor(private readonly scene: Phaser.Scene, name: string) {
    this.key = PREFIX + name;
  }

  /** 印を入れる（同じ名は 1 回）。paint は中心 (cx, cy) に描く */
  add(name: string, w: number, h: number, paint: (ctx: Ctx, cx: number, cy: number) => void): void {
    if (this.items.has(name)) return;
    if (this.x + w > SHEET_W) {
      this.x = 0;
      this.y += this.row + SHEET_GAP;
      this.row = 0;
    }
    this.items.set(name, { w, h, x: this.x, y: this.y, paint });
    this.x += w + SHEET_GAP;
    this.row = Math.max(this.row, h);
  }

  build(): void {
    const { textures } = this.scene;
    if (textures.exists(this.key) || this.items.size === 0) return;
    const k = RENDER_SCALE;
    const tex = textures.createCanvas(this.key, Math.ceil(SHEET_W * k), Math.ceil((this.y + this.row) * k));
    if (!tex) return;
    for (const [name, i] of this.items) {
      tex.context.save();
      tex.context.scale(k, k);
      i.paint(tex.context, i.x + i.w / 2, i.y + i.h / 2);
      tex.context.restore();
      tex.add(name, 0, Math.floor(i.x * k), Math.floor(i.y * k), Math.ceil(i.w * k), Math.ceil(i.h * k));
    }
    tex.refresh();
  }

  /** 印を中心 (cx, cy) に置く */
  put(name: string, cx: number, cy: number): Phaser.GameObjects.Image {
    const i = this.items.get(name)!;
    return this.scene.add.image(cx, cy, this.key, name).setDisplaySize(i.w, i.h);
  }
}
