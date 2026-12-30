// 一時停止の塊の当たりの矩形（ui/pause-cluster。v0.8.5 S5・v0.13.20）: 海の上の字（輸送船・卯月）が避ける。縁の印は通り道が塊の外を回る（tests/marker-field）
import { describe, expect, it } from 'vitest';
import { CONTROL_TOGGLES, CONTROL_TOGGLE_HIT_R, PAUSE_HIT_R, controlToggleRing } from '../src/config/control-toggle-config';
import { PAUSE_CLUSTER, pauseCluster } from '../src/ui/pause-cluster';

describe('一時停止の塊', () => {
  it('塊は一時停止と今の衛星の当たりの円の外接矩形（右端は衛星の外）', () => {
    const C = PAUSE_CLUSTER;
    expect(C.rects.length).toBe(1 + CONTROL_TOGGLES.length);
    expect(C.rects[0]).toEqual({ x0: 56 - PAUSE_HIT_R, y0: 297 - PAUSE_HIT_R, x1: 56 + PAUSE_HIT_R, y1: 297 + PAUSE_HIT_R });
    const ring = controlToggleRing(CONTROL_TOGGLES.length);
    for (let i = 0; i < ring.length; i++) expect(C.rects[i + 1]!.x1).toBeCloseTo(ring[i]!.x + CONTROL_TOGGLE_HIT_R, 9);
    expect(C.right).toBeCloseTo(Math.max(...ring.map((s) => s.x)) + CONTROL_TOGGLE_HIT_R, 9);
    expect(pauseCluster(0).rects.length).toBe(1);
  });
});
