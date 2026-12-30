// 一時停止の塊（一時停止と、その周りの丸＝config/control-toggle-config の controlToggleRing）の当たりの矩形。海の上の字（輸送船・卯月＝systems/world-landing）が避ける。
// 縁の印は通り道そのものが塊の外を回る（v0.13.20 の ui/marker-rim）＝前の版の「塊から右へずらす」はやめた。Phaser 非依存・作る時に 1 回。
import { CONTROL_TOGGLES, CONTROL_TOGGLE_HIT_R, CONTROL_TOGGLE_PAUSE_X, CONTROL_TOGGLE_PAUSE_Y, PAUSE_HIT_R, controlToggleRing } from '../config/control-toggle-config';
import type { ScreenRect } from './landing-markers';

/** 塊の矩形（一時停止の当たりの円・衛星の当たりの円の外接矩形）と、その右端 */
export interface PauseCluster {
  readonly rects: readonly ScreenRect[];
  readonly right: number;
}

/** 一時停止と n 個の衛星（既定は今の並び CONTROL_TOGGLES の数）の塊。作る時に 1 回 */
export function pauseCluster(n: number = CONTROL_TOGGLES.length): PauseCluster {
  const rects: ScreenRect[] = [{ x0: CONTROL_TOGGLE_PAUSE_X - PAUSE_HIT_R, y0: CONTROL_TOGGLE_PAUSE_Y - PAUSE_HIT_R, x1: CONTROL_TOGGLE_PAUSE_X + PAUSE_HIT_R, y1: CONTROL_TOGGLE_PAUSE_Y + PAUSE_HIT_R }];
  for (const s of controlToggleRing(n)) rects.push({ x0: s.x - CONTROL_TOGGLE_HIT_R, y0: s.y - CONTROL_TOGGLE_HIT_R, x1: s.x + CONTROL_TOGGLE_HIT_R, y1: s.y + CONTROL_TOGGLE_HIT_R });
  let right = -Infinity;
  for (const r of rects) right = Math.max(right, r.x1);
  return { rects, right };
}
/** 今の並びの塊（v0.13.18 から、どの任務と殴り込みの印もこれを避ける＝丸が一時停止の上と下にも並んだ） */
export const PAUSE_CLUSTER: PauseCluster = pauseCluster();
