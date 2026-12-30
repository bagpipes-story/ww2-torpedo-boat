// 右の盤の置き場（v0.13.20。config/hud-pad-config・hud-dial-config）: ユーザーの決め（魚雷は右下の角・その左に機銃・扇は魚雷の下・技能は魚雷の上）と、当たりに死んだ所が無いこと・弧と輪が隣の盤に掛からないこと。
import { describe, expect, it } from 'vitest';
import { PAD_FAN, PAD_GUN, PAD_SKILL, PAD_TORPEDO } from '../src/config/hud-dial-config';
import { HIT, ICON_PX, MAG_RING, SKILL_ORDER, TUBE, padAt, skillSpots } from '../src/config/hud-pad-config';

const ALL = { smoke: true, switch: true, lookout: true, douse: true, identify: true } as const;

describe('右の盤', () => {
  for (const W of [1280, 1304, 1344, 1576]) {
    it(`幅 ${W}: 並びと当たり`, () => {
      const spots = skillSpots(W, ALL);
      expect(spots.map((s) => s.kind)).toEqual([...SKILL_ORDER]);
      const [tx, ty, gx, gy] = [W - PAD_TORPEDO.dx, PAD_TORPEDO.y, W - PAD_GUN.dx, PAD_GUN.y];
      expect(gx + PAD_GUN.r).toBeLessThan(tx - PAD_TORPEDO.r);
      expect(PAD_FAN.y - PAD_FAN.h / 2).toBeGreaterThan(ty + PAD_TORPEDO.r);
      expect(PAD_FAN.y + PAD_FAN.h / 2).toBeLessThanOrEqual(682); // ホームバーの帯の上
      for (const s of spots) {
        expect(s.y + PAD_SKILL.r).toBeLessThan(ty - TUBE.r - TUBE.bloom - TUBE.w / 2);
        expect(padAt(W, spots, true, s.x, s.y)).toBe(s.kind);
      }
      expect(padAt(W, spots, true, tx, ty)).toBe('torpedo');
      expect(padAt(W, spots, true, gx, gy)).toBe('gun');
      expect(padAt(W, spots, true, W - PAD_FAN.dx, PAD_FAN.y)).toBe('fan');
      // 列の中（上の盤から魚雷まで）に受け手の無い点が無い
      for (let y = spots[spots.length - 1]!.y - 40; y < 700; y += 4) expect(padAt(W, spots, true, W - 80, y)).not.toBeNull();
    });
  }
  it('発射管の弧（2・4・6 本）は扇の側へ回り込まず、弾倉の輪とも重ならない', () => {
    const gap = Math.hypot(PAD_GUN.dx - PAD_TORPEDO.dx, PAD_GUN.y - PAD_TORPEDO.y);
    expect(TUBE.r + TUBE.bloom + TUBE.w / 2 + MAG_RING.r + MAG_RING.w / 2).toBeLessThan(gap + 1);
    for (const n of [2, 4, 6]) {
      const half = ((n - 1) / 2) * TUBE.stepDeg + TUBE.half;
      expect(TUBE.midDeg - half).toBeGreaterThan(-115);
      expect(TUBE.midDeg + half).toBeLessThan(45);
    }
    expect(TUBE.half * 2).toBeLessThan(TUBE.stepDeg);
  });
  it('印は盤の中に収まる大きさ・当たりは 44 pt（81 px）より狭くない', () => {
    for (const k of ['smoke', 'lookout', 'douse', 'identify', 'swap']) expect(ICON_PX[k]!).toBeLessThan(PAD_SKILL.r * 1.2);
    expect(HIT.gun * 2).toBeGreaterThanOrEqual(81);
    expect(HIT.columnX).toBeGreaterThanOrEqual(81);
    expect(PAD_SKILL.pitch).toBeGreaterThanOrEqual(81);
  });
});
