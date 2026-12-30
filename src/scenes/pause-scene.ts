// 一時停止の画面（v0.5.1 実機 1 回目。docs/02 §5）: Hud の「一時停止」かアプリが裏に回ったときに、止めた Mission と Hud の上に重ねる。v0.13.12 で作り直し（ユーザーの要望「一時停止画面もプロの
// 凄腕ゲームクリエイターとして作り直し」）: 止めた戦闘をそのまま見せ（HUD は止めている間だけ隠す）、左に任務の名・達成の条件・今の状態、右に今の位置の海図（ui/pause-mission）。
// 殴り込みは旗艦の残り・戦況の図・全体方針の札（ui/pause-raid。ユーザーの決め U-A2）。置き方と色は config/pause-config、絵は assets/pause-art。
// 右下「再開」（金）で Mission と Hud を動かし直す。左下「任務をやめる」は 1 秒長押しで Mission を終わらせて任務一覧（Title）へ（Result は出さない・通算の命中率に数えない。殴り込みは編成の画面へ）。
// 画面ができてから 0.3 秒は押下を受けない（一時停止を押した指の 2 度押しで再開しない）。作るのは 1 回だけ（§7）。
// v0.7.1 S3・v0.7.2 S1: 「音」と「曲」のボタン（Title のボタンと同じ値＝systems/sfx-settings）。開いた時に低いボタンの音。
// v0.10.1 S1a: 止めた世界のシーンと Hud の鍵・左下の文・行き先（systems/pause-control の PauseTarget。殴り込みは Raid・RaidHud）を受ける。無ければ Mission・Hud・「任務をやめる」。
import Phaser from 'phaser';
import { pauseScrimPiece } from '../assets/pause-art';
import { StoreArtQueue, dropStoreTextures } from '../assets/store-art-queue';
import { pathPieces } from '../assets/store-path-paint';
import { stretchSides } from '../ui/side-bleed';
import { DEPTH, GAME_HEIGHT, GAME_WIDTH, REGISTRY_KEY_INPUT, RENDER_SCALE, SCENE_KEYS } from '../config/game-config';
import { SCREEN_BLEED } from '../config/screen-bleed';
import {
  PAUSE_NOTE_JA, PAUSE_QUIT_BAR_COLOR, PAUSE_QUIT_BAR_H, PAUSE_QUIT_HOLD_MS, PAUSE_QUIT_JA, PAUSE_QUIT_SUB_JA, PAUSE_RESUME_JA, PAUSE_TITLE_JA, TITLE_MUSIC_OFF_JA, TITLE_MUSIC_ON_JA, TITLE_SOUND_OFF_JA,
  TITLE_SOUND_ON_JA,
} from '../config/menu-config';
import { PAUSE_BOTTOM, PAUSE_DIM_A, PAUSE_SKIN, PAUSE_SKIN_OFF, PAUSE_SKIN_QUIT, pauseButtonRect, pauseGapCenter } from '../config/pause-config';
import { SFX_PAUSE_OPEN } from '../config/sfx-config';
import { TITLE_SKIN_GOLD } from '../config/title-layout-config';
import type { InputState } from '../core/input-state';
import { PAUSE_EN } from '../i18n/en/pause';
import { EN_TITLE } from '../i18n/en/title';
import { pick } from '../i18n/lang';
import type { PauseTarget } from '../systems/pause-control';
import { sfxCue } from '../systems/sfx-bus';
import { musicEnabled, setMusicEnabled, setSoundEnabled, soundEnabled } from '../systems/sfx-settings';
import { HoldConfirmButton } from '../ui/hold-confirm-button';
import { MenuButton, addBuildLabel } from '../ui/menu-ui';
import { PauseCamera } from '../ui/pause-camera';
import { buildPauseMission } from '../ui/pause-mission';
import { PauseRaid } from '../ui/pause-raid';
import { StorePic } from '../ui/store-pic';
import type { HudScene } from './hud-scene';
import type { MissionScene } from './mission-scene';

