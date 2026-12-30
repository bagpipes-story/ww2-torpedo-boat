// 命令の板（v0.13.20）: 今 手を動かす事 1 つを、自艇のすぐ上（高い所にいる時は下）に大きく。琥珀＝減速・識別、赤＝次の数秒で痛む（爆弾・航過・衝突）。下に小さく、わけの 1 段だけ。
// 見つかった瞬間の「発見された！」も同じ場所に 1.2 秒（命令が出ていない時だけ）。置き場は ui/plate-place（敵の船・見越し点・僚艇・押す物をよける。1 秒に 1 回までしか替わらない）。
// 字の描き直しは文が変わった時だけ・数字だけの違いは 0.5 秒に 1 回まで（iPhone は字の描き直しと送りが重い）。動きは位置と濃さだけ。
import type Phaser from 'phaser';
import { GAME_WIDTH, DEPTH, RENDER_SCALE } from '../config/game-config';
import { PLATE } from '../config/hud-sea-config';
import { INK_AMBER, INK_RED, TXT_AMBER, TXT_IVORY, TXT_RED, TXT_RIM } from '../config/hud-ink-config';
import { hudTextStyle } from '../config/ui-config';
import type { HudFrame } from '../assets/hud-atlas-build';
import type { SeaView } from '../core/sea-view';
import type { HudDrawable } from '../systems/hud-layer';
import type { HudPen } from '../systems/hud-pen';
import { lineShape } from './line-split';
import { PlatePlacer } from './plate-place';

const REDRAW_S = 0.5;
/** 自艇を追う柔らかさ（1 秒あたり）と、出る・消える・場所を替える速さ */
const FOLLOW = 13;
const TRAIL = 22;
const IN = 16;
const OUT = 9;
const RED_BACK = 0x34100e;
const AMBER_BACK = 0x2a1c08;

const style = (px: number, bold: boolean): Phaser.Types.GameObjects.Text.TextStyle => ({ ...hudTextStyle(px, TXT_IVORY), ...(bold ? { fontStyle: 'bold' } : {}), stroke: TXT_RIM, strokeThickness: 4, padding: { x: 1, y: 1 } });

export class OrderPlate implements HudDrawable {
  private readonly act: Phaser.GameObjects.Text;
  private readonly why: Phaser.GameObjects.Text;
  private readonly f: { plate: HudFrame; solid: HudFrame; edge: HudFrame; glow: HudFrame };
  private readonly place = new PlatePlacer();
  private readonly at = { W: GAME_WIDTH, w: 0, h: 0, cardRight: 0, textBottom: 0, arrowDeg: NaN, arrowSpan: 0, ring: 0, hold: false };
  private a = 0;
  private on = false;
  private text = '';
  private shape = '';
  private red = false;
  private redrawS = 0;
  private born = 0;
  private x = 0;
  private y = 0;
  /** 「発見された！」の残り秒 */
  private flashS = 0;
  private flashText = '';
  t = 0;

  constructor(scene: Phaser.Scene, pen: HudPen) {
    this.act = scene.add.text(0, 0, '', style(PLATE.actPx, true)).setOrigin(0.5).setDepth(DEPTH.hud + 2).setVisible(false);
    this.why = scene.add.text(0, 0, '', style(PLATE.whyPx, false)).setOrigin(0.5).setDepth(DEPTH.hud + 2).setVisible(false);
    this.f = { plate: pen.frameOf('plate'), solid: pen.frameOf('solid'), edge: pen.frameOf('edge'), glow: pen.frameOf('glow') };
  }

  /** 自艇のまわりに輪と番号がある（殴り込み）: その分だけ離す px */
  set ring(px: number) { this.at.ring = px; }

  /** 見つかった瞬間（命令が出ていれば出さない） */
  flash(text: string, s: number): void {
    this.flashText = text;
    this.flashS = s;
  }

