// 右の兵装の盤の顔（v0.13.20）: 魚雷・機銃・扇。HUD の 1 枚の絵で描く（systems/hud-layer）。値は core/hud-view と押している盤（ui/pad-panel）から読むだけ・確保しない。印と語（魚雷・機銃）は出撃の間ずっと同じ所。
// 魚雷: 円の外の左上に発射管の弧（積んでいる＝金・撃った＝暗い筒）。押すと、撃つ管が下から順に白くなり、次の管が満ちていく。親指の左上に本数。照準が合えば金の細い縁、よく当たる距離まで寄れば盤が金に変わる（ui/pad-cues）。
// 機銃: 円の外の輪＝弾倉の残り（少なければ琥珀）。満ちていて撃っていない間は輪を沈める。交換の間は輪が満ち直し、秒は盤の中と、押している間は親指の外にも。
import { HALO_OUT, PAD_CALL, PAD_FAN, PAD_GUN, PAD_TORPEDO } from '../config/hud-dial-config';
import { CALL_RELOAD, FAN_STEP, MAG_RING, PAD_COMPOSE, TUBE } from '../config/hud-pad-config';
import { NUM_L, NUM_XL } from '../config/hud-atlas-config';
import { INK_AMBER, INK_GOLD, INK_IVORY, INK_LUME, INK_ORANGE, INK_WHITE } from '../config/hud-ink-config';
import { GAME_WIDTH } from '../config/game-config';
import { wordKey } from '../assets/hud-glyphs';
import type { HudFrame } from '../assets/hud-atlas-build';
import { salvoStep01, type HudView } from '../core/hud-view';
import type { SpreadConfig } from '../core/salvo';
import type { HudDrawable } from '../systems/hud-layer';
import type { HudPen } from '../systems/hud-pen';
import { drawSecondsCall } from './pad-call';
import type { PadPanel } from './pad-panel';

/** 扇の絵の開き（度。狭い・中・広い） */
const FAN_OPEN: readonly number[] = [6, 13, 21];
/** 本数が増えた時に数字が弾む秒 */
const POP_S = 0.14;
const D2R = Math.PI / 180;
/** 扇の選んだ 1 つの面 */
const FAN_CELL = 0x46688a;
/** 弾倉の輪: 満ちて撃っていない間の濃さと、満ちてから明るくしておく秒 */
const MAG_REST = 0.26;
const MAG_WAKE_S = 2;
/** 使えない盤の色（真鍮も鋼も沈める） */
const ASLEEP = 0x7f8f9b;

export class WeaponFaces implements HudDrawable {
  private readonly f: Readonly<Record<'pad64' | 'gold64' | 'pad56' | 'torpedo' | 'torpedoDark' | 'tubeOn' | 'tubeOff' | 'tubeLit' | 'gun' | 'plate' | 'edge' | 'glow' | 'noShot' | 'shots' | 'sec' | 'word' | 'wordDark' | 'gunWord', HudFrame>>;
  /** 秒の時計（脈・引き金の光）。ui/battle-hud が進める */
  t = 0;
  private lastCount = 0;
  private popAt = -1;
  /** 弾倉の輪を明るくしておく残り秒と、その濃さ 0〜1・前のフレームの時計 */
  private magWakeS = 0;
  private mag01 = 0;
  private magT = 0;
  /** 扇の選びの金 0〜1（魚雷を押している間だけ） */
  private fan01 = 0;

  constructor(pen: HudPen, private readonly v: HudView, private readonly panel: PadPanel, private readonly spread: SpreadConfig) {
    const f = (n: string): HudFrame => pen.frameOf(n);
    const w = (n: string): HudFrame => pen.frameOf(wordKey(n));
    this.f = {
      pad64: f('pad64'), gold64: f('gold64'), pad56: f('pad56'), torpedo: f('torpedo'), torpedoDark: f('torpedoDark'), tubeOn: f('tubeOn'), tubeOff: f('tubeOff'), tubeLit: f('tubeLit'),
      gun: f('i-gun'), plate: f('plate'), edge: f('edge'), glow: f('glow'), noShot: w('noShot'), shots: w('shots'), sec: pen.unitOf(NUM_L, 's'), word: w('bTorp'), wordDark: w('bTorpDark'), gunWord: w('bGun'),
    };
  }

