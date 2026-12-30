// 戦闘のカメラ（v0.13.18 で scenes/mission-scene と raid-scene の同じ所をまとめた）: ふだん（追いかけて艇首の先を見る）・見張り（押している間は引く）・ピンチ・「拡大」（自艇を真ん中に寄る）・「全景」（海域の全部）。
// 追いかけは Phaser のまま（lerp）。全景は「追う点 − 海域の真ん中」を追いのずれに毎フレーム入れる＝艇が動いてもカメラは止まって見える。見た目だけ: 世界は読むだけで、何も書かない。確保は作る時だけ（§7）。
// 端の印（ui/marker-view）には、カメラの真ん中が自艇からどれだけ離れているかを渡す（拡大と全景の間と、そこから戻る間だけ。ふだんは今までの式のまま）。
import type Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, RENDER_SCALE } from '../config/game-config';
import { CAMERA_LOOK_AHEAD_M, ZOOM_LERP } from '../config/ui-config';
import { VIEW_FREE, VIEW_NORMAL, VIEW_PANO, VIEW_SETTLED_M, VIEW_ZOOM, VIEW_ZOOM_LONG, panoFrame, type CameraView, type PanoFrame } from '../config/view-config';
import type { InputState } from '../core/input-state';
import { clamp, degToRad } from '../core/units';

export class BattleView {
  /** カメラの論理のズーム（RENDER_SCALE を掛ける前） */
  zoom: number;
  /** 端の印が読む見方（1 個だけ。毎フレーム書き替える） */
  readonly view: CameraView = { mode: VIEW_NORMAL, dx: 0, dy: 0 };
  /** ピンチで決めたズーム（見張り・拡大・全景を切るとここへ戻る） */
  private zoomUser: number;
  private readonly pano: PanoFrame;
  private settling = false;

  constructor(
    private readonly cam: Phaser.Cameras.Scene2D.Camera,
    private readonly input: InputState,
    bounds: { readonly width: number; readonly height: number },
    zoomDefault: number,
    private readonly zoomMin: number,
    private readonly zoomMax: number,
  ) {
    this.zoom = this.zoomUser = zoomDefault;
    this.pano = panoFrame(bounds.width, bounds.height, GAME_WIDTH, GAME_HEIGHT);
    cam.setZoom(this.zoom * RENDER_SCALE);
  }

  /** 毎フレーム（追う点を動かした後）: 追う点 x・y（自艇）と艇首。centred ＝ 先を見ない（jp_03 で隠れている間） */
  update(x: number, y: number, headingDeg: number, centred = false): void {
    this.pinch();
    this.updateZoom();
    const { cam, input, view } = this;
    if (input.panoOn) cam.setFollowOffset(x - this.pano.x, y - this.pano.y);
    else {
      const h = degToRad(headingDeg);
      const a = centred || input.zoomOn ? 0 : CAMERA_LOOK_AHEAD_M;
      cam.setFollowOffset(-Math.sin(h) * a, Math.cos(h) * a); // followOffset は「追う点から引く」向き
    }
    const mid = cam.midPoint;
    if (input.panoOn || input.zoomOn) this.settling = true;
    else if (this.settling && Math.abs(mid.x - x + cam.followOffset.x) + Math.abs(mid.y - y + cam.followOffset.y) < VIEW_SETTLED_M && this.zoom <= this.zoomMax) this.settling = false;
    view.mode = input.panoOn ? VIEW_PANO : this.settling ? VIEW_FREE : VIEW_NORMAL;
    view.dx = mid.x - x;
    view.dy = mid.y - y;
  }

  /** ピンチの要求（data の min〜max に収めて保つ）。拡大の間は縮める方へ、全景の間は開く方へ動かした時だけ、そこを抜けて効く */
  private pinch(): void {
    const { input } = this;
    if (!Number.isFinite(input.zoomRequest)) return;
    const z = clamp(input.zoomRequest, this.zoomMin, this.zoomMax);
    input.zoomRequest = NaN;
    if ((input.zoomOn && z >= this.zoomMax) || (input.panoOn && z <= this.zoomMin)) return;
    input.zoomOn = input.panoOn = false;
    this.zoomUser = z;
  }

  /** 目標のズームへ毎フレーム一定の割合ずつ寄せる（setZoom は値が動いている間だけ） */
  private updateZoom(): void {
    const { input } = this;
    const target = input.panoOn ? this.pano.zoom : input.lookout ? this.zoomMin : input.zoomOn ? (input.zoomLong ? VIEW_ZOOM_LONG : VIEW_ZOOM) : this.zoomUser;
    const diff = target - this.zoom;
    if (Math.abs(diff) < 1e-4) {
      if (this.zoom === target) return;
      this.zoom = target;
    } else this.zoom += diff * ZOOM_LERP;
    this.cam.setZoom(this.zoom * RENDER_SCALE);
  }
}
