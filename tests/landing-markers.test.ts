// v0.6.9 S6b（spec-v069 §5.4・D9・R1・R8/F12）: 揚陸の任務（jp_04）の画面の端の「輸送 N m」「雷撃 N m」と海の上の ▼「雷撃」（ui/landing-markers・ui/hud-markers・entities/landing-caret・systems/world-landing）。
// 出す・出さないの決まり（決着の前の輸送船・報告の PT・F12 の脅威の PT・視程の外の ▼）、テレメトリの reportIsThreat（本物の隊と core の hudThreatIndex）、（左右の縁 80・上下の縁 120・
// 右下の HUD の角へは入れない・ラベルどうしが重ならない）、ラベルの幅、▼ を立てる点（上の帯・右の縁の外は端の印）、配線（jp_04 だけ作る・ほかの矢印の作る順と refresh は今のまま）をソースで見る。
// 輸送船の字が重なってはいけない HUD の矩形は tests/landing-hud-rects。
// ui-config・game-config は DOM を読むので使わない（矩形は論理 1560 × 720 の jp_04 の縁に近い値）。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import {
  LANDING_CARET_DY_PX, LANDING_CARET_LABEL, LANDING_CARET_LABEL_DY_PX, LANDING_RUNNER_MARKER_LABEL, LANDING_SHIP_MARKER_LABEL,
} from '../src/config/landing-config';
import { MARKER_LABEL_HALF, MARKER_PX } from '../src/config/hud-layout-config';
import { PT_SHELL_POOL_SIZE } from '../src/config/pt-config';
import { createLanding, createLandingTelemetry, createLandingWakes, hitLanding, LD_DONE, type LandingTelemetry } from '../src/core/landing';
import { createPtSection, hudThreatIndex, PT_ALERT, PT_PATROL } from '../src/core/pt-boats';
import { createPtTorpedoState } from '../src/core/pt-torpedo';
import { degToRad } from '../src/core/units';
import { initLandingTelemetry, refreshLandingTelemetry, type LandingTelemetryWorld } from '../src/systems/landing-telemetry';
import { buildWorldSetup } from '../src/systems/world-setup';
import { landingCaretFits, landingCaretRects, landingCaretShown, landingRunnerMarkerShown, landingShipMarkerShown } from '../src/ui/landing-markers';
import { textWidthPx } from './pt-ui-kit';

const S04 = buildWorldSetup(gameData, 'jp_04');
const LD = S04.landing!;
/** コメントを除いたソース */
const code = (p: string): string => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
const expectOrder = (text: string, parts: readonly string[]): void => {
  let at = -1;
  for (const p of parts) {
    const i = text.indexOf(p, at + 1);
    expect(i, `「${p}」が「${parts[parts.indexOf(p) - 1] ?? '先頭'}」の後に無い`).toBeGreaterThan(at);
    at = i;
  }
};

type W = { -readonly [K in keyof LandingTelemetryWorld]: LandingTelemetryWorld[K] } & {
  landing: NonNullable<LandingTelemetryWorld['landing']> & { state: ReturnType<typeof createLanding> };
  pts: { section: ReturnType<typeof createPtSection> };
};
/** 出撃時の jp_04（揚陸・雷撃の状態・米PT の隊は core の本物。自艇は出発点） */
function world(): W {
  const section = createPtSection(S04.ptBoats!, PT_SHELL_POOL_SIZE);
  return {
    landing: { state: createLanding(LD.params), tst: createPtTorpedoState(section.boats.length, LD.torpedo.n), wakes: createLandingWakes(), p: LD.params, tp: LD.torpedo },
    pts: { section },
    boat: { state: { ...S04.playerStart, speedMps: 0 } },
    stepTimeS: 0,
    visRange2: S04.visRange2,
  };
}
/** i 隻目の PT を輸送船から方位 brg・d m に、艇首 hd・段階 phase で置く */
function place(w: W, i: number, brg: number, d: number, hd: number, phase = PT_PATROL): void {
  const b = w.pts.section.boats[i]!;
  b.x = LD.params.x + Math.sin(degToRad(brg)) * d;
  b.y = LD.params.y - Math.cos(degToRad(brg)) * d;
  b.headingDeg = hd;
  b.phase = phase;
}

