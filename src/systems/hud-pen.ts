// HUD のペン（v0.13.20）: 1 枚の絵（assets/hud-atlas）の枠を、絵の束を替えずに続けて積む（systems/quad-pen の上）。印・数字・輪の帯・9 切りの板・棒。座標は論理 px（HUD）か世界の m（海の上の印）。
// 輪の帯は半径と角の始まり・終わりから毎フレーム四角を積む＝Graphics を描き直さない。何も確保しない（枠は作る時に引いておく＝frameOf）。
import { NUM_CHARS, NUM_PX } from '../config/hud-atlas-config';
import type { HudFrame } from '../assets/hud-atlas-build';
import { NUM_ADVANCE, numKey, unitKey } from '../assets/hud-glyphs';
import type { QuadSink } from './canvas-pen';
import { packTint } from './quad-pen';

const D2R = Math.PI / 180;
const NO_FRAME: HudFrame = { w: 0, h: 0, u0: 0, v0: 0, u1: 0, v1: 0 };
const COLON = NUM_CHARS.indexOf(':');
/** 9 切りの角の大きさ（論理 px）と、絵の枠の辺 */
const CUT = 12;

export class HudPen {
  private pen!: QuadSink;
  /** 全体の濃さ（掛ける） */
  alpha = 1;
  private readonly nums: HudFrame[][] = [];
  private readonly band: HudFrame;
  private readonly soft: HudFrame;
  private readonly dot: HudFrame;

  constructor(private readonly tex: unknown, private readonly frames: ReadonlyMap<string, HudFrame>) {
    NUM_PX.forEach((_, size) => this.nums.push([...NUM_CHARS].map((ch) => this.frameOf(numKey(size, ch)))));
    this.band = this.frameOf('band');
    this.soft = this.frameOf('soft');
    this.dot = this.frameOf('dot');
  }

  /** 枠を引く（作る時に 1 回。無い鍵は何も描かない枠） */
  frameOf(name: string): HudFrame {
    return this.frames.get(name) ?? NO_FRAME;
  }
  unitOf(size: number, unit: string): HudFrame {
    return this.frameOf(unitKey(size, unit));
  }

  begin(pen: QuadSink): void {
    this.pen = pen;
    this.alpha = 1;
    pen.use(this.tex);
  }
  /** 画面の px / 1 単位（海の上の印が線の太さをそろえるのに使う） */
  get scale(): number {
    return this.pen.scale;
  }

