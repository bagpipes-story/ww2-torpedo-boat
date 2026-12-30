// 見つかり方と速さの窓（v0.13.20）: 舵輪の縁に付いた 1 枚の窓。上の段＝目の印と「見つかる距離」、下の段＝速力帯と kt。速さが距離を買う、を 1 目で。
// 見つかると形・色・場所が変わる: 目が見開き、上の段が赤くなり、舵輪の右肩に赤い札が立つ（照らされていれば探照灯・照明弾の印）。煙幕の中は灰の札。値は core/hud-view から。
import { STATE_TAB, STEALTH_WINDOW } from '../config/hud-dial-config';
import { NUM_L } from '../config/hud-atlas-config';
import { INK_AMBER, INK_DIM, INK_IVORY, INK_LUME, INK_ORANGE, INK_RED, INK_RED_DEEP, INK_SMOKE, INK_WHITE } from '../config/hud-ink-config';
import { wordKey } from '../assets/hud-glyphs';
import type { HudFrame } from '../assets/hud-atlas-build';
import { STEALTH_AIR, STEALTH_CLEAR, STEALTH_FLARE, STEALTH_LIT, STEALTH_NEAR, STEALTH_SMOKE, stealthHot, type HudView } from '../core/hud-view';
import type { HudDrawable } from '../systems/hud-layer';
import type { HudPen } from '../systems/hud-pen';

const NUM_X = 370;
const CAP_A = 575;
const ROW_A = 600;
const ROW_B = 642;

export class StealthWindow implements HudDrawable {
  private readonly plate: HudFrame;
  private readonly top: HudFrame;
  private readonly solid: HudFrame;
  private readonly eyes: { shut: HudFrame; half: HudFrame; open: HudFrame; beam: HudFrame; flare: HudFrame; smoke: HudFrame; plane: HudFrame };
  private readonly words: { range: HudFrame; seen: HudFrame; lit: HudFrame; flare: HudFrame; hidden: HudFrame; rain: HudFrame; wave: HudFrame };
  private readonly bands: HudFrame[];
  private readonly m: HudFrame;
  private readonly kt: HudFrame;
  t = 0;
  /** 札の立ち方 0〜1 と、出している段（消える間も前の札を描く） */
  tab01 = 0;
  private tabState = STEALTH_CLEAR;
  /** 空襲下の退避（jp_03）: 見つかる距離の代わりに次の波（秒。NaN は出さない） */
  hideRange = false;

  constructor(pen: HudPen, private readonly v: HudView) {
    const f = (n: string): HudFrame => pen.frameOf(n);
    const w = (n: string): HudFrame => pen.frameOf(wordKey(n));
    this.plate = f('window');
    this.top = f('windowTop');
    this.solid = f('solid');
    this.eyes = { shut: f('eyeShut'), half: f('eyeHalf'), open: f('eyeOpen'), beam: f('beam'), flare: f('flare'), smoke: f('smoke'), plane: f('plane') };
    this.words = { range: w('range'), seen: w('seen'), lit: w('lit'), flare: w('flare'), hidden: w('hidden'), rain: w('rain'), wave: w('wave') };
    this.bands = [w('stop'), w('silent'), w('cruise'), w('full')];
    this.m = pen.unitOf(NUM_L, 'm');
    this.kt = pen.unitOf(NUM_L, 'kt');
  }

  /** 毎フレーム（ui/battle-hud）: 札の出入り */
  tick(dtS: number): void {
    const s = this.v.stealth;
    const want = stealthHot(s) || s === STEALTH_SMOKE;
    if (want) this.tabState = s;
    this.tab01 += ((want ? 1 : 0) - this.tab01) * Math.min(1, dtS * (want ? 16 : 7));
    if (this.tab01 < 0.01) this.tab01 = 0;
  }

  draw(p: HudPen): void {
    const { v } = this;
    const s = v.stealth;
    const hot = stealthHot(s);
    p.img(this.plate, STEALTH_WINDOW.x, STEALTH_WINDOW.y);
    if (this.tab01 > 0) this.tab(p);
    if (hot) p.img(this.top, STEALTH_WINDOW.x, STEALTH_WINDOW.y, INK_RED_DEEP, 0.72 + 0.18 * Math.sin(this.t * 6));
    else if (s === STEALTH_NEAR) p.img(this.top, STEALTH_WINDOW.x, STEALTH_WINDOW.y, INK_AMBER, 0.2);
    p.bar(306, 619, 188, 1.2, 0x5d7f9e, 0.55);
    this.range(p, s, hot);
    this.speed(p);
  }

