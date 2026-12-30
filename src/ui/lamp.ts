// 下の知らせの窓（v0.13.20）: 舵輪と右の盤の間、自艇のすぐ下に、いま大事な 1 つだけを出す（今する事 ＞ 出来事 ＞ 知らせ）。何も無ければ窓ごと消える。
// 今する事＝琥珀の窓に大きい一言（転舵！・18 kt 以下に減速！）と、残りを小さく。出来事＝同じ形で枠だけ。知らせ＝板なしの小さい 1 行で、6 秒で沈む。文は ui/hud-lines などが作った物を切って置くだけ（ui/line-split）。
// §7: 同じ知らせで数字だけが変わる時は 0.5 秒に 1 回まで描き直す（iPhone は字の描き直しと送りが重い）。板は HUD の 1 枚の絵。
import type Phaser from 'phaser';
import { LAMP } from '../config/hud-dial-config';
import { DEPTH, GAME_WIDTH } from '../config/game-config';
import { hudTextStyle } from '../config/ui-config';
import { INK_AMBER, INK_BLUE, INK_FRAME, INK_GOLD, INK_RED, INK_WHITE, TXT_AMBER, TXT_BLUE, TXT_GOLD, TXT_IVORY, TXT_RED, TXT_RIM, TXT_SOFT } from '../config/hud-ink-config';
import type { HudFrame } from '../assets/hud-atlas-build';
import type { HudDrawable } from '../systems/hud-layer';
import type { HudPen } from '../systems/hud-pen';
import { LAMP_EVENT, LAMP_INFO, LAMP_NONE, LAMP_ORDER, TONE_BAD, TONE_GOOD, TONE_HOME, TONE_PLAIN } from './lamp-level';
import { lineShape, splitLine, twoRows } from './line-split';

const INFO_S = 6;
const EVENT_MIN_S = 1.5;
const REDRAW_S = 0.5;
/** 残りが 2 行になる時に足す高さ */
const ROW_PX = 28;
/** 残りの字を縮める限り（20 px → 16 px） */
const MIN_FIT = 0.8;

const style = (px: number, bold: boolean): Phaser.Types.GameObjects.Text.TextStyle => ({ ...hudTextStyle(px, TXT_IVORY), ...(bold ? { fontStyle: 'bold' } : {}), stroke: TXT_RIM, strokeThickness: 5, padding: { x: 1, y: 1 } });

export class Lamp implements HudDrawable {
  private readonly head: Phaser.GameObjects.Text;
  private readonly rest: Phaser.GameObjects.Text;
  private readonly plate: HudFrame;
  private readonly solid: HudFrame;
  private readonly edge: HudFrame;
  private readonly glow: HudFrame;
  private kind = LAMP_NONE;
  private tone = TONE_PLAIN;
  private text = '';
  private shape = '';
  private shownS = 0;
  private redrawS = 0;
  private a = 0;
  private w = 0;
  private h: number = LAMP.h;
  private cx = 0;
  private born = 0;
  t = 0;

  constructor(scene: Phaser.Scene, pen: HudPen) {
    this.head = scene.add.text(0, 0, '', style(LAMP.headPx, true)).setOrigin(0.5).setDepth(DEPTH.hud + 2).setVisible(false);
    this.rest = scene.add.text(0, 0, '', { ...style(LAMP.restPx, false), align: 'center' }).setOrigin(0.5).setDepth(DEPTH.hud + 2).setVisible(false);
    this.plate = pen.frameOf('plate');
    this.solid = pen.frameOf('solid');
    this.edge = pen.frameOf('edge');
    this.glow = pen.frameOf('glow');
  }

  /** 窓が出ている（端の印が避ける） */
  get shown(): boolean {
    return this.a > 0.05;
  }
  get top(): number { return LAMP.bottom - this.h; }
  get left(): number { return this.cx - this.w / 2; }
  get right(): number { return this.cx + this.w / 2; }
  /** 出している文の全部（道具が読む） */
  get full(): string { return this.shown ? this.text : ''; }

  /** 毎フレーム: いま出したい文（'' は無し）と段・調子。dt は実秒 */
  update(want: string, kind: number, tone: number, dt: number): void {
    this.shownS += dt;
    this.redrawS += dt;
    this.born = Math.max(0, this.born - dt * 2.2);
    const k = want === '' ? LAMP_NONE : kind;
    // 出たばかりの出来事は、下の段の知らせに譲らない
    const keep = this.kind === LAMP_EVENT && this.tone !== TONE_BAD && this.shownS < EVENT_MIN_S && k < LAMP_EVENT;
    if (!keep && (k !== this.kind || want !== this.text)) this.change(want, k, tone);
    const live = this.kind !== LAMP_NONE && !(this.kind === LAMP_INFO && this.shownS > INFO_S);
    this.a += ((live ? 1 : 0) - this.a) * Math.min(1, dt * (live ? 18 : 6));
    if (this.a < 0.02 && !live) this.a = 0;
    const vis = this.a > 0;
    if (this.head.visible !== vis) this.head.setVisible(vis);
    if (this.rest.visible !== (vis && this.rest.text !== '')) this.rest.setVisible(vis && this.rest.text !== '');
    if (vis) {
      this.head.setAlpha(this.a);
      this.rest.setAlpha(this.a);
    }
  }

