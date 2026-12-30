// ビルド番号（CLAUDE.md §3。ユーザーが実機でどの版か見る）: 左下の角に小さく淡く 1 回だけ描く（v0.13.20。前は上中央＝画面でいちばん良い所を使っていた）。
// FPS・データ版の行と描画の大きさは ?debug の時だけ、その右と上に淡く。§7: FPS は一定の間隔で整数が変わった時だけ・大きさは RESIZE の時だけ。
import Phaser from 'phaser';
import { BUILD_LABEL } from '../config/hud-dial-config';
import { DEBUG_ENABLED, DEPTH, HUD_FPS_INTERVAL_MS } from '../config/game-config';
import { hudTextStyle } from '../config/ui-config';

const SIZE_TEXT = { x: 24, y: 687 } as const;
/** 淡いが、昼の海の上でも読める濃さ（字と縁の比 3.5 以上） */
const LABEL_ALPHA = 0.95;
const DEBUG_ALPHA = 0.4;

export interface DebugHudOptions {
  buildLabel: string;
  dataSummary: string;
}

export class DebugHud {
  private readonly label: Phaser.GameObjects.Text;
  private readonly fpsText: Phaser.GameObjects.Text | null = null;
  private readonly sizeText: Phaser.GameObjects.Text | null = null;
  private readonly timer: Phaser.Time.TimerEvent | null = null;
  private lastFps = -1;
  private lastSize = '';

  constructor(private readonly scene: Phaser.Scene, private readonly options: DebugHudOptions) {
    const style = { ...hudTextStyle(BUILD_LABEL.px, '#c3d3df'), stroke: 'rgba(4,9,18,0.92)', strokeThickness: 4 };
    this.label = scene.add.text(BUILD_LABEL.x, BUILD_LABEL.y, options.buildLabel, style).setOrigin(0, 0.5).setAlpha(LABEL_ALPHA).setDepth(DEPTH.hud);
    if (!DEBUG_ENABLED) return;
    this.fpsText = scene.add.text(BUILD_LABEL.x + this.label.width + 16, BUILD_LABEL.y, '', style).setOrigin(0, 0.5).setAlpha(DEBUG_ALPHA).setDepth(DEPTH.hud);
    this.sizeText = scene.add.text(SIZE_TEXT.x, SIZE_TEXT.y, '', style).setOrigin(0, 0.5).setAlpha(DEBUG_ALPHA).setDepth(DEPTH.hud);
    this.timer = scene.time.addEvent({ delay: HUD_FPS_INTERVAL_MS, loop: true, callback: this.refreshFps, callbackScope: this });
    this.refreshFps();
    this.refreshSize();
    scene.scale.on(Phaser.Scale.Events.RESIZE, this.refreshSize, this);
  }

  private refreshFps(): void {
    const fps = Math.round(this.scene.game.loop.actualFps);
    if (fps === this.lastFps) return;
    this.lastFps = fps;
    this.fpsText?.setText(`FPS ${fps}  ${this.options.dataSummary}`);
  }

  private refreshSize(): void {
    const { width, height, displaySize } = this.scene.scale;
    const dpr = Math.round((window.devicePixelRatio || 1) * 100) / 100;
    const text = `${Math.round(width)}x${Math.round(height)} -> ${Math.round(displaySize.width)}x${Math.round(displaySize.height)} @${dpr}x`;
    if (text === this.lastSize) return;
    this.lastSize = text;
    this.sizeText?.setText(text);
  }

  /** 隠す（殴り込みの夜の終わりの画面は、ほかの画面と同じく上中央に自分のビルド番号を持つ） */
  hide(): void {
    for (const t of [this.label, this.fpsText, this.sizeText]) t?.setVisible(false);
  }

  destroy(): void {
    this.scene.scale.off(Phaser.Scale.Events.RESIZE, this.refreshSize, this);
    this.timer?.remove(false);
    this.label.destroy();
    this.fpsText?.destroy();
    this.sizeText?.destroy();
  }
}
