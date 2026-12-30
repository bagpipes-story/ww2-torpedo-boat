// 一時停止のまわりの丸（config/control-toggle-config の controlToggleRing）: v0.8.3 IP1 の「静音」「倍速」に、v0.13.18 で「拡大」（上）と「全景」（下）を足して C の字の 1 つの円に
// （ユーザーの指示 2026-11-23「一時停止も少し小さくしたり、添付の赤線のように配置すれば可能」・要望 2026-12-30）。衛星の大きさと一時停止の値の照らし合わせ、4 つの位置（上下対称）、
// 丸の絵が互い・一時停止と 10 px 以上離れること。v0.13.18 IP1（ユーザーの感想 2026-12-30「4つの丸はもう少し一時停止に近づけてもらったほうが見た目の収まりがよいです。」）で円の半径を 93 → 72 にし、
// 当たりは一時停止のまわりの扇（controlToggleAt）に: どこを押しても一番近い丸が 1 つだけ受け、広さは直径 81 の円より狭くない。扇が左上の艇の札と舵輪に
// 掛からないこと（v0.13.20）。右の盤の置き方は tests/hud-pads。
import { describe, expect, it } from 'vitest';
import { CONTROL_TOGGLES, CONTROL_TOGGLE_HIT_R, CONTROL_TOGGLE_PAUSE_R, CONTROL_TOGGLE_PAUSE_X, CONTROL_TOGGLE_PAUSE_Y, CONTROL_TOGGLE_R, PAUSE_HIT_R, CONTROL_TOGGLE_LONG_MS, TIME_BOOST_FACTOR, TIME_BOOST_LONG_FACTOR, controlToggleAt, controlToggleRing } from '../src/config/control-toggle-config';
import { CARD, CARD_BADGE } from '../src/config/hud-card-config';
import { BEZEL_R, DIAL_X, DIAL_Y } from '../src/config/hud-dial-config';


describe('一時停止のまわりの丸（controlToggleRing）', () => {
  it('一時停止の値・衛星の大きさ（0.58 倍 R27.84）・4 つの位置（真上から右を回って真下まで）・並び', () => {
    expect([CONTROL_TOGGLE_PAUSE_X, CONTROL_TOGGLE_PAUSE_Y, CONTROL_TOGGLE_PAUSE_R]).toEqual([56, 297, 32]);
    expect(PAUSE_HIT_R).toBeGreaterThan(CONTROL_TOGGLE_PAUSE_R); // 当たりは丸より大きい円
    const r1 = (v: number): number => Math.round(v * 10) / 10;
    expect(controlToggleRing(4).map((p) => [r1(p.x), r1(p.y), p.deg])).toEqual([[56, 225, -90], [118.4, 261, -30], [118.4, 333, 30], [56, 369, 90]]);
    expect(controlToggleRing(1).map((p) => [p.x, p.y])).toEqual([[128, 297]]);
    expect(() => controlToggleRing(5)).toThrow(); // 5 個目は 1 つの円に入らない（左は画面の縁）
    expect(CONTROL_TOGGLES.map((d) => [d.kind, d.labels.off, d.labels.on, d.labels.long, d.flag, d.long?.flag, d.pack])).toEqual([
      ['zoom', '拡大', '拡大\n2×', '拡大\n3×', 'zoomOn', 'zoomLong', undefined], ['silent', '静音', '静音', undefined, 'silentOn', undefined, undefined],
      ['fast', '倍速', '倍速\n2×', '倍速\n3×', 'fastOn', 'fastLong', 'long'], ['pano', '全景', '全景', undefined, 'panoOn', undefined, 'tap'],
    ]);
    expect([TIME_BOOST_FACTOR, TIME_BOOST_LONG_FACTOR, CONTROL_TOGGLE_LONG_MS]).toEqual([2, 3, 500]); // 0.5 秒はユーザーの指定（2026-12-30）
  });

  it('丸の絵は一時停止・互いと 10 px 以上離れ、当たり（扇）は丸の絵のまわり 6 px までをみな含み、直径 81 の円より広く、一時停止の当たりと重ならない', () => {
    const n = CONTROL_TOGGLES.length;
    const ps = controlToggleRing(n);
    const px = CONTROL_TOGGLE_PAUSE_X, py = CONTROL_TOGGLE_PAUSE_Y;
    for (const [i, p] of ps.entries()) {
      expect(Math.hypot(p.x - px, p.y - py) - CONTROL_TOGGLE_R - CONTROL_TOGGLE_PAUSE_R, `${i} 一時停止`).toBeGreaterThanOrEqual(10);
      for (let j = 0; j < i; j++) expect(Math.hypot(p.x - ps[j]!.x, p.y - ps[j]!.y) - 2 * CONTROL_TOGGLE_R, `${i}×${j}`).toBeGreaterThanOrEqual(10);
      for (let a = 0; a < 360; a += 5) for (const r of [0, CONTROL_TOGGLE_R, CONTROL_TOGGLE_R + 6]) expect(controlToggleAt(n, p.x + r * Math.cos((a * Math.PI) / 180) - px, p.y + r * Math.sin((a * Math.PI) / 180) - py), `${i} ${a}° ${r}`).toBe(i);
    }
    const area = new Array<number>(n).fill(0);
    for (let x = 0.5; x < 320; x++) for (let y = 0.5; y < 720; y++) {
      const i = controlToggleAt(n, x - px, y - py);
      if (i < 0) continue;
      area[i]!++;
      expect(Math.hypot(x - px, y - py)).toBeGreaterThan(PAUSE_HIT_R);
      const near = ps.reduce((b, p, k) => (Math.hypot(p.x - x, p.y - y) < Math.hypot(ps[b]!.x - x, ps[b]!.y - y) - 1e-9 ? k : b), 0);
      expect(i, `(${x}, ${y})`).toBe(near); // 一番近い丸が受ける
    }
    for (const a of area) expect(a).toBeGreaterThanOrEqual(Math.PI * CONTROL_TOGGLE_HIT_R ** 2);
    expect([controlToggleAt(n, 0, 0), controlToggleAt(n, -40, 0), controlToggleAt(n, 200, 0), controlToggleAt(0, 72, 0)]).toEqual([-1, -1, -1, -1]);
  });

  it('4 つの当たりは左上の艇の札（史実・カスタムの札が付く時も）の下・舵輪の輪の外にあり、左半分に収まる', () => {
    const n = CONTROL_TOGGLES.length;
    let hits = 0;
    for (let x = 1; x < 640; x += 3) for (let y = 1; y < 720; y += 3) {
      if (controlToggleAt(n, x - CONTROL_TOGGLE_PAUSE_X, y - CONTROL_TOGGLE_PAUSE_Y) < 0) continue;
      hits++;
      expect(y).toBeGreaterThan(CARD.y + CARD.h + CARD_BADGE.h);
      expect(Math.hypot(x - DIAL_X, y - DIAL_Y), `(${x}, ${y})`).toBeGreaterThan(BEZEL_R.out);
      expect(x).toBeLessThan(320);
    }
    expect(hits).toBeGreaterThan(1500);
  });
});
