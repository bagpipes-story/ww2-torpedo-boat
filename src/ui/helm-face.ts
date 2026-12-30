// 舵輪（v0.13.20）: 左の親指の下の 1 つの計器。面＝命じる速さ（つまみの半径）と速力帯（今の帯だけ淡く灯る・次の境の輪は 1 本だけ）、縁＝羅針（自艇の艇首・命じた針路・まだ回る分の弧）、
// 縁のすぐ内＝帰投・見えている敵・機・レーダーの来る方位（つまみがそこへ来れば輪の外へよける）。今の速さの輪は、命令と違う間だけ出る。いちばん外の輪＝見つかり方（見つかっていなければ無し＝海の上の輪が言う・琥珀＝見えている敵がそば・
// 赤＝見つかった。見失われる間は短くなる・灰の光＝煙幕の中）。守る速さの上限（暴風・浅瀬・機の目）が立てば、その琥珀の輪だけ（超えていれば赤と内向きの矢印）。
// つまみは縁の輪の上に描く（切れない）。方針が舵を取っている間（殴り込み）はつまみに「自動」。曲がれの合図は縁の輪の上の流れる弧。§7: 毎フレームは 1 枚の絵の四角を積むだけ。
import { BEZEL_MID, BEZEL_R, DIAL_FACE_R, DIAL_STATE_R, DIAL_TRACK_R, DIAL_X, DIAL_Y } from '../config/hud-dial-config';
import { STICK_DEAD_ZONE, STICK_RADIUS } from '../config/ui-config';
import { INK_AMBER, INK_BLUE, INK_GOLD, INK_IVORY, INK_LUME, INK_RADAR, INK_RED, INK_SMOKE, INK_WHITE } from '../config/hud-ink-config';
import { cardKey } from '../assets/hud-glyphs';
import type { HudFrame } from '../assets/hud-atlas-build';
import { STEALTH_AIR, STEALTH_LIT, STEALTH_NEAR, STEALTH_SMOKE, TURN_LEFT, TURN_NONE, TURN_READY, TURN_RIGHT, TURN_TO, ktToRing01, stealthHot, type HudView } from '../core/hud-view';
import { wrapDeg180 } from '../core/units';
import type { HudDrawable } from '../systems/hud-layer';
import type { HudPen } from '../systems/hud-pen';
import type { VirtualStick } from '../systems/virtual-stick';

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
/** 物の方位の印: 台の倍率・先に置いた印と重なる角（度）と、その時に内へずらす px */
const MARK_K = 0.54;
const MARK_NEAR_DEG = 15;
const MARK_STEP_IN = 22;
/** つまみが印の下へ来る間は、印を縁の輪の外へよける（親指とつまみに隠れない）: つまみと印の真ん中の間・外の半径・動く速さ（1 秒あたり）・下はビルド番号に掛からない y まで */
const MARK_CLEAR = 45;
const MARK_OUT_R = 141;
const MARK_EASE = 11;
const MARK_MAX_Y = 688;
/** 内向きの矢印は、この度の内に印があれば出さない */
const ARROW_CLEAR_DEG = 17;
const HOME = 0;
const SHIP = 1;
const PLANE = 2;
const RADAR = 3;

export class HelmFace implements HudDrawable {
  private readonly f: Record<'face' | 'bezel' | 'knob' | 'knobBare' | 'lubber' | 'pointer' | 'glow' | 'arrow' | 'home' | 'ship' | 'plane' | 'radar' | 'badge' | 'lamp', HudFrame>;
  private readonly auto: HudFrame;
  t = 0;
  /** 見つかった・外れた変わり目の光（1 から 0 へ。ui/battle-hud が進める） */
  flash01 = 0;
  private ktSeen = 0;
  private steadyS = 0;
  private now01 = 0;
  /** 赤い板か、速さの上限の赤い輪が出ている間 1（見つかり方の輪を細く引く＝赤く叫ぶのは一度に 1 つ） */
  private calm01 = 0;
  /** 印（帰投・敵・機・レーダーの順＝大事な順）の方位・置いた半径（0 は出さない）・今の半径（なめらかに追う） */
  private readonly at = { deg: new Float64Array(4), r: new Float64Array(4), now: new Float64Array(4) };

  constructor(pen: HudPen, private readonly v: HudView, private readonly stick: VirtualStick) {
    const f = (n: string): HudFrame => pen.frameOf(n);
    this.f = { face: f('face'), bezel: f('bezel'), knob: f('knob'), knobBare: f('knobBare'), lubber: f('lubber'), pointer: f('pointer'), glow: f('glow'), arrow: f('arrow'), home: f('home'), ship: f('ship'), plane: f('plane'), radar: f('radar'), badge: f('badge'), lamp: f('lamp44') };
    this.auto = pen.frameOf(cardKey('auto'));
  }

