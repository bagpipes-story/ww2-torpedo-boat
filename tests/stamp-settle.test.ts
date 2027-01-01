// 命中と撃沈の印（ui/stamp。v0.13.20）: 「撃沈！」の拍の回・画面の外の爆発を指す矢印。殴り込みの夜の終わり: 画面の外で沈んだ旗艦の知らせは、カメラが旗艦を寄せて来る所の隣に止まり、次の拍（撃沈）も同じ所・画面の中の爆発に付いた印はそのまま海と一緒に・fade で 0.32 秒の内に消える。
import { describe, expect, it, vi } from 'vitest';
import { TARGET_BARGE, TARGET_DESTROYER, TARGET_FLAGSHIP, createHudTelemetry } from '../src/core/hud-telemetry';
import { createSeaView, seaX, seaY } from '../src/core/sea-view';

vi.mock('../src/config/game-config', () => ({ GAME_WIDTH: 1304 }));

// 画面の側の型（window・絵）へつながるので、型の検査（tsconfig.node）に載せずに読む
interface Stamp { readonly x: number; readonly y: number; readonly shown: boolean; begin(t: unknown): void; watch(t: unknown): void; tick(dt: number): void; settle(x: number, y: number): void; fade(): void; readonly beats: number; readonly busy: boolean; readonly pending: boolean; readonly away: number }
const { Stamp } = (await import(/* @vite-ignore */ ['..', 'src', 'ui', 'stamp'].join('/'))) as { Stamp: new (pen: unknown, sea: () => unknown) => Stamp };
const FRAME = { w: 220, h: 80, u0: 0, v0: 0, u1: 1, v1: 1 };
const pen = { frameOf: () => FRAME };
function night(sinkX: number, sinkY: number): { stamp: Stamp; sea: ReturnType<typeof createSeaView>; news: ReturnType<typeof createHudTelemetry> } {
  const sea = createSeaView();
  Object.assign(sea, { camX: 5000, camY: 5000, zoom: 1, boatX: 652, boatY: 500 });
  const stamp = new Stamp(pen, () => sea);
  const news = createHudTelemetry();
  stamp.begin(news);
  Object.assign(news, { hitSeq: news.hitSeq + 1, hitKind: TARGET_FLAGSHIP, hitN: 13, hitOf: 13, hitX: sinkX, hitY: sinkY, sinkSeq: news.sinkSeq + 1, sinkKind: TARGET_FLAGSHIP, sinkBig: 1, sinkX, sinkY });
  stamp.watch(news);
  stamp.tick(1 / 60);
  return { stamp, sea, news };
}

describe('夜の終わりの印（settle・fade）', () => {
  it('画面の外の旗艦: 決めた所に止まり、撃沈の拍も同じ所（カメラが動いて旗艦が画面に入っても動かない）', () => {
    const { stamp, sea, news } = night(5000, 9000);
    stamp.settle(520, 232);
    for (let i = 0; i < 90; i++) {
      sea.camY += 45; // カメラが旗艦へ寄る
      stamp.watch(news);
      stamp.tick(1 / 60);
      expect([stamp.x, stamp.y]).toEqual([520, 232]);
    }
    expect(stamp.shown).toBe(true);
    stamp.fade();
    for (let i = 0; i < 20; i++) stamp.tick(1 / 60);
    expect(stamp.shown).toBe(false);
  });
  it('画面の中の爆発に付いた印: 海と一緒に流れるまま', () => {
    const { stamp, sea } = night(5150, 4900);
    stamp.settle(520, 232);
    const dx = stamp.x - seaX(sea, 1304, 5150);
    const dy = stamp.y - seaY(sea, 4900);
    sea.camX -= 60;
    for (let i = 0; i < 20; i++) stamp.tick(1 / 60);
    expect(stamp.x - seaX(sea, 1304, 5150)).toBeCloseTo(dx, 0);
    expect(stamp.y - seaY(sea, 4900)).toBeCloseTo(dy, 0);
  });
  it('印の出ていない夜（夜明け・全滅）は何も出ない', () => {
    const stamp = new Stamp(pen, () => createSeaView());
    stamp.settle(520, 232);
    stamp.tick(1 / 60);
    expect(stamp.shown).toBe(false);
  });
});

describe('2 拍と矢印', () => {
  it('撃沈の回は「撃沈！」の拍で増える（命中の拍では増えない）。大きい印の間に譲った小さい撃沈も数える', () => {
    const { stamp, news } = night(5000, 4800);
    expect([stamp.beats, stamp.pending, stamp.busy]).toEqual([0, true, true]);
    for (let i = 0; i < 30; i++) stamp.tick(1 / 60);
    expect(stamp.beats).toBe(0);
    for (let i = 0; i < 10; i++) stamp.tick(1 / 60);
    expect([stamp.beats, stamp.pending]).toEqual([1, false]);
    Object.assign(news, { sinkSeq: news.sinkSeq + 1, sinkKind: TARGET_DESTROYER, sinkBig: 0 });
    stamp.watch(news);
    expect(stamp.beats).toBe(2);
    for (let i = 0; i < 200; i++) stamp.tick(1 / 60);
    expect([stamp.shown, stamp.busy]).toEqual([false, false]);
    Object.assign(news, { sinkSeq: news.sinkSeq + 1, sinkKind: TARGET_BARGE, sinkBig: 0 });
    stamp.watch(news);
    expect([stamp.beats, stamp.shown, stamp.busy]).toEqual([3, true, false]); // 大発の小さい印は帰る段を待たせない
  });
  it('爆発が画面の外なら、印から見たその方を指す（自艇が動けば向きも変わる）。画面の中なら矢印は無い', () => {
    const { stamp, sea } = night(5000, 3800); // 真北
    expect(Math.abs(stamp.away)).toBeLessThan(1);
    sea.camX = 6400; // 自艇が東へ: 爆発は西北西に
    stamp.tick(1 / 60);
    expect(stamp.away).toBeLessThan(-0.7);
    expect(night(5000, 4800).stamp.away).toBeNaN();
  });
});
