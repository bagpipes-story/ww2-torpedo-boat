// HUD シーン: Mission の上に重ねて動く。カメラは RENDER_SCALE 倍ズームで論理座標 GAME_WIDTH×720（幅は画面の縦横比で 1280〜1584。v0.5.1） を保つ。
// デバッグHUD（FPS・ビルド番号）、速力・舵、バーチャルスティック、PC デバッグキーをここに置く。
import Phaser from 'phaser';
import {
  DEBUG_DAWN_S,
  DEBUG_FUEL_ALLOTMENT_GAL,
  DEBUG_SHIP_HIT_SCALE,
  DEPTH,
  GAME_HEIGHT,
  GAME_WIDTH,
  PROTOTYPE_MISSION_ID,
  REGISTRY_KEY_DATA,
  REGISTRY_KEY_INPUT,
  REGISTRY_KEY_TELEMETRY,
  RENDER_SCALE,
  SCENE_KEYS,
} from '../config/game-config';
import { effectiveFuelAllotmentGal, getBoatRecord, getBoatSmokeParams, getFriendlyParams, getGameData, getPrototypeMission } from '../config/game-data';
import { panelLayout } from '../config/hud-layout-config';
import { BADGE, PAD_CALL } from '../config/hud-dial-config';
import { getLoadout } from '../config/loadout-data';
import type { InputState } from '../core/input-state';
import type { SpreadConfig } from '../core/salvo';
import { isSortie, type Sortie } from '../core/sortie';
import { sortieGameData } from '../config/custom-loadout';
import { HUD_CUSTOM_BADGE_JA, HUD_HIST_CUSTOM_BADGE_JA } from '../config/store-layout-config';
import { HOME_COLOR_TEXT, HUD_COLOR_KPI, HUD_COLOR_WARN, HUD_HIST_BADGE_JA, hudMarkStyle } from '../config/ui-config';
import { TARGET_BARGE } from '../core/hud-telemetry';
import { MISSION_NORMAL } from '../ui/mission-mode';
import { EV_TORP_EMPTY } from '../core/arms-cue';
import { FanChoice } from '../systems/fan-choice';
import { KeyboardInput } from '../systems/keyboard-input';
import type { PauseControl } from '../systems/pause-control';
import { PinchZoom } from '../systems/pinch-zoom';
import { MissionSfx } from '../systems/sfx-mission';
import { BattleHud } from '../ui/battle-hud';
import { DebugHud } from '../ui/debug-hud';
import { evacStatusKey, evacStatusLine } from '../ui/evac-lines';
import { evacStatusLineEn } from '../ui/evac-lines-en';
import { HudMarkers } from '../ui/hud-markers';
import { writeMissionView, writeTurn, type MissionViewSetup } from '../ui/hud-view-mission';
import { DawnBanner } from '../ui/dawn-banner';
import { lampKindOf } from '../ui/lamp-kind';
import { LAMP_INFO, TONE_BAD, TONE_GOOD, TONE_PLAIN } from '../ui/lamp-level';
import { LandingClock } from '../ui/landing-clock';
import { LineBuffer } from '../ui/line-buffer';
import { quietNews } from '../ui/line-split';
import { MissionLine } from '../ui/mission-line';
import { ObjectiveLine } from '../ui/objective-line';
import { objectiveSpecOf } from '../ui/objective-specs';
import { STAMP_HIT, STAMP_KILL, STAMP_SUNK } from '../ui/stamp';
import { WeaponCue } from '../ui/weapon-cue';
import type { BoatTelemetry } from '../core/boat-motion';
import { TrackLog } from '../core/track-log';
import { TRACK_JUMP_M, TRACK_POINTS, TRACK_STEP_M } from '../config/pause-config';
import { HUD_BADGE_EN, debugSummaryEn } from '../i18n/en/hud';
import { isEn, pick } from '../i18n/lang';

