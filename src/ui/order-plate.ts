// 命令の板（v0.13.20）: 今 手を動かす事 1 つを、自艇のすぐ上（高い所にいる時は下）に大きく。琥珀＝減速・識別、赤＝次の数秒で痛む（爆弾・航過・衝突）。下に小さく、わけの 1 段だけ。
// 赤い板は、する事が一番明るい（象牙色の太字）・わけは柔らかい赤。出た瞬間の光は縁と、まわりのにじみだけ（字の地は光らせない）。できた後（calm。ui/plate-life）は紺の 1 段に静まってから去る。
// 見つかった瞬間の「発見された！」も同じ場所に 1.2 秒（命令が出ていない時だけ。誰にも見えなくなれば、0.4 秒は出してから去る）。置き場は ui/plate-place（敵の船・見越し点・僚艇・押す物をよける。1 秒に 1 回までしか替わらない）。
// 字の描き直しは文が変わった時だけ・数字だけの違いは 0.5 秒に 1 回まで（iPhone は字の描き直しと送りが重い）。動きは位置と濃さだけ。
import type Phaser from 'phaser';
import { GAME_WIDTH, DEPTH, RENDER_SCALE } from '../config/game-config';
import { PLATE } from '../config/hud-sea-config';
import { INK_AMBER, INK_IVORY, INK_RED, TXT_AMBER, TXT_IVORY, TXT_RIM } from '../config/hud-ink-config';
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
/** 地の色と濃さ（赤・琥珀・できた後）と、赤い板のわけの字 */
const BACK = { red: 0x5a1512, redA: 0.86, amber: 0x2a1c08, amberA: 0.74, calm: 0x0d1a2b, calmA: 0.7 } as const;
const TXT_REASON = 'rgba(255,200,190,0.92)';
/** できた後の静かな姿へ替わる速さ（約 0.15 秒）と、その字の濃さ */
const CALM = 22;
const CALM_A = 0.7;
/** 「発見された！」を出しておく最短の秒 */
const FLASH_MIN_S = 0.4;
/** 引っ込んでからこの秒の内にまた出る板（続けて落ちてくる爆弾）は、前の場所をひいきする */
const PLACE_KEEP_S = 1.5;

const style = (px: number, bold: boolean): Phaser.Types.GameObjects.Text.TextStyle => ({ ...hudTextStyle(px, TXT_IVORY), ...(bold ? { fontStyle: 'bold' } : {}), stroke: TXT_RIM, strokeThickness: 4, padding: { x: 1, y: 1 } });

