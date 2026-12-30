// v0.8.0 S4（spec-v0800 §4.9・D-R10、brief L27）: 緑の端の印「レーダー N m」（ui/radar-marker・radar-marker-pick）。
// - 選び方: 画面の外で、目の届く距離より遠く（目の内は赤い「敵 N m」の役）、赤い印の艦の今の位置から 300 m より離れた、今の自艇から一番近い輝点。どれも無ければ出さない。
// - 同じ艦の古い輝点の 300 m は data の列の速さ × time_scale × 掃引の秒 ＋ 丸めの半分以上・色は輝点と同じ。置き場は tests/marker-field（v0.13.20）
import { describe, expect, it } from 'vitest';
import { RADAR_BLIP_COLOR } from '../src/config/radar-art-config';
import { RADAR_MARKER_SAME_SHIP_M, RADAR_MARKER_STEP_M, RADAR_MARKER_TEXT_COLOR } from '../src/config/strait-hud-config';
import type { RadarTelemetry } from '../src/core/boat-telemetry';
import { markerOnScreen } from '../src/ui/edge-marker-screen';
import { pickRadarEdgeBlip, type RadarPick, type RadarPickScreen } from '../src/ui/radar-marker-pick';
import { code } from './sfx-rules-kit';
import { kitWorld } from './transit-world-kit';

const TOP = 40;
const MARGIN = 40;

/** 輝点だけのレーダーのテレメトリ（自艇は原点） */
function tel(blips: [number, number][]): RadarTelemetry {
  return { enabled: true, contacts: blips.length, blips: blips.map(([x, y]) => ({ x, y })), boatX: 0, boatY: 0 } as unknown as RadarTelemetry;
}
const out = (): RadarPick => ({ dx: NaN, dy: NaN, d2: NaN });

