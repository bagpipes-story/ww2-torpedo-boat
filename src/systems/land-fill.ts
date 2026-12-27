// 陸の塗りを 1 つの Graphics に記録する（起動時 1 回・毎フレーム触らない）: 縁の内は濃い四角と浜の線、縁の外と陸の奥は外の海と同じように溶ける四角（assets/land-beyond）。南の岸・屋我地島・海峡の両岸が同じ物を使う。
// 溶ける四角は WebGL の四隅の色（Canvas の描画では濃いまま続く）。
import type Phaser from 'phaser';
import { landCells } from '../assets/land-beyond';
import { COAST_LAND_COLOR, COAST_LINE_COLOR, COAST_LINE_WIDTH } from '../config/hunt-config';
import { LAND_BEYOND } from '../config/sea-art-config';

/** 陸の区間 x0〜x1（海域の縁の外に出ている側は、外へ続いて溶ける）。y は岸の線・sign は陸の側（南の岸 1・北の岸 −1） */
export function drawLand(g: Phaser.GameObjects.Graphics, x0: number, x1: number, width: number, y: number, sign: 1 | -1): void {
  const D = LAND_BEYOND.depthM;
  const [a, b] = [Math.max(0, x0), Math.min(width, x1)];
  const C = COAST_LAND_COLOR;
  g.fillStyle(C, 1);
  if (b > a) g.fillRect(a, sign > 0 ? y : y - D, b - a, D);
  for (const c of landCells(x0, x1, width)) {
    const [nl, nr, fl, fr] = c.a;
    if (sign > 0) g.fillGradientStyle(C, C, C, C, nl, nr, fl, fr);
    else g.fillGradientStyle(C, C, C, C, fl, fr, nl, nr);
    g.fillRect(c.x, sign > 0 ? y + c.d : y - c.d - c.h, c.w, c.h);
  }
  g.lineStyle(COAST_LINE_WIDTH, COAST_LINE_COLOR, 1);
  if (b > a) g.lineBetween(a, y, b, y);
}
