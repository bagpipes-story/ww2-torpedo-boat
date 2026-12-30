// 親指の外の「あと N 秒」の札（v0.13.20）: 機銃の交換と、断った煙幕。右端 x・真ん中 y から左へ置く。確保しない。
import { NUM_XL } from '../config/hud-atlas-config';
import { INK_LUME, INK_WHITE } from '../config/hud-ink-config';
import type { HudFrame } from '../assets/hud-atlas-build';
import type { HudPen } from '../systems/hud-pen';

const CALL_H = 56;

export function drawSecondsCall(p: HudPen, plate: HudFrame, sec: HudFrame, right: number, y: number, n: number, tint: number, a: number): void {
  const num = p.numWidth(NUM_XL, n);
  const w = num + sec.w + 22;
  p.plate(plate, right - w, y - CALL_H / 2, w, CALL_H, INK_WHITE, a);
  const x = p.num(NUM_XL, n, right - w + 10, y, tint, a);
  p.img(sec, x + sec.w / 2 + 1, y + 9, INK_LUME, 0.85 * a);
}
