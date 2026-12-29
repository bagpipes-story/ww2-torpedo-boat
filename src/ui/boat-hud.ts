// 速力・速力段・舵の HUD（右下）と上中央の 3 行目（敵影と発見（雨））。§7: setText は値が変わったときだけ。舵は静的バー＋マーカーの位置だけ動かす。
// 2 行目は ui/mission-line.ts（v0.4.2 で切り出し）、文と表は ui/hud-lines.ts（v0.4.1 で切り出し）。左上 2 段目の夜明けの時計は ui/dawn-clock.ts（v0.6.2 実機 1 回目）。
// 右上 2 段目の揚陸の時計は ui/landing-clock.ts（v0.6.9。揚陸の任務だけ作る）。3 行目は空襲下の退避（v0.6.11 S5。jp_03）だけ隊の行（ui/evac-lines の evacStatusLine）。
import Phaser from 'phaser';
import { DEPTH, GAME_HEIGHT, GAME_WIDTH, HUD_MARGIN, RENDER_SCALE, TEXTURE_KEYS } from '../config/game-config';
import {
  HUD_COLOR,
  HUD_COLOR_STRONG,
  HUD_COLOR_WARN,
  HUD_FONT_HEADING_PX,
  HUD_FONT_SPEED_PX,
  HUD_FONT_STATUS_PX,
  HUD_FONT_STEP_PX,
  HUD_HEADING_OFFSET_Y,
  HUD_STATUS_OFFSET_Y,
  HUD_STEP_BASELINE_NUDGE,
  HUD_STEP_OFFSET_X,
  HUD_TEXT_GAP,
  RUDDER_BAR_HALF_WIDTH,
  RUDDER_MARKER_HEIGHT,
  SPEED_HUD_RIGHT_X,
  hudMarkStyle,
  hudTextStyle,
} from '../config/ui-config';
import type { BoatTelemetry, SpeedStep } from '../core/boat-motion';
import { DETECT_RANGE_STEP_M, STATUS_GONE, STATUS_SUNK, STEP_LABEL, statusLineJa } from './hud-lines';
import { shipsGoneStatusJa } from './dawn-lines';
import { shipsGoneStatusEn } from './dawn-lines-en';
import { STATUS_SUNK_EN, STEP_LABEL_EN, headingEn, statusLineEn } from '../i18n/en/hud';
import { isEn, pick } from '../i18n/lang';
import { DawnClock } from './dawn-clock';
import { evacStatusKey, evacStatusLine } from './evac-lines';
import { evacStatusLineEn } from './evac-lines-en';
import { EVAC_STATUS_MAX_PX } from './evac-text';
import { statusFitScale } from './rescue-texts';
import { LandingClock } from './landing-clock';
import { MissionLine } from './mission-line';
import { patrolStatusLine, patrolStatusOf } from './patrol-lines';
import { patrolStatusLineEn } from './patrol-lines-en';
import { STORM_INSIDE } from '../core/storm';
import { SHALLOW_INSIDE } from '../core/shallows';
import { SHALLOW_SPEED_WARN_MARGIN_KT } from '../config/hunt-config';
import { mpsToKt } from '../core/units';


export class BoatHud {
  private readonly speedText: Phaser.GameObjects.Text;
  private readonly stepText: Phaser.GameObjects.Text;
  private readonly headingText: Phaser.GameObjects.Text;
  private readonly rudderBar: Phaser.GameObjects.Image;
  private readonly rudderMarker: Phaser.GameObjects.Image;
  /** 上中央 2 行目（ui/mission-line.ts。v0.4.2 で切り出し） */
  private readonly missionLine: MissionLine;
  /** 左上 2 段目の夜明けの時計（v0.6.2 実機 1 回目） */
  private readonly clock: DawnClock;
  /** 右上 2 段目の揚陸の時計（v0.6.9。揚陸の任務だけ。ほかの任務は null） */
  private readonly landingClock: LandingClock | null;
  private readonly statusText: Phaser.GameObjects.Text;
  private readonly barCenterX: number;
  private lastStatus = -1;
  private lastDetectStep = -1;
  private lastSpeedWarn = false;
  private lastRain = false;
  /** 空襲下の退避（v0.6.11 S5。jp_03）の 3 行目のキー（ui/evac-lines の evacStatusKey。無い任務は −1 のまま） */
  private lastEvacStatus = -1;
  private lastSpeedKt = -1;
  private lastStep: SpeedStep | '' = '';
  private lastHeading = -1;
  private lastRudderX = NaN;