  private range(p: HudPen, s: number, hot: boolean): void {
    const { v } = this;
    if (this.hideRange) return this.wave(p);
    const eye = s === STEALTH_AIR ? this.eyes.plane : hot ? this.eyes.open : s === STEALTH_NEAR ? this.eyes.half : s === STEALTH_SMOKE ? this.eyes.smoke : this.eyes.shut;
    const ink = hot ? INK_WHITE : s === STEALTH_NEAR ? INK_AMBER : s === STEALTH_CLEAR ? INK_DIM : INK_LUME;
    p.img(eye, 340, 588, ink, s === STEALTH_CLEAR ? 0.5 : 1, hot ? 0.92 : 0.8);
    if (v.detectM <= 0) return;
    p.img(this.words.range, NUM_X + this.words.range.w / 2 - 4, CAP_A, hot ? INK_IVORY : INK_LUME, hot ? 0.95 : 0.72);
    const n = Math.round(v.detectM / 50) * 50;
    const r = p.num(NUM_L, n, NUM_X, ROW_A, ink);
    p.img(this.m, r + this.m.w / 2, ROW_A + 4, ink, 0.8);
    if (v.rain) p.img(this.words.rain, 482, ROW_A + 3, INK_SMOKE, 0.9);
  }

  /** 空襲下の退避（jp_03）: 見つかる距離の代わりに、次の波まで */
  private wave(p: HudPen): void {
    const s = this.v.waveS;
    const near = s <= 10;
    const ink = Number.isNaN(s) ? INK_DIM : near ? INK_RED : INK_IVORY;
    p.img(this.eyes.plane, 340, 588, ink, Number.isNaN(s) ? 0.5 : 1, 0.72);
    if (Number.isNaN(s)) return;
    p.img(this.words.wave, NUM_X + this.words.wave.w / 2 - 4, CAP_A, INK_LUME, 0.72);
    p.clock(NUM_L, Math.max(0, Math.ceil(s)), NUM_X, ROW_A, ink);
  }

  private speed(p: HudPen): void {
    const { v } = this;
    const ink = v.band <= 1 ? INK_LUME : v.band === 2 ? INK_AMBER : INK_ORANGE;
    const word = this.bands[v.band]!;
    const wx = Math.max(332, 290 + word.w / 2); // 長い英語の語は窓の左の縁から
    p.img(word, wx, ROW_B, ink, 1);
    const over = !Number.isNaN(v.limitKt) && v.speedKt > v.limitKt;
    const r = p.num(NUM_L, Math.max(0, Math.round(v.speedKt)), Math.max(NUM_X + 2, wx + word.w / 2 + 4), ROW_B, over ? INK_RED : INK_IVORY);
    p.img(this.kt, r + this.kt.w / 2 + 1, ROW_B + 4, INK_LUME, 0.72);
  }

  /** 窓の上の札: 赤＝見つかった・照らされている・照明弾、灰＝煙幕の中 */
  private tab(p: HudPen): void {
    const s = this.tabState;
    const k = this.tab01;
    const smoke = s === STEALTH_SMOKE;
    const word = s === STEALTH_LIT ? this.words.lit : s === STEALTH_FLARE ? this.words.flare : smoke ? this.words.hidden : this.words.seen;
    const icon = s === STEALTH_LIT ? this.eyes.beam : s === STEALTH_FLARE ? this.eyes.flare : null;
    const iw = icon ? 38 : 0;
    const w = Math.max(STATE_TAB.x1 - STATE_TAB.x0, iw + word.w + 24);
    const y = STATE_TAB.y + (1 - k) * 16;
    p.plate(this.solid, STATE_TAB.x0, y - STATE_TAB.h / 2, w, STATE_TAB.h, smoke ? 0x3a4a58 : INK_RED_DEEP, 0.96 * k);
    const x = STATE_TAB.x0 + (w - iw - word.w) / 2;
    if (icon) p.img(icon, x + 17, y, INK_WHITE, k, 0.66);
    p.img(word, x + iw + word.w / 2, y, INK_WHITE, k);
  }
}
