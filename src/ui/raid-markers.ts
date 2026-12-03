// 殴り込みモード（v0.10.1 S1a）の画面の端の印（ui/edge-marker）: 旗艦の赤い「旗艦 N m」（沈み始めるまで）と、乗っていない乗れる隊の青い「第 2 隊 N m」（隊長艇）。
// 画面の点はカメラの本当の中心とズーム（scenes/raid-scene の RaidCamView）から・距離は乗っている隊の隊長艇（systems/raid-battle の anchor）から。ラベルは画面の枠の内（labelInset）。
// 下と右の縁の印は右下の角（速さの行・機銃と魚雷のボタン）を避ける（任務の ui/hud-markers の avoidCorner と同じ）。隊の印は先に出ている印（旗艦・番号の小さい隊）から縁に沿って離す
// （ui/marker-separation。離した先が角なら反対側へ＝ui/landing-markers の separateLandingMarker と同じ考え）。§7: 印は作る時だけ（隊の数＋1）。距離の字は刻みが変わった時だけ（EdgeMarker）。
import type Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, HUD_MARGIN, TEXTURE_KEYS } from '../config/game-config';
import { RAID_MARKER_SEP_PX, RAID_SPEED_LINE_EM, RAID_SPEED_PX } from '../config/raid-hud-config';
import {
  CAMERA_LOOK_AHEAD_M, HOME_COLOR_TEXT, HOME_MARKER_DISTANCE_STEP_M, HOME_MARKER_TOP_MARGIN, HUD_FONT_MARKER_PX, SPEED_HUD_RIGHT_X, TARGET_MARKER_DISTANCE_STEP_M, TARGET_MARKER_MARGIN,
  TARGET_MARKER_RIGHT_MARGIN, TARGET_MARKER_TOP_MARGIN,
} from '../config/ui-config';
import { raidLeaderOf } from '../core/raid-manual';
import { RAID_FLAGSHIP } from '../core/raid-types';
import { degToRad } from '../core/units';
import type { RaidBattle } from '../systems/raid-battle';
import { EdgeMarker } from './edge-marker';
import { avoidCorner, separateMarker, type MarkerRect, type MarkerShift } from './marker-separation';

/** 隊の印が止まる縁の矩形（ui/edge-marker の縁。上は帰投の印と同じ HOME_MARKER_TOP_MARGIN）と、ずれの書き込み先（1 個だけ） */
const SQUAD_RECT: MarkerRect = { left: TARGET_MARKER_MARGIN, top: HOME_MARKER_TOP_MARGIN, right: GAME_WIDTH - TARGET_MARKER_RIGHT_MARGIN, bottom: GAME_HEIGHT - TARGET_MARKER_MARGIN };
const shift: MarkerShift = { dx: 0, dy: 0 };
/** 右下の角の左と上（ui/raid-hud の速さの行とその右の機銃・魚雷のボタン）: 左は速さの行の幅とラベルの半分と矢印（字 4 つ）、上は速さの行とラベル（字 3 行）の余白込み（任務の SPEED_HUD_KEEP_*） */
const KEEP_LEFT = SPEED_HUD_RIGHT_X - RAID_SPEED_PX * RAID_SPEED_LINE_EM - HUD_FONT_MARKER_PX * 4;
const KEEP_TOP = GAME_HEIGHT - HUD_MARGIN - RAID_SPEED_PX - HUD_FONT_MARKER_PX * 3;

/** b を a から縁に沿って離す（ui/marker-separation の separateMarker）。離した先が右下の角なら a の反対側へ */
function separateOutOfCorner(ax: number, ay: number, bx: number, by: number): MarkerShift {
  separateMarker(ax, ay, bx, by, SQUAD_RECT, RAID_MARKER_SEP_PX, shift);
  const nx = bx + shift.dx;
  const ny = by + shift.dy;
  if (!(nx > KEEP_LEFT && ny > KEEP_TOP)) return shift;
  if (shift.dx !== 0) shift.dx = Math.min(SQUAD_RECT.right, Math.max(SQUAD_RECT.left, 2 * ax - nx)) - bx;
  if (shift.dy !== 0) shift.dy = Math.min(SQUAD_RECT.bottom, Math.max(SQUAD_RECT.top, 2 * ay - ny)) - by;
  return shift;
}

