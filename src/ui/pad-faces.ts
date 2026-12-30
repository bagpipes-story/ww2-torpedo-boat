// 右の兵装の盤の顔（v0.13.20）: 魚雷・機銃・扇。HUD の 1 枚の絵で描く（systems/hud-layer）。値は core/hud-view と押している盤（ui/pad-panel）から読むだけ・確保しない。
// 魚雷: 金の魚雷・下に発射管の印（ある＝金・撃った＝暗い）・押すと円の外の輪が 1 → 2 → 3 → 4 本の段で満ち、親指の左上に本数。撃った後は同じ所に「あと何秒」。
// 機銃: 輪＝弾倉の残り（少なければ琥珀）・交換の間は輪が満ち直し、残りの秒。
import { HALO_OUT, HOLD_RING, PAD_CALL, PAD_FAN, PAD_GUN, PAD_TORPEDO } from '../config/hud-dial-config';
import { NUM_L, NUM_M, NUM_XL } from '../config/hud-atlas-config';
import { INK_AMBER, INK_DIM, INK_GOLD, INK_IVORY, INK_LUME, INK_ORANGE, INK_WHITE } from '../config/hud-ink-config';
import { GAME_WIDTH } from '../config/game-config';
import { wordKey } from '../assets/hud-glyphs';
import type { HudFrame } from '../assets/hud-atlas-build';
import { salvoStep01, type HudView } from '../core/hud-view';
import type { SpreadConfig } from '../core/salvo';
import type { HudDrawable } from '../systems/hud-layer';
import type { HudPen } from '../systems/hud-pen';
import type { PadPanel } from './pad-panel';

/** 扇の絵の開き（度。狭い・中・広い） */
const FAN_OPEN: readonly number[] = [6, 13, 21];

export class WeaponFaces implements HudDrawable {
  private readonly pad64: HudFrame;
  private readonly pad56: HudFrame;
  private readonly torp: HudFrame;
  private readonly pip: HudFrame;
  private readonly gun: HudFrame;
  private readonly plate: HudFrame;
  private readonly glow: HudFrame;
  private readonly noShot: HudFrame;
  private readonly shots: HudFrame;
  private readonly sec: HudFrame;
  /** 秒の時計（脈・引き金の光）。ui/battle-hud が進める */
  t = 0;

  constructor(pen: HudPen, private readonly v: HudView, private readonly panel: PadPanel, private readonly spread: SpreadConfig) {
    const f = (n: string): HudFrame => pen.frameOf(n);
    this.pad64 = f('pad64');
    this.pad56 = f('pad56');
    this.torp = f('torpedo');
    this.pip = f('pip');
    this.gun = f('gun');
    this.plate = f('plate');
    this.glow = f('glow');
    this.noShot = f(wordKey('noShot'));
    this.shots = f(wordKey('shots'));
    this.sec = pen.unitOf(NUM_L, 's');
  }

  draw(p: HudPen): void {
    if (this.panel.torpedo) {
      this.drawTorpedo(p);
      this.drawCall(p);
      if (this.panel.fan) this.drawFan(p);
    }
    if (this.panel.gun) this.drawGun(p);
  }