export class OrderPlate implements HudDrawable {
  private readonly act: Phaser.GameObjects.Text;
  private readonly why: Phaser.GameObjects.Text;
  private readonly f: { plate: HudFrame; solid: HudFrame; edge: HudFrame; glow: HudFrame };
  private readonly place = new PlatePlacer();
  private readonly at = { W: GAME_WIDTH, w: 0, h: 0, cardRight: 0, textBottom: 0, arrowDeg: NaN, arrowSpan: 0, ring: 0, hold: false };
  private a = 0;
  private on = false;
  private wantAct = '';
  private wantWhy = '';
  private calm = false;
  private shape = '';
  private red = false;
  /** できた後の静かな姿 0〜1 */
  private calm01 = 0;
  /** 静かな板が場所を替えるしかなくなった: 跳ばずに、その場で先に去る */
  private left = false;
  /** 引っ込んでからの秒 */
  private offS = 0;
  private redrawS = 0;
  private born = 0;
  private x = 0;
  private y = 0;
  /** 「発見された！」の残り秒と、出してからの秒 */
  private flashS = 0;
  private flashedS = 0;
  private flashText = '';
  t = 0;
  /** この板は消えるまで場所を替えない（落ちてくる爆弾。ui/sea-side が毎フレーム書く。自艇に掛かる時だけは替える） */
  steady = false;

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
    this.flashedS = 0;
  }
  /** もう誰にも見えていない（煙幕に隠れた・見ていた艦が沈んだ）: 最短の秒を過ぎれば引っ込める */
  endFlash(): void {
    this.flashS = Math.min(this.flashS, Math.max(0, FLASH_MIN_S - this.flashedS));
  }

  /** 毎フレーム: 今する事（'' は無し）・わけ・赤い板か・できた後の静かな姿か・海の上の物・左上の札の右端・上の行の下端・矢印の向き。dt は実秒 */
  update(act: string, why: string, red: boolean, calm: boolean, sea: SeaView | null, cardRight: number, textBottom: number, arrowDeg: number, arrowSpan: number, dt: number): void {
    this.redrawS += dt;
    this.born = Math.max(0, this.born - dt * 2.4);
    this.flashS = Math.max(0, this.flashS - dt);
    this.flashedS += dt;
    let want = act;
    let small = why;
    let hot = red;
    if (act === '' && this.flashS > 0) {
      want = this.flashText;
      small = '';
      hot = true;
    }
    const soft = calm && act !== ''; // 命令が無い時の「発見された！」は静まらない
    if (!soft) this.left = false;
    if (!this.on && want !== '' && !this.left) this.born = 1; // 引っ込んでいた板が（同じ文でも）また出た
    this.on = want !== '' && sea !== null && !this.left;
    if (this.on && (want !== this.wantAct || small !== this.wantWhy || hot !== this.red || soft !== this.calm)) this.compose(want, small, hot, soft);
    this.calm01 += ((this.calm ? 1 : 0) - this.calm01) * Math.min(1, dt * CALM);
    const back = this.a < 0.05;
    this.offS = this.on ? 0 : this.offS + dt;
    const out = this.y - this.at.h / 2 < textBottom ? OUT * 3 : OUT; // 上の行に掛かる所で去る時は、すぐ（字と字が重なって見えない）
    this.a += ((this.on ? 1 : 0) - this.a) * Math.min(1, dt * (this.on ? IN : out));
    if (this.a < 0.03 && !this.on) this.a = 0;
    if (this.on && sea) {
      this.at.cardRight = cardRight;
      this.at.textBottom = textBottom;
      this.at.arrowDeg = arrowDeg;
      this.at.arrowSpan = arrowSpan;
      this.at.hold = act === '' || soft || this.steady;
      const { place } = this;
      if (back) place.wake();
      place.step(sea, this.at, dt);
      if (place.moved && soft && this.a > 0.3) {
        this.left = true;
        place.reset(); // また出る時は、自由に選び直して出る
      } else if (place.moved || back) {
        this.a = 0.1; // 出る時と場所を替える時は自艇の上を横切らず、その場に薄く出る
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
    } else if (this.a === 0 && this.offS > PLACE_KEEP_S) this.place.reset();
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
    // 静まる時も、する事の字は同じ所のまま（下の段だけが閉じる）
    this.act.setPosition(rx, Math.round((top + (this.at.h > PLATE.h1 ? PLATE.actY : this.at.h / 2)) * RENDER_SCALE) / RENDER_SCALE).setAlpha(this.a * (1 - (1 - CALM_A) * this.calm01));
    if (sub) this.why.setPosition(rx, Math.round((top + PLATE.whyY) * RENDER_SCALE) / RENDER_SCALE).setAlpha(this.a * Math.max(0, 1 - 1.6 * this.calm01));
  }

  private compose(act: string, why: string, red: boolean, calm: boolean): void {
    const shape = lineShape(act);
    const same = shape === this.shape && red === this.red;
    if (same && calm === this.calm && this.redrawS < REDRAW_S) return;
    if (!same) this.born = 1;
    this.shape = shape;
    this.redrawS = 0;
    this.red = red;
    this.calm = calm;
    this.wantAct = act;
    this.wantWhy = why;
    if (this.act.text !== act) this.act.setText(act);
    this.act.setColor(red || calm ? TXT_IVORY : TXT_AMBER);
    if (this.why.text !== why) this.why.setText(why);
    this.why.setColor(red ? TXT_REASON : TXT_IVORY);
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
    const { f, calm01: c } = this;
    const { w } = this.at;
    const h = this.at.h + (PLATE.h1 - this.at.h) * c; // 静まれば 1 段に閉じる（上の縁は同じ所）
    const x = this.x - w / 2;
    const y = this.y - this.at.h / 2;
    const cy = y + h / 2;
    const ink = this.red ? INK_RED : INK_AMBER;
    const beat = 0.5 + 0.5 * Math.sin(this.t * 7);
    const hot = 1 - c;
    p.alpha *= this.a;
    p.imgXY(f.glow, this.x, cy, (w * 1.3) / f.glow.w, (h * 2.1) / f.glow.h, 0x02060d, 0.5);
    if (this.born > 0) p.imgXY(f.glow, this.x, cy, (w * 1.45) / f.glow.w, (h * 2.7) / f.glow.h, ink, 0.6 * this.born * hot);
    p.plate(f.plate, x, y, w, h);
    p.plate(f.solid, x + 2, y + 2, w - 4, h - 4, this.red ? BACK.red : BACK.amber, (this.red ? BACK.redA : BACK.amberA) * hot);
    if (c > 0) p.plate(f.solid, x + 2, y + 2, w - 4, h - 4, BACK.calm, BACK.calmA * c);
    p.plate(f.edge, x, y, w, h, ink, Math.min(1, 0.72 + 0.28 * beat + this.born) * hot);
    if (c > 0) p.plate(f.edge, x, y, w, h, INK_IVORY, 0.4 * c);
  }

  /** 戦いが終わった: 字と一緒に板も引っ込める（空の板だけが残らない） */
  hide(): void {
    this.a = 0;
    this.on = false;
    this.act.setVisible(false);
    this.why.setVisible(false);
  }

  destroy(): void {
    this.act.destroy();
    this.why.destroy();
  }
}
