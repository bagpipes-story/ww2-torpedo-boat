// 舵輪のいちばん外の輪＝見つかり方（v0.13.20。ui/helm-face が持つ）: 見つかっていなければ無し（海の上の輪が言う）・琥珀＝見えている敵がそば・赤＝見つかった・灰の光＝煙幕の中。
// 赤は札の赤い塗り（ui/boat-card-hero）と同じ決めで静まる: 見つかった瞬間の 2.4 秒は太く光り、その後は細い線（殴り込みは一晩中見つかっているので、もっと細く淡く）。照らされた・撃たれた時だけ、もう 1 秒太くなる。
// 見失われるにつれて短くなる弧は「逃げられそう」の知らせなので、いつも太いまま。赤い命令の板か、速さの上限を超えた赤い輪が出ている間は、こちらを引く（赤く叫ぶのは一度に 1 つ）。
import { CARD_RED_FADE_S, CARD_RED_S } from '../config/hud-card-config';
import { BEZEL_R, DIAL_STATE_R, DIAL_X, DIAL_Y, GOLD_DIM } from '../config/hud-dial-config';
import { INK_AMBER, INK_RED, INK_SMOKE } from '../config/hud-ink-config';
import { STEALTH_AIR, STEALTH_FLARE, STEALTH_LIT, STEALTH_NEAR, STEALTH_SMOKE, stealthHot, type HudView } from '../core/hud-view';
import type { HudPen } from '../systems/hud-pen';

const D2R = Math.PI / 180;
/** 太い輪と、静まった輪（任務・殴り込み）: 太さ px・濃さ */
const LOUD = { w: 4.8, a: 1 } as const;
const QUIET = { w: 3, a: 0.7 } as const;
const QUIET_RAID = { w: 2, a: 0.5 } as const;
/** 照らされた・撃たれた時に太くなる秒・太くなる速さの秒・見つかり直しても 2.4 秒太くしない間（札の塗り直しと同じ） */
const AGAIN_S = 1;
const UP_S = 0.12;
const REPEAT_S = 6;
/** 1 フレームにこれだけ HP が減れば「撃たれた」（火災は少しずつ減る） */
const HIT_HP = 1;
/** 見失うまでの残りがこれより少なければ「見失われかけ」 */
const LOSING = 0.97;

export class HelmRing {
  t = 0;
  /** 見つかった変わり目の光（1 から 0 へ。ui/battle-hud が進める） */
  flash01 = 0;
  private loudS = 0;
  private sinceS = REPEAT_S;
  /** 静まり 0〜1・ほかの赤に譲る 0〜1・見失われかけの弧 0〜1 */
  private quiet01 = 1;
  private yield01 = 0;
  private losing01 = 0;
  private was = -1;
  private hp = NaN;
  private seat = NaN;

  constructor(private readonly v: HudView) {}

  tick(dt: number): void {
    const { v } = this;
    const s = v.stealth;
    const hot = stealthHot(s);
    this.sinceS += dt;
    if (v.seat !== this.seat) {
      // 別の艇に乗った: もう見つかっている隊なら静かな輪から（今見つかったのではない）
      this.seat = v.seat;
      this.hp = v.hp;
      this.loudS = 0;
      this.quiet01 = 1;
      if (this.was >= 0) this.was = s;
    }
    if (hot && !stealthHot(this.was)) {
      this.loudS = this.sinceS > REPEAT_S ? CARD_RED_S : AGAIN_S;
      this.sinceS = 0;
    } else if (hot && s !== this.was && (s === STEALTH_LIT || s === STEALTH_FLARE)) this.loudS = Math.max(this.loudS, AGAIN_S);
    if (hot && this.hp - v.hp >= HIT_HP) this.loudS = Math.max(this.loudS, AGAIN_S);
    this.was = s;
    this.hp = v.hp;
    this.quiet01 = this.loudS > 0 ? Math.max(0, this.quiet01 - dt / UP_S) : Math.min(1, this.quiet01 + dt / CARD_RED_FADE_S);
    this.loudS = Math.max(0, this.loudS - dt);
    this.yield01 += ((v.plateRed || v.over ? 1 : 0) - this.yield01) * Math.min(1, dt * 6);
    this.losing01 += ((hot && s !== STEALTH_AIR && v.hold01 < LOSING ? 1 : 0) - this.losing01) * Math.min(1, dt * 8);
  }

  draw(p: HudPen): void {
    const { v } = this;
    const s = v.stealth;
    if (stealthHot(s)) this.seen(p, s);
    else if (s === STEALTH_NEAR) {
      const a = 1 - GOLD_DIM * v.gold01; // 今撃てる間は、目を引く金を魚雷の盤だけに
      p.arc(DIAL_X, DIAL_Y, DIAL_STATE_R, 16, 0, 360, INK_AMBER, 0.2 * a, undefined, true);
      p.arc(DIAL_X, DIAL_Y, DIAL_STATE_R, 3, 0, 360, INK_AMBER, 0.95 * a);
    } else if (s === STEALTH_SMOKE) p.arc(DIAL_X, DIAL_Y, DIAL_STATE_R, 24, 0, 360, INK_SMOKE, 0.55, undefined, true);
  }

  private seen(p: HudPen, s: number): void {
    const { v, quiet01: q, yield01: y } = this;
    const R = DIAL_STATE_R;
    const low = v.squadMax > 0 ? QUIET_RAID : QUIET;
    const beat = 0.5 + 0.5 * Math.sin(this.t * 6);
    const glow = (0.2 + 0.1 * beat + 0.4 * this.flash01) * (1 - q) * (1 - 0.7 * y);
    if (glow > 0.01) p.arc(DIAL_X, DIAL_Y, R, 20 + 16 * this.flash01, 0, 360, INK_RED, glow, undefined, true);
    const full = Math.max(1 - q, this.losing01);
    const w = Math.min(low.w + (LOUD.w - low.w) * full, LOUD.w - 1.8 * y);
    const a = Math.min(low.a + (LOUD.a - low.a) * full, LOUD.a - 0.3 * y);
    const span = s === STEALTH_AIR || this.losing01 < 0.05 ? 360 : 360 * Math.max(0.06, v.hold01); // 空からの目に「見失う秒」は無い
    if (span < 359) p.arc(DIAL_X, DIAL_Y, R, 2, span, 360, INK_RED, 0.3);
    p.arc(DIAL_X, DIAL_Y, R, w, 0, span, INK_RED, a);
    if (s === STEALTH_LIT && !Number.isNaN(v.litDeg)) this.beam(p, v.litDeg, beat, 1 - 0.35 * q);
  }

  /** 照らす光の来る方位: 外から縁へ細るくさび（まぶしくしない） */
  private beam(p: HudPen, deg: number, beat: number, a: number): void {
    const s = Math.sin(deg * D2R);
    const c = -Math.cos(deg * D2R);
    const r0 = BEZEL_R.out - 4;
    const r1 = BEZEL_R.out + 38;
    p.line(DIAL_X + s * r1, DIAL_Y + c * r1, DIAL_X + s * r0, DIAL_Y + c * r0, 34, 0xffe9b8, 0.05 * a, (0.5 + 0.16 * beat) * a, true);
    p.line(DIAL_X + s * r1, DIAL_Y + c * r1, DIAL_X + s * r0, DIAL_Y + c * r0, 11, 0xffefc8, 0.1 * a, 0.9 * a, true);
  }
}