  draw(p: HudPen): void {
    if (this.panel.gun) this.drawGun(p);
    if (!this.panel.torpedo) return;
    this.drawTorpedo(p);
    this.drawCall(p);
    if (this.panel.fan) this.drawFan(p);
  }

  private drawTorpedo(p: HudPen): void {
    const { v, panel, f } = this;
    const b = panel.torpedo!;
    const x = GAME_WIDTH - PAD_TORPEDO.dx + b.shakeX;
    const y = PAD_TORPEDO.y;
    const empty = v.aboard <= 0;
    const live = !empty && v.torpOk;
    const press = b.press01;
    const k = 1 - 0.045 * press;
    const armed = live && !panel.aim.cancelled; // 滑らせて取り消した間は、撃てる見た目を引っ込める
    const gold = armed ? panel.cues.gold01 : 0;
    const rim = armed ? panel.cues.rim01 : 0;
    const { icon, word } = PAD_COMPOSE.torpedo;
    if (press > 0.01) this.drawHalo(p, x, y, press, armed);
    if (gold > 0) p.img(f.glow, x, y, INK_GOLD, 0.62 * gold, 2.5);
    if (empty) p.img(f.pad56, x, y, INK_WHITE, 0.86, (PAD_TORPEDO.r / PAD_GUN.r) * k);
    else p.img(f.pad64, x, y, live ? INK_WHITE : ASLEEP, 1, k);
    if (rim > 0) {
      // 向きは合っている・まだ遠い: 縁だけ金（盤は真鍮のまま）
      p.arc(x, y, PAD_TORPEDO.r * k + 1, 15, 0, 360, INK_GOLD, 0.34 * rim, undefined, true);
      p.arc(x, y, (PAD_TORPEDO.r - 1.6) * k, 3.4, 0, 360, INK_GOLD, rim);
    }
    if (gold > 0) p.img(f.gold64, x, y, INK_WHITE, gold, k);
    else if (live && press > 0.01) p.img(f.glow, x, y + icon, INK_GOLD, 0.26 * press, 1.35);
    const a = live ? 1 : empty ? 0.4 : 0.62;
    if (gold < 1) {
      p.img(f.torpedo, x, y + icon * k, live ? INK_WHITE : ASLEEP, a * (1 - gold), k);
      p.img(f.word, x, y + word * k, INK_IVORY, (live ? 1 : 0.5) * (1 - gold), k);
    }
    if (gold > 0) {
      p.img(f.torpedoDark, x, y + icon * k, INK_WHITE, gold, k);
      p.img(f.wordDark, x, y + word * k, INK_WHITE, gold, k);
      const fl = panel.cues.flash01;
      if (fl > 0) p.arc(x, y, PAD_TORPEDO.r + 4 + 34 * (1 - fl), 10 * fl + 2, 0, 360, INK_GOLD, 0.75 * fl, undefined, true); // 合った瞬間に 1 回だけ広がる輪
    }
    this.drawTubes(p, x, y, live, press);
  }

  /** 押している間の親指の外の光: 発射管の弧の残りの円を、細い線と柔らかい光がつなぐ */
  private drawHalo(p: HudPen, x: number, y: number, press: number, live: boolean): void {
    const half = (this.v.tubes * TUBE.stepDeg) / 2 + 2;
    const R = TUBE.r + TUBE.bloom * press;
    const ink = live ? INK_GOLD : INK_LUME;
    p.arc(x, y, R, 24, 0, 360, ink, 0.2 * press, undefined, true);
    p.arc(x, y, R, 3, TUBE.midDeg + half, TUBE.midDeg + 360 - half, ink, (live ? 0.85 : 0.5) * press);
  }

