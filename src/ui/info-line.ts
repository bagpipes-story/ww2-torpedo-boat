// 上の 1 行（v0.13.20）: 出来事と案内を、［任務］の行の下（その行の無い任務では、その場所）に 20 px で。板は無し＝字のうしろの柔らかい暗がりだけ。危ない切れ端は先頭に琥珀・ほかは柔らかい白・区切りは細い線（ui/line-runs）。
// 決め: 出たばかりの出来事は 1.5 秒は譲らない（画面が別の隊へ動いた訳だけは待たない）・知らせは 6 秒で消える・いつもの案内は 6 秒で薄くなって残る・危ない切れ端のある行と、帰投の印が出ていない間の呼びかけ（bright）は薄くしない。長い文は 2 段に、それでも長ければ縮める（字は捨てない）。
import type Phaser from 'phaser';
import { DEPTH, GAME_WIDTH } from '../config/game-config';
import { TOP_LINE } from '../config/hud-sea-config';
import { TXT_SOFT } from '../config/hud-ink-config';
import type { HudFrame } from '../assets/hud-atlas-build';
import type { HudDrawable } from '../systems/hud-layer';
import type { HudPen } from '../systems/hud-pen';
import { LINE_EVENT, LINE_GUIDE, LINE_INFO, LINE_NONE, LINE_URGENT, TONE_BAD, TONE_PLAIN } from './line-level';
import { infoRuns, layoutRuns, runsText } from './line-runs';
import { SEP_JA, SEP_EN, isAlarm, isWarning, lineShape } from './line-split';
import { RichText } from './rich-text';

const QUIET_S = 6;
const EVENT_MIN_S = 1.5;
const REDRAW_S = 0.5;
/** 案内が沈んだ後の濃さと、［任務］の行がある任務で案内も消える秒（危ない切れ端や守る速さを含む物・stay は消さない） */
const GUIDE_A = 0.55;
const GUIDE_S = 16;

export class InfoLine implements HudDrawable {
  private readonly text: RichText;
  private readonly veil: HudFrame;
  private kind = LINE_NONE;
  private tone = TONE_PLAIN;
  private want = '';
  private shape = '';
  /** 守る速さか危ない切れ端を含む（消さない）・危ない切れ端を含む（薄くもしない） */
  private warns = false;
  private alarm = false;
  private shownS = 0;
  private redrawS = 0;
  private a = 0;
  /** ［任務］の行がある（その下に置く）・左上の札の右端（場面が書く） */
  hasTask = false;
  cardRight = 0;

  constructor(scene: Phaser.Scene, pen: HudPen) {
    this.text = new RichText(scene, TOP_LINE.px, TOP_LINE.rowPx, 5).setDepth(DEPTH.hud + 1).setVisible(false);
    this.veil = pen.frameOf('veil');
  }

  /** 毎フレーム: 出したい文（'' は無し）・段・調子・消さない（stay）・薄くしない（bright）。dt は実秒 */
  update(want: string, kind: number, tone: number, dt: number, stay = false, bright = false): void {
    this.shownS += dt;
    this.redrawS += dt;
    const k = want === '' ? LINE_NONE : Math.min(kind, LINE_EVENT);
    const keep = kind !== LINE_URGENT && this.kind === LINE_EVENT && this.shownS < EVENT_MIN_S && (k < LINE_EVENT || lineShape(want) !== this.shape) && !(k === LINE_EVENT && tone === TONE_BAD && this.tone !== TONE_BAD);
    if (!keep && (k !== this.kind || want !== this.want || tone !== this.tone)) this.change(want, k, tone);
    const old = this.shownS > QUIET_S && this.tone !== TONE_BAD;
    const gone = this.kind === LINE_NONE || (old && this.kind === LINE_INFO) || (this.kind === LINE_GUIDE && this.shownS > GUIDE_S && this.hasTask && !this.warns && !stay && this.tone === TONE_PLAIN);
    const to = gone ? 0 : old && this.kind === LINE_GUIDE && !this.alarm && !bright ? GUIDE_A : 1;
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
    this.tone = tone;
    this.warns = isWarning(want);
    this.alarm = isAlarm(want);
    // 悪い知らせも琥珀: 赤く叫ぶのは自艇のそばの板・左上の札・舵輪だけ（殴り込みと同じ）
    const runs = infoRuns(want, TOP_LINE.px, k, tone);
    const room = GAME_WIDTH - TOP_LINE.right - (this.cardRight + TOP_LINE.left);
    const lay = layoutRuns(runs, room, this.text.measure, true); // 少しだけ長い行は縮めて 1 段のまま（自艇が上にいる時に掛からない）
    this.text.show(runsText(runs, want.includes(SEP_JA) ? SEP_JA : SEP_EN), lay, runs[0]?.color ?? TXT_SOFT);
    // 真ん中に置き、札に掛かる長い行だけ右へ寄せる
    const x = Math.min(GAME_WIDTH - TOP_LINE.right - lay.w / 2, Math.max(GAME_WIDTH / 2, this.cardRight + TOP_LINE.left + lay.w / 2));
    this.text.place(x, this.hasTask ? TOP_LINE.y2 : TOP_LINE.y);
  }

  /** 行の箱（端の印と命令の板が避ける）。出ていなければ上の端 */
  get shown(): boolean { return this.a > 0.08; }
  get left(): number { return this.text.inkLeft; }
  get right(): number { return this.text.inkRight; }
  get bottom(): number { return this.shown ? this.text.bottom : (this.hasTask ? TOP_LINE.y2 - 4 : 0); }
  /** 出している文と、一番大きい字の px（道具が読む） */
  get full(): string { return this.shown ? this.text.text : ''; }
  get px(): number { return parseFloat(String(this.text.style.fontSize)); }

  draw(p: HudPen): void {
    if (this.a <= 0) return;
    const { text, veil } = this;
    p.imgXY(veil, text.x, text.y + text.height / 2, (text.width * 1.2 + 60) / veil.w, (text.rows * 30 + 26) / veil.h, 0x02060d, 0.42 * this.a);
  }

  hide(): void {
    this.text.setVisible(false);
  }

  destroy(): void {
    this.text.destroy();
  }
}