export class HudScene extends Phaser.Scene {
  private debugHud?: DebugHud;
  /** 計器と盤（v0.13.20。ui/battle-hud。殴り込みと同じ物） */
  private hud?: BattleHud;
  /** 2 行目の文の組み立て（ui/mission-line。字は描かず、下の知らせの窓が置き直す） */
  private line?: MissionLine;
  private readonly buffer = new LineBuffer();
  /** 上の任務の行（v0.8.5 IP7。成否の数のある任務だけ。出来事に替えられない） */
  private objectiveLine?: ObjectiveLine;
  /** 空襲下の退避（jp_03）だけ: 任務の行の下に隊の HP と次の波 */
  private evacText?: Phaser.GameObjects.Text;
  private lastEvac = -1;
  /** 右上の揚陸の時計（jp_04 だけ） */
  private landingClock?: LandingClock;
  /** 画面端の印（敵・帰投・敵機・岸 …。ui/hud-markers） */
  private markers?: HudMarkers;
  private dawnBanner?: DawnBanner; // 夜明けの帯（v0.6.1。夜明けに 1 回だけ。ui/dawn-banner）
  /** 兵装の上の 1 行（狙う艦がいない・撃墜 …。ui/weapon-cue） */
  private cue?: WeaponCue;
  private keyboard?: KeyboardInput;
  private pinch?: PinchZoom;
  private viewSetup!: MissionViewSetup;
  private hitSeq = 0;
  private sinkSeq = 0;
  private sfx?: MissionSfx; // 任務の間の音（v0.7.1 S3。ループ 5 本。テレメトリを読むだけ。一時停止・終わりは自分で Hud の出来事を聞く）
  private telemetry!: BoatTelemetry;
  /** 自艇の航跡（v0.13.12。一時停止の海図だけが読む）と、帰投地点（自艇の位置を出す） */
  track = new TrackLog(TRACK_POINTS, TRACK_STEP_M, TRACK_JUMP_M);
  private home = { x: 0, y: 0 };
  /** Mission が launch で渡す Sortie の任務（v0.4.0） */
  private missionId: string = PROTOTYPE_MISSION_ID;
  /** 難易度ハード（v0.4.5。出撃から） */
  private hard = false;
  /** 史実モード（v0.5.2。出撃から） */
  private historical = false;
  /** Mission が launch で渡した出撃（v0.9.0。カスタムの data を同じ物で引く） */
  private sortie: Sortie | null = null;

  constructor() {
    super(SCENE_KEYS.hud);
  }

  init(data: unknown): void {
    this.missionId = isSortie(data) ? data.missionId : PROTOTYPE_MISSION_ID;
    this.hard = isSortie(data) ? data.hard : false;
    this.historical = isSortie(data) ? data.historical : false;
    this.sortie = isSortie(data) ? data : null;
  }

