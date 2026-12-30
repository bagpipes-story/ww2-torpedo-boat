// 海の上の字が HUD の下に入ったか（ui/hud-cover。v0.13.20）
import { describe, expect, it } from 'vitest';
import { HUD_COVER, hudCover } from '../src/ui/hud-cover';

describe('ui/hud-cover', () => {
  it('海の真ん中の字は掛からない・盤と舵輪と札の下は全部掛かる（どの幅でも）', () => {
    for (const W of [1280, 1304, 1344]) {
      expect(hudCover(W / 2 - 60, 300, W / 2 + 60, 330, W, 440)).toBe(0);
      expect(hudCover(W - 150, 550, W - 40, 580, W, 440)).toBe(1);
      expect(hudCover(100, 500, 240, 530, W, 440)).toBe(1);
      expect(hudCover(60, 40, 200, 70, W, 440)).toBe(1);
      expect(hudCover(W - 110, 200, W - 20, 230, W, 440)).toBe(1);
    }
  });
  it('掛かる割合は字の広さに対する割合で、隠す境は戻す境より大きい', () => {
    const W = 1304;
    const half = hudCover(W - 172 - 60, 490, W - 172 + 60, 510, W, 440);
    expect(half).toBeCloseTo(0.5, 1);
    expect(HUD_COVER.hide).toBeGreaterThan(HUD_COVER.show);
  });
});