  /** 発射管の弧: 下の端から撃つ。撃つ管は白・次の管は満ちていく */
  private drawTubes(p: HudPen, x: number, y: number, live: boolean, press: number): void {
    const { v, panel, spread, f } = this;
    const n = v.tubes;
    const first = n - v.aboard;
    const aiming = panel.aiming && !panel.aim.cancelled;
    const s = aiming ? panel.torpedo!.heldS : 0;
    const max = Math.min(4, v.aboard);
    const R = TUBE.r + TUBE.bloom * press;
    const half = ((n - 1) / 2) * TUBE.stepDeg + TUBE.half + 3;
    p.arc(x, y, R, TUBE.w + 7, TUBE.midDeg - half, TUBE.midDeg + half, 0x040a14, 0.62); // 管の座: 明るい海や海の上の字の上でも筒が読める
    for (let i = 0; i < n; i++) {
      const deg = TUBE.midDeg + (i - (n - 1) / 2) * TUBE.stepDeg;
      const tx = x + Math.sin(deg * D2R) * R;
      const ty = y - Math.cos(deg * D2R) * R;
      if (i < first) {
        p.img(f.tubeOff, tx, ty, INK_WHITE, 0.9, 1, deg);
        continue;
      }
      const j = i - first;
      const fill = aiming && j < max ? salvoStep01(s, j, spread.holdStartS, spread.countStepS) : 0;
      if (fill >= 1) p.img(f.glow, tx, ty, INK_IVORY, 0.5 * press, 0.62);
      p.img(f.tubeOn, tx, ty, live ? INK_WHITE : ASLEEP, live ? 1 : 0.7, 1, deg);
      if (fill >= 1) p.img(f.tubeLit, tx, ty, INK_IVORY, 1, 1, deg);
      else if (fill > 0) {
        const d0 = deg - TUBE.half + 2.6;
        p.arc(x, y, R, TUBE.w - 2, d0, d0 + (TUBE.half * 2 - 5.2) * fill, INK_IVORY, 0.95);
      }
    }
  }

  /** 親指の左上: 押している間は離せば出る本数（滑らせれば「発射やめ」） */
  private drawCall(p: HudPen): void {
    const { panel, f } = this;
    const right = GAME_WIDTH - PAD_CALL.dx;
    const y = PAD_CALL.y;
    const n = panel.aiming ? panel.aim.count : 0;
    if (n !== this.lastCount) {
      if (n > this.lastCount) this.popAt = this.t;
      this.lastCount = n;
    }
    if (n === 0) return;
    if (panel.aim.cancelled) {
      p.plate(f.plate, right - f.noShot.w - 22, y - 23, f.noShot.w + 24, 46, INK_WHITE, 1);
      p.img(f.noShot, right - f.noShot.w / 2 - 10, y, INK_LUME, 0.95);
      return;
    }
    const pop = 1 + 0.22 * Math.max(0, 1 - (this.t - this.popAt) / POP_S);
    const unit = f.shots.w > 0 ? f.shots.w + 2 : 22;
    const w = 52 + unit;
    const x0 = right - w;
    p.plate(f.plate, x0 - 8, y - 28, w + 10, 56, INK_WHITE, 1);
    if (f.shots.w > 0) {
      p.num(NUM_XL, n, x0 + 21 - (p.numWidth(NUM_XL, n) * pop) / 2, y, INK_GOLD, 1, pop);
      p.img(f.shots, x0 + 40 + f.shots.w / 2, y + 7, INK_IVORY, 0.9);
    } else {
      p.sign(NUM_L, '×', x0 + 2, y + 3, INK_IVORY, 0.9);
      p.num(NUM_XL, n, x0 + 44 - (p.numWidth(NUM_XL, n) * pop) / 2, y, INK_GOLD, 1, pop);
    }
  }

