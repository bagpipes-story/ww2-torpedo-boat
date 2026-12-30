// 舵輪（v0.13.20）: 左の親指の下の 1 つの計器。面＝命じる速さ（つまみの半径）と今の速さ（光る輪）と速力帯（静音・巡航・全速の帯）、縁＝羅針（自艇の艇首・命じた針路・まだ回る分の弧）と、
// 帰投・見えている敵・機・レーダー・照らす光の来る方位。いちばん外の輪＝見つかり方（途切れた線＝見つかっていない・琥珀＝見えている敵がそば・赤＝見つかった。見失われる間は赤い輪が短くなる）。
// 守る速さの上限（暴風・浅瀬・機の目）は面の上の琥珀の輪＝つまみをその内へ。曲がれの合図は縁の外の太い矢印。§7: 毎フレームは 1 枚の絵の四角を積むだけ。
import { BEZEL_MID, BEZEL_R, DIAL_FACE_R, DIAL_X, DIAL_Y } from '../config/hud-dial-config';
import { STICK_DEAD_ZONE, STICK_RADIUS } from '../config/ui-config';
import { INK_AMBER, INK_BLUE, INK_GOLD, INK_IVORY, INK_LUME, INK_ORANGE, INK_RADAR, INK_RED, INK_SMOKE, INK_WHITE } from '../config/hud-ink-config';
import type { HudFrame } from '../assets/hud-atlas-build';
import { STEALTH_CLEAR, STEALTH_LIT, STEALTH_NEAR, STEALTH_SMOKE, TURN_LEFT, TURN_NONE, TURN_RIGHT, TURN_TO, ktToRing01, stealthHot, type HudView } from '../core/hud-view';
import { wrapDeg180 } from '../core/units';
import type { HudDrawable } from '../systems/hud-layer';
import type { HudPen } from '../systems/hud-pen';
import type { VirtualStick } from '../systems/virtual-stick';

/** 途切れた輪の線の数と、線の割合 */
const DASHES = 36;
/** 「どちらへでも曲がれ」の弧の長さ（度） */
const SWEEP = 62;
const D2R = Math.PI / 180;

export class HelmFace implements HudDrawable {
  private readonly f: Record<'face' | 'bezel' | 'knob' | 'lubber' | 'pointer' | 'glow' | 'arrow' | 'home' | 'ship' | 'plane' | 'radar', HudFrame>;
  t = 0;
  /** 見つかった・外れた変わり目の光（1 から 0 へ。ui/battle-hud が進める） */
  flash01 = 0;

  constructor(pen: HudPen, private readonly v: HudView, private readonly stick: VirtualStick) {
    const f = (n: string): HudFrame => pen.frameOf(n);
    this.f = { face: f('face'), bezel: f('bezel'), knob: f('knob'), lubber: f('lubber'), pointer: f('pointer'), glow: f('glow'), arrow: f('arrow'), home: f('home'), ship: f('ship'), plane: f('plane'), radar: f('radar') };
  }

  private r(kt: number): number {
    return STICK_RADIUS * ktToRing01(kt, this.v.silentOn ? this.v.silentKt : this.v.maxKt, STICK_DEAD_ZONE);
  }

  draw(p: HudPen): void {
    this.outerRing(p);
    p.img(this.f.face, DIAL_X, DIAL_Y);
    this.bands(p);
    this.order(p);
    p.img(this.f.bezel, DIAL_X, DIAL_Y);
    this.bearings(p);
    this.turnMarks(p);
  }

  /** いちばん外の輪＝見つかり方 */
  private outerRing(p: HudPen): void {
    const { v } = this;
    const R = BEZEL_R.out + 5;
    const s = v.stealth;
    if (stealthHot(s)) {
      const beat = 0.5 + 0.5 * Math.sin(this.t * 6);
      const span = 360 * Math.max(0.06, v.hold01);
      p.arc(DIAL_X, DIAL_Y, R + 2, 26 + 16 * this.flash01, 0, 360, INK_RED, 0.28 + 0.16 * beat + 0.3 * this.flash01, undefined, true);
      p.arc(DIAL_X, DIAL_Y, R, 5.5, 0, span, INK_RED, 1);
      if (span < 359) p.arc(DIAL_X, DIAL_Y, R, 2, span, 360, INK_RED, 0.35);
      if (s === STEALTH_LIT && !Number.isNaN(v.litDeg)) this.beam(p, v.litDeg, beat);
      return;
    }
    if (s === STEALTH_NEAR) {
      p.arc(DIAL_X, DIAL_Y, R, 16, 0, 360, INK_AMBER, 0.24, undefined, true);
      p.arc(DIAL_X, DIAL_Y, R, 3.6, 0, 360, INK_AMBER, 0.95);
      return;
    }
    if (s === STEALTH_SMOKE) {
      p.arc(DIAL_X, DIAL_Y, R + 2, 24, 0, 360, INK_SMOKE, 0.5, undefined, true);
      return;
    }
    const step = 360 / DASHES;
    for (let i = 0; i < DASHES; i++) p.arc(DIAL_X, DIAL_Y, R, 2.4, i * step + 1.4, i * step + step * 0.62 + 1.4, INK_LUME, s === STEALTH_CLEAR ? 0.2 : 0.5);
  }

