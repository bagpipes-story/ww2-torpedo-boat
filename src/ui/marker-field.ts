// 画面の端の印の置き場（v0.13.20。純粋な式。tests/marker-field）: 画面の本当の縁に、盤・舵輪・帯・自艇・先に置いた印に掛からないように置く（縁から少し内 → 縁に沿って横 → 方向を保って内へ、の順に探す）。
// 前の版は「上は 179〜293 px・右は 352 px」と決めた四角の縁に止めていた＝印が画面の真ん中寄りに浮き、右下の角や一時停止の塊を別々の規則で避けていた。ここは 1 つの規則で全部を避ける。
// 先に置いた物が勝つ（呼ぶ順＝大事な順: 敵 → 帰投 → 機 …）。§7: 箱は決まった数の表に書くだけ・確保しない。
import { SCREEN_H } from '../config/hud-dial-config';

/** 避ける箱の数の上限（決まった物 12 ＋ 印 16） */
const MAX = 28;
/** 画面の縁から離す px・1 回にたどる px・中心から最小の距離 */
const INSET = 6;
const STEP = 5;
const MIN_R = 110;
/** 縁からこの px の内なら「縁に居る」・横へずらす 1 段の角と段の数 */
const SHALLOW = 60;
const SLIDE_RAD = (5 * Math.PI) / 180;
const SLIDES = 7;

/** 印 1 つの今の置き場（印が 1 つずつ持つ）。場所が大きく替わる時は HOLD コマ待つ＝近い 2 つの場所を行き来してちらつかない */
export interface MarkerSlot { on: boolean; x: number; y: number; wait: number }
export const createMarkerSlot = (): MarkerSlot => ({ on: false, x: 0, y: 0, wait: 0 });
const JUMP = 40;
const HOLD = 20;
const NEAR_COS = Math.cos((38 * Math.PI) / 180);

export class MarkerField {
  /** 置いた点（place の戻り。書き換えて使い回す） */
  readonly out = { x: 0, y: 0 };
  private readonly x0 = new Float32Array(MAX);
  private readonly y0 = new Float32Array(MAX);
  private readonly x1 = new Float32Array(MAX);
  private readonly y1 = new Float32Array(MAX);
  private n = 0;

  constructor(private readonly W: number) {}

  /** 毎フレームの始め: 箱を空にする */
  begin(): void {
    this.n = 0;
  }
  /** 避ける箱 */
  keep(x0: number, y0: number, x1: number, y1: number): void {
    if (this.n >= MAX) return;
    const i = this.n++;
    this.x0[i] = x0;
    this.y0[i] = y0;
    this.x1[i] = x1;
    this.y1[i] = y1;
  }
  private free(x0: number, y0: number, x1: number, y1: number): boolean {
    for (let i = 0; i < this.n; i++) if (x0 < this.x1[i]! && x1 > this.x0[i]! && y0 < this.y1[i]! && y1 > this.y0[i]!) return false;
    return true;
  }

  /**
   * 画面の中心から (sx, sy) の方へ、箱（左右 halfW・上 up・下 down）の置き場を決めて覚える:
   * ① その方向の縁から少しだけ内へ ② 縁に沿って少し横へずらす（矢印は本当の方向を指したまま）③ その方向を中心の近くまでたどる。どこも空いていなければ縁
   */
  place(sx: number, sy: number, halfW: number, up: number, down: number, slot?: MarkerSlot): { x: number; y: number } {
    const base = Math.atan2(sy, sx);
    if (!this.seek(base, halfW, up, down, SHALLOW, SLIDES) && !this.seek(base, halfW, up, down, Infinity, SLIDES * 2)) this.edge(base, halfW, up, down);
    const { out } = this;
    if (slot) {
      const far = slot.on && Math.abs(out.x - slot.x) + Math.abs(out.y - slot.y) > JUMP;
      if (far && slot.wait < HOLD && this.near(base, slot) && this.free(slot.x - halfW, slot.y - up, slot.x + halfW, slot.y + down)) {
        slot.wait++;
        out.x = slot.x;
        out.y = slot.y;
      } else {
        slot.on = true;
        slot.wait = 0;
        slot.x = out.x;
        slot.y = out.y;
      }
    }
    this.keep(out.x - halfW - 4, out.y - up - 3, out.x + halfW + 4, out.y + down + 3);
    return out;
  }

  /** 前の場所が、まだ本当の方向の側（NEAR_COS の角の内）にあるか */
  private near(base: number, slot: MarkerSlot): boolean {
    const dx = slot.x - this.W / 2;
    const dy = slot.y - SCREEN_H / 2;
    return dx * Math.cos(base) + dy * Math.sin(base) > NEAR_COS * Math.hypot(dx, dy);
  }

  /** その方向、だめなら左右へ少しずつ回した方向で、縁から depth px まで */
  private seek(base: number, halfW: number, up: number, down: number, depth: number, slides: number): boolean {
    if (this.march(base, halfW, up, down, depth)) return true;
    for (let k = 1; k <= slides; k++) if (this.march(base + k * SLIDE_RAD, halfW, up, down, depth) || this.march(base - k * SLIDE_RAD, halfW, up, down, depth)) return true;
    return false;
  }

  /** 向き a の縁の点を out へ。戻りは中心からの距離 */
  private edge(a: number, halfW: number, up: number, down: number): number {
    const cx = this.W / 2;
    const cy = SCREEN_H / 2;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const rx = dx > 0 ? (cx - INSET - halfW) / dx : dx < 0 ? (INSET + halfW - cx) / dx : Infinity;
    const ry = dy > 0 ? (cy - INSET - down) / dy : dy < 0 ? (INSET + up - cy) / dy : Infinity;
    const r = Math.min(rx, ry);
    this.out.x = cx + dx * r;
    this.out.y = cy + dy * r;
    return r;
  }

  /** 縁から depth px まで内へたどり、空いた最初の所を out に。無ければ false */
  private march(a: number, halfW: number, up: number, down: number, depth: number): boolean {
    const edge = this.edge(a, halfW, up, down);
    const x0 = this.out.x;
    const y0 = this.out.y;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    for (let d = 0; d <= depth && edge - d >= MIN_R; d += STEP) {
      const x = x0 - dx * d;
      const y = y0 - dy * d;
      if (!this.free(x - halfW, y - up, x + halfW, y + down)) continue;
      this.out.x = x;
      this.out.y = y;
      return true;
    }
    return false;
  }
}
