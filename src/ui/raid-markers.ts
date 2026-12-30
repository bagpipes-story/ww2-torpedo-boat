// 殴り込みモード（v0.10.1 S1a）の画面の端の印（ui/edge-marker）: 旗艦の赤い「旗艦 N m」（沈み始めるまで）と、乗っていない乗れる隊の青い「第 2 隊 N m」（隊長艇）。
// 画面の点はカメラの本当の中心とズーム（scenes/raid-scene の RaidCamView）から・距離は乗っている隊の隊長艇（systems/raid-battle の anchor）から。ラベルは画面の枠の内（labelInset）。
// 下と右の縁の印は右下の角（速さの行・機銃と魚雷のボタン）を避ける（任務の ui/hud-markers の avoidCorner と同じ）。隊の印は縁に沿って並べ直して重ならないようにする（v0.10.3 IP2:
// ui/edge-pack＝周の順に並べ、隣どうしをラベルの幅＋隙間だけ離す。旗艦の印は動かさない。v0.10.1 の 2 本ずつのずらしは 8 隊で同じ方位に集まった「第2隊」「第8隊」が重なった＝実機の画面写し
// 2026-12-08）。§7: 印は作る時だけ（隊の数＋1）・並べ直しの配列も作る時だけ。距離の字は刻みが変わった時だけ（EdgeMarker）。
// v0.11.0 S6: 英語のラベルは「Flagship N m」「Sq 2 N m」（i18n/en/raid の RAID_MARK_EN）。
// v0.13.9: 水上機母艦の追加装備「魚雷艇の誘導」で旗艦が照らされている間（systems/raid-star-view の金色の光と同じ長さ）は旗艦の印も金色に＝突撃の好機が画面の外でも分かる（見た目だけ。持っていない夜は今の色のまま）。
import type Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, HUD_MARGIN, TEXTURE_KEYS } from '../config/game-config';
import type { CameraView } from '../config/view-config';
import { RAID_CALL_MARK } from '../config/raid-art-config';
import { RAID_MARKER_CORNER_PX, RAID_MARKER_LABEL_GAP_PX, RAID_MARKER_PIN_WEIGHT, RAID_MARKER_SEP_PX, RAID_SPEED_LINE_EM, RAID_SPEED_PX } from '../config/raid-hud-config';
import {
  HOME_COLOR_TEXT, HOME_MARKER_DISTANCE_STEP_M, HOME_MARKER_TOP_MARGIN, HUD_FONT_MARKER_PX, SPEED_HUD_RIGHT_X, TARGET_MARKER_DISTANCE_STEP_M, TARGET_MARKER_MARGIN,
  TARGET_MARKER_RIGHT_MARGIN, TARGET_MARKER_TOP_MARGIN,
} from '../config/ui-config';
import { raidLeaderOf, raidNextSquad } from '../core/raid-manual';
import { RAID_FLAGSHIP } from '../core/raid-types';
import type { RaidBattle } from '../systems/raid-battle';
import { EdgeMarker } from './edge-marker';
import { EdgePack, type EdgePackRect } from './edge-pack';
import { EDGE_EPS_PX, avoidCorner, type MarkerRect, type MarkerShift } from './marker-separation';
import { viewOffX, viewOffY } from './marker-view';
import { PAUSE_CLUSTER, PAUSE_CLUSTER_PAD_PX } from './pause-cluster';
import { isEn } from '../i18n/lang';
import { RAID_MARK_EN } from '../i18n/en/raid';

/** 隊の印が止まる縁の矩形（ui/edge-marker の縁。上は帰投の印と同じ HOME_MARKER_TOP_MARGIN）と、ずれの書き込み先（1 個だけ） */
const SQUAD_RECT: MarkerRect = { left: TARGET_MARKER_MARGIN, top: HOME_MARKER_TOP_MARGIN, right: GAME_WIDTH - TARGET_MARKER_RIGHT_MARGIN, bottom: GAME_HEIGHT - TARGET_MARKER_MARGIN };
const shift: MarkerShift = { dx: 0, dy: 0 };
/** 右下の角の左と上（ui/raid-hud の速さの行とその右の機銃・魚雷のボタン）: 左は速さの行の幅とラベルの半分と矢印（字 4 つ）、上は速さの行とラベル（字 3 行）の余白込み（任務の SPEED_HUD_KEEP_*） */
const KEEP_LEFT = SPEED_HUD_RIGHT_X - RAID_SPEED_PX * RAID_SPEED_LINE_EM - HUD_FONT_MARKER_PX * 4;
const KEEP_TOP = GAME_HEIGHT - HUD_MARGIN - RAID_SPEED_PX - HUD_FONT_MARKER_PX * 3;

/**
 * 並べ直しの矩形（隊の印の縁と右下の角・角の両脇の使わない長さ。ui/edge-pack）と左上の一時停止と衛星の塊（任務と同じ物）: 上の縁の印は塊の右端＋隙間＋ラベルの半分（字 4 つ）より右・
 * 左の縁の印は塊の下端＋隙間＋矢印の上のラベル（字 3 つ分の高さ）より下（ヘッドレスの画面写しで左の縁の「第6隊」が一時停止の上に出た）
 */
const PAUSE_KEEP = PAUSE_CLUSTER;
let pauseBottom = -Infinity;
for (const r of PAUSE_KEEP.rects) pauseBottom = Math.max(pauseBottom, r.y1);
const PACK_RECT: EdgePackRect = {
  left: SQUAD_RECT.left, top: SQUAD_RECT.top, right: SQUAD_RECT.right, bottom: SQUAD_RECT.bottom, keepLeft: KEEP_LEFT, keepTop: KEEP_TOP, cornerPx: RAID_MARKER_CORNER_PX,
  keepTopLeftX: PAUSE_KEEP.right + PAUSE_CLUSTER_PAD_PX + HUD_FONT_MARKER_PX * 4, keepTopLeftY: pauseBottom + PAUSE_CLUSTER_PAD_PX + HUD_FONT_MARKER_PX * 3,
};

