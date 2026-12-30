// 緑の縁の印（v0.8.0 S4。spec-v0800 §4.9・§3.2 D-R10・§4.10、brief L27）: 画面の外で目の届く距離より遠い一番近い輝点（ui/radar-marker-pick）へ。100 m 刻みの切り上げ。
// レーダーのある任務（t.radar.enabled）だけ ui/hud-markers が作る。置き場は ui/marker-field（v0.13.20）。§7: 確保は constructor だけ。
import type Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/game-config';
import { INK_RADAR } from '../config/hud-ink-config';
import { RADAR_MARKER_TEX_KEY } from '../config/radar-art-config';
import { RADAR_MARKER_LABEL_JA, RADAR_MARKER_SAME_SHIP_M, RADAR_MARKER_STEP_M } from '../config/strait-hud-config';
import { CAMERA_LOOK_AHEAD_M } from '../config/ui-config';
import type { BoatTelemetry } from '../core/boat-telemetry';
import { RADAR_MARKER_EN } from '../i18n/en/strait';
import { pick } from '../i18n/lang';
import { EdgeMarker, HIDE_MARGIN } from './edge-marker';
import { pickRadarEdgeBlip, type RadarPick, type RadarPickScreen } from './radar-marker-pick';

/** 輝点が「画面の外」か（ui/edge-marker の隠す余白と同じ。食い違うと、選んだ輝点の印が隠れて本当に外の輝点が出ない） */
const SCREEN: RadarPickScreen = { cx: GAME_WIDTH / 2, cy: GAME_HEIGHT / 2, topMargin: HIDE_MARGIN, sideMargin: HIDE_MARGIN, lookAheadM: CAMERA_LOOK_AHEAD_M };

export class RadarEdgeMarker {
  private readonly m: EdgeMarker;
  private readonly pick: RadarPick = { dx: NaN, dy: NaN, d2: Infinity };

  constructor(scene: Phaser.Scene) {
    this.m = new EdgeMarker(scene, { sign: 'radar', ink: INK_RADAR, textureKey: RADAR_MARKER_TEX_KEY, labelPrefix: pick(RADAR_MARKER_LABEL_JA, RADAR_MARKER_EN), stepM: RADAR_MARKER_STEP_M, roundUp: true });
  }

  /** 毎フレーム（敵・家・敵機の印の後）。距離の平方根は印を出す時だけ 1 本 */
  refresh(t: BoatTelemetry): void {
    const seen = t.enemySighted; // 赤い印の艦（目で見えている最寄りの艦）の古い輝点は緑にしない
    const p = pickRadarEdgeBlip(t.radar, t.strait.eyeRange2, seen ? t.enemyDx : NaN, seen ? t.enemyDy : NaN, RADAR_MARKER_SAME_SHIP_M, t.headingDeg, t.cameraZoom, SCREEN, this.pick, t.view);
    const show = !Number.isNaN(p.dx);
    this.m.refresh(p.dx, p.dy, show, t, show ? Math.sqrt(p.d2) : undefined);
  }

  destroy(): void {
    this.m.destroy();
  }
}
