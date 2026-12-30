// 海の上の字が HUD の下に入ったか（ui/hud-cover）と、名札の隠れ方・滑り方・上へ回る（systems/view-labels。v0.13.20）
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SCREEN_BLEED } from '../src/config/screen-bleed';
import { HUD_COVER, HUD_ROOM_FULL, hudCover, slideClear } from '../src/ui/hud-cover';

vi.mock('../src/config/game-config', () => ({ GAME_WIDTH: 1304, GAME_HEIGHT: 720, RENDER_SCALE: 2, HUD_MARGIN: 24 }));
const R = HUD_ROOM_FULL;

describe('ui/hud-cover', () => {
  it('海の真ん中の字は掛からない・盤と舵輪と札の下は全部掛かる（どの幅でも）', () => {
    for (const W of [1280, 1304, 1344]) {
      expect(hudCover(W / 2 - 60, 300, W / 2 + 60, 330, W, R)).toBe(0);
      expect(hudCover(W - 130, 550, W - 50, 580, W, R)).toBe(1);
      expect(hudCover(100, 500, 240, 530, W, R)).toBe(1);
      expect(hudCover(60, 40, 200, 70, W, R)).toBe(1);
      expect(hudCover(W - 100, 195, W - 40, 215, W, R)).toBe(1);
      expect(hudCover(30, 285, 80, 309, W, R)).toBe(1);
    }
  });
  it('丸の角の外は掛からない・無い盤の所は空いている', () => {
    const W = 1304;
    expect(hudCover(30, 420, 70, 440, W, R)).toBe(0); // 舵輪の左上の角
    expect(hudCover(W - 110, 390, W - 30, 420, W, { ...R, skills: [304, 204] })).toBe(0);
    expect(hudCover(W - 110, 390, W - 30, 420, W, R)).toBeGreaterThan(0.9);
    expect(hudCover(360, 40, 430, 70, W, { ...R, cardRight: 350 })).toBe(0);
  });
  it('上の 2 行の字の下に入った海の字（帰投地点など）も掛かる。行の無い時・字の横は空いている', () => {
    const W = 1304;
    const rows = [{ x0: 440, x1: 860, y: 46 }, { x0: 560, x1: 740, y: 78 }] as const;
    expect(hudCover(600, 44, 700, 70, W, { ...R, rows })).toBe(1);
    expect(hudCover(760, 50, 860, 76, W, { ...R, rows })).toBe(0);
    expect(hudCover(600, 44, 700, 70, W, { ...R, rows: [rows[0], { ...rows[1], y: 0 }] })).toBeLessThan(0.4);
    expect(hudCover(600, 44, 700, 70, W, R)).toBe(0);
  });
  it('隠す境は 8%・戻す境は 3%', () => expect(HUD_COVER).toEqual({ hide: 0.08, show: 0.03 }));
  it('横へ滑る: 掛からなければ 0・掛かれば近い側へちょうど抜ける所まで・今の側をひいき・自分の幅では抜けなければ NaN', () => {
    const W = 1304;
    expect(slideClear(600, 300, 760, 325, W, R, 0)).toBe(0);
    const right = slideClear(260, 540, 420, 565, W, R, 0); // 舵輪の右の縁に掛かる
    expect(right).toBeGreaterThan(30);
    expect(right).toBeLessThan(70);
    expect(hudCover(260 + right - 6, 540, 420 + right + 6, 565, W, R)).toBe(0); // 字は丸の縁に触れない
    let x = 300; // 縁に 1 点だけ掛かる所: 今の場所のままなら動かず、滑っていたなら離れるまで戻らない（縁で行き来しない）
    while (hudCover(x, 540, x + 160, 565, W, R) === 0) x -= 0.5;
    expect(hudCover(x, 540, x + 160, 565, W, R)).toBeLessThanOrEqual(HUD_COVER.show);
    expect(slideClear(x, 540, x + 160, 565, W, R, 0)).toBe(0);
    expect(slideClear(x, 540, x + 160, 565, W, R, 20)).toBeGreaterThan(0);
    const left = slideClear(W - 160, 392, W, 417, W, R, 0); // 技能の丸の真上: 左へ
    expect(left).toBeLessThan(0);
    expect(slideClear(94, 540, 254, 565, W, R, 0)).toBeNaN(); // 舵輪の真ん中
  });
});