  /** 照らす光の来る方位: 外から縁へ細るくさび */
  private beam(p: HudPen, deg: number, beat: number): void {
    const s = Math.sin(deg * D2R);
    const c = -Math.cos(deg * D2R);
    const r0 = BEZEL_R.out - 6;
    const r1 = BEZEL_R.out + 46;
    p.line(DIAL_X + s * r1, DIAL_Y + c * r1, DIAL_X + s * r0, DIAL_Y + c * r0, 40, 0xffe9b8, 0.05, 0.42 + 0.2 * beat, true);
    p.line(DIAL_X + s * r1, DIAL_Y + c * r1, DIAL_X + s * r0, DIAL_Y + c * r0, 12, 0xfff3d4, 0.1, 0.9, true);
  }

  /** 速力帯: 今の帯だけ灯る。境の輪と、守る上限の輪、今の速さの輪 */
  private bands(p: HudPen): void {
    const { v } = this;
    const quiet = v.silentOn ? STICK_RADIUS : this.r(v.silentKt);
    const cruise = v.silentOn ? STICK_RADIUS : this.r(v.cruiseKt);
    const b = v.band;
    if (b <= 1) p.img(this.f.glow, DIAL_X, DIAL_Y, INK_LUME, b === 0 ? 0.08 : 0.22, (quiet * 2.5) / this.f.glow.w);
    else {
      // 帯の中はごく薄く、帯の外の縁だけを鋭く光らせる（濁った塗りにしない）
      const r0 = b === 2 ? quiet : cruise;
      const r1 = b === 2 ? cruise : DIAL_FACE_R - 2;
      const ink = b === 2 ? INK_AMBER : INK_ORANGE;
      p.arc(DIAL_X, DIAL_Y, (r0 + r1) / 2, r1 - r0, 0, 360, ink, 0.055);
      p.arc(DIAL_X, DIAL_Y, r1, 13, 0, 360, ink, 0.24, undefined, true);
      p.arc(DIAL_X, DIAL_Y, r1, 2.8, 0, 360, ink, 0.95);
    }
    if (!v.silentOn) {
      p.arc(DIAL_X, DIAL_Y, quiet, 2.2, 0, 360, INK_LUME, b <= 1 ? 0.85 : 0.34);
      if (b !== 2) p.arc(DIAL_X, DIAL_Y, cruise, 1.8, 0, 360, INK_AMBER, b === 3 ? 0.42 : 0.24);
    } else p.arc(DIAL_X, DIAL_Y, STICK_RADIUS - 1, 3.4, 0, 360, INK_LUME, 0.85);
    if (!Number.isNaN(v.limitKt) && !(v.silentOn && v.limitKt >= v.silentKt)) {
      const over = v.speedKt > v.limitKt;
      const R = this.r(v.limitKt);
      const beat = 0.5 + 0.5 * Math.sin(this.t * 9);
      if (over) p.arc(DIAL_X, DIAL_Y, R, 16, 0, 360, INK_AMBER, 0.3 + 0.35 * beat, undefined, true);
      p.arc(DIAL_X, DIAL_Y, R, over ? 4.2 : 2.6, 0, 360, over ? INK_RED : INK_AMBER, over ? 1 : 0.8);
      if (over) for (let i = 0; i < 4; i++) { const d = 45 + i * 90; p.img(this.f.arrow, DIAL_X + Math.sin(d * D2R) * (R + 13 - 5 * beat), DIAL_Y - Math.cos(d * D2R) * (R + 13 - 5 * beat), INK_AMBER, 1, 0.72, d + 180); }
    }
    const now = this.r(v.speedKt);
    if (now > 4) {
      p.arc(DIAL_X, DIAL_Y, now, 11, 0, 360, INK_IVORY, 0.32, undefined, true);
      p.arc(DIAL_X, DIAL_Y, now, 2.6, 0, 360, INK_IVORY, 0.95);
    }
  }

