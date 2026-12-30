// 舵輪（v0.13.20）: 左の親指の下の 1 つの計器。面＝命じる速さ（つまみの半径）と速力帯（今の帯だけ淡く灯る・次の境の輪は 1 本だけ）、縁＝羅針（自艇の艇首・命じた針路・まだ回る分の弧）。
// いちばん外の輪（見つかり方）は ui/helm-ring、縁のすぐ内の物の方位は ui/helm-marks、下に入った船と見越し点は ui/dial-sea（入っている間は面と縁を透かす）。今の速さの輪は、命令と違う間だけ出る。
// 守る速さの上限（暴風・浅瀬・機の目）が立てば、その琥珀の輪だけ（超えていれば赤と内向きの矢印）。乗れる隊が無い夜（殴り込み）は、艇首も輪も出さない。
// つまみは縁の輪の上に描く（切れない）。方針が舵を取っている間（殴り込み）はつまみに「自動」。曲がれの合図は縁の輪の上の流れる弧。§7: 毎フレームは 1 枚の絵の四角を積むだけ。
import { BEZEL_MID, DIAL_FACE_R, DIAL_UNDER, DIAL_X, DIAL_Y, GOLD_DIM } from '../config/hud-dial-config';
import { STICK_DEAD_ZONE, STICK_RADIUS } from '../config/ui-config';
import { INK_AMBER, INK_BLUE, INK_GOLD, INK_IVORY, INK_LUME, INK_RED, INK_WHITE } from '../config/hud-ink-config';
import { cardKey } from '../assets/hud-glyphs';
import type { HudFrame } from '../assets/hud-atlas-build';
import { TURN_LEFT, TURN_NONE, TURN_READY, TURN_RIGHT, TURN_TO, ktToRing01, type HudView } from '../core/hud-view';
import { wrapDeg180 } from '../core/units';
import type { HudDrawable } from '../systems/hud-layer';
import type { HudPen } from '../systems/hud-pen';
import type { VirtualStick } from '../systems/virtual-stick';
import type { DialSea } from './dial-sea';
import { HelmMarks, dialX, dialY } from './helm-marks';
import { HelmRing } from './helm-ring';

/** 「どちらへでも曲がれ」の弧の長さ（度） */
const SWEEP = 62;
const D2R = Math.PI / 180;
/** 帯の灯り（青いガラスの光。速いほど明るい。帯の色は札の語が言う） */
const BAND_GLASS = 0x7fb4dc;
const BAND_A = [0, 0.17, 0.2, 0.25] as const;
/** 今の速さの輪: 命令とこれだけ違えば出る kt・ほとんど変わらないとみなす kt/秒と、そうなってから引くまでの秒 */
const NOW_GAP_KT = 1.5;
const NOW_STEADY = 0.8;
const NOW_STEADY_S = 1.2;
/** 今の速さの輪と境の輪がこの px より近ければ 1 本にする */
const NOW_MERGE = 7;
/** つまみの真ん中がこれより外なら、つまみの縁が縁の輪に掛かっている（つまみの半径 32） */
const KNOB_ON_RIM = 70;
/** 艇首の印とつまみの真ん中がこれより近ければ重なっている */
const KNOB_UNDER_HULL = 26;
/** 内向きの矢印は、この度の内に印があれば出さない */
const ARROW_CLEAR_DEG = 17;

export class HelmFace implements HudDrawable {
  private readonly f: Record<'face' | 'bezel' | 'knob' | 'knobBare' | 'lubber' | 'pointer' | 'arrow', HudFrame>;
  private readonly auto: HudFrame;
  private readonly ring: HelmRing;
  private readonly marks: HelmMarks;
  t = 0;
  private ktSeen = 0;
  private steadyS = 0;
  private now01 = 0;

  constructor(pen: HudPen, private readonly v: HudView, private readonly stick: VirtualStick, private readonly sea: DialSea) {
    const f = (n: string): HudFrame => pen.frameOf(n);
    this.f = { face: f('face'), bezel: f('bezel'), knob: f('knob'), knobBare: f('knobBare'), lubber: f('lubber'), pointer: f('pointer'), arrow: f('arrow') };
    this.auto = pen.frameOf(cardKey('auto'));
    this.ring = new HelmRing(v);
    this.marks = new HelmMarks(pen, v, stick);
  }

  /** 見つかった・外れた変わり目の光（1 から 0 へ。ui/battle-hud が進める） */
  get flash01(): number { return this.ring.flash01; }
  set flash01(k: number) { this.ring.flash01 = k; }

