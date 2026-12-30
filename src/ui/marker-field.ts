// 画面の端の印の置き場（v0.13.20。純粋な式。tests/marker-field）: 方向を保ったまま、画面の本当の縁から内へたどって、盤・舵輪・帯・自艇・先に置いた印に掛からない最初の所に置く。
// 前の版は「上は 179〜293 px・右は 352 px」と決めた四角の縁に止めていた＝印が画面の真ん中寄りに浮き、右下の角や一時停止の塊を別々の規則で避けていた。ここは 1 つの規則で全部を避ける。
// 先に置いた物が勝つ（呼ぶ順＝大事な順: 敵 → 帰投 → 機 …）。§7: 箱は決まった数の表に書くだけ・確保しない。
import { SCREEN_H } from '../config/hud-dial-config';

/** 避ける箱の数の上限（決まった物 12 ＋ 印 16） */
const MAX = 28;
/** 画面の縁から離す px・1 回にたどる px・中心から最小の距離 */
const INSET = 6;
const STEP = 5;
const MIN_R = 110;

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

  /** 画面の中心から (sx, sy) の方へ、箱（左右 halfW・上 up・下 down）の置ける一番外の点。置いた箱は覚える */
  place(sx: number, sy: number, halfW: number, up: number, down: number): { x: number; y: number } {
    const { out, W } = this;
    const cx = W / 2;
    const cy = SCREEN_H / 2;
    const len = Math.hypot(sx, sy) || 1;
    const dx = sx / len;
    const dy = sy / len;
    const rx = dx > 0 ? (cx - INSET - halfW) / dx : dx < 0 ? (INSET + halfW - cx) / dx : Infinity;
    const ry = dy > 0 ? (cy - INSET - down) / dy : dy < 0 ? (INSET + up - cy) / dy : Infinity;
    const edge = Math.min(rx, ry);
    out.x = cx + dx * edge;
    out.y = cy + dy * edge;
    for (let r = edge; r >= MIN_R; r -= STEP) {
      const x = cx + dx * r;
      const y = cy + dy * r;
      if (!this.free(x - halfW, y - up, x + halfW, y + down)) continue;
      out.x = x;
      out.y = y;
      break;
    }
    this.keep(out.x - halfW - 4, out.y - up - 3, out.x + halfW + 4, out.y + down + 3);
    return out;
  }
}