  /** 枠 1 つ（真ん中 x・y、色、濃さ、倍率、向き 度） */
  img(f: HudFrame, x: number, y: number, tint = 0xffffff, a = 1, k = 1, deg = 0): void {
    if (f.w === 0) return;
    const c = deg === 0 ? 1 : Math.cos(deg * D2R);
    const s = deg === 0 ? 0 : Math.sin(deg * D2R);
    this.pen.sprite(x, y, f.w * k, f.h * k, c, s, f.u0, f.v0, f.u1, f.v1, packTint(tint, a * this.alpha));
  }
  /** 縦横を別々に伸ばす・左右を返す（kx が負） */
  imgXY(f: HudFrame, x: number, y: number, kx: number, ky: number, tint: number, a: number, deg = 0): void {
    const c = deg === 0 ? 1 : Math.cos(deg * D2R);
    const s = deg === 0 ? 0 : Math.sin(deg * D2R);
    this.pen.sprite(x, y, f.w * kx, f.h * ky, c, s, f.u0, f.v0, f.u1, f.v1, packTint(tint, a * this.alpha));
  }
  /** 塗りの棒（左上 x・y） */
  bar(x: number, y: number, w: number, h: number, tint: number, a = 1): void {
    if (w <= 0) return;
    const f = this.dot;
    const mu = (f.u0 + f.u1) / 2;
    const mv = (f.v0 + f.v1) / 2;
    this.pen.sprite(x + w / 2, y + h / 2, w, h, 1, 0, mu, mv, mu, mv, packTint(tint, a * this.alpha));
  }
  /** 線 1 本（太さ w・縁はなめらか）。a0・a1 は両端の濃さ */
  line(x0: number, y0: number, x1: number, y1: number, w: number, tint: number, a0: number, a1 = a0, soft = false): void {
    const f = soft ? this.soft : this.band;
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (len < 1e-6) return;
    const nx = (-(y1 - y0) / len) * (w / 2);
    const ny = ((x1 - x0) / len) * (w / 2);
    const u = (f.u0 + f.u1) / 2;
    const t0 = packTint(tint, a0 * this.alpha);
    const t1 = packTint(tint, a1 * this.alpha);
    const p = this.pen;
    p.cut();
    p.row(x0 + nx, y0 + ny, u, f.v0, t0, x0 - nx, y0 - ny, u, f.v1, t0);
    p.row(x1 + nx, y1 + ny, u, f.v0, t1, x1 - nx, y1 - ny, u, f.v1, t1);
    p.cut();
  }
  /** 輪の帯: 中心・半径（帯の真ん中）・太さ・始まりと終わり（度。0＝上・時計回り）・色・両端の濃さ */
  arc(cx: number, cy: number, r: number, w: number, d0: number, d1: number, tint: number, a0 = 1, a1 = a0, soft = false): void {
    const f = soft ? this.soft : this.band;
    const span = d1 - d0;
    if (span === 0 || r <= 0) return;
    // 辺の数は円の大きさから: 弦と弧のずれが画面の約 0.4 px に収まるだけ（小さい輪は粗く・大きい輪は細かく）
    const step = Math.min(15, Math.max(2.5, 102 / Math.sqrt(Math.max(1, r * this.pen.scale))));
    const n = Math.max(1, Math.ceil(Math.abs(span) / step));
    const u = (f.u0 + f.u1) / 2;
    const ri = r - w / 2;
    const ro = r + w / 2;
    const p = this.pen;
    p.cut();
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      const d = (d0 + span * k) * D2R;
      const s = Math.sin(d);
      const c = -Math.cos(d);
      const t = packTint(tint, (a0 + (a1 - a0) * k) * this.alpha);
      p.row(cx + s * ri, cy + c * ri, u, f.v0, t, cx + s * ro, cy + c * ro, u, f.v1, t);
    }
    p.cut();
  }
  /** 9 切りの板（左上 x・y、大きさ）: f は plate・solid・edge */
  plate(f: HudFrame, x: number, y: number, w: number, h: number, tint = 0xffffff, a = 1): void {
    if (f.w === 0) return;
    const t = packTint(tint, a * this.alpha);
    const cu = ((f.u1 - f.u0) * CUT) / f.w;
    const cv = ((f.v1 - f.v0) * CUT) / f.h;
    for (let r = 0; r < 3; r++) {
      const y0 = r === 0 ? y : r === 1 ? y + CUT : y + h - CUT;
      const y1 = r === 0 ? y + CUT : r === 1 ? y + h - CUT : y + h;
      const v0 = r === 0 ? f.v0 : r === 1 ? f.v0 + cv : f.v1 - cv;
      const v1 = r === 0 ? f.v0 + cv : r === 1 ? f.v1 - cv : f.v1;
      for (let c = 0; c < 3; c++) {
        const x0 = c === 0 ? x : c === 1 ? x + CUT : x + w - CUT;
        const x1 = c === 0 ? x + CUT : c === 1 ? x + w - CUT : x + w;
        const u0 = c === 0 ? f.u0 : c === 1 ? f.u0 + cu : f.u1 - cu;
        const u1 = c === 0 ? f.u0 + cu : c === 1 ? f.u1 - cu : f.u1;
        this.pen.sprite((x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0, 1, 0, u0, v0, u1, v1, t);
      }
    }
  }

  /** 数字の幅（桁数から） */
  numWidth(size: number, n: number): number {
    return this.digits(Math.abs(n)) * NUM_PX[size]! * NUM_ADVANCE;
  }
  private digits(n: number): number {
    let d = 1;
    for (let v = Math.floor(n); v >= 10; v = Math.floor(v / 10)) d++;
    return d;
  }
  /** 整数を左端 x・真ん中 y から。戻りは右端の x */
  num(size: number, n: number, x: number, y: number, tint: number, a = 1, k = 1): number {
    const adv = NUM_PX[size]! * NUM_ADVANCE * k;
    const d = this.digits(n);
    let v = Math.floor(n);
    for (let i = d - 1; i >= 0; i--) {
      this.img(this.nums[size]![v % 10]!, x + adv * (i + 0.5), y, tint, a, k);
      v = Math.floor(v / 10);
    }
    return x + adv * d;
  }
  /** 記号 1 字（':'・'+'・'%' など。NUM_CHARS の中） */
  sign(size: number, ch: string, x: number, y: number, tint: number, a = 1): number {
    const adv = NUM_PX[size]! * NUM_ADVANCE;
    this.img(this.nums[size]![NUM_CHARS.indexOf(ch)]!, x + adv / 2, y, tint, a);
    return x + adv;
  }
  /** 秒を m:ss で。戻りは右端 */
  clock(size: number, s: number, x: number, y: number, tint: number, a = 1): number {
    const adv = NUM_PX[size]! * NUM_ADVANCE;
    let r = this.num(size, Math.floor(s / 60), x, y, tint, a);
    this.img(this.nums[size]![COLON]!, r + adv * 0.36, y, tint, a);
    r += adv * 0.72;
    r = this.num(size, Math.floor((s % 60) / 10), r, y, tint, a);
    return this.num(size, Math.floor(s) % 10, r, y, tint, a);
  }
}
