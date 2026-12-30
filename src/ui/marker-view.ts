// 端の印の「画面の真ん中はどこか」（v0.13.18）: カメラの本当の真ん中（systems/battle-view が毎フレーム書く view）。v0.13.20 からふだんの見方でも同じ＝艇首を振った時・乗り換えの直後・海の縁で
// カメラが遅れたり止まったりしても、画面に写っている艦に印を出さず、写っていない艦の印を消さない（前は「自艇から艇首の先へ CAMERA_LOOK_AHEAD_M」とみなし、舵を振るたびに印が出たり消えたりした）。
// view の無い呼び手（tests の仮のカメラ）だけ、見越しの先とみなす。
// 全景（VIEW_PANO）の間、印は縁でなく物の所に立つ（ui/edge-marker）。Phaser 非依存・確保なし。
import { CAMERA_LOOK_AHEAD_M } from '../config/ui-config';
import { VIEW_PANO, type CameraView } from '../config/view-config';
import { degToRad } from '../core/units';

/** 印が読むカメラ（任務のテレメトリと、殴り込みの RaidCamView） */
export interface MarkerCam {
  readonly headingDeg: number;
  readonly cameraZoom: number;
  readonly view?: CameraView;
}
export const viewIsPano = (t: MarkerCam): boolean => t.view !== undefined && t.view.mode === VIEW_PANO;
/** 画面の真ん中の、自艇からの位置 m */
export const viewOffX = (t: MarkerCam): number => (t.view !== undefined ? t.view.dx : Math.sin(degToRad(t.headingDeg)) * CAMERA_LOOK_AHEAD_M);
export const viewOffY = (t: MarkerCam): number => (t.view !== undefined ? t.view.dy : -(Math.cos(degToRad(t.headingDeg)) * CAMERA_LOOK_AHEAD_M));
