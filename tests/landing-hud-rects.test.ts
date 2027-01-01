// 海の上の輸送船・卯月の字と ▼「雷撃」が重なってはいけない HUD の矩形（ui/landing-markers の landingHudRects・landingCaretRects・boxHitsRects。v0.6.9 S6b・v0.13.20 の置き方）:
// 上の 2 行・左上の札・魚雷と機銃・技能の列・舵輪をどれも含むこと、jp_04 にある段だけ塞ぐこと、辺と pad の扱い。tests/landing-markers.test.ts（300 行を超えた）から分けた。
import { describe, expect, it } from 'vitest';
import { DIAL_X, DIAL_Y, PAD_FAN, PAD_GUN, PAD_SKILL, PAD_TORPEDO } from '../src/config/hud-dial-config';
import { CARD } from '../src/config/hud-card-config';
import { skillSpots } from '../src/config/hud-pad-config';
import { TOP_LINE } from '../src/config/hud-sea-config';
import { boxHitsRects, landingCaretRects, landingHudRects } from '../src/ui/landing-markers';

type B = { x0: number; y0: number; x1: number; y1: number };
const covered = (rs: readonly B[], b: B): boolean => rs.some((r) => r.x0 <= b.x0 && r.y0 <= b.y0 && r.x1 >= b.x1 && r.y1 >= b.y1);
const circle = (x: number, y: number, r: number): B => ({ x0: x - r, y0: y - r, x1: x + r, y1: y + r });

describe('HUD に重ねない（landingHudRects・boxHitsRects。S6a-fix の報告: 画面の上に来た輸送船の字が 2・3 行目とビルド番号に重なった）', () => {
  it('上の 2 行・左上の札・舵輪・魚雷・機銃・扇・技能の盤をどれも含み、海の真ん中は空いている', () => {
    for (const W of [1280, 1304, 1560]) for (const has of [{ smoke: true, identify: true }, { smoke: false, identify: false }]) {
      const rs = landingHudRects(W, has);
      const boxes: Record<string, B> = {
        task: { x0: 380, y0: TOP_LINE.y, x1: W - 160, y1: TOP_LINE.y + 24 }, line: { x0: 380, y0: TOP_LINE.y2, x1: W - 160, y1: TOP_LINE.y2 + TOP_LINE.rowPx }, card: { x0: CARD.x, y0: CARD.y, x1: CARD.x + CARD.w, y1: CARD.y + CARD.h },
        dial: circle(DIAL_X, DIAL_Y, 134), torpedo: circle(W - PAD_TORPEDO.dx, PAD_TORPEDO.y, 80), gun: circle(W - PAD_GUN.dx, PAD_GUN.y, 70), fan: { x0: W - PAD_FAN.dx - 64, y0: PAD_FAN.y - 20, x1: W - PAD_FAN.dx + 64, y1: PAD_FAN.y + 20 },
      };
      const spots = skillSpots(W, { ...has, lookout: true, douse: true });
      expect(spots.length).toBe(has.smoke ? 4 : 2);
      for (const q of spots) boxes[q.kind] = circle(q.x, q.y, PAD_SKILL.r);
      for (const [k, b] of Object.entries(boxes)) expect(covered(rs, b), `${W} ${k}`).toBe(true);
      expect(boxHitsRects(600, -300, 700, -250, rs, 0)).toBe(true); // 上の外に出た字も「重なる」＝船体の下へ
      expect(boxHitsRects(W / 2 - 80, 200, W / 2 + 80, 420, rs, 0)).toBe(false);
      expect(boxHitsRects(W - 78, 104, W - 58, 124, rs, 0)).toBe(has.identify); // 無い段（識別は 104）の海には字を出せる
      expect(rs.slice(0, 4)).toEqual(landingCaretRects(W, has)); // ▼ は舵輪の上には出せる
    }
  });
  it('boxHitsRects: 辺が触れるだけは重ならない、pad px 広げれば重なる（置き場所の行き来を止める余分の空き）', () => {
    const rs = [{ x0: 100, y0: 100, x1: 200, y1: 200 }];
    expect(boxHitsRects(0, 0, 100, 100, rs, 0)).toBe(false);
    expect(boxHitsRects(0, 0, 101, 101, rs, 0)).toBe(true);
    expect(boxHitsRects(0, 0, 90, 90, rs, 10)).toBe(false);
    expect(boxHitsRects(0, 0, 91, 91, rs, 10)).toBe(true);
    expect(boxHitsRects(210, 150, 260, 160, rs, 0)).toBe(false);
    expect(boxHitsRects(210, 150, 260, 160, [], 100)).toBe(false);
  });
});
