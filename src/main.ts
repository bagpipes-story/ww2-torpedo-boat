// Phaser.Game の生成のみ（CLAUDE.md §4）。設定は src/config/phaser-config.ts。
import Phaser from 'phaser';
import { DEBUG_ENABLED, SCENE_KEYS } from './config/game-config';
import { phaserConfig } from './config/phaser-config';
import { watchScreenShape } from './systems/screen-refit';

const game = new Phaser.Game(phaserConfig);
// 起動の瞬間の寸法が外れていたら、任務の選択画面で 1 回だけ読み直す（ホーム画面のアプリだけ。v0.13.20 IP1）
watchScreenShape(() => game.scene.isActive(SCENE_KEYS.title) && !game.input.pointers.some((p) => p.isDown), () => window.location.reload());

// URL に ?debug を付けたときだけ、自動テスト（ヘッドレス Chromium）や実機デバッグのためにゲームを公開する。通常の Pages URL では何もしない
if (DEBUG_ENABLED) {
  (window as unknown as { __game?: Phaser.Game }).__game = game;
}
