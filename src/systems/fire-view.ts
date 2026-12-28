// 火と煙の演出が読む画面（v0.13.16）: 論理のズーム・画面の px / 世界の m・カメラの見えている四角と、画面の上の煙の量（塗り重ねの重さ＝iPhone で一番効く。CLAUDE.md §7）。
// 煙の玉が増えすぎた時だけ、画面で小さすぎる玉を出さず、艦の煙の間隔を延ばす（見えている玉は途中で消さない）。§7: 確保しない。Phaser はカメラを読むだけ。
import type Phaser from 'phaser';
import { FIRE_SMOKE_BUSY, FIRE_SMOKE_MIN_PX, SMOKE_BODY } from '../config/fire-art-config';
import { RENDER_SCALE } from '../config/game-config';
import { gfxLevel } from './gfx-level';

export class FireView {
  /** 論理のズーム（任務 0.5〜1・殴り込み 0.32〜1）と、画面の px / 世界の m */
  zoom = 1;
  px = RENDER_SCALE;
  /** 前のフレームの画面の上の玉の数と、絵の広さの和（画面の何枚分か） */
  puffs = 0;
  screens = 0;
  private x0 = -Infinity;
  private x1 = Infinity;
  private y0 = -Infinity;
  private y1 = Infinity;
  private area = Infinity;
  private n = 0;
  private sum = 0;

  constructor(private readonly scene: Phaser.Scene) {}

  /** 毎フレーム 1 回（煙のプールがみな数えた後）: 今のカメラを読み、玉の数え直しを始める */
  update(): void {
    this.puffs = this.n;
    this.screens = this.sum / this.area;
    this.n = 0;
    this.sum = 0;
    const cam = this.scene.cameras?.main;
    if (!cam) return; // 試験の偽の画面
    this.px = cam.zoom;
    this.zoom = cam.zoom / RENDER_SCALE;
    const v = cam.worldView;
    if (!(v.width > 0)) return; // まだ 1 度も描いていない
    this.x0 = v.x;
    this.x1 = v.x + v.width;
    this.y0 = v.y;
    this.y1 = v.y + v.height;
    this.area = v.width * v.height;
  }

  /** 半径 r m の物が画面に掛かるか */
  near(x: number, y: number, r: number): boolean {
    return x > this.x0 - r && x < this.x1 + r && y > this.y0 - r && y < this.y1 + r;
  }

  /** 煙の玉 1 つ（体の半径 r m）を数える。戻りは画面に掛かるか（掛からない玉は隠してよい） */
  count(x: number, y: number, r: number): boolean {
    const half = r / (2 * SMOKE_BODY);
    if (!this.near(x, y, half)) return false;
    this.n++;
    this.sum += 4 * half * half;
    return true;
  }

  /** 煙が多すぎる夜（画面の上の玉が FIRE_SMOKE_BUSY を超えた） */
  get busy(): boolean {
    return this.puffs > FIRE_SMOKE_BUSY * (0.5 + 0.5 * gfxLevel.detail); // 絵の重さの段 1 からは半分の数で
  }

  /** この大きさの玉を今出す値打ちがあるか（多すぎる時は、画面で小さすぎる玉を出さない） */
  worth(r: number): boolean {
    return !this.busy || r * this.px >= FIRE_SMOKE_MIN_PX;
  }
}
