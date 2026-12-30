// 一時停止のまわりの丸（config/control-toggle-config の controlToggleRing）: v0.8.3 IP1 の「静音」「倍速」に、v0.13.18 で「拡大」（上）と「全景」（下）を足して C の字の 1 つの円に
// （ユーザーの指示 2026-11-23「一時停止も少し小さくしたり、添付の赤線のように配置すれば可能」・要望 2026-12-30）。衛星の大きさと一時停止の値の照らし合わせ、4 つの位置（上下対称）、
// その当たりの円が論理幅 1280〜1584 で画面の左半分に収まり、一時停止の当たり（円 R37.8）・互いと 12 px 以上離れ、計器・スティック・ビルド番号・2・3 行目・速力の表示・
// 右のパネルの当たりに 12 px 以上離れること（燃料計の下だけは、丸の絵から 10 px。当たりの円は燃料計に触れない）。固定の箱は tests/hud-layout の fixedBoxes の写し。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CONTROL_TOGGLES, CONTROL_TOGGLE_HIT_R, CONTROL_TOGGLE_PAUSE_R, CONTROL_TOGGLE_PAUSE_X, CONTROL_TOGGLE_PAUSE_Y, CONTROL_TOGGLE_R, CONTROL_TOGGLE_SCALE, PAUSE_HIT_R, CONTROL_TOGGLE_LONG_MS, TIME_BOOST_FACTOR, TIME_BOOST_LONG_FACTOR, controlToggleRing } from '../src/config/control-toggle-config';
import { HIT_PAD, MIN_HIT, R_SKILL, panelLayout, speedHudRightX, type PanelCircle, type PanelRect } from '../src/config/hud-layout-config';

const WIDTHS = [1280, 1344, 1560, 1584];
/** 円（中心と半径）と箱の間（重なれば負） */
const circleGap = (x: number, y: number, r: number, b: PanelRect): number => Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.y0 - y, 0, y - b.y1)) - r;
const hitBox = (c: PanelCircle): PanelRect => ({ x0: c.x - c.r - HIT_PAD, y0: c.y - c.r - HIT_PAD, x1: c.x + c.r + HIT_PAD, y1: c.y + c.r + HIT_PAD });
/** tests/hud-layout の fixedBoxes の写し（一時停止を除く。機関の表示も入れる） */
function fixedBoxes(W: number): Record<string, PanelRect> {
  const sp = speedHudRightX(W);
  return {
    fps: { x0: 24, y0: 24, x1: 100, y1: 46 },
    clock: { x0: 24, y0: 50, x1: 208, y1: 74 },
    hp: { x0: 24, y0: 82, x1: 342, y1: 126 },
    fuel: { x0: 24, y0: 126, x1: 342, y1: 166 },
    stickGrab: { x0: 31, y0: 403, x1: 317, y1: 689 },
    buildLabel: { x0: W / 2 - 813 / 2, y0: 24, x1: W / 2 + 813 / 2, y1: 46 },
    line2: { x0: 220, y0: 50, x1: W - 220, y1: 76 },
    line3: { x0: W / 2 - 300, y0: 80, x1: W / 2 + 300, y1: 104 },
    speedHud: { x0: sp - 240, y0: 552, x1: sp, y1: 696 },
  };
}

