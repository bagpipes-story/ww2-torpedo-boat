// 右の盤の置き場（v0.13.20。config/hud-pad-config・hud-dial-config）: ユーザーの決め（魚雷は右下の角・その左に機銃・扇は魚雷の下・技能は魚雷の上）と、当たりに死んだ所が無いこと・弧と輪が隣の盤に掛からないこと。
import { describe, expect, it } from 'vitest';
import { PAD_FAN, PAD_GUN, PAD_SKILL, PAD_TORPEDO } from '../src/config/hud-dial-config';
import { FAN_STEP, HIT, ICON_PX, MAG_RING, TUBE, fanCellAt, padAt, skillSpots } from '../src/config/hud-pad-config';

// 画面の大きさを測る設定を辿るので計算したパスで読む（tests/hud-pen と同じ）
const { FanChoice } = (await import(/* @vite-ignore */ ['..', 'src', 'systems', 'fan-choice'].join('/'))) as { FanChoice: new (s: unknown, spread: unknown, d: number, c: readonly number[]) => { select(i: number): void } };

/** 米の艇の任務（識別のある us_01 など） */
const ALL = { smoke: true, lookout: true, douse: true, identify: true } as const;

describe('右の盤', () => {
  for (const W of [1280, 1304, 1344, 1576]) {
    it(`幅 ${W}: 並びと当たり`, () => {
      const spots = skillSpots(W, ALL);
      expect(spots.map((s) => [s.kind, s.y])).toEqual([['smoke', 404], ['lookout', 304], ['douse', 204], ['identify', 104]]);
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
  it('技能の段は 13 任務で同じ: 煙幕の無い艇はその段を空け、jp_03 はそこに切替。殴り込みは 煙幕・切替・見張り', () => {
    const at = (has: Parameters<typeof skillSpots>[1]): Record<string, number> => Object.fromEntries(skillSpots(1304, has).map((s) => [s.kind, s.y]));
    expect(at({ lookout: true, douse: true, identify: true })).toEqual({ lookout: 304, douse: 204, identify: 104 });
    expect(at({ switch: true, lookout: true, douse: true })).toEqual({ switch: 404, lookout: 304, douse: 204 });
    expect(at({ smoke: true, switch: true, lookout: true })).toEqual({ smoke: 404, switch: 304, lookout: 204 });
    // 空いた段は何も受けない（見張りの当たりが下へ伸びない）
    const jp = skillSpots(1304, { lookout: true, douse: true });
    expect(padAt(1304, jp, true, 1236, 404)).toBeNull();
    expect(padAt(1304, jp, true, 1236, 370)).toBeNull();
    expect(padAt(1304, jp, true, 1236, 340)).toBe('lookout');
    expect(padAt(1304, skillSpots(1304, ALL), true, 1236, 470)).toBe('smoke'); // 一番下の段だけ、魚雷の上の隙間まで
  });
  it('扇は触った 1 つになる（どの幅でも・もう選んでいる物を触っても替わらない・選びは覚える）', () => {
    const bag = new Map<string, unknown>();
    const spread = { spacingDeg: 4, holdStartS: 0.35, countStepS: 0.4 };
    const fan = new FanChoice({ registry: { get: (k: string) => bag.get(k), set: (k: string, v: unknown) => bag.set(k, v) } }, spread, 4, [3, 4, 5]);
    for (const W of [1280, 1304, 1576]) {
      const cx = W - PAD_FAN.dx;
      const tap = (x: number): number => { fan.select(fanCellAt(W, x)); return spread.spacingDeg; };
      expect([tap(cx - FAN_STEP), tap(cx - FAN_STEP), tap(cx), tap(cx + FAN_STEP), tap(cx + FAN_STEP), tap(cx - HIT.fanX), tap(cx + HIT.fanX), tap(cx + 18), tap(cx - 22)]).toEqual([3, 3, 4, 5, 5, 3, 5, 4, 3]);
    }
    expect([...bag.values()]).toEqual([3]);
    fan.select(7);
    expect(spread.spacingDeg).toBe(3);
  });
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
