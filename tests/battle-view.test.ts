// 「拡大」と「全景」（v0.13.18。ユーザーの要望 2026-12-30）: 全景の収め方（config/view-config の panoFrame）・海の上の名札の大きさ・絵の鍵 → 印の種類・2 つの場面の配線と、世界（mission-world・raid-battle の固定ステップ）が見方を読まないこと。
// systems/battle-view・view-marks は game-config（DOM）を読むので、動きは scripts/headless/view-taps.mjs（本当の押し）で見る。ここは純粋な関数とソース。
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { padsLeftX } from '../src/config/hud-dial-config';
import { SEA_CELL_MIN_PX, SEA_SURFACE_STEP_M } from '../src/config/sea-art-config';
import { seaStepM } from '../src/systems/sea-grid';
import { VIEW_LABEL_MAX_ZOOM, VIEW_LABEL_MIN_ZOOM, VIEW_PANO_BOTTOM, VIEW_PANO_LEFT, VIEW_PANO_TOP, VIEW_ZOOM, VIEW_ZOOM_LONG, panoFrame, viewLabelScale, viewRingFade } from '../src/config/view-config';
import missions from '../data/missions_seed.json';
import raid from '../data/raid.json';
import hitRate from '../data/hit_rate_model.json';

const code = (p: string): string => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
const H = 720;
/** 任務の広さ（v0_1_prototype の bounds_m。ハードなどの上書きも）と殴り込みの海 */
const SEAS: [string, number, number][] = [['raid', raid.sea.width_m, raid.sea.height_m]];
const seen = new Set<string>();
JSON.stringify(missions, (k, v) => {
  if (k === 'bounds_m' && typeof v?.width === 'number' && !seen.has(`${v.width}×${v.height}`)) {
    seen.add(`${v.width}×${v.height}`);
    SEAS.push([`任務 ${seen.size}`, v.width, v.height]);
  }
  return v;
});

describe('全景の収め方（panoFrame）', () => {
  it('任務の広さを data から集めた', () => expect(SEAS.length).toBeGreaterThan(4));
  it.each(SEAS)('%s（%i × %i m）: 海域の全部が、スティックと兵装の間・任務の行の下に収まり、どちらかの辺はいっぱいまで', (_id, bw, bh) => {
    for (const W of [1280, 1560, 1584]) {
      const f = panoFrame(bw, bh, W, H);
      const x = (m: number): number => W / 2 + (m - f.x) * f.zoom;
      const y = (m: number): number => H / 2 + (m - f.y) * f.zoom;
      const right = padsLeftX(W) - 8;
      expect(x(0)).toBeGreaterThanOrEqual(VIEW_PANO_LEFT - 1e-6);
      expect(x(bw)).toBeLessThanOrEqual(right + 1e-6);
      expect(y(0)).toBeGreaterThanOrEqual(VIEW_PANO_TOP - 1e-6);
      expect(y(bh)).toBeLessThanOrEqual(VIEW_PANO_BOTTOM + 1e-6);
      expect(Math.max((x(bw) - x(0)) / (right - VIEW_PANO_LEFT), (y(bh) - y(0)) / (VIEW_PANO_BOTTOM - VIEW_PANO_TOP))).toBeCloseTo(1, 6);
      expect(x(bw / 2)).toBeCloseTo((VIEW_PANO_LEFT + right) / 2, 6);
    }
  });
});

describe('拡大の倍率（ユーザーの指定 2026-12-30）', () => {
  it('ふだんのズームのちょうど 2 倍と、長押しの 3 倍', () => {
    const base = hitRate.world.camera_zoom_default;
    expect([VIEW_ZOOM / base, VIEW_ZOOM_LONG / base]).toEqual([2, 3]);
    expect(code('systems/battle-view.ts')).toContain('input.zoomOn ? (input.zoomLong ? VIEW_ZOOM_LONG : VIEW_ZOOM) : this.zoomUser');
  });
});