/** 端の印の見方（scenes/raid-scene の RaidCamView）: 見越しの向き・論理ズーム・カメラの本当の中心 */
export interface RaidMarkerCam {
  readonly headingDeg: number;
  readonly cameraZoom: number;
  readonly centerX: number;
  readonly centerY: number;
}

export class RaidMarkers {
  private readonly flag: EdgeMarker;
  private readonly squads: EdgeMarker[] = [];

  constructor(scene: Phaser.Scene, private readonly b: RaidBattle, private readonly cam: RaidMarkerCam) {
    this.flag = new EdgeMarker(scene, { textureKey: TEXTURE_KEYS.targetMarker, labelPrefix: '旗艦', stepM: TARGET_MARKER_DISTANCE_STEP_M, labelAbove: false, roundUp: true, topMargin: TARGET_MARKER_TOP_MARGIN, labelInset: HUD_MARGIN });
    for (let i = 0; i < b.w.squads.length; i++) {
      this.squads.push(new EdgeMarker(scene, { textureKey: TEXTURE_KEYS.homeMarker, labelPrefix: `第${i + 1}隊`, stepM: HOME_MARKER_DISTANCE_STEP_M, labelAbove: true, roundUp: true, topMargin: HOME_MARKER_TOP_MARGIN, color: HOME_COLOR_TEXT, labelInset: HUD_MARGIN }));
    }
  }

  /**
   * 毎フレーム（Hud の update）。EdgeMarker は「追う点＋見越し」を画面の中心とみなすので、追う点の代わりに「カメラの本当の中心 − 見越し」を原点に渡す（乗り換えの直後の追いかけの間も
   * 画面の点が合う＝jp_03 の端の印と同じ考え）。距離は乗っている隊の隊長艇から（distOx・distOy）
   */
  refresh(): void {
    const b = this.b;
    const w = b.w;
    const a = b.anchor;
    const c = this.cam;
    const h = degToRad(c.headingDeg);
    const ox = c.centerX - Math.sin(h) * CAMERA_LOOK_AHEAD_M;
    const oy = c.centerY + Math.cos(h) * CAMERA_LOOK_AHEAD_M;
    const f = w.ships[RAID_FLAGSHIP]!;
    this.flag.refresh(f.state.x - ox, f.state.y - oy, !f.sinking, c, undefined, true, ox - a.x, oy - a.y);
    if (this.flag.isShown) this.flag.nudge(avoidCorner(this.flag.shownX, this.flag.shownY, SQUAD_RECT, KEEP_LEFT, KEEP_TOP, shift).dx, shift.dy);
    for (let i = 0; i < this.squads.length; i++) {
      const m = this.squads[i]!;
      const lead = i === b.boarded ? null : raidLeaderOf(w.squads[i]!);
      if (lead === null) {
        m.refresh(NaN, NaN, false, c);
        continue;
      }
      m.refresh(lead.state.x - ox, lead.state.y - oy, true, c, undefined, true, ox - a.x, oy - a.y);
      if (!m.isShown) continue;
      m.nudge(avoidCorner(m.shownX, m.shownY, SQUAD_RECT, KEEP_LEFT, KEEP_TOP, shift).dx, shift.dy);
      // 先に出ている印（旗艦・番号の小さい隊）から縁に沿って離す（同じ方位の隊の字が重ならない）
      for (let j = -1; j < i; j++) {
        const o = j < 0 ? this.flag : this.squads[j]!;
        if (!o.isShown) continue;
        separateOutOfCorner(o.shownX, o.shownY, m.shownX, m.shownY);
        m.nudge(shift.dx, shift.dy);
      }
    }
  }

  /** 隠す（夜の終わりの板を出した後。以後は refresh を呼ばない） */
  hide(): void {
    this.flag.refresh(NaN, NaN, false, this.cam);
    for (const m of this.squads) m.refresh(NaN, NaN, false, this.cam);
  }

  destroy(): void {
    this.flag.destroy();
    for (const m of this.squads) m.destroy();
  }
}
