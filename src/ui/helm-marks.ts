// 舵輪の縁のすぐ内の、物の来る方位の印（v0.13.20。ui/helm-face が持つ）: 帰投 青い点・見えている敵 赤い菱形・機 赤い十字・レーダー 緑の点。小さいので絵は入れない（色と形だけ）。「帰れ」の間だけ大きい青い家。
// 近い方位に重なる印は内へ 1 段、つまみ（親指）に隠れる印は輪の外へよける。帰投がいちばん上＝隠れない。
import { BEZEL_R, DIAL_MARK, DIAL_STATE_R, DIAL_X, DIAL_Y } from '../config/hud-dial-config';
import { INK_BLUE, INK_RADAR, INK_RED } from '../config/hud-ink-config';
import type { HudFrame } from '../assets/hud-atlas-build';
import type { HudView } from '../core/hud-view';
import { wrapDeg180 } from '../core/units';
import type { HudPen } from '../systems/hud-pen';
import type { VirtualStick } from '../systems/virtual-stick';

const D2R = Math.PI / 180;
/** 隣の印との間・つまみの縁との間・いちばん外の輪との間 px */
const GAP = 3;
const KNOB_R = 32;
/** 動く速さ（1 秒あたり）・下はビルド番号に掛からない y まで */
const EASE = 11;
const MAX_Y = 688;
/** 大事な順（帰投がいちばん先に場所を取る） */
const HOME = 0;
const SHIP = 1;
const PLANE = 2;
const RADAR = 3;
const COUNT = 4;

export const dialX = (deg: number, r: number): number => DIAL_X + Math.sin(deg * D2R) * r;
export const dialY = (deg: number, r: number): number => DIAL_Y - Math.cos(deg * D2R) * r;

export class HelmMarks {
  private readonly glow: HudFrame;
  private readonly lamp: HudFrame;
  private readonly house: HudFrame;
  private readonly marks: readonly HudFrame[];
  /** 方位・置いた半径（0 は出さない）・今の半径（なめらかに追う） */
  private readonly deg = new Float64Array(COUNT);
  private readonly r = new Float64Array(COUNT);
  private readonly now = new Float64Array(COUNT);
  t = 0;

  constructor(pen: HudPen, private readonly v: HudView, private readonly stick: VirtualStick) {
    this.glow = pen.frameOf('glow');
    this.lamp = pen.frameOf('lamp44');
    this.house = pen.frameOf('home');
    this.marks = [pen.frameOf('mDot'), pen.frameOf('mDiamond'), pen.frameOf('mCross'), pen.frameOf('mDot')];
  }

  /** 印の半分の大きさ */
  private half(i: number): number {
    return i === HOME && this.v.goHome ? DIAL_MARK.home : DIAL_MARK.small;
  }

  tick(dt: number): void {
    const { v, deg, r, now } = this;
    const e = Math.min(1, dt * EASE);
    for (let i = 0; i < COUNT; i++) {
      const d = i === HOME ? v.homeDeg : i === SHIP ? v.enemyDeg : i === PLANE ? v.planeDeg : v.radarDeg;
      const was = r[i]!;
      deg[i] = d;
      r[i] = Number.isNaN(d) ? 0 : this.place(i, d);
      if (r[i] === 0) continue;
      now[i] = was === 0 ? r[i]! : now[i]! + (r[i]! - now[i]!) * e;
    }
  }

  private place(i: number, d: number): number {
    const { stick } = this;
    const h = this.half(i);
    let q = BEZEL_R.in - DIAL_MARK.gap - h;
    for (let j = 0; j < i; j++) if (this.near(j, d, h, q) && this.r[j]! < BEZEL_R.in && Math.abs(this.r[j]! - q) < h + this.half(j)) q = this.r[j]! - h - this.half(j) - GAP;
    const clear = KNOB_R + h + GAP;
    if (Math.hypot(dialX(d, q) - stick.knobX, dialY(d, q) - stick.knobY) >= clear) return q;
    // つまみの外の縁に接する所（その方位の線の上）
    const s = Math.sin(d * D2R);
    const c = -Math.cos(d * D2R);
    const along = (stick.knobX - DIAL_X) * s + (stick.knobY - DIAL_Y) * c;
    const side = (stick.knobX - DIAL_X) * c - (stick.knobY - DIAL_Y) * s;
    const out = DIAL_STATE_R + 2.4 + GAP + h;
    q = Math.max(out, along + Math.sqrt(Math.max(0, clear * clear - side * side)));
    for (let j = 0; j < i; j++) if (this.r[j]! > BEZEL_R.out && this.near(j, d, h, q)) q = Math.max(q, this.r[j]! + this.half(j) + h + GAP);
    return c > 0 ? Math.min(q, (MAX_Y - DIAL_Y) / c) : q;
  }
  /** 先に置いた印 j と、半径 q で重なる角の内か */
  private near(j: number, d: number, h: number, q: number): boolean {
    return this.r[j] !== 0 && Math.abs(wrapDeg180(d - this.deg[j]!)) * D2R * q < h + this.half(j) + GAP;
  }

  /** その方位のそばに、輪の中の印がある（内向きの矢印を重ねない） */
  marked(d: number, within: number): boolean {
    for (let i = 0; i < COUNT; i++) if (this.r[i] !== 0 && this.now[i]! < BEZEL_R.in && Math.abs(wrapDeg180(d - this.deg[i]!)) < within) return true;
    return false;
  }

  /** 大事さの逆の順に描く＝帰投がいちばん上 */
  draw(p: HudPen): void {
    this.plain(p, RADAR, INK_RADAR);
    this.plain(p, PLANE, INK_RED);
    this.plain(p, SHIP, INK_RED);
    if (!this.v.goHome || this.r[HOME] === 0) return this.plain(p, HOME, INK_BLUE);
    // 帰れ: 青く塗った台に濃い家＝縁の中でいちばん明るい
    const x = dialX(this.v.homeDeg, this.now[HOME]!);
    const y = dialY(this.v.homeDeg, this.now[HOME]!);
    p.img(this.glow, x, y, INK_BLUE, 0.7 + 0.2 * Math.sin(this.t * 4), 0.86);
    p.img(this.lamp, x, y, INK_BLUE, 1, 0.3);
    p.img(this.house, x, y, 0x0a1a2c, 1, 0.38);
  }
  private plain(p: HudPen, i: number, ink: number): void {
    if (this.r[i] !== 0) p.img(this.marks[i]!, dialX(this.deg[i]!, this.now[i]!), dialY(this.deg[i]!, this.now[i]!), ink);
  }
}
