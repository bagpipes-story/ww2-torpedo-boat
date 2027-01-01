// 一時停止（v0.5.1 実機 1 回目。docs/02 §5）: Hud の左端の「一時停止」と、アプリが裏に回ったとき（ホームへ戻った・着信など）。
// 押しかけの HUD の操作（スティック・魚雷・丸ボタン・ピンチ）を取り消し、入力を戻し、Mission と Hud を止めて一時停止の画面（PauseScene）を重ねる。
// 押しても止まるだけ（任務をやめるのは一時停止の画面で 1 秒長押し）なので、押し間違えても失うものが無い。Hud に置く。確保はしない。
// 再開してから PAUSE_RESUME_GUARD_MS は Hud の押下を受けない（右下の「再開」の 2 度押しが、下にある魚雷・扇のボタンに入らないように）。
// v0.10.1 S1a: 止める世界のシーンを選べる（既定は Mission。殴り込みは Raid）。一時停止の画面へはいつも止めた世界と Hud の鍵を渡す（Phaser は data を省くと前回の物を使い回す＝scenes/pause-scene の PauseTarget）。
// v0.10.1 S1b: 「やめる」の行き先のシーン（殴り込みは編成の画面。無ければ Title）。
import Phaser from 'phaser';
import { SCENE_KEYS } from '../config/game-config';
import { CONTROL_TOGGLE_PAUSE_X, CONTROL_TOGGLE_PAUSE_Y, PAUSE_HIT_R } from '../config/control-toggle-config';
import { PAUSE_RESUME_GUARD_MS } from '../config/menu-config';
import { resetInput, type InputState } from '../core/input-state';
import { PadButton } from './pad-button';

/** 一時停止の画面へ渡す物（止めた世界のシーンと Hud のシーンの鍵・左下の「やめる」の文。scenes/pause-scene が読む） */
export interface PauseTarget {
  readonly world: string;
  readonly hud: string;
  readonly quitJa?: string;
  readonly quitSubJa?: string;
  /** 題の下の一言（無ければ任務の PAUSE_NOTE_JA） */
  readonly noteJa?: string;
  /** 「やめる」の行き先のシーン（v0.10.1 S1b。殴り込みは編成の画面＝{} を渡す。無ければ Title） */
  readonly quitScene?: string;
}

/** 押しかけを取り消せる操作 */
export interface Cancelable {
  cancel(): void;
}

export class PauseControl {
  /** 指の受け口（絵は ui/ring-faces） */
  readonly button: PadButton;
  private paused = false;
  private guard?: Phaser.Time.TimerEvent;
  /** 再開の後の待ちが明けた（もう乗っている指を舵輪と機銃が引き継ぐ。ui/battle-hud が入れる） */
  onReady?: () => void;
  /** 戦いが終わった（ui/battle-hud の leave が入れる。殴り込みの決着だけ）: もう開かない */
  closed = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly input: InputState,
    /** 止めるときに取り消す操作（作り直されることがあるので呼ぶたびに集める） */
    private readonly controls: () => readonly (Cancelable | undefined)[],
    /** 止める世界のシーン（v0.10.1 S1a。既定は Mission）と、一時停止の画面の左下の文と題の下の一言（無ければ任務の「任務をやめる」と一言） */
    private readonly worldKey: string = SCENE_KEYS.mission,
    private readonly quit: { readonly ja: string; readonly subJa: string; readonly noteJa: string; readonly scene?: string } | null = null,
  ) {
    const [x, y, r] = [CONTROL_TOGGLE_PAUSE_X, CONTROL_TOGGLE_PAUSE_Y, PAUSE_HIT_R];
    const hit = (px: number, py: number): boolean => (px - x) * (px - x) + (py - y) * (py - y) <= r * r; // 当たりは円 R37.8（v0.8.3 IP1。まわりの丸の当たりと重ならない）
    this.button = new PadButton(scene, { x0: x - r, y0: y - r, x1: x + r, y1: y + r }, hit, { up: (_s, cancelled) => { if (!cancelled) this.open(); } });
    scene.game.events.on(Phaser.Core.Events.HIDDEN, this.open, this);
    scene.events.on(Phaser.Scenes.Events.RESUME, this.onResume, this);
  }

  /** 止める（任務が動いていて、まだ止めていないときだけ） */
  open(): void {
    if (this.closed || this.paused || !this.scene.scene.isActive(this.worldKey)) return;
    this.paused = true;
    for (const c of this.controls()) c?.cancel();
    this.button.cancel();
    resetInput(this.input);
    this.scene.scene.pause(this.worldKey);
    const q = this.quit;
    const target: PauseTarget = q
      ? { world: this.worldKey, hud: this.scene.scene.key, quitJa: q.ja, quitSubJa: q.subJa, noteJa: q.noteJa, ...(q.scene !== undefined ? { quitScene: q.scene } : {}) }
      : { world: this.worldKey, hud: this.scene.scene.key };
    this.scene.scene.launch(SCENE_KEYS.pause, target);
    this.scene.scene.pause();
  }

  /** 一時停止の画面の「再開」で Hud が動き直した。止めている間の入力は捨てる */
  private onResume(): void {
    this.paused = false;
    resetInput(this.input);
    this.scene.input.enabled = false;
    this.guard?.remove(false);
    this.guard = this.scene.time.delayedCall(PAUSE_RESUME_GUARD_MS, () => {
      this.scene.input.enabled = true;
      this.onReady?.();
    });
  }

  destroy(): void {
    this.guard?.remove(false);
    this.scene.game.events.off(Phaser.Core.Events.HIDDEN, this.open, this);
    this.scene.events.off(Phaser.Scenes.Events.RESUME, this.onResume, this);
    this.button.destroy();
  }
}