describe('選び方（pickRadarEdgeBlip）', () => {
  const V: RadarPickScreen = { cx: 640, cy: 360, topMargin: TOP, sideMargin: MARGIN, lookAheadM: 0 };
  const EYE2 = 900 * 900;
  it('画面の外・目の外の一番近い輝点（自艇から今の位置で。輝点の並びの順に依らない）。画面の内・目の内は選ばない。無ければ NaN', () => {
    // 北（上）へ 1,200 m（画面の外）・東へ 2,000 m（外）・西へ 400 m（目の内）・北へ 100 m（画面の内）
    const r = tel([[2000, 0], [0, -1200], [-400, 0], [0, -100]]);
    const p = pickRadarEdgeBlip(r, EYE2, NaN, NaN, RADAR_MARKER_SAME_SHIP_M, 0, 1, V, out());
    expect([p.dx, p.dy, p.d2]).toEqual([0, -1200, 1200 * 1200]);
    expect(Number.isNaN(pickRadarEdgeBlip(tel([[-400, 0], [0, -100]]), EYE2, NaN, NaN, RADAR_MARKER_SAME_SHIP_M, 0, 1, V, out()).dx)).toBe(true);
    // ズーム 0.16（上へ 180 px・下へ 304 px が画面の内）: 北 1,000 m は画面の内・南 2,000 m は外＝遠い南を選ぶ。0.1 ではどちらも内＝出さない
    const ns = tel([[0, -1000], [0, 2000]]);
    expect(pickRadarEdgeBlip(ns, EYE2, NaN, NaN, RADAR_MARKER_SAME_SHIP_M, 0, 0.16, V, out()).dy).toBe(2000);
    expect(Number.isNaN(pickRadarEdgeBlip(ns, EYE2, NaN, NaN, RADAR_MARKER_SAME_SHIP_M, 0, 0.1, V, out()).dx)).toBe(true);
    expect(pickRadarEdgeBlip(ns, EYE2, NaN, NaN, RADAR_MARKER_SAME_SHIP_M, 0, 0.5, V, out()).dy).toBe(-1000);
    // レーダーの無い任務は出さない
    expect(Number.isNaN(pickRadarEdgeBlip({ ...r, enabled: false }, EYE2, NaN, NaN, RADAR_MARKER_SAME_SHIP_M, 0, 1, V, out()).dx)).toBe(true);
  });
  it('赤い「敵」の艦（目で見えている最寄りの艦）の今の位置から 300 m の内の古い輝点は選ばない（印を 2 つ出さない）。見えていなければ（NaN）除かない', () => {
    const r = tel([[0, -1000], [0, -2500]]); // 目の内へ入ったばかりの艦の古い輝点 1,000 m と、次の艦の 2,500 m
    expect(pickRadarEdgeBlip(r, EYE2, 0, -880, RADAR_MARKER_SAME_SHIP_M, 0, 1, V, out()).dy).toBe(-2500);
    expect(pickRadarEdgeBlip(r, EYE2, NaN, NaN, RADAR_MARKER_SAME_SHIP_M, 0, 1, V, out()).dy).toBe(-1000);
    expect(pickRadarEdgeBlip(r, EYE2, 0, -650, RADAR_MARKER_SAME_SHIP_M, 0, 1, V, out()).dy).toBe(-1000); // 350 m 離れていれば別の艦
  });
  it('同じ艦の古い輝点の 300 m は data の列の掃引の間の道のり（速さ × time_scale × 掃引の秒）＋ 丸めの半分以上', () => {
    const s = kitWorld().setup;
    expect(RADAR_MARKER_SAME_SHIP_M).toBeGreaterThanOrEqual(s.transit!.speedMps * s.timeScale * s.radar!.sweepS + s.radar!.positionStepM / 2);
  });
  it('画面の内の判定は ui/edge-marker と同じ写し（見越し・ズーム・markerOnScreen）・毎フレームの本体に確保なし・平方根なし', () => {
    const src = code('src/ui/radar-marker-pick.ts');
    expect(src).toContain('if (markerOnScreen((dx - ox) * zoom, (dy + oy) * zoom, v.cx, v.cy, v.topMargin, v.sideMargin)) continue;');
    const em = code('src/ui/edge-marker.ts');
    expect(em).toContain('const sx = (dx - viewOffX(t)) * t.cameraZoom;');
    expect(em).toContain('const sy = (dy - viewOffY(t)) * t.cameraZoom;');
    const mv = code('src/ui/marker-view.ts'); // ふだんは見越しの先・拡大と全景はカメラの本当の真ん中（v0.13.18）
    expect(mv).toContain('Math.sin(degToRad(t.headingDeg)) * CAMERA_LOOK_AHEAD_M');
    expect(mv).toContain('-(Math.cos(degToRad(t.headingDeg)) * CAMERA_LOOK_AHEAD_M)');
    expect(src).toContain('const ox = free ? view.dx : Math.sin(h) * v.lookAheadM;');
    expect(src).toContain('const oy = free ? -view.dy : Math.cos(h) * v.lookAheadM;');
    const body = src.slice(src.indexOf('export function pickRadarEdgeBlip'));
    expect(body).not.toMatch(/\bnew\s|\.(map|filter|slice)\(|=>|Math\.(sqrt|hypot|atan2)/);
    const mk = code('src/ui/radar-marker.ts');
    const refresh = mk.slice(mk.indexOf('refresh(t: BoatTelemetry'), mk.indexOf('destroy(): void'));
    expect(refresh).not.toMatch(/\bnew\s|\.(map|filter|slice)\(|=>|for \(const/);
    expect(refresh.match(/Math\.sqrt\(/g)?.length).toBe(1);
  });
});

describe('印', () => {
  it('画面の内の余白は印の隠す余白と同じ・色は輝点の緑の仲間・作るのはレーダーのある任務だけで敵と家と敵機の後', () => {
    const mk = code('src/ui/radar-marker.ts');
    expect(mk).toContain('topMargin: HIDE_MARGIN, sideMargin: HIDE_MARGIN');
    expect(mk).toContain("sign: 'radar', ink: INK_RADAR");
    expect(RADAR_MARKER_STEP_M).toBe(100);
    expect(RADAR_MARKER_TEXT_COLOR).toBe(`#${RADAR_BLIP_COLOR.toString(16).padStart(6, '0')}`);
    const hm = code('src/ui/hud-markers.ts');
    expect(hm).toContain('if (t.radar.enabled) this.radar = new RadarEdgeMarker(scene);');
    expect(hm.indexOf('this.radar?.refresh(t);')).toBeGreaterThan(hm.indexOf('this.plane?.refresh('));
  });
});
