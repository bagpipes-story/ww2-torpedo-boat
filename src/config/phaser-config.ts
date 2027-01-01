// Phaser の GameConfig（CLAUDE.md §4: Phaser設定は src/config、main.ts は Phaser.Game 生成のみ）。
import Phaser from 'phaser';
import { BootScene } from '../scenes/boot-scene';
import { BriefingScene } from '../scenes/briefing-scene';
import { HudScene } from '../scenes/hud-scene';
import { MissionScene } from '../scenes/mission-scene';
import { MusicLabScene } from '../scenes/music-lab-scene';
import { PauseScene } from '../scenes/pause-scene';
import { RaidHudScene } from '../scenes/raid-hud-scene';
import { RaidScene } from '../scenes/raid-scene';
import { ResultScene } from '../scenes/result-scene';
import { SoundLabScene } from '../scenes/sound-lab-scene';
import { StoreScene } from '../scenes/store-scene';
import { RaidMenuScene } from '../scenes/raid-menu-scene';
import { TitleScene } from '../scenes/title-scene';
import { ACTIVE_TOUCH_POINTERS, CANVAS_WIDTH, GAME_HEIGHT, RENDER_SCALE, SEA_COLOR } from './game-config';

export const phaserConfig: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game',
  // 描画解像度 = 論理解像度 × RENDER_SCALE（表示 CSS px × min(DPR, DPR_CAP 3) 相当。v0.7.0 IP3 の U9 で 2 → 3。game-config.ts 参照）。各シーンのカメラが同倍率でズームして論理座標を保つ
  width: CANVAS_WIDTH * RENDER_SCALE,
  height: GAME_HEIGHT * RENDER_SCALE,
  input: {
    // マウス 1 ＋ タッチ 3（スティック＋右側ボタン）。シーン側で addPointer すると再起動のたびに増えるので設定で持つ
    activePointers: 1 + ACTIVE_TOUCH_POINTERS,
  },
  backgroundColor: SEA_COLOR,
  // Phaser の画面効果（preFX・postFX）は使わない。使わなくても起動時に画面の大きさの描き先を 100 枚あまり取る（iPhone の画素で 332 MB → 切って 84 MB。起動も短くなる。v0.13.16）
  disablePreFX: true,
  disablePostFX: true,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  physics: {
    default: 'arcade',
    arcade: {
      // 端末ごとに挙動が変わらないよう固定ステップ（CLAUDE.md §7）
      fixedStep: true,
      fps: 60,
      debug: false,
    },
  },
  // 後ろほど手前に描く（Pause は Mission・Hud の上。v0.5.1）。試聴の場（v0.7.1 IP2 の効果音・v0.7.2 S1 の曲）は ?sfxlab の時だけ Boot から（ほかのシーンとは重ならない）。
  // 殴り込みの戦闘（v0.10.1 S1a）の Raid・RaidHud は Hud の後・Pause の前（一時停止の画面が上に重なる）
  scene: [BootScene, TitleScene, BriefingScene, MissionScene, HudScene, RaidScene, RaidHudScene, ResultScene, PauseScene, SoundLabScene, MusicLabScene, StoreScene, RaidMenuScene],
};
