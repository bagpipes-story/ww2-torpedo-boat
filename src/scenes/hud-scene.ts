// HUD シーン: Mission の上に重ねて動く。カメラは RENDER_SCALE 倍ズームで論理座標 GAME_WIDTH×720（幅は画面の縦横比で 1280〜1584。v0.5.1） を保つ。
// ビルド番号（左下の角）と ?debug の行、速力・舵、バーチャルスティック、PC デバッグキーをここに置く。
import Phaser from 'phaser';
import {
  DEBUG_DAWN_S,
  DEBUG_FUEL_ALLOTMENT_GAL,
  DEBUG_SHIP_HIT_SCALE,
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
import { missionAchieveEn, missionAchieveJa } from '../config/briefing-data';
import { getLoadout } from '../config/loadout-data';
import { goodShotM } from '../core/aim-view';
import type { InputState } from '../core/input-state';
import type { SpreadConfig } from '../core/salvo';
import { isSortie, type Sortie } from '../core/sortie';
import { sortieGameData } from '../config/custom-loadout';
import { getDawnAir } from '../config/dawn-data';
import { EV_TORP_EMPTY } from '../core/arms-cue';
import { FanChoice } from '../systems/fan-choice';
import { KeyboardInput } from '../systems/keyboard-input';
import type { PauseControl } from '../systems/pause-control';
import { PinchZoom } from '../systems/pinch-zoom';
import { MissionSfx } from '../systems/sfx-mission';
import { BattleHud } from '../ui/battle-hud';
import { CARD_BADGE_BOTH, CARD_BADGE_CUSTOM, CARD_BADGE_HIST, CARD_BADGE_NONE } from '../ui/boat-card';
import { DebugHud } from '../ui/debug-hud';
import { HudMarkers } from '../ui/hud-markers';
import { writeMissionHints } from '../ui/pad-hints';
import { writeMissionView, type MissionViewSetup } from '../ui/hud-view-mission';
import { DawnBanner } from '../ui/dawn-banner';
import { LineBuffer } from '../ui/line-buffer';
import { MissionDesk, openingOf } from '../ui/mission-desk';
import { MissionLine } from '../ui/mission-line';
import { ObjectiveLine } from '../ui/objective-line';
import { objectiveSpecOf } from '../ui/objective-specs';
import { WeaponCue } from '../ui/weapon-cue';
import type { BoatTelemetry } from '../core/boat-motion';
import { TrackLog } from '../core/track-log';
import { TRACK_JUMP_M, TRACK_POINTS, TRACK_STEP_M } from '../config/pause-config';
import { debugSummaryEn } from '../i18n/en/hud';
import { isEn } from '../i18n/lang';

export class HudScene extends Phaser.Scene {
  private debugHud?: DebugHud;
  /** 計器と盤（v0.13.20。ui/battle-hud。殴り込みと同じ物） */
  private hud?: BattleHud;
  /** 2 行目の文の組み立て（ui/mission-line。字は描かない）と、それを命令の板と上の 1 行へ分ける机 */
  private line?: MissionLine;
  private desk?: MissionDesk;
  /** 上の任務の行（v0.8.5 IP7。成否の数のある任務だけ。出来事に替えられない） */
  private objectiveLine?: ObjectiveLine;
  /** 画面端の印（敵・帰投・敵機・岸 …。ui/hud-markers） */
  private markers?: HudMarkers;
  private dawnBanner?: DawnBanner; // 夜明けの帯（v0.6.1。夜明けに 1 回だけ。ui/dawn-banner）
  /** 兵装の上の 1 行（狙う艦がいない・撃墜 …。ui/weapon-cue） */
  private cue?: WeaponCue;
  private keyboard?: KeyboardInput;
  private pinch?: PinchZoom;
  private viewSetup!: MissionViewSetup;
  private sfx?: MissionSfx; // 任務の間の音（v0.7.1 S3。ループ 5 本。テレメトリを読むだけ。一時停止・終わりは自分で Hud の出来事を聞く）
  private telemetry!: BoatTelemetry;
  /** 自艇の航跡（v0.13.12。一時停止の海図だけが読む）と、帰投地点（自艇の位置を出す） */
  track = new TrackLog(TRACK_POINTS, TRACK_STEP_M, TRACK_JUMP_M);
  private home = { x: 0, y: 0 };
  /** 見た命中の回（縁の印を光らせる）と、自艇が沈んだ */
  private hitSeen = 0;
  private sunk = false;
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
    this.sunk = false;
  }

  create(): void {
    // 論理座標 GAME_WIDTH×720 を canvas（GAME_WIDTH×RENDER_SCALE）に合わせる
    this.cameras.main.setZoom(RENDER_SCALE).centerOn(GAME_WIDTH / 2, GAME_HEIGHT / 2);

    const base = getGameData(this.registry, REGISTRY_KEY_DATA);
    const data = this.sortie ? sortieGameData(base, this.sortie) : base; // Mission と同じ出撃の data（v0.9.0。デフォルトは base そのもの・カスタムは Mission が作った写しを覚えた物）
    const input = this.registry.get(REGISTRY_KEY_INPUT) as InputState;
    this.telemetry = this.registry.get(REGISTRY_KEY_TELEMETRY) as BoatTelemetry;
    // ?debug の行に燃料の割当と夜明けの秒を出す（?debug&fuel=…&dawn=… の上書きが効いているかを確かめられる）
    const mission = getPrototypeMission(data, this.missionId, this.hard);
    this.home = mission.returnPoint;
    this.track = new TrackLog(TRACK_POINTS, TRACK_STEP_M, TRACK_JUMP_M);
    const fuelGal = effectiveFuelAllotmentGal(data, mission, DEBUG_FUEL_ALLOTMENT_GAL);
    const dawnS = Number.isFinite(DEBUG_DAWN_S) ? DEBUG_DAWN_S : mission.durationS;

    this.debugHud = new DebugHud(this, {
      buildLabel: import.meta.env.VITE_BUILD_LABEL,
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
      identifyTotalS: t.friendlyEnabled ? (getFriendlyParams(data, mission, data.hitRateModel.world.time_scale)?.windowS ?? 5) : 5, tally: false, fleetClears: getDawnAir(data, this.missionId).fleetGoneClears,
    };
    this.cue = new WeaponCue(this, t.arms.evSeq);
    this.hud = new BattleHud(this, input, {
      has: {
        torpedo: loadout.torpedoes > 0, gun: loadout.gun !== null, fan: loadout.torpedoes > 0 ? new FanChoice(this, spread, launch.salvo_spacing_deg, launch.salvo_spacing_choices_deg) : null,
        skills: { smoke: smoke !== null, switch: t.evac.enabled, lookout: true, douse: true, identify: t.friendlyEnabled },
      },
      spread,
      goodM: goodShotM(data.hitRateModel.kpi_by_range),
      onEmpty: () => this.cue?.local(EV_TORP_EMPTY, this.time.now),
      extra: () => [this.pinch],
    });
    const buffer = new LineBuffer();
    this.line = new MissionLine(buffer);
    this.desk = new MissionDesk(buffer);
    this.hud.sea.stamp.begin(t.hud);
    this.hitSeen = t.hud?.hitSeq ?? 0;
    const objective = objectiveSpecOf(t, mission.convoy?.arrive_quota ?? 0); // 成否の数のある任務だけ（v0.8.5 IP7。沈めて帰る・生きて帰る任務は null）
    if (objective) this.objectiveLine = new ObjectiveLine(this, objective);
    else this.desk.opening = openingOf(isEn() ? missionAchieveEn(data, this.missionId, this.hard) : missionAchieveJa(data, this.missionId, this.hard), this.hard);
    // 史実モードとカスタムの印（v0.5.2・v0.9.0）: 左上の札の下の縁の小さい札
    this.hud.card.badge = this.historical ? (this.sortie?.custom ? CARD_BADGE_BOTH : CARD_BADGE_HIST) : this.sortie?.custom ? CARD_BADGE_CUSTOM : CARD_BADGE_NONE;
    this.viewSetup = { ...this.viewSetup, tally: objective === null && (t.shipsTotal > 0 || t.transportEnabled) };
    this.markers = new HudMarkers(this, mission, t); // 画面外の印（計器の後に作る＝層と置き場を借りる）
    this.dawnBanner = this.hud.layer.add(new DawnBanner(this, this.hud.layer.pen, t.dawn.reached, t.evac.annSeq));
    this.keyboard = new KeyboardInput(this, input, t.evac.enabled); // Tab の［切替］は空襲下の退避の任務だけ（v0.6.11 S8）
    // ピンチズーム（右半分、右下の兵装の左端 − 16 より右とボタンの上を除く）。見張りを離した後もその倍率を保つ
    this.pinch = new PinchZoom(this, input, t, data.hitRateModel.world.camera_zoom_min, data.hitRateModel.world.camera_zoom_max);
    this.sfx = new MissionSfx(this.events, getBoatRecord(data, mission.playerBoatId).speed_max_kt);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.markers?.destroy();
      this.dawnBanner?.destroy();
      this.objectiveLine?.destroy();
      this.cue?.destroy();
      this.debugHud?.destroy();
      this.pinch?.destroy();
      this.hud?.destroy();
      this.markers = this.dawnBanner = this.objectiveLine = this.cue = this.line = this.desk = this.debugHud = this.pinch = this.hud = undefined;
      this.keyboard = this.sfx = undefined;
    });
  }

  /** 自艇の世界の点（m。帰投地点からの相対で） */
  private get ownX(): number { return this.home.x - this.telemetry.homeDx; }
  private get ownY(): number { return this.home.y - this.telemetry.homeDy; }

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
    this.desk!.homeShown = this.markers?.homeShown ?? true;
    this.desk!.update(this.line!.mode, t, hud.view, dt);
    writeMissionHints(hud.pads.hints, t);
    if (t.hp <= 0 && !t.evac.enabled && !this.sunk) {
      // 沈んだ瞬間: 押しかけの魚雷・機銃と舵を放す（沈む艇から撃つ線と本数が伸び続けない）
      this.sunk = true;
      hud.pads.cancel();
      hud.stick.cancel();
    }
    hud.update(dt);
    const { sea } = hud;
    if (this.objectiveLine) {
      this.objectiveLine.leftLimit = hud.card.right + 18;
      this.objectiveLine.refresh(t);
      sea.taskX = this.objectiveLine.centerX;
      sea.taskHalfW = this.objectiveLine.halfW;
    }
    this.dawnBanner!.refresh(t, now);
    sea.bannerBottom = this.dawnBanner!.bottom;
    sea.bannerHalfW = this.dawnBanner!.halfW;
    hud.tellSea(this.desk!, t.hud ?? null, dt);
    const { hud: news } = t;
    const aim = news !== undefined && news.aimOn;
    if (news && news.hitSeq !== this.hitSeen) {
      this.hitSeen = news.hitSeq;
      this.markers?.strike(t, news.hitX - this.ownX, news.hitY - this.ownY);
    }
    this.markers?.refresh(t, hud.view.goHome, aim ? news.runLeftS : NaN, aim ? news.aimX - this.ownX : NaN, aim ? news.aimY - this.ownY : NaN);
    this.track.push(this.ownX, this.ownY);
    this.cue?.update(t.arms, now, hud.pads.torpedo?.pressed ?? false);
    this.sfx?.update(t, delta); // 音は最後（HUD の描き換えの後。HUD には触らない）
  }
}
