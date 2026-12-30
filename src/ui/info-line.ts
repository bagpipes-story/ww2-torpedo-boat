// 上の 1 行（v0.13.20）: 出来事と案内を、［任務］の行の下（その行の無い任務では、その場所）に 22 px で。板は無し＝字のうしろの柔らかい暗がりだけ。
// 決め: 出たばかりの出来事は 1.5 秒は譲らない・知らせは 6 秒で消える・いつもの案内は 6 秒で薄くなって残る・危ない事の行は薄くしない。長い文は 2 段に、それでも長ければ縮める（字は捨てない）。
import type Phaser from 'phaser';
import { DEPTH, GAME_WIDTH } from '../config/game-config';
import { TOP_LINE } from '../config/hud-sea-config';
import { TXT_AMBER, TXT_BLUE, TXT_GOLD, TXT_IVORY, TXT_RIM, TXT_SOFT } from '../config/hud-ink-config';
import { hudTextStyle } from '../config/ui-config';
import type { HudFrame } from '../assets/hud-atlas-build';
import type { HudDrawable } from '../systems/hud-layer';
import type { HudPen } from '../systems/hud-pen';
import { LINE_EVENT, LINE_GUIDE, LINE_INFO, LINE_NONE, TONE_BAD, TONE_GOOD, TONE_HOME, TONE_PLAIN, TONE_SLOW } from './line-level';
import { isWarning, lineShape, textEm, twoRows } from './line-split';

const QUIET_S = 6;
const EVENT_MIN_S = 1.5;
const REDRAW_S = 0.5;
/** 案内が沈んだ後の濃さと、［任務］の行がある任務で案内も消える秒（危ない切れ端を含む物は消さない） */
const GUIDE_A = 0.55;
const GUIDE_S = 16;
/** 1 段のまま縮めてよい倍 */
const ONE_ROW = 0.84;

export class InfoLine implements HudDrawable {
  private readonly text: Phaser.GameObjects.Text;
  private readonly veil: HudFrame;
  private kind = LINE_NONE;
  private tone = TONE_PLAIN;
  private want = '';
  private shape = '';
  private ink: string = TXT_IVORY;
  /** 危ない切れ端を含む */
  private warns = false;
  private shownS = 0;
  private redrawS = 0;
  private a = 0;
  private rows = 1;
  private h = 0;
  /** ［任務］の行がある（その下に置く）・左上の札の右端（場面が書く） */
  hasTask = false;
  cardRight = 0;

  constructor(scene: Phaser.Scene, pen: HudPen) {
    this.text = scene.add.text(GAME_WIDTH / 2, 0, '', { ...hudTextStyle(TOP_LINE.px, TXT_IVORY), align: 'center', stroke: TXT_RIM, strokeThickness: 5, lineSpacing: -2, padding: { x: 2, y: 1 } }).setOrigin(0.5, 0).setDepth(DEPTH.hud + 1).setVisible(false);
    this.veil = pen.frameOf('veil');
  }

  /** 毎フレーム: 出したい文（'' は無し）・段・調子。dt は実秒 */
  update(want: string, kind: number, tone: number, dt: number): void {
    this.shownS += dt;
    this.redrawS += dt;
    const k = want === '' ? LINE_NONE : kind;
    const keep = this.kind === LINE_EVENT && this.shownS < EVENT_MIN_S && (k < LINE_EVENT || lineShape(want) !== this.shape) && !(k === LINE_EVENT && tone === TONE_BAD && this.tone !== TONE_BAD);
    if (!keep && (k !== this.kind || want !== this.want || tone !== this.tone)) this.change(want, k, tone);
    const old = this.shownS > QUIET_S && this.tone !== TONE_BAD;
    const gone = this.kind === LINE_NONE || (old && this.kind === LINE_INFO) || (this.kind === LINE_GUIDE && this.shownS > GUIDE_S && this.hasTask && !this.warns && this.tone === TONE_PLAIN);
    const to = gone ? 0 : old && this.kind === LINE_GUIDE ? GUIDE_A : 1;
    this.a += (to - this.a) * Math.min(1, dt * (to > this.a ? 14 : 5));
    if (Math.abs(to - this.a) < 0.02) this.a = to;
    const vis = this.a > 0;
    if (this.text.visible !== vis) this.text.setVisible(vis);
    if (vis && this.text.alpha !== this.a) this.text.setAlpha(this.a);
  }

  private change(want: string, k: number, tone: number): void {
    if (k === LINE_NONE) {
      this.kind = LINE_NONE;
      this.want = '';
      this.shape = '';
      return;
    }
    const shape = lineShape(want);
    const same = shape === this.shape && tone === this.tone && this.kind !== LINE_NONE;
    if (same && this.redrawS < REDRAW_S) return;
    if (!same) {
      this.shownS = 0;
      if (this.a < 0.2) this.a = 0;
    }
    this.shape = shape;
    this.redrawS = 0;
    this.kind = k;
    this.want = want;
    this.warns = isWarning(want);
    // 悪い知らせも琥珀: 赤く叫ぶのは自艇のそばの板・左上の札・舵輪だけ（殴り込みと同じ）
    const ink = tone === TONE_BAD || tone === TONE_SLOW ? TXT_AMBER : tone === TONE_GOOD ? TXT_GOLD : tone === TONE_HOME ? TXT_BLUE : k === LINE_EVENT ? TXT_IVORY : TXT_SOFT;
    if (ink !== this.ink) this.text.setColor((this.ink = ink));
    this.tone = tone;
    const room = GAME_WIDTH - TOP_LINE.right - (this.cardRight + TOP_LINE.left);
    const long = textEm(want) * TOP_LINE.px * ONE_ROW > room; // 少しだけ長い行は縮めて 1 段のまま（自艇が上にいる時に掛からない）
    const s = long ? twoRows(want) : want;
    this.rows = s.includes('\n') ? 2 : 1;
    if (this.text.text !== s) this.text.setText(s);
    const w = Math.max(1, this.text.width);
    const scale = Math.max(TOP_LINE.minScale, Math.min(1, room / w));
    if (this.text.scaleX !== scale) this.text.setScale(scale);
    this.h = this.text.height * scale;
    // 真ん中に置き、札に掛かる長い行だけ右へ寄せる
    const x = Math.min(GAME_WIDTH - TOP_LINE.right - (w * scale) / 2, Math.max(GAME_WIDTH / 2, this.cardRight + TOP_LINE.left + (w * scale) / 2));
    this.text.setPosition(Math.round(x), this.hasTask ? TOP_LINE.y2 : TOP_LINE.y);
  }

  /** 行の箱（端の印と命令の板が避ける）。出ていなければ上の端 */
  get shown(): boolean { return this.a > 0.08; }
  get left(): number { return this.text.x - (this.text.width * this.text.scaleX) / 2; }
  get right(): number { return this.text.x + (this.text.width * this.text.scaleX) / 2; }
  get bottom(): number { return this.shown ? this.text.y + this.h : (this.hasTask ? TOP_LINE.y2 - 4 : 0); }
  /** 出している文（道具が読む） */
  get full(): string { return this.shown ? this.text.text.replace('\n', ' / ') : ''; }

  draw(p: HudPen): void {
    if (this.a <= 0) return;
    const w = this.text.width * this.text.scaleX;
    p.imgXY(this.veil, this.text.x, this.text.y + this.h / 2, (w * 1.2 + 60) / this.veil.w, (this.rows * 30 + 26) / this.veil.h, 0x02060d, 0.42 * this.a);
  }

  hide(): void {
    this.text.setVisible(false);
  }

  destroy(): void {
    this.text.destroy();
  }
}