  private drawGun(p: HudPen): void {
    const { v, panel, f } = this;
    const b = panel.gun!;
    const x = GAME_WIDTH - PAD_GUN.dx + b.shakeX;
    const y = PAD_GUN.y;
    const k = 1 - 0.05 * b.press01;
    const loading = !Number.isNaN(v.reload01);
    const R = MAG_RING.r;
    const { icon, word } = PAD_COMPOSE.gun;
    if (b.press01 > 0.01) p.arc(x, y, PAD_GUN.r + HALO_OUT + 1, 9, 0, 360, v.firing ? INK_ORANGE : INK_LUME, 0.8 * b.press01, undefined, true);
    p.img(f.pad56, x, y, v.gunOk ? INK_WHITE : ASLEEP, 1, k);
    // 弾倉の輪: 撃ち始めから、また満ちて 2 秒後までは明るく。満ちていて撃っていない間は沈める
    const dt = Math.min(0.1, Math.max(0, this.t - this.magT));
    this.magT = this.t;
    this.magWakeS = v.firing || loading || v.magLeft < v.magMax ? MAG_WAKE_S : Math.max(0, this.magWakeS - dt);
    this.mag01 += ((this.magWakeS > 0 ? 1 : 0) - this.mag01) * Math.min(1, dt * 7);
    if (v.firing) p.img(f.glow, x, y + icon, INK_ORANGE, 0.3 + 0.2 * Math.sin(this.t * 34), 1.3);
    p.arc(x, y, R, MAG_RING.w + 3, 0, 360, 0x040a14, 0.86);
    if (v.magMax <= 0) p.arc(x, y, R, 2.4, 0, 360, INK_LUME, 0.42);
    else if (loading) p.arc(x, y, R, MAG_RING.w, 0, 360 * v.reload01, INK_AMBER, 0.95);
    else {
      const left = Math.min(1, v.magLeft / v.magMax);
      const low = left <= 0.25;
      p.arc(x, y, R, MAG_RING.w, 0, 360 * left, low ? INK_AMBER : INK_LUME, low ? 1 : MAG_REST + (0.95 - MAG_REST) * this.mag01);
    }
    const a = !v.gunOk ? 0.5 : loading ? 0.3 : 1;
    p.img(f.gun, x, y + icon * k, v.firing ? 0xffe2b8 : INK_IVORY, a, k);
    p.img(f.gunWord, x, y + word * k, INK_IVORY, loading || !v.gunOk ? 0.6 : 1, k);
    if (!loading) return;
    const n = Math.max(1, v.reloadN);
    p.num(NUM_L, n, x - (p.numWidth(NUM_L, n) * 1.2) / 2, y + icon, INK_AMBER, 1, 1.2);
    if (panel.gunDown) drawSecondsCall(p, f.plate, f.sec, GAME_WIDTH - CALL_RELOAD.dx, CALL_RELOAD.y, n, INK_AMBER, 1);
  }

  /** 扇: 3 本の線の開き方が、そのまま今の選び。触っている 1 つが明るくなる */
  private drawFan(p: HudPen): void {
    const b = this.panel.fan!;
    const { plate, edge } = this.f;
    const x = GAME_WIDTH - PAD_FAN.dx;
    const y = PAD_FAN.y;
    const x0 = x - PAD_FAN.w / 2;
    const y0 = y - PAD_FAN.h / 2;
    p.bar(x0 + 3, y0 + 3, PAD_FAN.w - 6, PAD_FAN.h - 6, 0x050d1a, 0.7); // 海の上の名（壕の札）が透けて重ならない
    p.plate(plate, x0, y0, PAD_FAN.w, PAD_FAN.h, INK_WHITE, 1);
    const i = this.panel.has.fan!.index;
    const touch = this.panel.fanTouch;
    // 選んだ 1 つは明るい青灰の枠に象牙の線。金は魚雷を押している間だけ（いま出る線の間隔だと分かる）
    this.fan01 += ((this.panel.aiming ? 1 : 0) - this.fan01) * 0.22;
    const g = this.fan01 < 0.02 ? 0 : this.fan01;
    for (let j = 0; j < 3; j++) {
      const cx = x + (j - 1) * FAN_STEP;
      const on = j === i;
      const open = FAN_OPEN[j]!;
      if (on) {
        p.bar(cx - 17, y - 15, 34, 30, FAN_CELL, 0.62);
        p.plate(edge, cx - 19, y - 17, 38, 34, INK_LUME, 0.8);
        if (g > 0) p.plate(edge, cx - 19, y - 17, 38, 34, INK_GOLD, g);
      }
      if (j === touch) p.bar(cx - 19, y - 17, 38, 34, INK_LUME, 0.24 * b.press01);
      for (let m = -1; m <= 1; m++) {
        const a = m * open * D2R;
        const x1 = cx + Math.sin(a) * 27;
        const y1 = y + 13 - Math.cos(a) * 27;
        p.line(cx, y + 13, x1, y1, on ? 3.6 : 2.8, on ? INK_IVORY : INK_LUME, on ? 1 : 0.6, on ? 0.95 : 0.5);
        if (on && g > 0) p.line(cx, y + 13, x1, y1, 3.6, INK_GOLD, g, 0.95 * g);
      }
    }
  }
}
