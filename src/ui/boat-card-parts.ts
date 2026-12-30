// 艇の札の升の部品（v0.13.20。ui/boat-card*）: 題・細い帯・変わってから明るい時計。大きさと色の決めは一時停止の画面の升（ui/pause-parts の pauseCells・pauseBar）と同じ。
import { CARD_QUIET } from '../config/hud-card-config';
import { INK_DIM, INK_WHITE } from '../config/hud-ink-config';
import type { HudFrame } from '../assets/hud-atlas-build';
import type { HudPen } from '../systems/hud-pen';

/** 升の題（左端 x・真ん中 y。枠は字の左右に 4 px の余白） */
export function cardCap(p: HudPen, f: HudFrame, x: number, y: number, tint: number, a: number, k = 1): number {
  p.img(f, x + (f.w * k) / 2 - 4 * k, y, tint, a, k);
  return x + (f.w - 8) * k;
}
/** 細い帯（地・中身）。一時停止の帯と同じ地の色 */
export function cardBar(p: HudPen, x: number, y: number, w: number, h: number, f01: number, tint: number, a: number, ghost01 = 0): void {
  p.bar(x - 1, y - 1, w + 2, h + 2, 0x02060d, 0.7);
  p.bar(x, y, w, h, 0x24384c, 0.95);
  if (ghost01 > f01) p.bar(x, y, w * Math.min(1, ghost01), h, INK_WHITE, 0.9);
  p.bar(x, y, w * Math.max(0, Math.min(1, f01)), h, tint, a);
}

/** 数の代わりの横棒（今は当てはまる数が無い）。左端 x・数の真ん中 y */
export function cardDash(p: HudPen, x: number, y: number): void {
  p.bar(x + 1, y - 1, 22, 3, INK_DIM, 0.55);
}

/** 数が変わってから明るい秒（減っていく） */
export class Bright {
  private s = 0;
  private last = NaN;
  /** v が前と違えば seconds の間だけ明るい。最初の 1 回は光らない */
  step(v: number, dt: number, seconds: number): void {
    if (v !== this.last && !Number.isNaN(this.last)) this.s = seconds;
    this.last = v;
    this.s = Math.max(0, this.s - dt);
  }
  forget(): void {
    this.last = NaN;
  }
  /** 0（静か）〜1（明るい。最後の 0.5 秒で引く） */
  get on01(): number {
    return Math.min(1, this.s / 0.5);
  }
  /** 数の濃さ */
  get a(): number {
    return CARD_QUIET + (1 - CARD_QUIET) * this.on01;
  }
}