  /** landing は揚陸の任務（t.landing.enabled。v0.6.9）: 右上の揚陸の時計を作る */
  constructor(scene: Phaser.Scene, landing = false) {
    // 右下の兵装（v0.6.8。機銃と魚雷が横に 2 つ。config/hud-layout-config）の左に置く（右端 W − 312。v0.6.7 までは右下の魚雷ボタンの左 W − 176）
    const right = SPEED_HUD_RIGHT_X;
    const bottom = GAME_HEIGHT - HUD_MARGIN;

    this.rudderBar = scene.add
      .image(right - RUDDER_BAR_HALF_WIDTH, bottom - RUDDER_MARKER_HEIGHT / 2, TEXTURE_KEYS.rudderBar)
      .setScale(1 / RENDER_SCALE)
      .setDepth(DEPTH.hud);
    this.barCenterX = this.rudderBar.x;
    this.rudderMarker = scene.add
      .image(this.barCenterX, this.rudderBar.y, TEXTURE_KEYS.rudderMarker)
      .setScale(1 / RENDER_SCALE)
      .setDepth(DEPTH.hud + 1);

    const textBottom = this.rudderBar.y - RUDDER_MARKER_HEIGHT / 2 - HUD_TEXT_GAP;
    this.speedText = scene.add
      .text(right, textBottom, '', hudMarkStyle(HUD_FONT_SPEED_PX, HUD_COLOR_STRONG))
      .setOrigin(1, 1)
      .setDepth(DEPTH.hud);
    this.stepText = scene.add
      .text(right - HUD_STEP_OFFSET_X, textBottom - HUD_STEP_BASELINE_NUDGE, '', hudMarkStyle(HUD_FONT_STEP_PX))
      .setOrigin(1, 1)
      .setDepth(DEPTH.hud);
    this.headingText = scene.add
      .text(right, textBottom - HUD_HEADING_OFFSET_Y, '', hudMarkStyle(HUD_FONT_HEADING_PX))
      .setOrigin(1, 1)
      .setDepth(DEPTH.hud);

    this.missionLine = new MissionLine(scene);
    this.clock = new DawnClock(scene);
    this.landingClock = landing ? new LandingClock(scene) : null;
    // 上中央 3 行目: 敵影と発見状態（docs/02 §6.5）
    this.statusText = scene.add
      .text(GAME_WIDTH / 2, HUD_MARGIN + HUD_STATUS_OFFSET_Y, '', hudTextStyle(HUD_FONT_STATUS_PX))
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hud);
  }

  /** 毎フレーム呼ぶ。表示値が変わったときだけ setText / setX する。nowMs は scene.time.now（2 行目の出来事の表示時間） */
  refresh(t: BoatTelemetry, nowMs: number): void {
    const kt = Math.round(mpsToKt(t.speedMps));
    if (kt !== this.lastSpeedKt) {
      this.lastSpeedKt = kt;
      this.speedText.setText(`${kt} kt`);
    }
    // 暴風の帯の中で安全速力を超えている間（v0.3.4）と、浅瀬の中で安全速力の 1 kt 手前から（v0.4.2。座礁の前に気づけるように）は速力の数字を赤に
    const speedWarn = (t.stormState === STORM_INSIDE && t.stormFast) || (t.shallowState === SHALLOW_INSIDE && kt >= t.shallowSafeKt - SHALLOW_SPEED_WARN_MARGIN_KT);
    if (speedWarn !== this.lastSpeedWarn) {
      this.lastSpeedWarn = speedWarn;
      this.speedText.setColor(speedWarn ? HUD_COLOR_WARN : HUD_COLOR_STRONG);
    }
    if (t.targetStep !== this.lastStep) {
      this.lastStep = t.targetStep;
      this.stepText.setText(pick(STEP_LABEL, STEP_LABEL_EN)[t.targetStep]);
    }
    const hdg = Math.round(t.headingDeg) % 360;
    if (hdg !== this.lastHeading) {
      this.lastHeading = hdg;
      this.headingText.setText(isEn() ? headingEn(String(hdg).padStart(3, '0')) : `針路 ${String(hdg).padStart(3, '0')}°`);
    }
    const x = this.barCenterX + t.rudder * RUDDER_BAR_HALF_WIDTH;
    if (x !== this.lastRudderX) {
      this.lastRudderX = x;
      this.rudderMarker.setX(x);
    }
    this.missionLine.refresh(t, nowMs);
    this.clock.refresh(t);
    this.landingClock?.refresh(t);
    // 3 行目: 敵影と発見（v0.6.10 F: jp_04 は卯月が照らして描いている PT も「敵影あり」）。撃沈後は「駆逐艦を撃沈」、夜明けに退いて狙う艦がいなくなった後（v0.6.2）は「東京急行は北へ去った ・ 狙う艦なし」に固定
    // 夜の哨戒機の任務（v0.6.7。jp_02）は空からの見え方（40 番台。ui/patrol-lines。夜明けの後は空襲の行、空襲の無い OFF は今の行）
    const pst = patrolStatusOf(t.patrol, t.targetStep, t.dawn.reached && t.dawn.strikeEnabled);
    const status = pst >= 0 ? pst : t.destroyerSunk ? STATUS_SUNK : t.dawn.shipsGone ? STATUS_GONE : (t.enemySighted || t.ally.litShown ? 1 : 0) | (t.playerDetected ? 2 : 0) | (t.illuminated ? 4 : 0) | (t.starLit ? 8 : 0) | (t.hiddenBySmoke ? 16 : 0);
    const detectStep = Math.round(t.detectRangeM / DETECT_RANGE_STEP_M);
    // 雨: 艦と艇を結ぶ線が暴風の帯にかかっている（発見距離・視程が下がる。v0.3.4）
    const rain = t.stormLos && !t.destroyerSunk;
    const est = t.evac.enabled ? evacStatusKey(t.evac) : -1; // 空襲下の退避（v0.6.11 S5。r2 H4: 新しい Text は作らない。夜の見え方の文は出さない）
    if (status !== this.lastStatus || detectStep !== this.lastDetectStep || rain !== this.lastRain || est !== this.lastEvacStatus) {
      this.lastStatus = status;
      this.lastDetectStep = detectStep;
      this.lastRain = rain;
      this.lastEvacStatus = est;
      if (est >= 0) {
        this.statusText.setText(isEn() ? evacStatusLineEn(t.evac) : evacStatusLine(t.evac)).setColor(HUD_COLOR);
      } else if (pst >= 0) {
        const l = isEn() ? patrolStatusLineEn(t.patrol, pst) : patrolStatusLine(t.patrol, pst);
        this.statusText.setText(l.text).setColor(l.warn ? HUD_COLOR_WARN : HUD_COLOR);
      } else if (status === STATUS_SUNK) {
        this.statusText.setText(isEn() ? STATUS_SUNK_EN : '駆逐艦を撃沈').setColor(HUD_COLOR_STRONG);
      } else if (status === STATUS_GONE) {
        this.statusText.setText(isEn() ? shipsGoneStatusEn(t.dawn) : shipsGoneStatusJa(t.dawn)).setColor(HUD_COLOR_STRONG);
      } else {
        this.statusText
          .setText(isEn() ? statusLineEn(status, detectStep * DETECT_RANGE_STEP_M, rain) : statusLineJa(status, detectStep * DETECT_RANGE_STEP_M, rain))
          .setColor(t.playerDetected ? HUD_COLOR_WARN : HUD_COLOR);
      }
      // 救助の任務（v0.8.5 S4。us_07）: 「煙幕に隠れている」の行は 612〜637 px＞596 px（W 1280 で左上の HP の箱にかかる）→ 組み直した時だけ 596 px に縮める。ほかの任務は今のまま
      if (t.rescue) {
        const k = statusFitScale(this.statusText.width, EVAC_STATUS_MAX_PX);
        if (k !== this.statusText.scaleX) this.statusText.setScale(k);
      }
    }
  }

  destroy(): void {
    this.speedText.destroy();
    this.stepText.destroy();
    this.headingText.destroy();
    this.rudderBar.destroy();
    this.rudderMarker.destroy();
    this.missionLine.destroy();
    this.clock.destroy();
    this.landingClock?.destroy();
    this.statusText.destroy();
  }
}
