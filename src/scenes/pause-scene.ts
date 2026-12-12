// 一時停止の画面（v0.5.1 実機 1 回目。docs/02 §5）: Hud の「一時停止」かアプリが裏に回ったときに、止めた Mission と Hud の上に重ねる。
// 右下「再開」で Mission と Hud を動かし直す。左下「任務をやめる」は 1 秒長押しで Mission を終わらせて任務一覧（Title）へ（Result は出さない・通算の命中率に数えない）。
// 画面ができてから 0.3 秒は押下を受けない（一時停止を押した指の 2 度押しで再開しない）。作るのは 1 回だけ（§7）。
// v0.7.1 S3: 下の段の中央に「音」ボタン（音: オン ⇄ 音: オフ。Title のボタンと同じ値＝systems/sfx-settings）。開いた時に低いボタンの音。
// v0.7.2 S1: 「音」のすぐ上に「曲」ボタン（曲: オン ⇄ 曲: オフ。Title の「曲」と同じ値・「音」とは別。S1 は任務の曲がまだ無いので、押しても設定と題が変わるだけ）。
// v0.10.1 S1a: 止めた世界のシーンと Hud の鍵（systems/pause-control の PauseTarget。殴り込みは Raid・RaidHud）と左下の文（殴り込みは「出撃をやめる」）を受ける。無ければ Mission・Hud・「任務をやめる」。
// v0.10.1 S1b: 殴り込みは中段に全体方針のボタン（ui/raid-pause-doctrine。ユーザーの決め U-A2）・「やめる」の行き先は PauseTarget の quitScene（殴り込みは編成の画面）。任務の一時停止は今のまま。
import Phaser from 'phaser';
import { DEPTH, GAME_HEIGHT, GAME_WIDTH, RENDER_SCALE, SCENE_KEYS } from '../config/game-config';
import {
  MENU_PRIMARY_W,
  MENU_PRIMARY_X,
  PAUSE_BACKING_ALPHA,
  PAUSE_DIM_ALPHA,
  PAUSE_MUSIC_Y,
  PAUSE_NOTE_JA,
  PAUSE_NOTE_PX,
  PAUSE_NOTE_Y,
  PAUSE_QUIT_BAR_COLOR,
  PAUSE_QUIT_BAR_H,
  PAUSE_QUIT_HOLD_MS,
  PAUSE_QUIT_JA,
  PAUSE_QUIT_SUB_JA,
  PAUSE_RESUME_JA,
  PAUSE_SOUND_W,
  PAUSE_SOUND_X,
  PAUSE_TITLE_JA,
  PAUSE_TITLE_PX,
  PAUSE_TITLE_Y,
  RESULT_BUTTON_H,
  RESULT_BUTTON_PX,
  RESULT_BUTTON_Y,
  RESULT_LIST_X,
  TITLE_MUSIC_OFF_JA,
  TITLE_MUSIC_ON_JA,
  TITLE_SOUND_OFF_JA,
  TITLE_SOUND_ON_JA,
} from '../config/menu-config';
import { SFX_PAUSE_OPEN } from '../config/sfx-config';
import { HUD_COLOR, HUD_COLOR_STRONG, hudTextStyle } from '../config/ui-config';
import { sfxCue } from '../systems/sfx-bus';
import { musicEnabled, setMusicEnabled, setSoundEnabled, soundEnabled } from '../systems/sfx-settings';
import { HoldConfirmButton } from '../ui/hold-confirm-button';
import { MenuButton, addBuildLabel } from '../ui/menu-ui';
import type { PauseTarget } from '../systems/pause-control';
import { RaidPauseDoctrine } from '../ui/raid-pause-doctrine';
import { pick } from '../i18n/lang';
import { PAUSE_EN } from '../i18n/en/pause';
import { EN_TITLE } from '../i18n/en/title';

export class PauseScene extends Phaser.Scene {
  private resume?: MenuButton;
  private quit?: HoldConfirmButton;
  private soundBtn?: MenuButton;
  private musicBtn?: MenuButton;
  /** 殴り込みの全体方針の段（v0.10.1 S1b。殴り込みの時だけ） */
  private doctrine: RaidPauseDoctrine | null = null;
  /** 二重遷移の防止 */
  private leaving = false;
  /** 止めた世界と Hud のシーン・左下の文（init で受ける） */
  private target: PauseTarget = { world: SCENE_KEYS.mission, hud: SCENE_KEYS.hud };

  constructor() {
    super(SCENE_KEYS.pause);
  }

  init(data: unknown): void {
    const d = data as Partial<PauseTarget> | undefined;
    this.target = d && typeof d.world === 'string' && typeof d.hud === 'string' ? (d as PauseTarget) : { world: SCENE_KEYS.mission, hud: SCENE_KEYS.hud };
  }