  create(): void {
    // 論理座標 GAME_WIDTH×720 を canvas（GAME_WIDTH×RENDER_SCALE）に合わせる
    this.cameras.main.setZoom(RENDER_SCALE).centerOn(GAME_WIDTH / 2, GAME_HEIGHT / 2);

    const base = getGameData(this.registry, REGISTRY_KEY_DATA);
    const data = this.sortie ? sortieGameData(base, this.sortie) : base; // Mission と同じ出撃の data（v0.9.0。デフォルトは base そのもの・カスタムは Mission が作った写しを覚えた物）
    const input = this.registry.get(REGISTRY_KEY_INPUT) as InputState;
    this.telemetry = this.registry.get(REGISTRY_KEY_TELEMETRY) as BoatTelemetry;
    // 1 行目に割当と夜明けを出す（?debug&fuel=…&dawn=… の上書きが効いているかを実機で確かめられる）
    const mission = getPrototypeMission(data, this.missionId, this.hard);
    this.home = mission.returnPoint;
    this.track = new TrackLog(TRACK_POINTS, TRACK_STEP_M, TRACK_JUMP_M);
    const fuelGal = effectiveFuelAllotmentGal(data, mission, DEBUG_FUEL_ALLOTMENT_GAL);
    const dawnS = Number.isFinite(DEBUG_DAWN_S) ? DEBUG_DAWN_S : mission.durationS;

    this.debugHud = new DebugHud(this, {
      buildLabel: import.meta.env.VITE_BUILD_LABEL,
      // 短く保つ（長いブランチ名でも右端の縦一列の技能（いちばん上は煙幕）に掛からないよう、1 行目は約 80 文字以内）
      // ?debug&shiphit=N（v0.4.8）のときだけ「当たり xN」を足す（実機でどちらの当たり判定か分かるように）
      dataSummary: isEn()
        ? debugSummaryEn(data.hitRateModel.version, data.hitRateModel.world.time_scale, fuelGal, dawnS, DEBUG_SHIP_HIT_SCALE)
        : `data v${data.hitRateModel.version} ・ x${data.hitRateModel.world.time_scale} ・ ${fuelGal} gal ・ ${dawnS} s${Number.isFinite(DEBUG_SHIP_HIT_SCALE) ? ` ・ 当たり x${DEBUG_SHIP_HIT_SCALE}` : ''}`,
    });
    const loadout = getLoadout(data, mission);
    const smoke = getBoatSmokeParams(data, mission.playerBoatId);
    const launch = data.hitRateModel.torpedo_launch;
    const spread: SpreadConfig = { spacingDeg: launch.salvo_spacing_deg, holdStartS: launch.salvo_hold_start_s, countStepS: launch.salvo_count_step_s };
    const t = this.telemetry;
    this.viewSetup = {
      durationS: dawnS, tubes: loadout.torpedoes, smokeTotalS: smoke?.durationS ?? 1, smokeCoolTotalS: smoke?.cooldownS ?? 1,
      identifyTotalS: t.friendlyEnabled ? (getFriendlyParams(data, mission, data.hitRateModel.world.time_scale)?.windowS ?? 5) : 5,
    };
    const L = panelLayout(GAME_WIDTH, { smoke: false, identify: false });
    this.cue = new WeaponCue(this, { ...L, cue: { ...L.cue, left: GAME_WIDTH - 620, right: GAME_WIDTH - PAD_CALL.dx, bottom: PAD_CALL.y - 30 } }, t.arms.evSeq);
    this.hud = new BattleHud(this, input, {
      has: {
        torpedo: loadout.torpedoes > 0, gun: loadout.gun !== null, fan: loadout.torpedoes > 0 ? new FanChoice(this, spread, launch.salvo_spacing_deg, launch.salvo_spacing_choices_deg) : null,
        skills: { smoke: smoke !== null, switch: t.evac.enabled, lookout: true, douse: true, identify: t.friendlyEnabled },
      },
      spread,
      onEmpty: () => this.cue?.local(EV_TORP_EMPTY, this.time.now),
      extra: () => [this.pinch],
    });
    this.hud.window.hideRange = t.evac.enabled;
    this.line = new MissionLine(this, this.buffer);
    const objective = objectiveSpecOf(t, mission.convoy?.arrive_quota ?? 0); // 成否の数のある任務だけ（v0.8.5 IP7。沈めて帰る・生きて帰る任務は null）
    if (objective) this.objectiveLine = new ObjectiveLine(this, objective);
    if (t.evac.enabled) this.evacText = this.add.text(GAME_WIDTH / 2, objective ? 50 : 22, '', hudMarkStyle(20, '#c4d2d6')).setOrigin(0.5, 0).setDepth(DEPTH.hud);
    if (t.landing.enabled) this.landingClock = new LandingClock(this); // 揚陸の任務（v0.6.9）は右上に揚陸の時計
    // 史実モードとカスタムの印（v0.5.2・v0.9.0）: 左上の帯のすぐ下に小さく。固定文字列なので 1 回だけ描く（§7）
    const badge = this.historical ? (this.sortie?.custom ? pick(HUD_HIST_CUSTOM_BADGE_JA, HUD_BADGE_EN.histCustom) : pick(HUD_HIST_BADGE_JA, HUD_BADGE_EN.hist)) : this.sortie?.custom ? pick(HUD_CUSTOM_BADGE_JA, HUD_BADGE_EN.custom) : '';
    if (badge !== '') this.add.text(BADGE.x, BADGE.y, badge, hudMarkStyle(BADGE.px, this.historical ? HUD_COLOR_KPI : HOME_COLOR_TEXT)).setOrigin(0, 0.5).setAlpha(0.85).setDepth(DEPTH.hud);
    this.markers = new HudMarkers(this, mission, t); // 画面外の印（計器の後に作る＝層と置き場を借りる）
    this.dawnBanner = new DawnBanner(this, t.dawn.reached, t.evac.annSeq);
    this.keyboard = new KeyboardInput(this, input, t.evac.enabled); // Tab の［切替］は空襲下の退避の任務だけ（v0.6.11 S8）
    // ピンチズーム（右半分、右下の兵装の左端 − 16 より右とボタンの上を除く）。見張りを離した後もその倍率を保つ
    this.pinch = new PinchZoom(this, input, t, data.hitRateModel.world.camera_zoom_min, data.hitRateModel.world.camera_zoom_max);
    this.hitSeq = t.hud?.hitSeq ?? 0;
    this.sinkSeq = t.hud?.sinkSeq ?? 0;
    this.lastEvac = -1;
    this.sfx = new MissionSfx(this.events, getBoatRecord(data, mission.playerBoatId).speed_max_kt);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.markers?.destroy();
      this.dawnBanner?.destroy();
      this.objectiveLine?.destroy();
      this.landingClock?.destroy();
      this.cue?.destroy();
      this.line?.destroy();
      this.debugHud?.destroy();
      this.pinch?.destroy();
      this.hud?.destroy();
      this.markers = this.dawnBanner = this.objectiveLine = this.landingClock = this.cue = this.line = this.debugHud = this.pinch = this.hud = undefined;
      this.keyboard = this.sfx = this.evacText = undefined;
    });
  }

  /** 一時停止の受け口（scripts の道具が hud.pause.open() と呼ぶ） */
  get pause(): PauseControl | undefined {
    return this.hud?.pause;
  }
  /** 操作の場所（画面写しの道具） */
  get shotPoints(): Record<string, [number, number]> | undefined {
    return this.hud?.shotPoints();
  }

  override update(_time: number, delta: number): void {
    const { hud, telemetry: t } = this;
    if (!hud) return;
    const now = this.time.now;
    const dt = Math.min(0.1, delta / 1000);
    this.keyboard?.update();
    writeMissionView(hud.view, t, this.viewSetup);
    this.line!.refresh(t, now);
    this.speak(dt);
    this.stamps();
    hud.update(dt);
    this.objectiveLine?.refresh(t);
    hud.taskHalfW = this.objectiveLine?.halfW ?? 0;
    if (this.evacText) this.evacStatus();
    this.landingClock?.refresh(t);
    hud.beginMarkers(t);
    this.markers?.refresh(t);
    this.dawnBanner?.refresh(t, now);
    this.track.push(this.home.x - t.homeDx, this.home.y - t.homeDy);
    this.cue?.update(t.arms, now, hud.pads.torpedo?.pressed ?? false);
    this.sfx?.update(t, delta); // 音は最後（HUD の描き換えの後。HUD には触らない）
  }

  /** 2 行目の文を、段と調子を決めて下の窓へ */
  private speak(dt: number): void {
    const { hud, telemetry: t, buffer } = this;
    const mode = this.line!.mode;
    const warn = buffer.color === HUD_COLOR_WARN;
    const text = mode === MISSION_NORMAL ? quietNews(buffer.text) : buffer.text;
    const kind = mode === MISSION_NORMAL ? LAMP_INFO : lampKindOf(mode, warn, text);
    hud!.lamp.update(text, kind, warn ? TONE_BAD : buffer.color === HUD_COLOR_KPI ? TONE_GOOD : TONE_PLAIN, dt);
    writeTurn(hud!.view, t, text, kind, t.rudder);
  }

  /** 命中と撃沈の印 */
  private stamps(): void {
    const h = this.telemetry.hud;
    if (!h) return;
    if (h.hitSeq !== this.hitSeq) {
      this.hitSeq = h.hitSeq;
      this.hud!.stamp.fire(STAMP_HIT, h.hitKind, h.hitN, h.hitOf);
    }
    if (h.sinkSeq !== this.sinkSeq) {
      this.sinkSeq = h.sinkSeq;
      this.hud!.stamp.fire(h.sinkKind === TARGET_BARGE ? STAMP_KILL : STAMP_SUNK, h.sinkKind);
    }
  }

  private evacStatus(): void {
    const e = this.telemetry.evac;
    const k = evacStatusKey(e);
    if (k === this.lastEvac) return;
    this.lastEvac = k;
    this.evacText!.setText(isEn() ? evacStatusLineEn(e) : evacStatusLine(e));
  }
}
