// 画面の端の矢印の「画面の内なら隠す」（v0.6.6 レビュー ux:ux-1。ui/edge-marker-screen）: 余白を渡さない矢印は今の縁（上 topMargin・左右と下 56）、隼艇の矢印は本当の画面の矩形（0）。
// 論理 1560 × 720（iPhone 15 の横）の中心 (780, 360)、輸送隊と隼艇の矢印の上端の余白 293 px（ui/hud-markers の CONVOY_MARKER_TOP_MARGIN）。配線（隼艇だけ hideMargin 0 と drawn）はソースで見る。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SCREEN_BLEED } from '../src/config/screen-bleed';
import { markerOnScreen, sideSeenPx } from '../src/ui/edge-marker-screen';

const CX = 780;
const CY = 360;
const TOP = 293;
const SIDE = 56;
/** 論理画面の点 (x, y) を中心からの sx, sy にして判定 */
const on = (x: number, y: number, hide?: number): boolean => markerOnScreen(x - CX, y - CY, CX, CY, TOP, SIDE, hide);

describe('markerOnScreen（ui/edge-marker-screen）', () => {
  it('余白を渡さなければ今の縁: 上は topMargin の下だけ画面の内（画面の上 293 px に見えている目標は「外」＝矢印が出る）、左右と下は 56 px の内', () => {
    expect(on(567, 229)).toBe(false); // レビューの probe の隼艇（上 4 割）。前はここで矢印が y 293 に出た
    expect(on(567, 300)).toBe(true);
    expect(on(780, 664)).toBe(false);
    expect(on(780, 663)).toBe(true);
    expect(on(55, 400)).toBe(false); // e-11-dash_east の隼艇（左の縁の 56 px の外）
    expect(on(1505, 400)).toBe(false);
  });
  it('隼艇（hideMargin 0）は本当の画面の矩形: 画面の上の方・左右の縁の近くに見えていれば隠し、画面の外（y < 0・x < 0・y > 720）なら出す', () => {
    expect(on(567, 229, 0)).toBe(true);
    expect(on(450, 200, 0)).toBe(true);
    expect(on(450, 5, 0)).toBe(true);
    expect(on(55, 400, 0)).toBe(true);
    expect(on(1555, 400, 0)).toBe(true);
    expect(on(450, -1, 0)).toBe(false);
    expect(on(-1, 400, 0)).toBe(false);
    expect(on(1561, 400, 0)).toBe(false);
    expect(on(450, 721, 0)).toBe(false);
  });
  it('余白を渡さない 5 本の矢印は前と同じ式（|sx| < cx − 56 かつ sy < cy − 56 かつ −sy < cy − topMargin）', () => {
    for (const x of [0, 55, 56, 57, 400, 780, 1503, 1504, 1505, 1560]) {
      for (const y of [0, 66, 67, 68, 292, 293, 294, 400, 663, 664, 665, 720]) {
        const sx = x - CX;
        const sy = y - CY;
        expect(on(x, y), `${x},${y}`).toBe(Math.abs(sx) < CX - SIDE && sy < CY - SIDE && -sy < CY - TOP);
      }
    }
  });
  it('左右の余りの海に見えている物には出さない。角の丸みと、真ん中の切り欠きの下は「見えている」に数えない（余りの無い画面は 0）', () => {
    expect([sideSeenPx(0), sideSeenPx(300)]).toEqual([0, 0]);
    try {
      SCREEN_BLEED.x = 129; // iPhone 15 のホーム画面のアプリ
      expect([sideSeenPx(0), sideSeenPx(-159), sideSeenPx(161), sideSeenPx(-300)]).toEqual([37, 37, 99, 99]);
      SCREEN_BLEED.x = 80;
      expect([sideSeenPx(0), sideSeenPx(300)]).toEqual([0, 50]);
    } finally {
      SCREEN_BLEED.x = 0;
    }
  });
  it('配線: edge-marker は drawn のときだけ画面の内で隠す（既定 true）。余白は印ごと（v0.13.20: 敵も味方も、艦は船体の真ん中が外へ 40 px 出てから・小さい艇と機は 6 px 出てから・隼艇は縁・輪の付いた物と岸は 40 px 内）', () => {
    const strip = (code: string): string => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
    const em = strip(readFileSync('src/ui/edge-marker.ts', 'utf8'));
    expect(em).toContain('refresh(dx: number, dy: number, show: boolean, t: MarkerCam, distM?: number, drawn = true): void {'); // 写しはカメラの本当の真ん中から＝ui/marker-view
    expect(em).toContain('const hide = (this.opts.hideMargin ?? HIDE_MARGIN) + (this.visible ? HIDE_KEEP : 0);');
    expect(em).toContain('if (drawn && markerOnScreen(sx, sy, cx + sideSeenPx(sy), cy, hide, hide, hide)) {');
    const hud = strip(readFileSync('src/ui/hud-markers.ts', 'utf8'));
    expect(hud.match(/hideMargin: [^}]*/g)?.map((s) => s.trim())).toEqual([ // 敵・機・大発・隼艇・輸送船へ向かう PT・輸送船（帰投・岸・中継は既定）
      'hideMargin: mission.ptBoats || guns ? SMALL_OUT : HULL_OUT', 'hideMargin: SMALL_OUT', 'hideMargin: SMALL_OUT', 'hideMargin: 0', 'hideMargin: SMALL_OUT', 'hideMargin: HULL_OUT']);
    expect(em).toContain('export const HULL_OUT = -40;');
    expect(em).toContain('export const SMALL_OUT = -6;');
    expect(strip(readFileSync('src/ui/rescue-markers.ts', 'utf8')).match(/hideMargin: \w+/g)).toEqual(['hideMargin: SMALL_OUT', 'hideMargin: HULL_OUT', 'hideMargin: 0']); // 生存者・フィッチ・砲台
    expect(strip(readFileSync('src/ui/raid-markers.ts', 'utf8')).match(/hideMargin: \w+/g)).toEqual(['hideMargin: HULL_OUT', 'hideMargin: SMALL_OUT']); // 旗艦・隊
    const gb = strip(readFileSync('src/systems/gunboat.ts', 'utf8'));
    expect(gb).toContain('t.inSight = this.shown;');
  });
});