describe('出す・出さないの決まり（ui/landing-markers）', () => {
  it('揚陸の無い任務（enabled false）はどの値でも出さない（ほかの 7 任務のテレメトリは tests/landing-neutral で enabled false）', () => {
    const l = createLandingTelemetry();
    Object.assign(l, { shipDx: 100, shipDy: 0, shipDistM: 100, reportI: 0, reportDx: 50, reportDy: 0, reportSighted: false, reportIsThreat: false });
    expect([landingShipMarkerShown(l), landingRunnerMarkerShown(l)]).toEqual([false, false]);
  });
  it('「輸送 N m」: 揚陸の決着（揚陸完了・揚陸の前の沈没）の前だけ。出撃時から（R1: 出発の画面で輸送船の場所が分かる。画面の内なら ui/edge-marker が隠す）', () => {
    const w = world();
    const t = initLandingTelemetry(w);
    expect(landingShipMarkerShown(t)).toBe(true);
    expect(t.shipDistM).toBeCloseTo(Math.hypot(LD.params.x - S04.playerStart.x, LD.params.y - S04.playerStart.y), 9);
    w.landing.state.phase = LD_DONE;
    refreshLandingTelemetry(t, w);
    expect([t.resolved, landingShipMarkerShown(t)]).toEqual([true, false]);
    const w2 = world();
    const t2 = initLandingTelemetry(w2);
    for (let k = 0; k < LD.params.hitsToSink; k++) hitLanding(w2.landing.state, LD.params, 10);
    refreshLandingTelemetry(t2, w2);
    expect([t2.resolved, landingShipMarkerShown(t2)]).toEqual([true, false]);
  });
  it('S8 のレビュー game-1: 「雷撃 N m」は輸送船を狙う戦う PT（射線。報告の PT より先）も指す。報告の PT の ▼ が出ていても射線の PT の印は出す。視程の内の脅威の PT なら出さない（F12）', () => {
    const w = world();
    const t = initLandingTelemetry(w);
    place(w, 1, 90, 1000, 270); // 東の PT が輸送船の東 1,000 m で輸送船へ（自艇と戦っている）
    w.pts.section.boats[1]!.phase = PT_ALERT;
    place(w, 0, 0, 1500, 180); // 北の PT は哨戒で輸送船へ（報告）
    refreshLandingTelemetry(t, { ...w, landing: { ...w.landing, caretShown: true } });
    const b1 = w.pts.section.boats[1]!;
    const me = w.boat.state;
    expect([t.fireLineI, t.reportI, t.reportDx, t.reportDy, t.caretShown]).toEqual([1, 0, b1.x - me.x, b1.y - me.y, true]);
    expect(landingRunnerMarkerShown(t)).toBe(true);
    // 射線の PT が無くなれば報告の PT（▼ が出ていれば印は出さない）
    b1.headingDeg = 0;
    refreshLandingTelemetry(t, { ...w, landing: { ...w.landing, caretShown: true } });
    expect([t.fireLineI, t.reportI, landingRunnerMarkerShown(t)]).toEqual([-1, 0, false]);
    // 射線の PT が脅威の PT で視程の内なら出さない
    b1.headingDeg = 270;
    me.x = b1.x - 300;
    me.y = b1.y;
    refreshLandingTelemetry(t, w);
    expect([t.fireLineI, t.reportIsThreat, t.reportSighted, landingRunnerMarkerShown(t)]).toEqual([1, true, true, false]);
  });
  it('「雷撃 N m」: 報告の PT があるときだけ。F12: それが脅威の PT（hudThreatIndex＝「PT N m」の印）で視程の内なら出さない。脅威でない・視程の外なら出す', () => {
    const w = world();
    const t = initLandingTelemetry(w);
    expect([t.reportI, t.reportIsThreat, landingRunnerMarkerShown(t)]).toEqual([-1, false, false]);
    // 北の PT（0）が輸送船へ 1500 m・南向き。東の PT（1）は東 2200 m（見張りの外）・西向き。自艇は出発点（視程の外）
    place(w, 0, 0, 1500, 180);
    place(w, 1, 90, 2200, 270);
    refreshLandingTelemetry(t, w);
    const me = w.boat.state;
    expect(t.reportI).toBe(0);
    expect(hudThreatIndex(w.pts.section, me.x, me.y)).toBe(0); // 哨戒の PT だけなら自艇に最も近い哨戒の PT
    expect([t.reportIsThreat, t.reportSighted, landingRunnerMarkerShown(t)]).toEqual([true, false, true]);
    // 自艇が北の PT の 300 m 西（視程の内）へ: 脅威の PT で見えている → 「PT N m」が受け持つので「雷撃」は出さない
    const b0 = w.pts.section.boats[0]!;
    me.x = b0.x - 300;
    me.y = b0.y;
    refreshLandingTelemetry(t, w);
    expect([t.reportI, t.reportIsThreat, t.reportSighted, landingRunnerMarkerShown(t)]).toEqual([0, true, true, false]);
    // 東の PT を自艇のすぐ東へ（自艇に最も近い哨戒の PT＝脅威。輸送船へは向かわない）: 報告の北の PT は脅威でないので、見えていても「雷撃」を出す
    const b1 = w.pts.section.boats[1]!;
    b1.x = me.x + 100;
    b1.y = me.y;
    b1.headingDeg = 0;
    refreshLandingTelemetry(t, w);
    expect(hudThreatIndex(w.pts.section, me.x, me.y)).toBe(1);
    expect([t.reportI, t.reportIsThreat, t.reportSighted, landingRunnerMarkerShown(t)]).toEqual([0, false, true, true]);
    // 隊が自艇を捉えた（哨戒の PT が無い）→ 報告なし → 出さない・脅威の旗も下りる
    for (const b of w.pts.section.boats) b.phase = PT_ALERT;
    refreshLandingTelemetry(t, w);
    expect([t.reportI, t.reportIsThreat, landingRunnerMarkerShown(t)]).toEqual([-1, false, false]);
  });
  it('「雷撃 N m」と ▼ はどちらか一方: 世界が ▼ を出した（caretShown）なら印は出さない。テレメトリは報告があるときだけ世界の値を写す（省けば出ていない）', () => {
    const w = world();
    const t = initLandingTelemetry(w);
    place(w, 0, 0, 1500, 180);
    place(w, 1, 90, 2200, 270);
    refreshLandingTelemetry(t, w);
    expect([t.reportI, t.caretShown, landingRunnerMarkerShown(t)]).toEqual([0, false, true]);
    const ld = w.landing as typeof w.landing & { caretShown?: boolean };
    ld.caretShown = true;
    refreshLandingTelemetry(t, w);
    expect([t.caretShown, landingRunnerMarkerShown(t)]).toEqual([true, false]);
    for (const b of w.pts.section.boats) b.phase = PT_ALERT; // 報告なし → 世界の旗が残っていても写さない
    refreshLandingTelemetry(t, w);
    expect([t.reportI, t.caretShown]).toEqual([-1, false]);
  });
  it('▼「雷撃」: 報告の PT が自艇の視程の外のときだけ（視程の内なら PT の絵が出ている）。報告が無ければ出さない', () => {
    const v2 = S04.visRange2;
    expect(landingCaretShown(0, v2 + 1, v2)).toBe(true);
    expect(landingCaretShown(0, v2, v2)).toBe(false);
    expect(landingCaretShown(1, 1, v2)).toBe(false);
    expect(landingCaretShown(-1, v2 * 4, v2)).toBe(false);
  });
  it('▼ を立てる点（landingCaretFits）: 画面の内で、▼ と字の箱（左右 18・上 49〜上 6）が矩形に重ならない。上の帯・右端の技能のボタン・兵装に重なる所と画面の外は端の印が縁から指す', () => {
    const rs = landingCaretRects(1560, { smoke: false, identify: false });
    const fits = (sx: number, sy: number): boolean => landingCaretFits(sx, sy, 1560, 720, 18, 49, 6, rs);
    expect(fits(600, 400)).toBe(true);
    expect(fits(600, 131)).toBe(true); // 字の上端 82（上の 2 行の下端に触れるだけ）
    expect(fits(600, 130)).toBe(false);
    expect(fits(400, 160)).toBe(false); // 左上の札
    expect(fits(1300, 400)).toBe(true); // 技能の列の左の海
    expect(fits(1470, 300)).toBe(false); // 消火の盤
    expect(fits(1470, 240)).toBe(true); // 空いた段（jp_04 に見張り・消火のほかは無い）
    expect(fits(1300, 560)).toBe(false); // 機銃
    expect(fits(174, 546)).toBe(true); // 舵輪の上は ▼ のまま
    expect(fits(1100, 650)).toBe(true);
    expect([fits(-1, 400), fits(1561, 400), fits(600, 721)]).toEqual([false, false, false]);
  });
  it('ラベル: 「輸送 9900 m」「雷撃 9900 m」は 18 px で端の印の上限（MARKER_LABEL_HALF × 2 = 112）の内（「輸送船 9900 m」は入らない）、▼ の「雷撃」は 36 px', () => {
    expect(MARKER_PX).toBe(18);
    for (const p of [LANDING_SHIP_MARKER_LABEL, LANDING_RUNNER_MARKER_LABEL]) expect(textWidthPx(`${p} 9900 m`, MARKER_PX), p).toBeLessThanOrEqual(MARKER_LABEL_HALF * 2);
    expect(textWidthPx('輸送船 9900 m', MARKER_PX)).toBeGreaterThan(MARKER_LABEL_HALF * 2);
    expect(textWidthPx(LANDING_CARET_LABEL, MARKER_PX)).toBe(36);
    // ▼（18 px の三角＋縁 2）の下端は PT の中心より上、字の下端は ▼ の上端より上
    expect(LANDING_CARET_DY_PX - (MARKER_PX + 2) / 2).toBeGreaterThan(0);
    expect(LANDING_CARET_LABEL_DY_PX).toBeGreaterThanOrEqual(LANDING_CARET_DY_PX + (MARKER_PX + 2) / 2);
  });
});