/** 端の印の見方（scenes/raid-scene の RaidCamView）: 見越しの向き・論理ズーム・カメラの本当の中心 */
export interface RaidMarkerCam {
  readonly headingDeg: number;
  readonly cameraZoom: number;
  readonly centerX: number;
  readonly centerY: number;
  /** 拡大・全景の見方（v0.13.18） */
  readonly view?: CameraView;
}

export class RaidMarkers {
  private readonly flag: EdgeMarker;
  private readonly squads: EdgeMarker[] = [];
  /** 並べ直し（旗艦＋隊の数）と、足した順の印（-1 は旗艦・0 から隊の番号） */
  private readonly pack: EdgePack;
  private readonly packed: Int16Array;
  /** 魚雷艇の誘導で照らした数の覚え（増えた時に終わりの世界の秒を取る。持っていない夜はずっと 0） */
  private calls = 0;
  private callUntilS = -Infinity;

  constructor(scene: Phaser.Scene, private readonly b: RaidBattle, private readonly cam: RaidMarkerCam) {
    this.flag = new EdgeMarker(scene, { sign: 'star', textureKey: TEXTURE_KEYS.targetMarker, labelPrefix: isEn() ? RAID_MARK_EN.flagship : '旗艦', stepM: TARGET_MARKER_DISTANCE_STEP_M, labelAbove: false, roundUp: true, topMargin: TARGET_MARKER_TOP_MARGIN, labelInset: HUD_MARGIN });
    for (let i = 0; i < b.w.squads.length; i++) {
      this.squads.push(new EdgeMarker(scene, { sign: 'boat', num: i + 1, textureKey: TEXTURE_KEYS.homeMarker, labelPrefix: isEn() ? RAID_MARK_EN.squad(i + 1) : `第${i + 1}隊`, stepM: HOME_MARKER_DISTANCE_STEP_M, labelAbove: true, roundUp: true, topMargin: HOME_MARKER_TOP_MARGIN, color: HOME_COLOR_TEXT, labelInset: HUD_MARGIN, hideInPano: true })); // 全景では隊の番号（systems/raid-boats-view）で足りる
    }
    this.pack = new EdgePack(b.w.squads.length + 1);
    this.packed = new Int16Array(b.w.squads.length + 1);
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
    const ox = c.centerX - viewOffX(c);
    const oy = c.centerY - viewOffY(c);
    const f = w.ships[RAID_FLAGSHIP]!;
    const pack = this.pack;
    pack.begin(PACK_RECT);
    let labelW = 0;
    if (w.cats !== null && w.cats.flagCalls !== this.calls) {
      this.calls = w.cats.flagCalls;
      this.callUntilS = f.distractUntilS;
    }
    this.flag.setHighlight(this.callUntilS > w.nowS ? RAID_CALL_MARK : null);
    this.flag.refresh(f.state.x - ox, f.state.y - oy, !f.sinking, c, undefined, true, ox - a.x, oy - a.y);
    if (this.flag.isShown) {
      this.flag.nudge(avoidCorner(this.flag.shownX, this.flag.shownY, SQUAD_RECT, KEEP_LEFT, KEEP_TOP, shift).dx, shift.dy);
      this.packed[pack.add(PACK_RECT, this.flag.shownX, this.flag.shownY, RAID_MARKER_PIN_WEIGHT)] = -1;
      labelW = this.flag.labelWidth;
    }
    const next = raidNextSquad(w, b.boarded);
    for (let i = 0; i < this.squads.length; i++) {
      const m = this.squads[i]!;
      const lead = i === b.boarded ? null : raidLeaderOf(w.squads[i]!);
      if (lead === null) {
        m.refresh(NaN, NaN, false, c);
        continue;
      }
      m.showM = i === next; // 距離は［切替］で移る先の隊だけ（ほかは番号だけ。v0.13.20）
      m.refresh(lead.state.x - ox, lead.state.y - oy, true, c, undefined, true, ox - a.x, oy - a.y);
      if (!m.isShown) continue;
      m.nudge(avoidCorner(m.shownX, m.shownY, SQUAD_RECT, KEEP_LEFT, KEEP_TOP, shift).dx, shift.dy);
      this.packed[pack.add(PACK_RECT, m.shownX, m.shownY, 1)] = i;
      if (m.labelWidth > labelW) labelW = m.labelWidth;
    }
    // 縁に沿って並べ直す（隣どうしは一番広いラベルの幅＋隙間。同じ方位の隊の字が重ならない）。旗艦の印は動かさない（上の縁では隊の印より上の段＝縁に沿うずれだけ）
    pack.solve(PACK_RECT, Math.max(RAID_MARKER_SEP_PX, labelW + RAID_MARKER_LABEL_GAP_PX));
    for (let k = 0; k < pack.count; k++) {
      const who = this.packed[k]!;
      const m = who < 0 ? this.flag : this.squads[who]!;
      // 並べ直した点へ置き直す（ラベルも矢印に合わせ直す＝縁の近くで枠の内へ寄せたラベルのずれを持ち越さない）
      const y = who < 0 && m.shownY < SQUAD_RECT.top + EDGE_EPS_PX && Math.abs(pack.outY[k]! - SQUAD_RECT.top) < EDGE_EPS_PX ? m.shownY : pack.outY[k]!;
      m.moveTo(pack.outX[k]!, y);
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