  private drawTorpedo(p: HudPen): void {
    const { v, panel } = this;
    const b = panel.torpedo!;
    const x = GAME_WIDTH - PAD_TORPEDO.dx + b.shakeX;
    const y = PAD_TORPEDO.y;
    const empty = v.aboard <= 0;
    const live = !empty && v.torpOk;
    const k = 1 - 0.05 * b.press01;
    p.img(this.pad64, x, y, INK_WHITE, live ? 1 : 0.72, k);
    if (live) {
      p.img(this.glow, x, y, INK_GOLD, 0.1 + 0.2 * b.press01, 1.35);
      p.arc(x, y, PAD_TORPEDO.r - 3, 2.6, 0, 360, INK_GOLD, 0.62 + 0.38 * b.press01);
    }
    p.img(this.torp, x, y - 8, empty ? 0x55626e : INK_WHITE, live ? 1 : empty ? 0.75 : 0.5, 0.84 * k);
    const n = v.tubes;
    const gap = n > 4 ? 13 : 16;
    const picked = b.pressed && !panel.aim.cancelled ? panel.aim.count : 0;
    for (let i = 0; i < n; i++) {
      const on = i < v.aboard;
      const px = x + (i - (n - 1) / 2) * gap;
      if (i < picked) p.img(this.glow, px, y + 41, INK_GOLD, 0.55, 0.26);
      p.img(this.pip, px, y + 41, on ? (i < picked ? INK_IVORY : INK_GOLD) : INK_DIM, on ? 1 : 0.3, 0.92);
    }
    if (b.press01 > 0.01) this.drawHold(p, x, y, live, b.press01);
  }

  /** 円の外の輪: 本数の段（あるだけ）。離せば撃つ本数まで金に満ちる */
  private drawHold(p: HudPen, x: number, y: number, live: boolean, a: number): void {
    const { v, panel, spread } = this;
    const R = HOLD_RING.r + 3 * (1 - a);
    const max = Math.max(1, Math.min(4, v.aboard));
    if (!live) return;
    const cancelled = panel.aim.cancelled;
    const s = panel.torpedo!.heldS;
    const seg = 360 / max;
    const pad = max > 1 ? 4 : 0;
    for (let i = 0; i < max; i++) {
      const d0 = -180 + seg * i + pad;
      const d1 = -180 + seg * (i + 1) - pad;
      p.arc(x, y, R, HOLD_RING.w + 3, d0 - 1, d1 + 1, 0x040a14, 0.72 * a);
      p.arc(x, y, R, HOLD_RING.w - 2.5, d0, d1, INK_DIM, 0.34 * a);
      const f = salvoStep01(s, i, spread.holdStartS, spread.countStepS);
      if (f > 0 && !cancelled) p.arc(x, y, R, HOLD_RING.w, d0, d0 + (d1 - d0) * f, f >= 1 ? INK_GOLD : INK_AMBER, a, f >= 1 ? a : 0.75 * a);
    }
  }

  /** 親指の左上: 押している間は本数（滑らせれば「発射やめ」）、走っている間は命中までの秒 */
  private drawCall(p: HudPen): void {
    const { v, panel } = this;
    const b = panel.torpedo!;
    const right = GAME_WIDTH - PAD_CALL.dx;
    const y = PAD_CALL.y;
    if (b.pressed && v.torpOk && v.aboard > 0) {
      if (panel.aim.cancelled) {
        p.plate(this.plate, right - this.noShot.w - 22, y - 23, this.noShot.w + 24, 46, INK_WHITE, 0.95);
        p.img(this.noShot, right - this.noShot.w / 2 - 10, y, INK_LUME, 0.95);
        return;
      }
      if (panel.aim.count === 0) return;
      const w = 58 + this.shots.w;
      p.plate(this.plate, right - w - 8, y - 28, w + 10, 56, INK_WHITE, 0.95);
      const r = p.num(NUM_XL, panel.aim.count, right - w + 6, y, INK_GOLD);
      p.img(this.shots, r + this.shots.w / 2 + 2, y + 8, INK_IVORY, 0.9);
      return;
    }
    if (v.running <= 0) return;
    // 走っている魚雷: 本数ぶんの小さい魚雷と、狙った点に着くまでの秒（撃った時に見えていた艦がいた時だけ）
    const known = !Number.isNaN(v.runLeftS) && v.runLeftS > 0;
    const w = 34 + v.running * 14 + (known ? 62 : 6);
    const x0 = right - w;
    p.plate(this.plate, x0, y - 22, w, 44, INK_WHITE, 0.9);
    for (let i = 0; i < v.running; i++) {
      const ph = 0.55 + 0.45 * Math.sin(this.t * 5 - i * 0.9);
      p.img(this.pip, x0 + 18 + i * 14, y, INK_GOLD, 0.55 + 0.45 * ph, 1.15, 0);
    }
    if (!known) return;
    const s = Math.ceil(v.runLeftS);
    const nx = x0 + 18 + v.running * 14 + 4;
    const r = p.num(NUM_L, s, nx, y, s <= 3 ? INK_GOLD : INK_IVORY);
    p.img(this.sec, r + this.sec.w / 2, y + 4, INK_LUME, 0.8);
  }

