// 一時停止の間だけ、止めた戦闘のカメラを寄せる（v0.13.12）: 自艇（殴り込みは乗っている隊の隊長艇）が、左の列と右の板の間の空いた所の真ん中に来るように追う点のずれを替える（カメラの追いの遅れのまま、すっと寄る）。
// 再開で追いのずれ・位置・真ん中の点を開いた時の値そのものへ戻す＝見え方も端の印も、開いて閉じる前と同じ。見た目だけ（世界は読まない・書かない）。
import type Phaser from 'phaser';

export class PauseCamera {
  private readonly was: { readonly sx: number; readonly sy: number; readonly ox: number; readonly oy: number; readonly mx: number; readonly my: number };

  /** dx・dy は画面の真ん中から寄せたい所まで（論理 px）・zoom は論理のズーム */
  constructor(private readonly cam: Phaser.Cameras.Scene2D.Camera, dx: number, dy: number, zoom: number) {
    const o = cam.followOffset;
    this.was = { sx: cam.scrollX, sy: cam.scrollY, ox: o.x, oy: o.y, mx: cam.midPoint.x, my: cam.midPoint.y };
    cam.setFollowOffset(dx / zoom, dy / zoom);
  }
  release(): void {
    const { cam, was } = this;
    cam.setFollowOffset(was.ox, was.oy);
    cam.setScroll(was.sx, was.sy);
    cam.midPoint.set(was.mx, was.my);
  }
}