describe('一時停止のまわりの丸（controlToggleRing）', () => {
  it('一時停止の値（ui-config と照らし合わせ）・衛星の大きさ（0.58 倍 R27.84・当たり R40.5＝直径 81）・4 つの位置（真上から右を回って真下まで）・並び', () => {
    const ui = readFileSync('src/config/ui-config.ts', 'utf8');
    const num = (re: RegExp): number => Number(re.exec(ui)?.[1]);
    const R48 = num(/ROUND_BUTTON_RADIUS = (\d+);/);
    expect([num(/PAUSE_BUTTON_Y = (\d+);/), R48 * num(/PAUSE_BUTTON_SIZE_SCALE = (\d+) \/ \d+;/) / num(/PAUSE_BUTTON_SIZE_SCALE = \d+ \/ (\d+);/), 24 + CONTROL_TOGGLE_PAUSE_R]).toEqual([CONTROL_TOGGLE_PAUSE_Y, CONTROL_TOGGLE_PAUSE_R, CONTROL_TOGGLE_PAUSE_X]);
    expect(R48 * CONTROL_TOGGLE_SCALE).toBeCloseTo(CONTROL_TOGGLE_R, 12);
    expect(2 * CONTROL_TOGGLE_HIT_R).toBe(MIN_HIT);
    expect(PAUSE_HIT_R).toBeGreaterThan(CONTROL_TOGGLE_PAUSE_R); // 当たりは丸より大きい円
    const r1 = (v: number): number => Math.round(v * 10) / 10;
    expect(controlToggleRing(4).map((p) => [r1(p.x), r1(p.y), p.deg])).toEqual([[56, 204, -90], [136.5, 250.5, -30], [136.5, 343.5, 30], [56, 390, 90]]);
    expect(controlToggleRing(1).map((p) => [p.x, p.y])).toEqual([[149, 297]]);
    expect(() => controlToggleRing(5)).toThrow(); // 5 個目は 1 つの円に入らない（左は画面の縁）
    expect(CONTROL_TOGGLES.map((d) => [d.kind, d.labels.off, d.labels.on, d.flag, d.pack])).toEqual([
      ['zoom', '拡大', '拡大', 'zoomOn', undefined], ['silent', '静音', '静音', 'silentOn', undefined], ['fast', '倍速', '倍速\n2×', 'fastOn', 'long'], ['pano', '全景', '全景', 'panoOn', 'tap'],
    ]);
    expect([CONTROL_TOGGLES[2]!.labels.long, TIME_BOOST_FACTOR, TIME_BOOST_LONG_FACTOR]).toEqual(['倍速\n3×', 2, 3]);
    expect(CONTROL_TOGGLE_LONG_MS).toBeGreaterThanOrEqual(400); // ふつうの押し（200 ms ほど）を長押しと取らない
  });

  it.each(WIDTHS)('W %i: 4 つの当たりの円は画面の左半分に収まり、一時停止の当たり・互いと 12 px 以上、固定の箱と右のパネルの当たりと 12 px 以上離れる', (W) => {
    const fb = fixedBoxes(W);
    const panel: PanelRect[] = [];
    for (const has of [{ smoke: true, identify: true }, { smoke: false, identify: false, switch: true }]) {
      const L = panelLayout(W, has);
      panel.push(hitBox(L.torpedo), hitBox(L.gun), L.spread.hit, ...L.skills.map((s) => hitBox({ x: s.x, y: s.y, r: R_SKILL })));
    }
    const h = CONTROL_TOGGLE_HIT_R;
    for (const n of [CONTROL_TOGGLES.length]) {
      const ps = controlToggleRing(n);
      expect(ps.length).toBe(n);
      for (const [i, p] of ps.entries()) {
        expect(p.x - h > 0 && p.x + h < W / 2 && p.y - h > 0 && p.x >= CONTROL_TOGGLE_PAUSE_X - 1e-9, `${n}:${i} 画面`).toBe(true);
        expect(Math.hypot(p.x - CONTROL_TOGGLE_PAUSE_X, p.y - CONTROL_TOGGLE_PAUSE_Y) - h - PAUSE_HIT_R, `${n}:${i} 一時停止`).toBeGreaterThanOrEqual(12 - 1e-9);
        for (let j = 0; j < i; j++) expect(Math.hypot(p.x - ps[j]!.x, p.y - ps[j]!.y) - 2 * h, `${n}:${i}×${j}`).toBeGreaterThanOrEqual(12 - 1e-9);
        for (const [k, b] of Object.entries(fb)) {
          // 燃料計は当たりを持たない（押し間違えない）ので、丸の絵から 10 px。スティックの台座の当たりは円（中心 174, 546・R 143）
          const gap = k === 'fuel' ? Math.min(circleGap(p.x, p.y, CONTROL_TOGGLE_R, b) + 2, circleGap(p.x, p.y, h, b) + 14.5) : k === 'stickGrab' ? Math.hypot(p.x - 174, p.y - 546) - 143 - h : circleGap(p.x, p.y, h, b);
          expect(gap, `${n}:${i} × ${k}`).toBeGreaterThanOrEqual(12 - 1e-9);
        }
        for (const r of panel) expect(circleGap(p.x, p.y, h, r)).toBeGreaterThan(12);
      }
    }
  });
});
