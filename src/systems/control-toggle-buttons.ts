// 一時停止のまわりの丸「拡大」「静音」「倍速」「全景」（docs/02 §5）。静音と倍速は v0.8.3（ユーザーの要望 2026-11-23）、拡大・全景と長押し（倍速も拡大も 3 倍）は v0.13.18（ユーザーの要望 2026-12-30）。
// 置き方と並びは config/control-toggle-config（controlToggleRing・当たりは controlToggleAt・CONTROL_TOGGLES＝1 つ足すなら 1 行）。どの任務にも、殴り込みにも出す。離したとき（onUp）に InputState の入り切りの鍵を返す
// （世界は core/control-toggles・カメラは systems/battle-view が読む）。拡大と倍速は長押しと数えた瞬間に 3 倍になり、その指を離しても切れない。拡大と全景はどちらか 1 つだけ。
// 追加パックで開く物（config/pack-config）を持っていなければ、丸は薄く錠の印が付き、押すと知らせだけを出す。
// 見た目は値が変わったときだけ書く（§7）。一時停止は押しかけを取り消す（cancel）だけで、入り切りは残る。確保は作るときだけ（知らせの字は初めて出す時に 1 回）。
import type Phaser from 'phaser';
import { DEPTH, RENDER_SCALE, TEXTURE_KEYS } from '../config/game-config';
import { HUD_COLOR_STRONG, TORPEDO_BUTTON_ARM_MS, hudMarkStyle } from '../config/ui-config';
import {
  CONTROL_LOCK, CONTROL_LOCK_NOTE_JA, CONTROL_TOGGLES, CONTROL_TOGGLE_FONT_PX, CONTROL_TOGGLE_LONG_MS, CONTROL_TOGGLE_PAUSE_X, CONTROL_TOGGLE_PAUSE_Y, CONTROL_TOGGLE_ON_ALPHA, CONTROL_TOGGLE_SCALE,
  controlToggleAt, controlToggleRing, type ControlToggleDef,
} from '../config/control-toggle-config';
import { extraControlsOwned } from '../config/pack-config';
import type { InputState } from '../core/input-state';
import { ensureLockTexture, LOCK_TEX } from '../assets/view-art';
import { HoldButton } from './hold-button';
import { CONTROL_LOCK_NOTE_EN, CONTROL_TOGGLE_LABELS_EN } from '../i18n/en/hud';
import { isEn, pick } from '../i18n/lang';

/** 静音の間の印を受けるスティック（systems/virtual-stick） */
export interface SilentMarkable {
  setSilent(on: boolean): void;
}

/** ヘッドレスの道具（scripts/headless/lib.mjs の isCtrl）が見分ける名前 */
export const CONTROL_TOGGLE_NAME = 'ctrl-toggle';

/** 見た目の段: 切っている・入れている・長押しで入れている（3 倍） */
const OFF = 0;
const ON = 1;
const LONG = 2;

export class ControlToggleButtons {
  private readonly buttons: HoldButton[] = [];
  /** 見た目に出した段（作るときは -1 にして 1 回目で必ず書く） */
  private readonly shown: number[] = [];
  /** この押しは長押しで済んだ（離しても何もしない） */
  private readonly done: boolean[] = [];
  private readonly badges: Phaser.GameObjects.Image[] = [];
  private readonly locked = !extraControlsOwned();
  private note?: Phaser.GameObjects.Text;
  private noteTimer?: Phaser.Time.TimerEvent;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly input: InputState,
    private readonly stick: SilentMarkable | undefined,
  ) {
    const n = CONTROL_TOGGLES.length;
    const spots = controlToggleRing(n);
    CONTROL_TOGGLES.forEach((d, i) => {
      const p = spots[i]!;
      // 前の画面（Briefing の「出撃」・Result の「もう一度」）の 2 度押しを受けない（機銃と同じ）。当たりは一時停止のまわりの扇（一番近い丸だけが受ける）
      const hit = (dx: number, dy: number): boolean => controlToggleAt(n, p.x + dx - CONTROL_TOGGLE_PAUSE_X, p.y + dy - CONTROL_TOGGLE_PAUSE_Y) === i;
      const opts = { armMs: TORPEDO_BUTTON_ARM_MS, fontPx: CONTROL_TOGGLE_FONT_PX, hit, name: CONTROL_TOGGLE_NAME };
      const handlers = { onDown: () => { this.done[i] = false; }, onUp: () => this.tap(i) };
      this.buttons.push(new HoldButton(scene, p.x, p.y, labelsOf(d).off, handlers, TEXTURE_KEYS.roundButton, CONTROL_TOGGLE_SCALE, opts));
      this.shown.push(-1);
      this.done.push(false);
      if (this.locked && d.pack === 'tap') {
        ensureLockTexture(scene);
        const px = CONTROL_LOCK.px;
        this.badges.push(scene.add.image(p.x + CONTROL_LOCK.dx, p.y + CONTROL_LOCK.dy, LOCK_TEX).setDisplaySize(px, px).setDepth(DEPTH.hud + 1).setName(CONTROL_TOGGLE_NAME));
      }
    });
    this.refresh();
  }

  /** 毎フレーム（Hud の update）: 長押しを数え、段が変わったときだけ見た目を書く */
  refresh(): void {
    for (let i = 0; i < CONTROL_TOGGLES.length; i++) {
      const d = CONTROL_TOGGLES[i]!;
      const b = this.buttons[i]!;
      if (d.long && b.pressed && !this.done[i] && b.heldMs >= CONTROL_TOGGLE_LONG_MS) this.hold(i);
      const step = !this.input[d.flag] ? OFF : d.long && this.input[d.long.flag] ? LONG : ON;
      if (step === this.shown[i]) continue;
      this.shown[i] = step;
      this.apply(b, step, d);
      if (d.kind === 'silent') this.stick?.setSilent(step !== OFF);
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

  private apply(b: HoldButton, step: number, d: ControlToggleDef): void {
    const l = labelsOf(d);
    b.setLabel(step === LONG ? (l.long ?? l.on) : step === ON ? l.on : l.off);
    b.setTint(step === LONG && d.long ? d.long.tint : step === ON ? d.tint : null);
    b.setAlphaOverride(step !== OFF ? CONTROL_TOGGLE_ON_ALPHA : this.locked && d.pack === 'tap' ? CONTROL_LOCK.alpha : NaN);
  }

  /** 押しかけを取り消す（一時停止。入り切りは変えない） */
  cancel(): void {
    for (const b of this.buttons) b.cancel();
  }

  destroy(): void {
    for (const b of this.buttons) b.destroy();
    for (const g of this.badges) g.destroy();
    this.noteTimer?.remove(false);
    this.note?.destroy();
  }
}

/** 丸の文字（英語は v0.11.0 S3a。日本語は CONTROL_TOGGLES の labels のまま） */
function labelsOf(d: ControlToggleDef): { readonly off: string; readonly on: string; readonly long?: string } {
  return isEn() ? CONTROL_TOGGLE_LABELS_EN[d.kind] : d.labels;
}