  /** 毎フレーム（ui/battle-hud）: 今の速さの輪の濃さ */
  tick(dt: number): void {
    const { v } = this;
    const rate = Math.abs(v.speedKt - this.ktSeen) / Math.max(1e-3, dt);
    this.ktSeen = v.speedKt;
    this.steadyS = rate < NOW_STEADY ? this.steadyS + dt : 0;
    const ordered = v.order01 * (v.silentOn ? v.silentKt : v.maxKt);
    const want = !v.autoHelm && Math.abs(v.speedKt - ordered) > NOW_GAP_KT && this.steadyS < NOW_STEADY_S ? 1 : 0;
    this.calm01 += ((v.plateRed || v.speedKt > v.limitKt ? 1 : 0) - this.calm01) * Math.min(1, dt * 6);
    this.now01 += (want - this.now01) * Math.min(1, dt * (want ? 9 : 4));
    this.placeAll(Math.min(1, dt * MARK_EASE));
  }

  private r(kt: number): number {
    return Math.min(DIAL_FACE_R - 1, STICK_RADIUS * ktToRing01(kt, this.v.silentOn ? this.v.silentKt : this.v.maxKt, STICK_DEAD_ZONE));
  }

  draw(p: HudPen): void {
    this.stateRing(p);
    p.img(this.f.face, DIAL_X, DIAL_Y);
    this.speed(p);
    p.img(this.f.bezel, DIAL_X, DIAL_Y);
    this.order(p);
    this.turnMarks(p);
    this.knob(p);
    this.hull(p);
    this.bearings(p);
  }

  /** いちばん外の輪＝見つかり方 */
  private stateRing(p: HudPen): void {
    const { v } = this;
    const R = DIAL_STATE_R;
    const s = v.stealth;
    if (stealthHot(s)) {
      const beat = 0.5 + 0.5 * Math.sin(this.t * 6);
      const loud = 1 - 0.7 * this.calm01;
      const span = s === STEALTH_AIR ? 360 : 360 * Math.max(0.06, v.hold01); // 空からの目に「見失う秒」は無い
      p.arc(DIAL_X, DIAL_Y, R, 20 + 16 * this.flash01, 0, 360, INK_RED, (0.2 + 0.1 * beat + 0.4 * this.flash01) * loud, undefined, true);
      if (span < 359) p.arc(DIAL_X, DIAL_Y, R, 2, span, 360, INK_RED, 0.3);
      p.arc(DIAL_X, DIAL_Y, R, 4.8 - 1.8 * this.calm01, 0, span, INK_RED, 1 - 0.3 * this.calm01);
      if (s === STEALTH_LIT && !Number.isNaN(v.litDeg)) this.beam(p, v.litDeg, beat);
    } else if (s === STEALTH_NEAR) {
      p.arc(DIAL_X, DIAL_Y, R, 16, 0, 360, INK_AMBER, 0.2, undefined, true);
      p.arc(DIAL_X, DIAL_Y, R, 3, 0, 360, INK_AMBER, 0.95);
    } else if (s === STEALTH_SMOKE) p.arc(DIAL_X, DIAL_Y, R, 24, 0, 360, INK_SMOKE, 0.55, undefined, true);
  }

  /** 照らす光の来る方位: 外から縁へ細るくさび（まぶしくしない） */
  private beam(p: HudPen, deg: number, beat: number): void {
    const s = Math.sin(deg * D2R);
    const c = -Math.cos(deg * D2R);
    const r0 = BEZEL_R.out - 4;
    const r1 = BEZEL_R.out + 38;
    p.line(DIAL_X + s * r1, DIAL_Y + c * r1, DIAL_X + s * r0, DIAL_Y + c * r0, 34, 0xffe9b8, 0.05, 0.5 + 0.16 * beat, true);
    p.line(DIAL_X + s * r1, DIAL_Y + c * r1, DIAL_X + s * r0, DIAL_Y + c * r0, 11, 0xffefc8, 0.1, 0.9, true);
  }

