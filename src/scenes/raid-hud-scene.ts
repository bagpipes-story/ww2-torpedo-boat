// 殴り込みモード（v0.10.1 S1a）の戦闘の HUD のシーン（scenes/raid-scene の上に重ねる。カメラは RENDER_SCALE 倍で論理座標 GAME_WIDTH × 720）: ビルド番号と FPS（ui/debug-hud。上中央の 1 行目）・
// 上中央の 2〜4 行目と右下の速さ（ui/raid-hud）・画面の端の印（ui/raid-markers）・左下のスティック・右下の魚雷と機銃・右端の煙幕・見張り・［切替］（ui/raid-panel）・一時停止と静音・倍速の衛星（任務と同じ物。
// 一時停止は Raid を止める＝systems/pause-control）・キーボード（PC の試し。Tab で［切替］）・ピンチ。夜の終わりは決着から少し後に板（ui/raid-end-panel。v0.10.1 S1b から結果の画面）。
// 入力は共有の InputState に書くだけ（世界へ渡すのは systems/raid-battle）。§7: 物は create で作り、update は値が変わった時だけ書く。
import Phaser from 'phaser';
import { DEPTH, GAME_HEIGHT, GAME_WIDTH, REGISTRY_KEY_DATA, REGISTRY_KEY_INPUT, RENDER_SCALE, SCENE_KEYS } from '../config/game-config';
import { getGameData } from '../config/game-data';
import { BADGE } from '../config/hud-dial-config';
import { RAID_ZOOM_MIN } from '../config/raid-art-config';
import { RAID_END_PANEL_DELAY_MS, RAID_PAUSE_NOTE_JA, RAID_PAUSE_QUIT_JA, RAID_PAUSE_QUIT_SUB_JA, REGISTRY_KEY_RAID, REGISTRY_KEY_RAID_CAM } from '../config/raid-hud-config';
import { HUD_CUSTOM_BADGE_JA } from '../config/store-layout-config';
import { HOME_COLOR_TEXT, hudMarkStyle } from '../config/ui-config';
import type { InputState } from '../core/input-state';
import { raidStageNameJa } from '../core/raid-data';
import { RAID_END_NONE, RAID_FLAGSHIP } from '../core/raid-types';
import { seaX, seaY } from '../core/sea-view';
import type { SpreadConfig } from '../core/salvo';
import { KeyboardInput } from '../systems/keyboard-input';
import type { PauseControl } from '../systems/pause-control';
import { PinchZoom } from '../systems/pinch-zoom';
import { seaViewOf } from '../systems/sea-watch';
import { RAID_REQ_MENU, RAID_REQ_NEXT, RAID_REQ_RETRY, type RaidBattle } from '../systems/raid-battle';
import { isRaidStart } from '../systems/raid-start';
import { BattleHud } from '../ui/battle-hud';
import { DebugHud } from '../ui/debug-hud';
import { writeRaidView } from '../ui/hud-view-raid';
import { RaidEndPanel } from '../ui/raid-end-panel';
import { RaidDesk } from '../ui/raid-desk';
import { raidDoctrineLineJa, raidStageJa } from '../ui/raid-lines';
import { raidStageNameEn, raidTopLineEn } from '../ui/raid-lines-en';
import { RaidMarkers, type RaidMarkerCam } from '../ui/raid-markers';
import { isEn, pick } from '../i18n/lang';
import { PAUSE_EN } from '../i18n/en/pause';
import { HUD_BADGE_EN } from '../i18n/en/hud';
import { RAID_HUD_EN } from '../i18n/en/raid';
import { LINE_NONE, LINE_ORDER } from '../ui/line-level';
import { TurnCue } from '../ui/turn-cue';

export class RaidHudScene extends Phaser.Scene {
  private battle!: RaidBattle;
  private stageNameJa = '';
  private debugHud?: DebugHud;
  /** 計器と盤（任務と同じ物。ui/battle-hud） */
  private hud?: BattleHud;
  /** 出来事を命令の板・上の 1 行へ分ける机（ui/raid-desk） */
  private desk?: RaidDesk;
  private readonly turnCue = new TurnCue();
  private raidInput!: InputState;
  private markers?: RaidMarkers;
  private cam!: RaidMarkerCam;
  private keyboard?: KeyboardInput;
  private pinch?: PinchZoom;
  private endPanel?: RaidEndPanel;
  /** 決着を見た時の scene.time.now（NaN はまだ） */
  private endSeenMs = NaN;

  constructor() {
    super(SCENE_KEYS.raidHud);
  }