  /** 毎フレーム（ui/battle-hud）: 今の速さの輪の濃さ・外の輪・印・下の海 */
  tick(dt: number): void {
    const { v } = this;
    const rate = Math.abs(v.speedKt - this.ktSeen) / Math.max(1e-3, dt);
    this.ktSeen = v.speedKt;
    this.steadyS = rate < NOW_STEADY ? this.steadyS + dt : 0;
    const ordered = v.order01 * (v.silentOn ? v.silentKt : v.maxKt);
    const want = !v.autoHelm && Math.abs(v.speedKt - ordered) > NOW_GAP_KT && this.steadyS < NOW_STEADY_S ? 1 : 0;
    this.now01 += (want - this.now01) * Math.min(1, dt * (want ? 9 : 4));
    this.ring.t = this.marks.t = this.t;
    this.ring.tick(dt);
    this.marks.tick(dt);
    this.sea.tick(dt);
  }

  private r(kt: number): number {
    return Math.min(DIAL_FACE_R - 1, STICK_RADIUS * ktToRing01(kt, this.v.silentOn ? this.v.silentKt : this.v.maxKt, STICK_DEAD_ZONE));
  }

  draw(p: HudPen): void {
    const u = this.sea.under01;
    this.ring.draw(p);
    p.img(this.f.face, DIAL_X, DIAL_Y, INK_WHITE, 1 - DIAL_UNDER.face * u);
    if (!this.v.noBoat) this.speed(p, 1 - DIAL_UNDER.band * u);
    p.img(this.f.bezel, DIAL_X, DIAL_Y, INK_WHITE, 1 - DIAL_UNDER.bezel * u);
    if (!this.v.noBoat) {
      this.order(p);
      this.turnMarks(p);
    }
    this.knob(p);
    if (!this.v.noBoat) this.hull(p);
    this.marks.draw(p);
    this.sea.draw(p);
  }

  /** 速力帯: 今の帯の淡い灯り・次の境の輪 1 本（守る上限があればそれだけ）・命令と違う間の今の速さ */
  private speed(p: HudPen, a: number): void {
    const { v } = this;
    const quiet = v.silentOn ? DIAL_FACE_R - 2 : this.r(v.silentKt);
    const cruise = this.r(v.cruiseKt);
    const b = v.band;
    if (b === 1) p.arc(DIAL_X, DIAL_Y, quiet / 2, quiet, 0, 360, BAND_GLASS, BAND_A[1] * a);
    else if (b > 1 && !v.silentOn) {
      const r0 = b === 2 ? quiet : cruise;
      const r1 = b === 2 ? cruise : DIAL_FACE_R - 1;
      p.arc(DIAL_X, DIAL_Y, (r0 + r1) / 2, r1 - r0, 0, 360, BAND_GLASS, BAND_A[b]! * a);
    }
    if (!Number.isNaN(v.limitKt) && !(v.silentOn && v.limitKt >= v.silentKt)) return this.limit(p);
    const next = b <= 1 ? quiet : b === 2 && !v.silentOn ? cruise : 0;
    const now = this.r(v.speedKt);
    // 今の速さの輪が境の輪に重なる間は境の輪を引く（近い 2 本にしない）
    if (next > 0) p.arc(DIAL_X, DIAL_Y, next, 2, 0, 360, INK_LUME, (b === 0 ? 0.42 : 0.78) * (Math.abs(now - next) < NOW_MERGE ? 1 - this.now01 : 1));
    if (this.now01 > 0.02 && now > 5) p.arc(DIAL_X, DIAL_Y, now, 3.4, 0, 360, INK_IVORY, 0.9 * this.now01);
  }

  /** 守る速さの上限（琥珀）。超えていれば赤く脈打ち、矢印が内へ */
  private limit(p: HudPen): void {
    const { v } = this;
    const { over } = v;
    const R = this.r(v.limitKt);
    const beat = 0.5 + 0.5 * Math.sin(this.t * 9);
    if (over) p.arc(DIAL_X, DIAL_Y, R, 15, 0, 360, INK_RED, 0.18 + 0.22 * beat, undefined, true);
    p.arc(DIAL_X, DIAL_Y, R, over ? 3.8 : 2.8, 0, 360, over ? INK_RED : INK_AMBER, over ? 1 : 0.95 * (1 - GOLD_DIM * v.gold01)); // 守っている間は、魚雷の盤が金の間だけ沈む
    if (!over) return;
    for (let i = 0; i < 4; i++) {
      const d = 45 + i * 90;
      if (this.marks.marked(d, ARROW_CLEAR_DEG)) continue;
      const r = R + 14 - 5 * beat;
      p.img(this.f.arrow, DIAL_X + Math.sin(d * D2R) * r, DIAL_Y - Math.cos(d * D2R) * r, INK_AMBER, 1, 0.7, d + 180);
    }
  }