  private change(want: string, k: number, tone: number): void {
    if (k === LAMP_NONE) {
      this.kind = LAMP_NONE;
      return;
    }
    const shape = lineShape(want);
    const same = shape === this.shape && k === this.kind;
    if (same && this.redrawS < REDRAW_S) return;
    if (!same) {
      this.shownS = 0;
      this.born = 1;
      this.shape = shape;
    }
    this.redrawS = 0;
    this.kind = k;
    this.tone = tone;
    this.text = want;
    this.compose(want, k, tone);
  }

  private compose(want: string, k: number, tone: number): void {
    const quiet = k === LAMP_INFO;
    const s = splitLine(want, k === LAMP_ORDER || tone === TONE_HOME || (tone === TONE_BAD && !quiet));
    const color = k === LAMP_ORDER ? TXT_AMBER : tone === TONE_HOME ? TXT_BLUE : tone === TONE_GOOD ? TXT_GOLD : tone === TONE_BAD ? TXT_RED : quiet ? TXT_SOFT : TXT_IVORY;
    const px = quiet ? 22 : LAMP.headPx;
    this.head.setText(s.head).setColor(color).setScale(px / LAMP.headPx);
    this.rest.setText(s.rest);
    const room = GAME_WIDTH - LAMP.right - LAMP.left - LAMP.padX * 2;
    const hw = (this.head.width * px) / LAMP.headPx;
    if (hw > room) this.head.setScale(((px / LAMP.headPx) * room) / hw);
    // 残りが窓より長ければ 2 行に（字は捨てない）。それでも長ければ縮める
    this.h = LAMP.h;
    if (this.rest.width * MIN_FIT > room) {
      this.rest.setText(twoRows(s.rest));
      this.h = LAMP.h + ROW_PX;
    }
    const rk = Math.max(MIN_FIT, Math.min(1, room / Math.max(1, this.rest.width)));
    this.rest.setScale(rk);
    const inner = Math.max(Math.min(room, hw), this.rest.width * rk);
    this.w = inner + LAMP.padX * 2;
    this.cx = Math.round(Math.min(GAME_WIDTH - LAMP.right - this.w / 2, Math.max(LAMP.left + this.w / 2, GAME_WIDTH / 2)));
    const one = s.rest === '';
    const top = LAMP.bottom - this.h;
    this.head.setPosition(this.cx, top + (one ? LAMP.h / 2 : 19));
    this.rest.setPosition(this.cx, (top + 35 + LAMP.bottom - 3) / 2);
  }

  draw(p: HudPen): void {
    if (this.a <= 0 || this.kind === LAMP_NONE) return;
    const { w } = this;
    const x = this.left;
    const { h } = this;
    const y = LAMP.bottom - h;
    p.alpha = this.a;
    if (this.kind === LAMP_INFO) {
      p.plate(this.plate, x, y, w, h, INK_WHITE, 0.55);
      return;
    }
    p.plate(this.plate, x, y, w, h, INK_WHITE, 1);
    if (this.kind === LAMP_ORDER) {
      const beat = 0.5 + 0.5 * Math.sin(this.t * 7);
      p.imgXY(this.glow, this.cx, y + h / 2, (w * 1.25) / this.glow.w, 1.7, INK_AMBER, 0.16 + 0.1 * beat + 0.4 * this.born);
      p.plate(this.solid, x + 2, y + 2, w - 4, h - 4, 0x2a1c08, 0.72);
      if (this.born > 0) p.plate(this.solid, x + 2, y + 2, w - 4, h - 4, INK_AMBER, 0.3 * this.born);
      p.plate(this.edge, x, y, w, h, INK_AMBER, 0.75 + 0.25 * beat);
      return;
    }
    const ink = this.tone === TONE_HOME ? INK_BLUE : this.tone === TONE_GOOD ? INK_GOLD : this.tone === TONE_BAD ? INK_RED : INK_FRAME;
    if (this.born > 0) p.plate(this.solid, x + 2, y + 2, w - 4, h - 4, ink, 0.3 * this.born);
    p.plate(this.edge, x, y, w, h, ink, 0.8);
  }

  destroy(): void {
    this.head.destroy();
    this.rest.destroy();
  }
}