  /** つまみと、中心からの腕 */
  private order(p: HudPen): void {
    const { stick } = this;
    const dx = stick.knobX - DIAL_X;
    const dy = stick.knobY - DIAL_Y;
    const len = Math.hypot(dx, dy);
    if (len > 8) p.line(DIAL_X, DIAL_Y, DIAL_X + dx, DIAL_Y + dy, 5, INK_LUME, 0.06, 0.5);
    p.img(this.f.knob, stick.knobX, stick.knobY, stick.holding ? 0xbfd9ec : INK_WHITE, stick.holding ? 0.62 : 1, stick.active ? 1.04 : 1);
  }

  /** 縁の輪: 物の方位・自艇の艇首・命じた針路・まだ回る分 */
  private bearings(p: HudPen): void {
    const { v, stick } = this;
    this.mark(p, this.f.home, v.homeDeg, INK_BLUE, v.goHome ? 0.6 : 0.42, v.goHome);
    this.mark(p, this.f.radar, v.radarDeg, INK_RADAR, 0.36, false);
    this.mark(p, this.f.plane, v.planeDeg, INK_RED, 0.42, false);
    this.mark(p, this.f.ship, v.enemyDeg, INK_RED, 0.46, false);
    const h = v.headingDeg;
    const ordered = stick.orderDeg;
    if (!Number.isNaN(ordered)) {
      const left = wrapDeg180(ordered - h);
      if (Math.abs(left) > 1.5) p.arc(DIAL_X, DIAL_Y, BEZEL_R.in + 3, 4.5, h, h + left, INK_GOLD, 0.35, 1);
      const a = ordered * D2R;
      p.img(this.f.pointer, DIAL_X + Math.sin(a) * (BEZEL_R.out + 1), DIAL_Y - Math.cos(a) * (BEZEL_R.out + 1), INK_GOLD, 1, 0.95, ordered);
    }
    const a = h * D2R;
    p.img(this.f.lubber, DIAL_X + Math.sin(a) * BEZEL_MID, DIAL_Y - Math.cos(a) * BEZEL_MID, INK_WHITE, 1, 0.98, h);
  }

  private mark(p: HudPen, f: HudFrame, deg: number, ink: number, k: number, loud: boolean): void {
    if (Number.isNaN(deg)) return;
    const x = DIAL_X + Math.sin(deg * D2R) * BEZEL_MID;
    const y = DIAL_Y - Math.cos(deg * D2R) * BEZEL_MID;
    if (loud) p.img(this.f.glow, x, y, ink, 0.5 + 0.4 * Math.sin(this.t * 4), 0.6);
    p.img(f, x, y, ink, 1, k);
  }

  /** 曲がれ: 縁の輪の上を、艇首から曲がる先へ流れる太い弧と矢じり（どちらへでも・片側・その方位へ）。縁の外には出さない＝画面の端で切れない */
  private turnMarks(p: HudPen): void {
    const { v } = this;
    if (v.turn === TURN_NONE) return;
    const h = v.headingDeg;
    if (v.turn === TURN_TO) {
      const d = wrapDeg180(v.turnDeg - h);
      this.sweep(p, h, Math.abs(d) < 14 ? Math.sign(d || 1) * 14 : d);
      return;
    }
    if (v.turn !== TURN_RIGHT) this.sweep(p, h, -SWEEP);
    if (v.turn !== TURN_LEFT) this.sweep(p, h, SWEEP);
  }

  /** 艇首 h から span 度の弧。中を明るい帯が先へ流れ、先に矢じり */
  private sweep(p: HudPen, h: number, span: number): void {
    const s = Math.sign(span);
    const from = h + s * 9;
    const to = h + span;
    p.arc(DIAL_X, DIAL_Y, BEZEL_MID, 20, from, to, 0x1a1003, 0.75);
    p.arc(DIAL_X, DIAL_Y, BEZEL_MID, 11, from, to, INK_AMBER, 0.45, 1);
    const k = (this.t * 1.5) % 1;
    const at = from + (to - from) * k;
    p.arc(DIAL_X, DIAL_Y, BEZEL_MID, 13, at, Math.abs(to - at) < 12 ? to : at + s * 12, INK_WHITE, 0, 0.75);
    const a = (to + s * 5) * D2R;
    p.img(this.f.arrow, DIAL_X + Math.sin(a) * BEZEL_MID, DIAL_Y - Math.cos(a) * BEZEL_MID, INK_AMBER, 1, 1.75, to + s * 95);
  }
}