  private drawGun(p: HudPen): void {
    const { v, panel } = this;
    const b = panel.gun!;
    const x = GAME_WIDTH - PAD_GUN.dx + b.shakeX;
    const y = PAD_GUN.y;
    const k = 1 - 0.05 * b.press01;
    const loading = !Number.isNaN(v.reload01);
    p.img(this.pad56, x, y, INK_WHITE, v.gunOk ? 1 : 0.7, k);
    if (v.firing) p.img(this.glow, x, y, INK_ORANGE, 0.34 + 0.22 * Math.sin(this.t * 34), 1.25);
    const R = PAD_GUN.r - 7;
    if (v.magMax > 0) {
      p.arc(x, y, R, 4.4, 0, 360, 0x02060d, 0.7);
      if (loading) {
        p.arc(x, y, R, 4.4, 0, 360 * v.reload01, INK_AMBER, 0.95, 0.95);
        p.num(NUM_M, Math.max(1, v.reloadN), x - p.numWidth(NUM_M, v.reloadN) / 2, y + 28, INK_AMBER);
      } else {
        const f = Math.min(1, v.magLeft / v.magMax);
        const low = f <= 0.25;
        p.arc(x, y, R, 3.2, 0, 360 * f, low ? INK_AMBER : INK_LUME, low ? 1 : 0.66);
      }
    } else p.arc(x, y, R, 3, 0, 360, INK_LUME, 0.42);
    p.img(this.gun, x, y - (loading ? 7 : 1), v.firing ? 0xffe2b8 : INK_IVORY, loading ? 0.42 : v.gunOk ? 1 : 0.45, (loading ? 0.92 : 1.12) * k);
    if (b.press01 > 0.01) p.arc(x, y, PAD_GUN.r + HALO_OUT - 4, 6, 0, 360, v.firing ? INK_ORANGE : INK_LUME, 0.8 * b.press01, 0.8 * b.press01, true);
  }

  /** 扇: 3 本の線の開き方が、そのまま今の選び */
  private drawFan(p: HudPen): void {
    const b = this.panel.fan!;
    const x = GAME_WIDTH - PAD_FAN.dx;
    const y = PAD_FAN.y;
    p.plate(this.plate, x - PAD_FAN.w / 2, y - PAD_FAN.h / 2, PAD_FAN.w, PAD_FAN.h, INK_WHITE, 0.95);
    if (b.press01 > 0.01) p.plate(this.plate, x - PAD_FAN.w / 2, y - PAD_FAN.h / 2, PAD_FAN.w, PAD_FAN.h, 0xbfe0ff, b.press01);
    const i = this.panel.has.fan!.index;
    for (let j = 0; j < 3; j++) {
      const cx = x + (j - 1) * 40;
      const on = j === i;
      const open = FAN_OPEN[j]!;
      if (on) p.plate(this.plate, cx - 19, y - 17, 38, 34, 0xffe2a0, 0.8);
      for (let m = -1; m <= 1; m++) {
        const a = (m * open * Math.PI) / 180;
        p.line(cx, y + 13, cx + Math.sin(a) * 27, y + 13 - Math.cos(a) * 27, on ? 3.4 : 2.6, on ? INK_GOLD : INK_LUME, on ? 1 : 0.62, on ? 0.95 : 0.5);
      }
    }
  }
}