export class PauseScene extends Phaser.Scene {
  private resume?: MenuButton;
  private quit?: HoldConfirmButton;
  private soundBtn?: MenuButton;
  private musicBtn?: MenuButton;
  /** 殴り込みの中身（全体方針の札。殴り込みの時だけ） */
  private doctrine: PauseRaid | null = null;
  /** 止めた戦闘のカメラ（自艇を空いた所へ寄せ、再開で元へ） */
  private camera?: PauseCamera;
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
    this.scene.setVisible(false, this.target.hud); // 止めた戦闘だけを見せる（再開で戻す）
    const raid = this.target.world === SCENE_KEYS.raid;
    const cam = this.scene.get(this.target.world).cameras.main;
    const gap = pauseGapCenter(GAME_WIDTH, raid);
    const whole = (this.registry.get(REGISTRY_KEY_INPUT) as InputState | undefined)?.panoOn === true; // 全景の間は寄せない（ずれが何 km にもなる。v0.13.18）
    this.camera = whole ? undefined : new PauseCamera(cam, gap.x - GAME_WIDTH / 2, gap.y - GAME_HEIGHT / 2, cam.zoom / RENDER_SCALE);
    const art = new StoreArtQueue(this);
    // 下の Hud・Mission に指を通さない（いちばん上のシーンの当たりで止まる）
    this.add.rectangle(-SCREEN_BLEED.x, 0, GAME_WIDTH + 2 * SCREEN_BLEED.x, GAME_HEIGHT, 0x03070e, PAUSE_DIM_A).setOrigin(0, 0).setDepth(DEPTH.hud - 2).setInteractive();
    new StorePic(this, art, GAME_WIDTH / 2, GAME_HEIGHT / 2, DEPTH.hud - 1).set(pauseScrimPiece(this, raid), (img) => void stretchSides(this, img.setDisplaySize(GAME_WIDTH, GAME_HEIGHT)));
    if (raid) art.want(pathPieces(this, GAME_WIDTH), () => undefined);
    addBuildLabel(this);
    // 題・一言（殴り込みの一言とやめるの文は呼ぶ側＝raid-hud-scene が今の言語で渡す）と、任務か殴り込みの中身
    const title = pick(PAUSE_TITLE_JA, PAUSE_EN.title);
    const note = this.target.noteJa ?? pick(PAUSE_NOTE_JA, PAUSE_EN.note);
    if (raid) this.doctrine = PauseRaid.of(this, art, title, note);
    else buildPauseMission(this, art, (this.scene.get(this.target.world) as MissionScene).pauseSource, (this.scene.get(this.target.hud) as HudScene).track, title, note);

    this.resume = new MenuButton(this, { ...pauseButtonRect('resume', GAME_WIDTH), title: pick(PAUSE_RESUME_JA, PAUSE_EN.resume), titlePx: PAUSE_BOTTOM.resumePx, align: 'center', skin: TITLE_SKIN_GOLD }, () => this.leave(false));
    this.quit = new HoldConfirmButton(
      this,
      {
        ...pauseButtonRect('quit', GAME_WIDTH), title: this.target.quitJa ?? pick(PAUSE_QUIT_JA, PAUSE_EN.quit), titlePx: PAUSE_BOTTOM.quitPx, sub: this.target.quitSubJa ?? pick(PAUSE_QUIT_SUB_JA, PAUSE_EN.quitSub), subPx: PAUSE_BOTTOM.quitSubPx,
        holdMs: PAUSE_QUIT_HOLD_MS, barColor: PAUSE_QUIT_BAR_COLOR, barH: PAUSE_QUIT_BAR_H, skin: PAUSE_SKIN_QUIT,
      },
      () => this.leave(true),
    );
    // 「音」と「曲」: 押すたびに切り替えて覚える（オンにした時はボタンの音が鳴る。消していれば灰）。一時停止を開いた合図は低いボタンの音（消音なら鳴らない）
    const soundTitle = (): string => (soundEnabled() ? pick(TITLE_SOUND_ON_JA, EN_TITLE.soundOn) : pick(TITLE_SOUND_OFF_JA, EN_TITLE.soundOff));
    const musicTitle = (): string => (musicEnabled() ? pick(TITLE_MUSIC_ON_JA, EN_TITLE.musicOn) : pick(TITLE_MUSIC_OFF_JA, EN_TITLE.musicOff));
    this.soundBtn = this.toggle('sound', soundTitle(), soundEnabled(), () => {
      setSoundEnabled(!soundEnabled());
      this.soundBtn?.setTitle(soundTitle());
      this.soundBtn?.setSkin(soundEnabled() ? PAUSE_SKIN : PAUSE_SKIN_OFF);
    });
    this.musicBtn = this.toggle('music', musicTitle(), musicEnabled(), () => {
      setMusicEnabled(!musicEnabled());
      this.musicBtn?.setTitle(musicTitle());
      this.musicBtn?.setSkin(musicEnabled() ? PAUSE_SKIN : PAUSE_SKIN_OFF);
    });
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
      dropStoreTextures(this);
    });
  }

  private toggle(id: 'sound' | 'music', title: string, on: boolean, tap: () => void): MenuButton {
    return new MenuButton(this, { ...pauseButtonRect(id, GAME_WIDTH), title, titlePx: PAUSE_BOTTOM.togglePx, align: 'center', padX: 10, fitPx: 18, skin: on ? PAUSE_SKIN : PAUSE_SKIN_OFF }, tap);
  }

  override update(): void {
    this.quit?.update();
  }

  private leave(quit: boolean): void {
    if (this.leaving) return;
    this.leaving = true;
    this.scene.setVisible(true, this.target.hud);
    if (quit) {
      // 世界（Mission・Raid）を止めると Hud も止まる（世界の SHUTDOWN）。一覧（Title）へ
      this.scene.stop(this.target.world);
      const to = this.target.quitScene;
      if (to !== undefined) this.scene.start(to, {}); // 殴り込みの編成の画面（v0.10.1 S1b。値は保存の選びから）
      else this.scene.start(SCENE_KEYS.title);
      return;
    }
    this.camera?.release();
    this.scene.resume(this.target.world);
    this.scene.resume(this.target.hud);
    this.scene.stop();
  }
}