  /** 毎フレーム: 今する事（'' は無し）・わけ・赤い板か・海の上の物・左上の札の右端・上の行の下端・矢印の向き。dt は実秒 */
  update(act: string, why: string, red: boolean, sea: SeaView | null, cardRight: number, textBottom: number, arrowDeg: number, arrowSpan: number, dt: number): void {
    this.redrawS += dt;
    this.born = Math.max(0, this.born - dt * 2.4);
    this.flashS = Math.max(0, this.flashS - dt);
    let want = act;
    let small = why;
    let hot = red;
    if (act === '' && this.flashS > 0) {
      want = this.flashText;
      small = '';
      hot = true;
    }
    this.on = want !== '' && sea !== null;
    if (this.on && `${want}|${small}|${hot ? 1 : 0}` !== this.text) this.compose(want, small, hot);
    this.a += ((this.on ? 1 : 0) - this.a) * Math.min(1, dt * (this.on ? IN : OUT));
    if (this.a < 0.03 && !this.on) this.a = 0;
    if (this.on && sea) {
      this.at.cardRight = cardRight;
      this.at.textBottom = textBottom;
      this.at.arrowDeg = arrowDeg;
      this.at.arrowSpan = arrowSpan;
      this.at.hold = act === '';
      const { place } = this;
      place.step(sea, this.at, dt);
      if (place.moved) {
        this.a = 0.1; // 場所を替える時は自艇の上を横切らず、消えて出る
        this.x = place.x;
        this.y = place.y;
      } else {
        // 遅れは TRAIL まで（カメラが大きく動いても自艇の上を通らない）
        const dx = place.x - this.x;
        const dy = place.y - this.y;
        const k = Math.max(Math.min(1, dt * FOLLOW), 1 - TRAIL / Math.max(TRAIL, Math.hypot(dx, dy)));
        this.x += dx * k;
        this.y += dy * k;
      }
    } else if (this.a === 0) this.place.reset();
    this.show();
  }

  /** 字を画素の升に置く（にじまない） */
  private show(): void {
    const vis = this.a > 0;
    if (this.act.visible !== vis) this.act.setVisible(vis);
    const sub = vis && this.why.text !== '';
    if (this.why.visible !== sub) this.why.setVisible(sub);
    if (!vis) return;
    const top = this.y - this.at.h / 2;
    const rx = Math.round(this.x * RENDER_SCALE) / RENDER_SCALE;
    this.act.setPosition(rx, Math.round((top + (sub ? PLATE.actY : this.at.h / 2)) * RENDER_SCALE) / RENDER_SCALE).setAlpha(this.a);
    if (sub) this.why.setPosition(rx, Math.round((top + PLATE.whyY) * RENDER_SCALE) / RENDER_SCALE).setAlpha(this.a);
  }

  private compose(act: string, why: string, red: boolean): void {
    const shape = lineShape(act);
    const same = shape === this.shape && red === this.red;
    if (same && this.redrawS < REDRAW_S) return;
    if (!same) this.born = 1;
    this.shape = shape;
    this.redrawS = 0;
    this.red = red;
    this.text = `${act}|${why}|${red ? 1 : 0}`;
    if (this.act.text !== act) this.act.setText(act);
    this.act.setColor(red ? TXT_RED : TXT_AMBER);
    if (this.why.text !== why) this.why.setText(why);
    const room = PLATE.maxW - PLATE.padX * 2;
    const ka = Math.min(1, room / Math.max(1, this.act.width));
    const kw = Math.min(1, room / Math.max(1, this.why.width));
    this.act.setScale(ka);
    this.why.setScale(kw);
    const w = Math.max(this.act.width * ka, why === '' ? 0 : this.why.width * kw) + PLATE.padX * 2;
    // 数字の桁で板の幅が震えないように 12 px 刻み
    this.at.w = Math.min(PLATE.maxW, Math.ceil(w / 12) * 12);
    this.at.h = why === '' ? PLATE.h1 : PLATE.h2;
  }

  /** 板が出ている（縁の印と命中の印が避ける）と、今の箱 */
  get shown(): boolean { return this.a > 0.05; }
  get midX(): number { return this.x; }
  get midY(): number { return this.y; }
  get halfW(): number { return this.at.w / 2; }
  get halfH(): number { return this.at.h / 2; }

  draw(p: HudPen): void {
    if (this.a <= 0) return;
    const { f } = this;
    const { w, h } = this.at;
    const x = this.x - w / 2;
    const y = this.y - h / 2;
    const ink = this.red ? INK_RED : INK_AMBER;
    const beat = 0.5 + 0.5 * Math.sin(this.t * 7);
    p.alpha = this.a;
    p.imgXY(f.glow, this.x, this.y, (w * 1.3) / f.glow.w, (h * 2.1) / f.glow.h, 0x02060d, 0.5);
    p.plate(f.plate, x, y, w, h);
    p.plate(f.solid, x + 2, y + 2, w - 4, h - 4, this.red ? RED_BACK : AMBER_BACK, 0.74);
    if (this.born > 0) p.plate(f.solid, x + 2, y + 2, w - 4, h - 4, ink, 0.32 * this.born);
    p.plate(f.edge, x, y, w, h, ink, 0.72 + 0.28 * beat);
  }

  hide(): void {
    this.act.setVisible(false);
    this.why.setVisible(false);
  }

  destroy(): void {
    this.act.destroy();
    this.why.destroy();
  }
}
