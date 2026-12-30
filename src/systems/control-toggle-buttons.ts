// 一時停止のまわりの丸「拡大」「静音」「倍速」「全景」（docs/02 §5）。静音と倍速は v0.8.3（ユーザーの要望 2026-11-23）、拡大・全景と長押し（倍速も拡大も 3 倍）は v0.13.18（ユーザーの要望 2026-12-30）。
// 置き方と並びは config/control-toggle-config（controlToggleRing・当たりは controlToggleAt・CONTROL_TOGGLES＝1 つ足すなら 1 行）。どの任務にも、殴り込みにも出す。離したとき（onUp）に InputState の入り切りの鍵を返す
// （世界は core/control-toggles・カメラは systems/battle-view が読む）。拡大と倍速は長押しと数えた瞬間に 3 倍になり、その指を離しても切れない。拡大と全景はどちらか 1 つだけ。
// 追加パックで開く物（config/pack-config）を持っていなければ、丸は薄く錠の印が付き、押すと知らせだけを出す。
// v0.13.20: 絵は ui/ring-faces が HUD の 1 枚の絵で描く（ここは指と段だけ）。押した時に舵の持ち越しを頼む（systems/virtual-stick の holdOrder）。iOS が指を取り上げた時は入り切りしない。
// 見た目は値が変わったときだけ書く（§7）。一時停止は押しかけを取り消す（cancel）だけで、入り切りは残る。確保は作るときだけ（知らせの字は初めて出す時に 1 回）。
import type Phaser from 'phaser';
import { DEPTH, GAME_WIDTH } from '../config/game-config';
import { HUD_COLOR_STRONG, TORPEDO_BUTTON_ARM_MS, hudMarkStyle } from '../config/ui-config';
import { CONTROL_LOCK, CONTROL_LOCK_NOTE_JA, CONTROL_TOGGLES, CONTROL_TOGGLE_LONG_MS, CONTROL_TOGGLE_PAUSE_X, CONTROL_TOGGLE_PAUSE_Y, controlToggleAt } from '../config/control-toggle-config';
import { extraControlsOwned } from '../config/pack-config';
import type { InputState } from '../core/input-state';
import { CONTROL_LOCK_NOTE_EN } from '../i18n/en/hud';
import { pick } from '../i18n/lang';
import { RING_LONG, RING_OFF, RING_ON, type RingFaces } from '../ui/ring-faces';
import { PadButton } from './pad-button';

/** ヘッドレスの道具（scripts/headless/lib.mjs の isCtrl）が見分ける名前 */
export const CONTROL_TOGGLE_NAME = 'ctrl-toggle';

/** 丸の当たりの外接の箱の半分（一時停止の中心から。扇の外は controlToggleAt が偽） */
const BOX = 130;

export class ControlToggleButtons {
  private readonly buttons: PadButton[] = [];
  /** この押しは長押しで済んだ（離しても何もしない） */
  private readonly done: boolean[] = [];
  private readonly locked = !extraControlsOwned();
  private note?: Phaser.GameObjects.Text;
  private noteTimer?: Phaser.Time.TimerEvent;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly input: InputState,
    private readonly faces: RingFaces,
    /** 丸を押した（舵の持ち越し） */
    private readonly onPress: () => void,
  ) {
    const n = CONTROL_TOGGLES.length;
    const [px, py] = [CONTROL_TOGGLE_PAUSE_X, CONTROL_TOGGLE_PAUSE_Y];
    const box = { x0: 0, y0: py - BOX, x1: Math.min(GAME_WIDTH / 2, px + BOX), y1: py + BOX };
    CONTROL_TOGGLES.forEach((d, i) => {
      // 前の画面（Briefing の「出撃」・Result の「もう一度」）の 2 度押しを受けない（機銃と同じ）。当たりは一時停止のまわりの扇（一番近い丸だけが受ける）
      const hit = (x: number, y: number): boolean => controlToggleAt(n, x - px, y - py) === i;
      const on = { down: () => { this.done[i] = false; this.onPress(); }, up: (_s: number, cancelled: boolean) => { if (!cancelled) this.tap(i); } };
      this.buttons.push(new PadButton(scene, box, hit, on, { armMs: TORPEDO_BUTTON_ARM_MS, name: CONTROL_TOGGLE_NAME }));
      this.done.push(false);
      faces.locked[i] = this.locked && d.pack === 'tap';
    });
    faces.buttons = this.buttons;
    this.refresh(0);
  }

  /** 毎フレーム（Hud の update）: 長押しを数え、段を絵へ渡す */
  refresh(dtS: number): void {
    for (let i = 0; i < CONTROL_TOGGLES.length; i++) {
      const d = CONTROL_TOGGLES[i]!;
      const b = this.buttons[i]!;
      b.tick(dtS * 1000);
      if (d.long && b.pressed && !this.done[i] && b.heldS * 1000 >= CONTROL_TOGGLE_LONG_MS) this.hold(i);
      this.faces.step[i] = !this.input[d.flag] ? RING_OFF : d.long && this.input[d.long.flag] ? RING_LONG : RING_ON;
    }
  }

  /** 離した: 入り切りを返す */
  private tap(i: number): void {
    if (this.done[i]) return;
    const d = CONTROL_TOGGLES[i]!;
    const { input } = this;
    if (this.locked && d.pack === 'tap') return this.say('pano');
    const on = (input[d.flag] = !input[d.flag]);
    if (d.long) input[d.long.flag] = false;
    if (on && d.kind === 'zoom') input.panoOn = false;
    if (on && d.kind === 'pano') input.zoomOn = false;
  }

  /** 長押し（拡大と倍速）: 3 倍に。もう 3 倍なら何もしない（離すと切れる） */
  private hold(i: number): void {
    const { input } = this;
    const d = CONTROL_TOGGLES[i]!;
    if (!d.long || (input[d.flag] && input[d.long.flag])) return;
    this.done[i] = true;
    if (this.locked && d.pack === 'long') return this.say('fast');
    input[d.flag] = input[d.long.flag] = true;
    if (d.kind === 'zoom') input.panoOn = false;
  }

  /** 追加パックが要るという知らせ（少しの間だけ） */
  private say(k: 'pano' | 'fast'): void {
    const text = pick(CONTROL_LOCK_NOTE_JA[k], CONTROL_LOCK_NOTE_EN[k]);
    this.note ??= this.scene.add.text(CONTROL_LOCK.noteX, CONTROL_LOCK.noteY, '', hudMarkStyle(CONTROL_LOCK.notePx, HUD_COLOR_STRONG)).setOrigin(0, 0.5).setDepth(DEPTH.hud + 1);
    this.note.setText(text).setVisible(true);
    this.noteTimer?.remove(false);
    this.noteTimer = this.scene.time.delayedCall(CONTROL_LOCK.noteMs, () => this.note?.setVisible(false));
  }

  /** 押しかけを取り消す（一時停止。入り切りは変えない） */
  cancel(): void {
    for (const b of this.buttons) b.cancel();
  }

  destroy(): void {
    for (const b of this.buttons) b.destroy();
    this.noteTimer?.remove(false);
    this.note?.destroy();
  }
}