  /** start は scenes/raid-scene が launch に渡す出撃の値（v0.10.3: 艇の装備が効く夜は左上に「［カスタム］」＝任務の HUD と同じ所と色） */
  create(start?: unknown): void {
    this.cameras.main.setZoom(RENDER_SCALE).centerOn(GAME_WIDTH / 2, GAME_HEIGHT / 2);
    const badgeW = isRaidStart(start) && start.gear.length > 0 ? this.add.text(BADGE.x, BADGE.y, pick(HUD_CUSTOM_BADGE_JA, HUD_BADGE_EN.custom), hudMarkStyle(BADGE.px, HOME_COLOR_TEXT)).setOrigin(0, 0.5).setAlpha(0.85).setDepth(DEPTH.hud).width : 0;
    const data = getGameData(this.registry, REGISTRY_KEY_DATA);
    const input = this.registry.get(REGISTRY_KEY_INPUT) as InputState;
    const b = (this.battle = this.registry.get(REGISTRY_KEY_RAID) as RaidBattle);
    const cam = (this.cam = this.registry.get(REGISTRY_KEY_RAID_CAM) as RaidMarkerCam);
    this.raidInput = input;
    const sg = b.w.setup.stage;
    this.stageNameJa = raidStageNameJa(b.w.setup.rules, sg.n); // v0.10.4 S3: 11 面からは endless.steps の名（「扶桑の合流」・「大艦隊 +1」）
    this.endSeenMs = NaN;
    this.debugHud = new DebugHud(this, {
      buildLabel: import.meta.env.VITE_BUILD_LABEL,
      dataSummary: isEn() ? RAID_HUD_EN.debug(data.hitRateModel.version, b.w.setup.timeScale, sg.n, sg.durationS) : `data v${data.hitRateModel.version} ・ x${b.w.setup.timeScale} ・ 殴り込み ${sg.n} 面 ・ ${sg.durationS} s`,
    });
    const launch = data.hitRateModel.torpedo_launch;
    const spread: SpreadConfig = { spacingDeg: launch.salvo_spacing_deg, holdStartS: launch.salvo_hold_start_s, countStepS: launch.salvo_count_step_s };
    this.hud = new BattleHud(this, input, {
      has: { torpedo: true, gun: true, fan: null, skills: { smoke: true, switch: true, lookout: true } },
      spread,
      onEmpty: () => {},
      extra: () => [this.pinch],
      worldKey: SCENE_KEYS.raid,
      quit: { ja: pick(RAID_PAUSE_QUIT_JA, PAUSE_EN.raidQuit), subJa: pick(RAID_PAUSE_QUIT_SUB_JA, PAUSE_EN.raidQuitSub), noteJa: pick(RAID_PAUSE_NOTE_JA, PAUSE_EN.raidNote), scene: SCENE_KEYS.raidMenu },
    });
    this.hud.badgeW = badgeW;
    const intro = isEn() ? raidTopLineEn(sg.n, raidStageNameEn(b.w.setup.rules, sg.n), b.w.doctrine, b.w.autoPick, sg.durationS) : `${raidStageJa(sg.n, this.stageNameJa)} ・ 方針 ${raidDoctrineLineJa(b.w.doctrine, b.w.autoPick)}`;
    this.desk = new RaidDesk(b.events, (i) => this.onScreen(i), intro);
    this.hud.sea.stamp.begin(b.strikes.t);
    this.hud.sea.plate.ring = 16; // 隊長艇の輪と番号（systems/raid-boats-view）の外へ
    this.markers = new RaidMarkers(this, b, cam);
    this.keyboard = new KeyboardInput(this, input, true); // Tab で［切替］
    this.pinch = new PinchZoom(this, input, cam, RAID_ZOOM_MIN, data.hitRateModel.world.camera_zoom_max);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.endPanel?.destroy();
      this.pinch?.destroy();
      this.markers?.destroy();
      this.debugHud?.destroy();
      this.hud?.destroy();
      this.endPanel = this.pinch = this.markers = this.debugHud = this.hud = this.keyboard = this.desk = undefined;
    });
  }

  /** 一時停止の受け口（scripts の道具が呼ぶ） */
  get pause(): PauseControl | undefined {
    return this.hud?.pause;
  }
  get shotPoints(): Record<string, [number, number]> | undefined {
    return this.hud?.shotPoints();
  }

  override update(_time: number, delta: number): void {
    const { hud, battle: b } = this;
    if (!hud) return;
    const now = this.time.now;
    const dt = Math.min(0.1, delta / 1000);
    this.keyboard?.update();
    writeRaidView(hud.view, b, this.raidInput.gunHeld);
    const desk = this.desk!;
    const { t: news } = b.strikes;
    desk.update(dt, b.strikes.airDanger());
    this.turnCue.write(hud.view, null, desk.act + desk.why, desk.act === '' ? LINE_NONE : LINE_ORDER, 0);
    hud.update(dt);
    hud.tellSea(desk, news, dt);
    if (b.w.end === RAID_END_NONE) {
      this.markers?.refresh(news.aimOn && news.aimX === b.w.ships[RAID_FLAGSHIP]!.state.x ? news.runLeftS : NaN);
      return;
    }
    if (Number.isNaN(this.endSeenMs)) {
      this.endSeenMs = now;
      this.markers?.hide();
    }
    if (!this.endPanel && now >= this.endSeenMs + RAID_END_PANEL_DELAY_MS) this.openEndPanel();
  }

  /** 護衛 i が画面に写っている（写っていれば撃沈は命中の印が言う） */
  private onScreen(i: number): boolean {
    const v = seaViewOf(this);
    const s = this.battle.w.ships[i];
    if (!v || !s) return false;
    const x = seaX(v, GAME_WIDTH, s.state.x);
    const y = seaY(v, s.state.y);
    return x > 0 && x < GAME_WIDTH && y > 0 && y < GAME_HEIGHT;
  }

  /** 夜の終わりの板（決着から RAID_END_PANEL_DELAY_MS 後に 1 回だけ作る。v0.10.1 S1b から結果の画面＝面の進みの行と「編成へ」「もう一度」「次の面へ」）。端の印は隠す */
  private openEndPanel(): void {
    const b = this.battle;
    this.endPanel = new RaidEndPanel(this, b.w, this.stageNameJa, b.endNote, b.storeNote, {
      menu: () => (b.request = RAID_REQ_MENU),
      retry: () => (b.request = RAID_REQ_RETRY),
      next: () => (b.request = RAID_REQ_NEXT),
    });
  }
}
