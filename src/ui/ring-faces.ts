// 一時停止と、まわりの丸（拡大・静音・倍速・全景）の顔（v0.13.20。置き場は config/control-toggle-config のまま）: 印と短い語はずっと出す。入れている間は琥珀の面と縁、倍率は右上の肩の小さい札（2×・3×）。錠は肩の小さい印。
import { CONTROL_TOGGLES, CONTROL_TOGGLE_PAUSE_X, CONTROL_TOGGLE_PAUSE_Y, controlToggleRing } from '../config/control-toggle-config';
import { PAD_COMPOSE } from '../config/hud-pad-config';
import { INK_AMBER, INK_DIM, INK_GOLD, INK_IVORY, INK_LUME, INK_WHITE } from '../config/hud-ink-config';
import { wordKey } from '../assets/hud-glyphs';
import type { HudFrame } from '../assets/hud-atlas-build';
import type { HudDrawable } from '../systems/hud-layer';
import type { HudPen } from '../systems/hud-pen';
import type { PadButton } from '../systems/pad-button';

const WORD: Readonly<Record<string, string>> = { zoom: 'bZoom', silent: 'bSilent', fast: 'bFast', pano: 'bPano' };
const { icon: IY, word: WY } = PAD_COMPOSE.ring;
/** 肩の札（倍率・錠）の置き場 */
const SHOULDER = 20.5;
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
  private readonly badge: HudFrame;
  private readonly times: readonly HudFrame[];
  private readonly icons: readonly HudFrame[];
  private readonly words: readonly HudFrame[];
  private readonly spots = controlToggleRing(CONTROL_TOGGLES.length);
  /** 丸ごとの段と錠（systems/control-toggle-buttons が書く） */
  readonly step: number[] = CONTROL_TOGGLES.map(() => RING_OFF);
  readonly locked: boolean[] = CONTROL_TOGGLES.map(() => false);
  buttons: readonly PadButton[] = [];
  pause?: PadButton;

  constructor(pen: HudPen) {
    this.pad = pen.frameOf('pad28');
    this.lamp = pen.frameOf('lamp44');
    this.bigPad = pen.frameOf('pad32');
    this.pauseIcon = pen.frameOf('i-pause');
    this.lock = pen.frameOf('i-lock');
    this.badge = pen.frameOf('badge');
    this.times = [pen.frameOf('times2'), pen.frameOf('times3')];
    this.icons = CONTROL_TOGGLES.map((d) => pen.frameOf(`i-${d.kind}`));
    this.words = CONTROL_TOGGLES.map((d) => pen.frameOf(wordKey(WORD[d.kind]!)));
  }

  draw(p: HudPen): void {
    for (let i = 0; i < this.icons.length; i++) this.one(p, i);
    const a = this.pause?.press01 ?? 0;
    const k = 1 - 0.06 * a;
    if (a > 0.01) p.arc(CONTROL_TOGGLE_PAUSE_X, CONTROL_TOGGLE_PAUSE_Y, 43, 8, 0, 360, INK_LUME, 0.8 * a, undefined, true);
    p.img(this.bigPad, CONTROL_TOGGLE_PAUSE_X, CONTROL_TOGGLE_PAUSE_Y, INK_WHITE, 1, k);
    p.img(this.pauseIcon, CONTROL_TOGGLE_PAUSE_X, CONTROL_TOGGLE_PAUSE_Y, INK_IVORY, 1, k);
  }

  private one(p: HudPen, i: number): void {
    const s = this.spots[i]!;
    const step = this.step[i]!;
    const press = this.buttons[i]?.press01 ?? 0;
    const k = 1 - 0.07 * press;
    const on = step !== RING_OFF;
    const ink = step === RING_LONG ? INK_GOLD : INK_AMBER;
    const lk = this.locked[i]!;
    if (press > 0.01) p.arc(s.x, s.y, 37, 8, 0, 360, INK_LUME, 0.8 * press, undefined, true);
    p.img(this.pad, s.x, s.y, INK_WHITE, 1, k);
    if (on) {
      p.img(this.lamp, s.x, s.y, ink, step === RING_LONG ? 0.44 : 0.32, 0.63 * k);
      p.arc(s.x, s.y, 26.4 * k, 2.8, 0, 360, ink, 1);
    }
    const tint = lk ? INK_DIM : on ? 0xffe4b0 : INK_IVORY;
    const a = lk ? 0.6 : 1;
    p.img(this.icons[i]!, s.x, s.y + IY * k, tint, a, k);
    p.img(this.words[i]!, s.x, s.y + WY * k, tint, a, k);
    const { kind } = CONTROL_TOGGLES[i]!;
    if (on && (kind === 'zoom' || kind === 'fast')) p.img(this.times[step === RING_LONG ? 1 : 0]!, s.x + SHOULDER, s.y - SHOULDER, INK_WHITE, 1);
    if (!lk) return;
    p.img(this.badge, s.x + SHOULDER, s.y - SHOULDER, INK_DIM, 1, 0.68);
    p.img(this.lock, s.x + SHOULDER, s.y - SHOULDER, INK_LUME, 1);
  }
}
