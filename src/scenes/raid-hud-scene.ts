// 殴り込みモード（v0.10.1 S1a）の戦闘の HUD のシーン（scenes/raid-scene の上に重ねる。カメラは RENDER_SCALE 倍で論理座標 GAME_WIDTH × 720）: ビルド番号と FPS（ui/debug-hud。上中央の 1 行目）・
// 上中央の 2〜4 行目と右下の速さ（ui/raid-hud）・画面の端の印（ui/raid-markers）・左下のスティック・右下の魚雷と機銃・右端の煙幕・見張り・［切替］（ui/raid-panel）・一時停止と静音・倍速の衛星（任務と同じ物。
// 一時停止は Raid を止める＝systems/pause-control）・キーボード（PC の試し。Tab で［切替］）・ピンチ。夜の終わりは決着から少し後に板（ui/raid-end-panel。v0.10.1 S1b から結果の画面）。
// 入力は共有の InputState に書くだけ（世界へ渡すのは systems/raid-battle）。§7: 物は create で作り、update は値が変わった時だけ書く。
import Phaser from 'phaser';
import { DEPTH, GAME_HEIGHT, GAME_WIDTH, HUD_MARGIN, REGISTRY_KEY_DATA, REGISTRY_KEY_INPUT, RENDER_SCALE, SCENE_KEYS } from '../config/game-config';
import { getGameData } from '../config/game-data';
import { RAID_ZOOM_MIN } from '../config/raid-art-config';
import { RAID_END_PANEL_DELAY_MS, RAID_PAUSE_NOTE_JA, RAID_PAUSE_QUIT_JA, RAID_PAUSE_QUIT_SUB_JA, REGISTRY_KEY_RAID, REGISTRY_KEY_RAID_CAM } from '../config/raid-hud-config';
import { HUD_CUSTOM_BADGE_JA } from '../config/store-layout-config';
import { HOME_COLOR_TEXT, HUD_FONT_DEBUG_PX, HUD_HIST_BADGE_X, hudTextStyle } from '../config/ui-config';
import type { InputState } from '../core/input-state';
import { raidStageNameJa } from '../core/raid-data';
import { RAID_END_NONE } from '../core/raid-types';
import type { SpreadConfig } from '../core/salvo';
import { ControlToggleButtons } from '../systems/control-toggle-buttons';
import { KeyboardInput } from '../systems/keyboard-input';
import { PauseControl } from '../systems/pause-control';
import { PinchZoom } from '../systems/pinch-zoom';
import { RAID_REQ_MENU, RAID_REQ_NEXT, RAID_REQ_RETRY, type RaidBattle } from '../systems/raid-battle';
import { isRaidStart } from '../systems/raid-start';
import { VirtualStick } from '../systems/virtual-stick';
import { DebugHud } from '../ui/debug-hud';
import { RaidEndPanel } from '../ui/raid-end-panel';
import { RaidHud } from '../ui/raid-hud';
import { RaidMarkers, type RaidMarkerCam } from '../ui/raid-markers';
import { RaidPanel } from '../ui/raid-panel';
import { isEn, pick } from '../i18n/lang';
import { PAUSE_EN } from '../i18n/en/pause';
import { HUD_BADGE_EN } from '../i18n/en/hud';
import { RAID_HUD_EN } from '../i18n/en/raid';

export class RaidHudScene extends Phaser.Scene {
  private battle!: RaidBattle;
  private stageNameJa = '';
  private debugHud?: DebugHud;
  private hud?: RaidHud;
  private markers?: RaidMarkers;
  private stick?: VirtualStick;
  private panel?: RaidPanel;
  private keyboard?: KeyboardInput;
  private pinch?: PinchZoom;
  private toggles?: ControlToggleButtons;
  private pause?: PauseControl;
  private endPanel?: RaidEndPanel;
  /** 決着を見た時の scene.time.now（NaN はまだ） */
  private endSeenMs = NaN;

  constructor() {
    super(SCENE_KEYS.raidHud);
  }