describe('名札と輪の大きさ（viewLabelScale・viewRingFade）', () => {
  it('ふだん・見張り・ピンチの範囲（0.5〜1）は 1 のまま（絵は前の版と同じ）、寄れば画面での大きさを止め、全景では隠す', () => {
    for (const z of [VIEW_LABEL_MIN_ZOOM, 0.5, 0.75, 1, VIEW_LABEL_MAX_ZOOM]) expect([viewLabelScale(z), viewRingFade(z)]).toEqual([1, 1]);
    for (const z of [VIEW_ZOOM, VIEW_ZOOM_LONG]) expect(viewLabelScale(z) * z).toBeCloseTo(VIEW_LABEL_MAX_ZOOM, 9);
    expect(viewRingFade(VIEW_ZOOM)).toBeLessThan(0.7);
    expect(viewRingFade(VIEW_ZOOM_LONG)).toBeLessThan(0.4);
    for (const [, bw, bh] of SEAS) expect(viewLabelScale(panoFrame(bw, bh, 1560, H).zoom)).toBe(0);
  });
});

describe('海の格子（seaStepM）', () => {
  it('ふだんと殴り込みの一番広い見張り（0.32）では 128 m のまま、全景だけ粗く（画面で 24 px 以上・128 の倍数＝世界に固定した線の上）', () => {
    for (const z of [0.32, 0.5, 0.75, 1, VIEW_ZOOM, VIEW_ZOOM_LONG]) expect(seaStepM(z)).toBe(SEA_SURFACE_STEP_M);
    for (const [, bw, bh] of SEAS) {
      const z = panoFrame(bw, bh, 1560, H).zoom;
      expect(seaStepM(z) * z).toBeGreaterThanOrEqual(SEA_CELL_MIN_PX);
      expect(seaStepM(z) % SEA_SURFACE_STEP_M).toBe(0);
    }
  });
});

describe('配線（v0.13.18）', () => {
  it('2 つの戦闘の場面は同じカメラ（BattleView）と印（ViewMarks）を使い、端の印へ見方を渡す', () => {
    const ms = code('scenes/mission-scene.ts');
    const rs = code('scenes/raid-scene.ts');
    for (const s of [ms, rs]) {
      expect(s).toContain('new BattleView(cam, this.inputState,');
      expect(s).toContain('this.inputState.panoOn,');
      expect(s).not.toMatch(/setFollowOffset|setZoom/);
      expect(s).toContain('viewMarks?.destroy();');
    }
    expect(ms).toContain('this.telemetry.view = this.view.view;');
    expect(rs).toContain('this.cam.view = this.view.view;');
  });
  it('世界は見方を読まない（zoomOn・zoomLong・panoOn を読むのはカメラ（殴り込みの夜の終わりも）・印・丸・一時停止と、入力の持ち主だけ）', () => {
    const files = ['core', 'systems', 'entities', 'ui', 'scenes'].flatMap((d) => readdirSync(new URL(`../src/${d}`, import.meta.url)).filter((f) => f.endsWith('.ts')).map((f) => `${d}/${f}`));
    expect(files.filter((f) => /\b(zoomOn|zoomLong|panoOn)\b/.test(code(f))).sort()).toEqual(['core/input-state.ts', 'scenes/mission-scene.ts', 'scenes/pause-scene.ts', 'scenes/raid-scene.ts', 'systems/battle-view.ts', 'systems/control-toggle-buttons.ts', 'ui/raid-end-camera.ts']);
  });
  it('印は絵の見える・見えないと濃さをそのまま写す（見えていない敵は全景でも出ない）・見えない敵を探す値を読まない', () => {
    const vm = code('systems/view-marks.ts');
    expect(vm).toContain('const show = this.fade > 0 && of.visible && of.alpha > 0.02 && of.active && worldLen * zoom < px;');
    expect(vm).toContain('.setAlpha(of.alpha * this.fade)');
    expect(vm).not.toMatch(/telemetry|world\b|\.state\b/);
  });
  it('追加パックの口は 1 つ（config/pack-config）。いまは開いていて、?debug&nopack だけ閉じる', () => {
    const p = code('config/pack-config.ts');
    expect(p).toContain("QUERY.has('debug') && QUERY.has('nopack')");
    expect(p).toContain('return !DEBUG_NO_PACK;');
    const b = code('systems/control-toggle-buttons.ts');
    expect(b).toContain("if (this.locked && d.pack === 'tap') return this.say('pano');");
    expect(b).toContain("if (this.locked && d.pack === 'long') return this.say('fast');");
  });
});
