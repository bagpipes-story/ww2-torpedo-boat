// 一時停止と、まわりの丸（拡大・静音・倍速・全景）の顔（v0.13.20。置き場は config/control-toggle-config のまま）: 印と短い語。入れている間は琥珀の面、長押しの 3 倍は金の面と「3×」。錠は小さい印。
import { CONTROL_TOGGLES, CONTROL_TOGGLE_PAUSE_X, CONTROL_TOGGLE_PAUSE_Y, controlToggleRing } from '../config/control-toggle-config';
import { NUM_M } from '../config/hud-atlas-config';
import { INK_AMBER, INK_DIM, INK_GOLD, INK_IVORY, INK_LUME, INK_WHITE } from '../config/hud-ink-config';
import { wordKey } from '../assets/hud-glyphs';
import type { HudFrame } from '../assets/hud-atlas-build';
import type { HudDrawable } from '../systems/hud-layer';
import type { HudPen } from '../systems/hud-pen';
import type { PadButton } from '../systems/pad-button';

const WORD: Readonly<Record<string, string>> = { zoom: 'bZoom', silent: 'bSilent', fast: 'bFast', pano: 'bPano' };
/** 見た目の段: 切・入・長押しで入（3 倍） */
export const RING_OFF = 0;
export const RING_ON = 1;
export const RING_LONG = 2;

export class RingFaces implements HudDrawable {
  private readonly pad: HudFrame;
  private readonly lamp: HudFrame;
  private readonly bigPad: HudFrame;
  private readonly pauseIcon: HudFrame;
  private readonly lock: HudFrame;
  private readonly icons: HudFrame[];
  private readonly words: HudFrame[];
  private readonly spots = controlToggleRing(CONTROL_TOGGLES.length);
  /** 丸ごとの段と錠（systems/control-toggle-buttons が書く） */
  readonly step: number[] = CONTROL_TOGGLES.map(() => RING_OFF);
  readonly locked: boolean[] = CONTROL_TOGGLES.map(() => false);
  buttons: readonly PadButton[] = [];
  pause?: PadButton;
  labels01 = 1;

  constructor(pen: HudPen) {
    this.pad = pen.frameOf('pad28');
    this.lamp = pen.frameOf('lamp44');
    this.bigPad = pen.frameOf('pad32');
    this.pauseIcon = pen.frameOf('pause');
    this.lock = pen.frameOf('lock');
    this.icons = CONTROL_TOGGLES.map((d) => pen.frameOf(d.kind));
    this.words = CONTROL_TOGGLES.map((d) => pen.frameOf(wordKey(WORD[d.kind]!)));
  }

  draw(p: HudPen): void {
    for (let i = 0; i < this.icons.length; i++) this.one(p, i);
    const a = this.pause?.press01 ?? 0;
    p.img(this.bigPad, CONTROL_TOGGLE_PAUSE_X, CONTROL_TOGGLE_PAUSE_Y, INK_WHITE, 1, 1 - 0.06 * a);
    p.img(this.pauseIcon, CONTROL_TOGGLE_PAUSE_X, CONTROL_TOGGLE_PAUSE_Y, INK_IVORY, 1, 0.74);
    if (a > 0.01) p.arc(CONTROL_TOGGLE_PAUSE_X, CONTROL_TOGGLE_PAUSE_Y, 43, 6, 0, 360, INK_LUME, 0.85 * a, 0.85 * a, true);
  }

  private one(p: HudPen, i: number): void {
    const s = this.spots[i]!;
    const step = this.step[i]!;
    const press = this.buttons[i]?.press01 ?? 0;
    const k = 1 - 0.07 * press;
    const on = step !== RING_OFF;
    const ink = step === RING_LONG ? INK_GOLD : INK_AMBER;
    const lk = this.locked[i]!;
    p.img(this.pad, s.x, s.y, INK_WHITE, lk ? 0.6 : 1, k);
    if (on) {
      p.img(this.lamp, s.x, s.y, ink, step === RING_LONG ? 0.62 : 0.42, 0.62 * k);
      p.arc(s.x, s.y, 25.6, 2.6, 0, 360, ink, 1);
    }
    const w = this.labels01;
    const tint = lk ? INK_DIM : on ? 0xffe4b0 : INK_IVORY;
    const multi = on && (CONTROL_TOGGLES[i]!.kind === 'zoom' || CONTROL_TOGGLES[i]!.kind === 'fast');
    if (multi) {
      p.img(this.icons[i]!, s.x, s.y - 7, tint, 1, 0.46 * k);
      const n = step === RING_LONG ? 3 : 2;
      const x = p.num(NUM_M, n, s.x - 13, s.y + 12, tint, 1, 0.86);
      p.sign(NUM_M, '×', x - 1, s.y + 12, tint, 1);
    } else {
      p.img(this.icons[i]!, s.x, s.y - 6 * w, tint, lk ? 0.55 : 1, (0.7 - 0.18 * w) * k);
      if (w > 0.02) p.img(this.words[i]!, s.x, s.y + 14, tint, (lk ? 0.55 : 1) * w, 0.94);
    }
    if (lk) p.img(this.lock, s.x + 17, s.y - 17, INK_LUME, 0.95, 0.4);
    if (press > 0.01) p.arc(s.x, s.y, 37, 6, 0, 360, INK_LUME, 0.85 * press, 0.85 * press, true);
  }
}