  /** start は scenes/raid-scene が launch に渡す出撃の値（v0.10.3: 艇の装備が効く夜は左上に「［カスタム］」＝任務の HUD と同じ所と色） */
  create(start?: unknown): void {
    this.cameras.main.setZoom(RENDER_SCALE).centerOn(GAME_WIDTH / 2, GAME_HEIGHT / 2);
    if (isRaidStart(start) && start.gear.length > 0) this.add.text(HUD_HIST_BADGE_X, HUD_MARGIN, pick(HUD_CUSTOM_BADGE_JA, HUD_BADGE_EN.custom), hudTextStyle(HUD_FONT_DEBUG_PX, HOME_COLOR_TEXT)).setDepth(DEPTH.hud);
    const data = getGameData(this.registry, REGISTRY_KEY_DATA);
    const input = this.registry.get(REGISTRY_KEY_INPUT) as InputState;
    const b = (this.battle = this.registry.get(REGISTRY_KEY_RAID) as RaidBattle);
    const cam = this.registry.get(REGISTRY_KEY_RAID_CAM) as RaidMarkerCam;
    const sg = b.w.setup.stage;
    this.stageNameJa = raidStageNameJa(b.w.setup.rules, sg.n); // v0.10.4 S3: 11 面からは endless.steps の名（「扶桑の合流」・「大艦隊 +1」）
    this.endSeenMs = NaN;
    this.debugHud = new DebugHud(this, {
      buildLabel: import.meta.env.VITE_BUILD_LABEL,
      dataSummary: isEn() ? RAID_HUD_EN.debug(data.hitRateModel.version, b.w.setup.timeScale, sg.n, sg.durationS) : `data v${data.hitRateModel.version} ・ x${b.w.setup.timeScale} ・ 殴り込み ${sg.n} 面 ・ ${sg.durationS} s`,
    });
    this.hud = new RaidHud(this, b, this.stageNameJa);
    this.markers = new RaidMarkers(this, b, cam);
    this.stick = new VirtualStick(this, input);
    const launch = data.hitRateModel.torpedo_launch;
    const spread: SpreadConfig = { spacingDeg: launch.salvo_spacing_deg, holdStartS: launch.salvo_hold_start_s, countStepS: launch.salvo_count_step_s };
    this.panel = new RaidPanel(this, input, b, spread);
    this.keyboard = new KeyboardInput(this, input, true); // Tab で［切替］
    this.pinch = new PinchZoom(this, input, cam, RAID_ZOOM_MIN, data.hitRateModel.world.camera_zoom_max);
    this.toggles = new ControlToggleButtons(this, input, this.stick); // 一時停止の前に作る（一時停止の取り消しの的に入れる）
    this.pause = new PauseControl(this, input, () => [this.stick, ...(this.panel ? this.panel.controls() : []), this.pinch, this.toggles], SCENE_KEYS.raid, { ja: pick(RAID_PAUSE_QUIT_JA, PAUSE_EN.raidQuit), subJa: pick(RAID_PAUSE_QUIT_SUB_JA, PAUSE_EN.raidQuitSub), noteJa: pick(RAID_PAUSE_NOTE_JA, PAUSE_EN.raidNote), scene: SCENE_KEYS.raidMenu });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.endPanel?.destroy();
      this.pause?.destroy();
      this.toggles?.destroy();
      this.pinch?.destroy();
      this.panel?.destroy();
      this.stick?.destroy();
      this.markers?.destroy();
      this.hud?.destroy();
      this.debugHud?.destroy();
      this.endPanel = undefined;
      this.pause = undefined;
      this.toggles = undefined;
      this.pinch = undefined;
      this.panel = undefined;
      this.stick = undefined;
      this.markers = undefined;
      this.hud = undefined;
      this.debugHud = undefined;
      this.keyboard = undefined;
    });
  }

  override update(): void {
    const now = this.time.now;
    this.keyboard?.update();
    this.hud?.refresh(now);
    this.toggles?.refresh();
    this.panel?.update();
    if (this.battle.w.end === RAID_END_NONE) {
      this.markers?.refresh();
      return;
    }
    if (Number.isNaN(this.endSeenMs)) this.endSeenMs = now;
    if (!this.endPanel && now >= this.endSeenMs + RAID_END_PANEL_DELAY_MS) this.openEndPanel();
  }

  /** 夜の終わりの板（決着から RAID_END_PANEL_DELAY_MS 後に 1 回だけ作る。v0.10.1 S1b から結果の画面＝面の進みの行と「編成へ」「もう一度」「次の面へ」）。端の印は隠す */
  private openEndPanel(): void {
    this.markers?.hide();
    const b = this.battle;
    this.endPanel = new RaidEndPanel(this, b.w, this.stageNameJa, b.endNote, b.storeNote, {
      menu: () => (b.request = RAID_REQ_MENU),
      retry: () => (b.request = RAID_REQ_RETRY),
      next: () => (b.request = RAID_REQ_NEXT),
    });
  }
}
