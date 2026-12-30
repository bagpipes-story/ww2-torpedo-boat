// 舵輪と左の丸の下の海（v0.13.20。ui/helm-face が持つ）: 敵の船・見越し点・味方の船・沿岸砲が舵輪の下に入れば 0.15 秒で透かす合図 under01 と、見越し点の照準の輪を盤の上にもう一度描く役。
// 逃げながら・横へ撃ちながら、左下の敵と「どこを狙うか」が見えなくなるのを防ぐ（前のスティックは細い輪だけで見えていた）。海の上の輪（systems/torpedo-marks）と同じ形・同じ所＝1 つに見える。
// 輪の場所は、描く時の世界のカメラの行列から出し直す（カメラは世界を描く時に動き、被弾では揺れる＝覚えた点では 1〜4 px ずれて二重に見える）。§7: 確保しない。
import type Phaser from 'phaser';
import { CONTROL_TOGGLES, CONTROL_TOGGLE_PAUSE_R, CONTROL_TOGGLE_PAUSE_X, CONTROL_TOGGLE_PAUSE_Y, CONTROL_TOGGLE_R, controlToggleRing } from '../config/control-toggle-config';
import { GAME_WIDTH, SCENE_KEYS } from '../config/game-config';
import { DIAL_UNDER, DIAL_X, DIAL_Y } from '../config/hud-dial-config';
import { REGISTRY_KEY_AIM, type AimView } from '../core/aim-view';
import { seaUnder, slide01 } from '../core/dial-under';
import type { HudView } from '../core/hud-view';
import type { HudPen } from '../systems/hud-pen';
import { RETICLE_R, drawReticle } from '../systems/reticle';
import { seaViewOf } from '../systems/sea-watch';

/** 盤に掛かる少し手前から描き始める px（掛かった時にはもう出ている） */
const LEAD_EARLY = 8;
/** 描く時の行列（Phaser の型には出ていない） */
type DrawnCamera = Phaser.Cameras.Scene2D.Camera & { readonly matrix: Phaser.GameObjects.Components.TransformMatrix };

export class DialSea {
  /** 舵輪を透かす度合い 0〜1 */
  under01 = 0;
  /** 輪が舵輪か丸に掛かっている 0〜1・輪が閉じる度合い（海の上の輪と同じ寄せ方） */
  private lead01 = 0;
  private lock01 = 0;
  private readonly rings = controlToggleRing(CONTROL_TOGGLES.length);

  constructor(private readonly scene: Phaser.Scene, private readonly v: HudView) {}

  tick(dt: number): void {
    const sea = seaViewOf(this.scene);
    const D = DIAL_UNDER;
    this.under01 = slide01(this.under01, sea !== null && !sea.pano && seaUnder(sea, DIAL_X, DIAL_Y, D.r, RETICLE_R * 0.7), D.inS, D.outS, dt);
    this.lead01 = slide01(this.lead01, sea !== null && sea.leadOn && this.covered(sea.leadX, sea.leadY), D.inS, D.outS, dt);
  }

  /** 見越し点の輪が、舵輪・一時停止・まわりの丸のどれかに掛かっている */
  private covered(x: number, y: number): boolean {
    const r = RETICLE_R + LEAD_EARLY;
    if (Math.hypot(x - DIAL_X, y - DIAL_Y) < DIAL_UNDER.r + r) return true;
    if (Math.hypot(x - CONTROL_TOGGLE_PAUSE_X, y - CONTROL_TOGGLE_PAUSE_Y) < CONTROL_TOGGLE_PAUSE_R + r) return true;
    for (let i = 0; i < this.rings.length; i++) if (Math.hypot(x - this.rings[i]!.x, y - this.rings[i]!.y) < CONTROL_TOGGLE_R + r) return true;
    return false;
  }

  draw(p: HudPen): void {
    const { v } = this;
    const sea = seaViewOf(this.scene);
    const aim = this.scene.registry.get(REGISTRY_KEY_AIM) as AimView | undefined;
    const live = v.aboard > 0 && v.torpOk;
    this.lock01 += ((live && aim?.lock ? 1 : 0) - this.lock01) * 0.25;
    if (!sea || !sea.leadOn || v.aboard <= 0 || this.lead01 <= 0) return;
    const wx = sea.camX + (sea.leadX - GAME_WIDTH / 2) / sea.zoom;
    const wy = sea.camY + (sea.leadY - 360) / sea.zoom;
    const cam = this.scene.scene.get(SCENE_KEYS.mission).cameras.main as DrawnCamera;
    const hud = this.scene.cameras.main as DrawnCamera;
    const m = cam.matrix;
    const h = hud.matrix;
    // 世界の点 → canvas の px（揺れ込み）→ HUD の論理 px
    const px = m.a * (wx - cam.scrollX) + m.c * (wy - cam.scrollY) + m.e;
    const py = m.b * (wx - cam.scrollX) + m.d * (wy - cam.scrollY) + m.f;
    drawReticle(p, (px - h.e) / h.a + hud.scrollX, (py - h.f) / h.d + hud.scrollY, 1, live, this.lock01, this.lead01);
  }
}