interface FakeText { type: string; name: string; active: boolean; visible: boolean; x: number; y: number; originX: number; originY: number; displayWidth: number; displayHeight: number; alpha: number; cameraFilter: number; setScale(): void }
describe('systems/view-labels', () => {
  afterEach(() => { SCREEN_BLEED.x = 0; });
  const make = async (t: Partial<FakeText>, bleed: number) => {
    SCREEN_BLEED.x = bleed;
    const { ViewLabels, labelStateOf } = (await import(/* @vite-ignore */ ['..', 'src', 'systems', 'view-labels'].join('/'))) as { ViewLabels: new (s: unknown) => { update(z: number, dt: number): void }; labelStateOf(t: object): { f: number } | undefined };
    const text: FakeText = { type: 'Text', name: '', active: true, visible: true, x: 0, y: 0, originX: 0.5, originY: 0, displayWidth: 160, displayHeight: 24, alpha: 1, cameraFilter: 0, setScale: () => undefined, ...t };
    const on: Record<string, (() => void) | undefined> = {};
    const scene = {
      events: { on: (e: string, f: () => void, c: unknown) => { on[e] = f.bind(c); }, once: () => undefined, off: () => undefined },
      registry: { get: () => HUD_ROOM_FULL }, children: { list: [text] },
      // 論理 1 px ＝ 1 m（zoom 2 ÷ RENDER_SCALE 2）。worldView は切り欠きの帯の左端から
      cameras: { main: { id: 1, zoom: 2, worldView: { x: -bleed, y: 0, width: 1304 + 2 * bleed } } },
    };
    const v = new ViewLabels(scene);
    return { text, run: (n: number) => { for (let i = 0; i < n; i++) v.update(1, 1 / 60); }, drawn: () => { on['prerender']!(); const r = { x: text.x, y: text.y, a: text.alpha }; on['render']!(); return r; }, state: () => labelStateOf(text) };
  };
  it('横の余白のある端末でも、画面の本当の所で決める（129 px ずれない）', async () => {
    for (const bleed of [0, 129]) {
      const open = await make({ x: 1090, y: 300 }, bleed); // 技能の列のすぐ左の海
      open.run(12);
      expect(open.text.cameraFilter).toBe(0);
      const under = await make({ x: 1236, y: 292 }, bleed); // 見張りの丸の下
      under.run(12);
      expect(under.text.cameraFilter).toBe(1);
    }
  });
  it('0.15 秒で薄れて消え、同じ秒で戻る。字の濃さと場所は描く間だけ替える', async () => {
    const k = await make({ x: 652, y: 300 }, 0);
    k.run(10);
    expect(k.drawn()).toEqual({ x: 652, y: 300, a: 1 });
    k.text.x = 174;
    k.text.y = 540;
    k.run(6);
    const mid = k.drawn();
    expect(mid.a).toBeGreaterThan(0);
    expect(mid.a).toBeLessThan(1);
    expect(k.text.alpha).toBe(1);
    k.run(12);
    expect(k.text.cameraFilter).toBe(1);
    k.text.x = 652;
    k.run(20);
    expect([k.text.cameraFilter, k.state()!.f]).toEqual([0, 1]);
  });
  it('真ん中が画面の横の余白に出た字は出さない', async () => {
    const k = await make({ x: 1320, y: 480 }, 129);
    k.run(10);
    expect(k.text.cameraFilter).toBe(1);
  });
  it('上か下の縁で切れた字は出さない（切れ端を残さない）。すっかり戻れば出る', async () => {
    const k = await make({ x: 652, y: -4 }, 0);
    k.run(10);
    expect(k.text.cameraFilter).toBe(0); // 余白が少し出ただけ
    k.text.y = -9;
    k.run(20);
    expect(k.text.cameraFilter).toBe(1);
    k.text.y = -4;
    k.run(20);
    expect(k.text.cameraFilter).toBe(1);
    k.text.y = 2;
    k.run(20);
    expect(k.text.cameraFilter).toBe(0);
    k.text.y = 704;
    k.run(20);
    expect(k.text.cameraFilter).toBe(1);
  });
  it('隠れ場所の名は消える前に横へ滑る・僚艇の名は下に切れるなら艇の上へ', async () => {
    const cave = await make({ name: 'view-slide', x: 330, y: 540 }, 0);
    cave.run(60);
    expect(cave.text.cameraFilter).toBe(0);
    expect(cave.drawn().x).toBeGreaterThan(345);
    expect(cave.text.x).toBe(330);
    const at = cave.drawn().x - 330; // よける所が無くなったら、滑った所のまま薄れる（元の所へ跳んで切れ端を見せない）
    cave.text.x = 174;
    cave.run(6);
    const going = cave.drawn();
    expect([going.a > 0 && going.a < 1, Math.round(going.x - 174)]).toEqual([true, Math.round(at)]);
    const boat = await make({ name: 'view-flip', x: 700, y: 712, displayWidth: 40 }, 0);
    boat.run(10);
    expect(boat.drawn().y).toBe(712 - 36 - 24);
    boat.text.y = 640;
    boat.run(10);
    expect(boat.drawn().y).toBe(640);
  });
});

describe('隊の番号と輪（config/view-config の ringNumberPx）', () => {
  it('どの引き・寄りでも、輪の線が番号の字に掛からない（輪のすぐ上か、輪の中）', async () => {
    const { ringNumberPx } = (await import(/* @vite-ignore */ ['..', 'src', 'config', 'view-config'].join('/'))) as { ringNumberPx(r: number, base: number, px: number): number };
    for (const [ringM, base, px] of [[55, 30, 22], [50, 30, 26], [59, 30, 26]] as const) for (let z = 0.3; z < 2.4; z += 0.05) {
      const r = ringM * z;
      const foot = ringNumberPx(r, base, px);
      expect(foot >= r || foot + px * 1.2 < r, `${ringM} ${z.toFixed(2)}`).toBe(true);
      expect(foot).toBeLessThan(67);
    }
    expect(ringNumberPx(0, 30, 22)).toBe(30); // 輪の無い隊は今までの所
    expect(ringNumberPx(55 * 0.75, 30, 22)).toBeCloseTo(42.25);
  });
});