describe('配線（ソース）', () => {
  it('ui/hud-markers: 2 つは揚陸の任務だけ。敵・家・敵機の後に置く（良い所は大事な印が先に取る）。輸送船は本当の画面の矩形、雷撃は見えていなければ画面の内でも縁から', () => {
    const h = code('ui/hud-markers.ts');
    expectOrder(h, ['if (t.landing.enabled) {', 'this.runner = new EdgeMarker(', 'pick(LANDING_RUNNER_MARKER_LABEL, LANDING_MARKER_EN.runner)', 'this.ship = new EdgeMarker(', 'pick(LANDING_SHIP_MARKER_LABEL, LANDING_MARKER_EN.ship)', 'hideMargin: 0']);
    expectOrder(h, ['if (goHome) this.refreshHome(t);', 'this.target.refresh(', 'if (!goHome) this.refreshHome(t);', 'this.plane?.refresh(', 'if (this.ship) this.refreshLanding(t);', 'this.convoy?.refresh(', 'this.gunboat?.refresh(', 'this.coast?.refresh(']);
    expect(h).toContain('this.runner!.refresh(l.reportDx, l.reportDy, landingRunnerMarkerShown(l), t, undefined, l.reportSighted);');
    expect(h).toContain('this.ship!.refresh(l.shipDx, l.shipDy, landingShipMarkerShown(l), t, l.shipDistM);');
  });
  it('systems/world-landing: ▼ は輸送船の後に 1 回だけ作り、毎フレームは輸送船の行の後に報告（テレメトリと同じ landingReport）→ 視程の外か → 位置。world-visuals は世界を渡す', () => {
    const s = code('systems/world-landing.ts');
    expectOrder(s, ['this.ship = new AllyShip(scene, p, bounds, hud);', 'this.caret = new LandingCaret(scene, caretRects);']);
    expectOrder(s, ['export function buildLanding(', 'const has: HudRectSkills = { smoke: s.smokeParams !== null, identify: s.friendly !== null };', 'const hud = [...landingHudRects(GAME_WIDTH, has), ...PAUSE_CLUSTER.rects];', 'return new WorldLanding(scene, ld.params, ld.torpedo, count, pool, rng, s.mission.bounds, s.timeScale, events, onSunk, hud, landingCaretRects(GAME_WIDTH, has), buildAlly(scene, s, pts, seed, hud));']); // v0.6.10 S5a: 卯月のラベルも輸送船の字と同じ HUD の矩形
    expect(s.split('new LandingCaret(').length - 1).toBe(1);
    expect(s.split('landingHudRects(').length - 1).toBe(1);
    expectOrder(s, ['updateVisuals(realDt: number, w: LandingVisualsView): void {', 'this.ship.update(this.state, this.wakes);', 'landingReport(this.state, this.p, q, this.tst, this.report);', 'this.caretShown = this.caret.update(b !== null && landingCaretShown(this.report.i, d2, w.visRange2), b ? b.x : 0, b ? b.y : 0);']);
    expect(code('systems/landing-telemetry.ts')).toContain('t.caretShown = REPORT.i >= 0 && ld.caretShown === true;');
    expectOrder(s, ['this.ship.destroy();', 'this.caret.destroy();']);
    expect(code('systems/landing-telemetry.ts')).toContain('landingReport(st, ld.p, q, ld.tst, REPORT);');
    expect(code('systems/world-visuals.ts')).toContain('w.landing?.updateVisuals(realDt, w);');
  });
  it('entities/landing-caret: 絵は組み立てで 1 回（▼ は端の印の絵を 180° 回す。新しい絵なし）、毎フレームは本当のカメラで立てる点か見て（landingCaretFits）出し入れ（変わったときだけ）・大きさ（ズームが変わったときだけ）・位置だけ。字は書き換えない', () => {
    const c = code('entities/landing-caret.ts');
    expect(c).toContain('scene.add.image(0, 0, TEXTURE_KEYS.targetMarker).setAngle(CARET_ANGLE_DEG)');
    const upd = c.slice(c.indexOf('update(show: boolean, x: number, y: number): boolean {'), c.indexOf('destroy(): void {'));
    expect(upd.length).toBeGreaterThan(100);
    for (const bad of ['new ', 'scene.add', 'setText', '[', '`']) expect(upd, bad).not.toContain(bad);
    expect(upd).toContain('const on = show && v.width > 0 && landingCaretFits((x - v.x) * z - SCREEN_BLEED.x, (y - v.y) * z, GAME_WIDTH, GAME_HEIGHT, this.halfW, this.topDy, this.bottomDy, this.rects);');
    expect(upd).toContain('if (on !== this.shown) {');
    expect(upd).toContain('if (z !== this.zoom) {');
    expect(c).toContain('this.topDy = LANDING_CARET_LABEL_DY_PX + this.label.height;');
    expect(c).toContain('this.bottomDy = LANDING_CARET_DY_PX - TARGET_MARKER_SIZE / 2;');
  });
});