  /** 速力帯: 今の帯の淡い灯り・次の境の輪 1 本（守る上限があればそれだけ）・命令と違う間の今の速さ */
  private speed(p: HudPen): void {
    const { v } = this;
    const quiet = v.silentOn ? DIAL_FACE_R - 2 : this.r(v.silentKt);
    const cruise = this.r(v.cruiseKt);
    const b = v.band;
    if (b === 1) p.arc(DIAL_X, DIAL_Y, quiet / 2, quiet, 0, 360, BAND_GLASS, BAND_A[1]);
    else if (b > 1 && !v.silentOn) {
      const r0 = b === 2 ? quiet : cruise;
      const r1 = b === 2 ? cruise : DIAL_FACE_R - 1;
      p.arc(DIAL_X, DIAL_Y, (r0 + r1) / 2, r1 - r0, 0, 360, BAND_GLASS, BAND_A[b]!);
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
    const over = v.speedKt > v.limitKt;
    const R = this.r(v.limitKt);
    const beat = 0.5 + 0.5 * Math.sin(this.t * 9);
    if (over) p.arc(DIAL_X, DIAL_Y, R, 15, 0, 360, INK_RED, 0.18 + 0.22 * beat, undefined, true);
    p.arc(DIAL_X, DIAL_Y, R, over ? 3.8 : 2.8, 0, 360, over ? INK_RED : INK_AMBER, over ? 1 : 0.95);
    if (!over) return;
    for (let i = 0; i < 4; i++) {
      const d = 45 + i * 90;
      if (this.marked(d)) continue;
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
    p.img(over ? this.f.knobBare : this.f.knob, stick.knobX, stick.knobY, stick.holding ? 0xbfd9ec : INK_WHITE, stick.holding ? 0.72 : 1, stick.active ? 1.05 : 1);
  }

  /** 縁の輪: まだ回る分の弧と、命じた針路の針（そろえば消える。つまみが縁の輪に掛かっていれば、つまみが針） */
  private order(p: HudPen): void {
    const h = this.v.headingDeg;
    const { stick } = this;
    const ordered = stick.orderDeg;
    if (Number.isNaN(ordered)) return;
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

  /** 縁のすぐ内: 物の来る方位（端の印と同じ台）。描くのは大事さの逆の順＝帰投がいちばん上（隠れない） */
  private bearings(p: HudPen): void {
    const { v, f, at } = this;
    this.badge(p, f.radar, RADAR, INK_RADAR);
    this.badge(p, f.plane, PLANE, INK_RED);
    this.badge(p, f.ship, SHIP, INK_RED);
    if (!v.goHome || at.r[HOME] === 0) return this.badge(p, f.home, HOME, INK_BLUE);
    // 帰れ: 青く塗った台に濃い家＝縁の中でいちばん明るい
    const x = this.x(v.homeDeg, at.now[HOME]!);
    const y = this.y(v.homeDeg, at.now[HOME]!);
    p.img(f.glow, x, y, INK_BLUE, 0.7 + 0.2 * Math.sin(this.t * 4), 0.86);
    p.img(f.lamp, x, y, INK_BLUE, 1, 0.3);
    p.img(f.home, x, y, 0x0a1a2c, 1, 0.38);
  }
  /** 印を大事な順に置く: 近い方位に重なる物は内へ 1 段・つまみに隠れる物は輪の外へ。e は寄せる割合 */
  private placeAll(e: number): void {
    const { v, at } = this;
    for (let i = HOME; i <= RADAR; i++) {
      const deg = i === HOME ? v.homeDeg : i === SHIP ? v.enemyDeg : i === PLANE ? v.planeDeg : v.radarDeg;
      const was = at.r[i]!;
      at.deg[i] = deg;
      at.r[i] = Number.isNaN(deg) ? 0 : this.place(i, deg);
      if (at.r[i] === 0) continue;
      at.now[i] = was === 0 ? at.r[i]! : at.now[i]! + (at.r[i]! - at.now[i]!) * e;
    }
  }
  private place(i: number, deg: number): number {
    const { at, stick } = this;
    let r = DIAL_TRACK_R;
    for (let j = 0; j < i; j++) if (at.r[j] !== 0 && Math.abs(wrapDeg180(deg - at.deg[j]!)) < MARK_NEAR_DEG && at.r[j]! === r) r -= MARK_STEP_IN;
    if (Math.hypot(this.x(deg, r) - stick.knobX, this.y(deg, r) - stick.knobY) >= MARK_CLEAR) return r;
    // つまみの外の縁に接する所（その方位の線の上）
    const s = Math.sin(deg * D2R);
    const c = -Math.cos(deg * D2R);
    const along = (stick.knobX - DIAL_X) * s + (stick.knobY - DIAL_Y) * c;
    const side = (stick.knobX - DIAL_X) * c - (stick.knobY - DIAL_Y) * s;
    r = Math.max(MARK_OUT_R, along + Math.sqrt(Math.max(0, MARK_CLEAR * MARK_CLEAR - side * side)));
    for (let j = 0; j < i; j++) if (at.r[j]! >= MARK_OUT_R && Math.abs(wrapDeg180(deg - at.deg[j]!)) < 9) r = Math.max(r, at.r[j]! + MARK_STEP_IN);
    return c > 0 ? Math.min(r, (MARK_MAX_Y - DIAL_Y) / c) : r;
  }
  /** その方位のそばに、輪の中の印がある */
  private marked(deg: number): boolean {
    const { at } = this;
    for (let i = HOME; i <= RADAR; i++) if (at.r[i] !== 0 && at.now[i]! < BEZEL_R.in && Math.abs(wrapDeg180(deg - at.deg[i]!)) < ARROW_CLEAR_DEG) return true;
    return false;
  }
  private x(deg: number, r: number): number {
    return DIAL_X + Math.sin(deg * D2R) * r;
  }
  private y(deg: number, r: number): number {
    return DIAL_Y - Math.cos(deg * D2R) * r;
  }
  private badge(p: HudPen, f: HudFrame, i: number, ink: number): void {
    const { at } = this;
    if (at.r[i] === 0) return;
    const x = this.x(at.deg[i]!, at.now[i]!);
    const y = this.y(at.deg[i]!, at.now[i]!);
    p.img(this.f.badge, x, y, ink, 1, MARK_K);
    p.img(f, x, y, ink, 1, 0.3);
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