  /** つまみ。方針が舵を取っている間は真ん中に「自動」 */
  private knob(p: HudPen): void {
    const { stick, v } = this;
    if (v.autoHelm && !stick.active) {
      p.img(this.f.knobBare, stick.knobX, stick.knobY);
      p.arc(stick.knobX, stick.knobY, 28.6, 2, 0, 360, INK_BLUE, 0.9);
      p.img(this.auto, stick.knobX, stick.knobY, INK_IVORY, 1);
      return;
    }
    // 自艇の艇首がつまみの上に来ている間は、つまみの山形を消す（印を重ねない）
    const over = Math.hypot(stick.knobX - this.x(v.headingDeg, BEZEL_MID), stick.knobY - this.y(v.headingDeg, BEZEL_MID)) < KNOB_UNDER_HULL;
    p.img(over ? this.f.knobBare : this.f.knob, stick.knobX, stick.knobY, stick.holding ? 0xbfd9ec : INK_WHITE, v.noBoat || v.helmDead ? 0.45 : stick.holding ? 0.72 : 1, stick.active ? 1.05 : 1);
  }

  /** 縁の輪: まだ回る分の弧と、命じた針路の針（そろえば消える。つまみが縁の輪に掛かっていれば、つまみが針） */
  private order(p: HudPen): void {
    const h = this.v.headingDeg;
    const { stick } = this;
    const ordered = stick.orderDeg;
    if (Number.isNaN(ordered) || this.v.helmDead) return; // 効かない命令の「まだ回る分」は約束しない
    const left = wrapDeg180(ordered - h);
    const far = Math.min(1, Math.max(0, (Math.abs(left) - 3) / 6));
    if (far <= 0) return;
    p.arc(DIAL_X, DIAL_Y, BEZEL_MID, 4.6, h + Math.sign(left) * 6, h + left, INK_GOLD, 0.3 * far, far);
    if (Math.hypot(stick.knobX - DIAL_X, stick.knobY - DIAL_Y) < KNOB_ON_RIM) p.img(this.f.pointer, this.x(ordered, BEZEL_MID + 1), this.y(ordered, BEZEL_MID + 1), INK_GOLD, far, 0.92, ordered);
  }
  /** 自艇の艇首（白い船体）: つまみの上に描く＝いつも見える */
  private hull(p: HudPen): void {
    const h = this.v.headingDeg;
    p.img(this.f.lubber, this.x(h, BEZEL_MID), this.y(h, BEZEL_MID), INK_WHITE, 1, 0.84, h);
  }

  private x(deg: number, r: number): number {
    return dialX(deg, r);
  }
  private y(deg: number, r: number): number {
    return dialY(deg, r);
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
    const live = v.turn !== TURN_READY; // 投下を待つ間は、両側に薄く・動かない
    if (v.turn !== TURN_RIGHT) this.sweep(p, h, -SWEEP, live);
    if (v.turn !== TURN_LEFT) this.sweep(p, h, SWEEP, live);
  }

  /** 艇首 h から span 度の弧。中を明るい帯が先へ流れ、先に矢じり（live でなければ薄く止まっている） */
  private sweep(p: HudPen, h: number, span: number, live = true): void {
    const s = Math.sign(span);
    const from = h + s * 9;
    const to = h + span;
    const dim = live ? 1 : 0.45;
    p.arc(DIAL_X, DIAL_Y, BEZEL_MID, 17, from, to, 0x1a1003, 0.75 * dim);
    p.arc(DIAL_X, DIAL_Y, BEZEL_MID, 10, from, to, INK_AMBER, 0.45 * dim, dim);
    const at = from + (to - from) * ((this.t * 1.5) % 1);
    if (live) p.arc(DIAL_X, DIAL_Y, BEZEL_MID, 11, at, Math.abs(to - at) < 12 ? to : at + s * 12, INK_WHITE, 0, 0.75);
    const a = to + s * 5;
    p.img(this.f.arrow, this.x(a, BEZEL_MID), this.y(a, BEZEL_MID), INK_AMBER, dim, 1.6, to + s * 95);
  }
}