describe('写しはカメラの本当の真ん中から（v0.13.20）', () => {
  interface Marker { visible: boolean; refresh(dx: number, dy: number, show: boolean, t: unknown): void }
  it('艇首を振ってもカメラがまだ動いていなければ、写っている艦に印を出さない・写っていない艦の印を消さない。境では少し内へ入るまで残る', async () => {
    const { EdgeMarker } = (await import(/* @vite-ignore */ ['..', 'src', 'ui', 'edge-marker'].join('/'))) as { EdgeMarker: new (scene: unknown, o: unknown) => Marker };
    const m = new EdgeMarker({}, { textureKey: '', labelPrefix: '', stepM: 100, hideMargin: 0 }); // 描く層の無い場面: 見せるかだけを決める
    const cam = { headingDeg: 180, cameraZoom: 0.75, view: { mode: 0, dx: 0, dy: -320 } }; // 艇首は南へ振ったが、カメラはまだ北を見ている
    m.refresh(0, -700, true, cam);
    expect(m.visible).toBe(false); // 北 700 m: 画面の内（真ん中から 380 m × 0.75 = 285 px）
    m.refresh(0, 300, true, cam);
    expect(m.visible).toBe(true); // 南 300 m: 画面の下の外（465 px）
    const edge = (px: number): number => -320 + px / 0.75; // 画面の真ん中から下へ px の所
    m.refresh(0, edge(355), true, cam);
    expect(m.visible).toBe(true); // 境（360）の 5 px 内: まだ残る
    m.refresh(0, edge(315), true, cam);
    expect(m.visible).toBe(false);
    m.refresh(0, edge(355), true, cam);
    expect(m.visible).toBe(false); // 内から戻る時は境まで出さない
  });
  it('空いた所が 1 フレームおきに在ったり無かったりしても点滅しない（譲ったら 0.7 秒は戻らない）・任務の頭の 0.5 秒は出さない', async () => {
    const { EdgeMarker } = (await import(/* @vite-ignore */ ['..', 'src', 'ui', 'edge-marker'].join('/'))) as { EdgeMarker: new (scene: unknown, o: unknown) => Marker };
    const { setMarkerHost } = (await import(/* @vite-ignore */ ['..', 'src', 'ui', 'marker-host'].join('/'))) as { setMarkerHost(scene: unknown, h: unknown): void };
    let room = true;
    const host = { t: 0, goHome: false, layer: { pen: { frameOf: () => ({}), unitOf: () => ({}) }, addUnder: () => undefined }, field: { boatX: 652, boatY: 360, out: { x: 900, y: 60 }, place: () => room } };
    const scene = {};
    setMarkerHost(scene, host);
    const m = new EdgeMarker(scene, { textureKey: '', labelPrefix: '', stepM: 100, hideMargin: 0 });
    const cam = { headingDeg: 0, cameraZoom: 1, view: { mode: 0, dx: 0, dy: 0 } };
    let flips = 0;
    let was = false;
    const run = (secs: number, f: (i: number) => boolean): void => {
      for (let i = 0; i < Math.round(secs * 60); i++) {
        host.t += 1 / 60;
        room = f(i);
        m.refresh(3000, -900, true, cam);
        if (m.visible !== was) flips++;
        was = m.visible;
      }
    };
    run(0.45, () => true);
    expect(m.visible).toBe(false); // 任務の頭
    run(0.2, () => true);
    expect([m.visible, flips]).toEqual([true, 1]);
    run(3, (i) => i % 2 === 0);
    expect([m.visible, flips]).toEqual([false, 2]); // 譲ったまま
    run(1, () => true);
    expect([m.visible, flips]).toEqual([true, 3]);
  });
});