  create(): void {
    this.cameras.main.setZoom(RENDER_SCALE).centerOn(GAME_WIDTH / 2, GAME_HEIGHT / 2);
    this.leaving = false;
    // 下の Hud・Mission に指を通さない（いちばん上のシーンの当たりで止まる）
    this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x000000, PAUSE_DIM_ALPHA).setOrigin(0, 0).setDepth(DEPTH.hud - 1).setInteractive();
    // 下の Hud の文字が透けて重ならないよう、ビルド番号の行（Hud の「ビルド番号｜データ版」の行を隠す）と 2 つのボタンの下だけ濃くする
    const label = addBuildLabel(this);
    this.back(0, 0, GAME_WIDTH, label.y + label.height);
    this.back(MENU_PRIMARY_X, RESULT_BUTTON_Y, MENU_PRIMARY_W, RESULT_BUTTON_H);
    this.back(RESULT_LIST_X, RESULT_BUTTON_Y, MENU_PRIMARY_W, RESULT_BUTTON_H);
    this.back(PAUSE_SOUND_X, RESULT_BUTTON_Y, PAUSE_SOUND_W, RESULT_BUTTON_H);
    this.back(PAUSE_SOUND_X, PAUSE_MUSIC_Y, PAUSE_SOUND_W, RESULT_BUTTON_H);
    // 英語（v0.11.0 S2）: 題・一言・ボタン。殴り込みの一言とやめるの文は呼ぶ側（raid-hud-scene）が今の言語で渡す
    this.add.text(GAME_WIDTH / 2, PAUSE_TITLE_Y, pick(PAUSE_TITLE_JA, PAUSE_EN.title), hudTextStyle(PAUSE_TITLE_PX, HUD_COLOR_STRONG)).setOrigin(0.5).setDepth(DEPTH.hud);
    this.add.text(GAME_WIDTH / 2, PAUSE_NOTE_Y, this.target.noteJa ?? pick(PAUSE_NOTE_JA, PAUSE_EN.note), hudTextStyle(PAUSE_NOTE_PX, HUD_COLOR)).setOrigin(0.5).setDepth(DEPTH.hud);
    this.resume = new MenuButton(this, { x: MENU_PRIMARY_X, y: RESULT_BUTTON_Y, w: MENU_PRIMARY_W, h: RESULT_BUTTON_H, title: pick(PAUSE_RESUME_JA, PAUSE_EN.resume), titlePx: RESULT_BUTTON_PX, align: 'center' }, () => this.leave(false));
    this.quit = new HoldConfirmButton(
      this,
      { x: RESULT_LIST_X, y: RESULT_BUTTON_Y, w: MENU_PRIMARY_W, h: RESULT_BUTTON_H, title: this.target.quitJa ?? pick(PAUSE_QUIT_JA, PAUSE_EN.quit), titlePx: RESULT_BUTTON_PX, sub: this.target.quitSubJa ?? pick(PAUSE_QUIT_SUB_JA, PAUSE_EN.quitSub), holdMs: PAUSE_QUIT_HOLD_MS, barColor: PAUSE_QUIT_BAR_COLOR, barH: PAUSE_QUIT_BAR_H },
      () => this.leave(true),
    );
    // 「音」ボタン（v0.7.1 S3）: 押すたびに切り替えて覚える（オンにした時はボタンの音が鳴る）。一時停止を開いた合図は低いボタンの音（消音なら鳴らない）
    const soundTitle = (): string => (soundEnabled() ? pick(TITLE_SOUND_ON_JA, EN_TITLE.soundOn) : pick(TITLE_SOUND_OFF_JA, EN_TITLE.soundOff));
    this.soundBtn = new MenuButton(this, { x: PAUSE_SOUND_X, y: RESULT_BUTTON_Y, w: PAUSE_SOUND_W, h: RESULT_BUTTON_H, title: soundTitle(), titlePx: RESULT_BUTTON_PX, align: 'center' }, () => {
      setSoundEnabled(!soundEnabled());
      this.soundBtn?.setTitle(soundTitle());
    });
    // 「曲」ボタン（v0.7.2 S1）: 「音」のすぐ上。押すたびに切り替えて覚える（Title の「曲」と同じ値）
    const musicTitle = (): string => (musicEnabled() ? pick(TITLE_MUSIC_ON_JA, EN_TITLE.musicOn) : pick(TITLE_MUSIC_OFF_JA, EN_TITLE.musicOff));
    this.musicBtn = new MenuButton(this, { x: PAUSE_SOUND_X, y: PAUSE_MUSIC_Y, w: PAUSE_SOUND_W, h: RESULT_BUTTON_H, title: musicTitle(), titlePx: RESULT_BUTTON_PX, align: 'center' }, () => {
      setMusicEnabled(!musicEnabled());
      this.musicBtn?.setTitle(musicTitle());
    });
    this.doctrine = this.target.world === SCENE_KEYS.raid ? RaidPauseDoctrine.of(this) : null; // 殴り込みの全体方針（v0.10.1 S1b）
    sfxCue('ui_tap', SFX_PAUSE_OPEN.gain, 0, SFX_PAUSE_OPEN.rate);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.doctrine?.destroy();
      this.doctrine = null;
      this.resume?.destroy();
      this.quit?.destroy();
      this.soundBtn?.destroy();
      this.musicBtn?.destroy();
      this.resume = undefined;
      this.quit = undefined;
      this.soundBtn = undefined;
      this.musicBtn = undefined;
    });
  }

  /** 暗幕の上・文字とボタンの下に敷く黒（作るのは create の 1 回だけ） */
  private back(x: number, y: number, w: number, h: number): void {
    this.add.rectangle(x, y, w, h, 0x000000, PAUSE_BACKING_ALPHA).setOrigin(0, 0).setDepth(DEPTH.hud - 0.5);
  }

  override update(): void {
    this.quit?.update();
  }

  private leave(quit: boolean): void {
    if (this.leaving) return;
    this.leaving = true;
    if (quit) {
      // 世界（Mission・Raid）を止めると Hud も止まる（世界の SHUTDOWN）。一覧（Title）へ
      this.scene.stop(this.target.world);
      const to = this.target.quitScene;
      if (to !== undefined) this.scene.start(to, {}); // 殴り込みの編成の画面（v0.10.1 S1b。値は保存の選びから）
      else this.scene.start(SCENE_KEYS.title);
      return;
    }
    this.scene.resume(this.target.world);
    this.scene.resume(this.target.hud);
    this.scene.stop();
  }
}
