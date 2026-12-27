// v0.7.0 S2b（アートと音①：コードで描く絵。spec-v0700 §4.3・§7.5・決め D4）: 機 8 種の絵の決まり（aircraft-art-config の置き方と、assets/relief-aircraft が焼いた画素）。
// - 絵は箱（翼幅 60 × 長さ 48 単位）の内・左右対称・翼幅 ≥ 箱の 0.8（見張りで「十字」に読める）。
// - 種類ごとの見分け: Pete は複葉と中央フロート・Jake は双フロート・Rufe は中央フロートと翼端の小フロート・SBD は前縁が真っ直ぐで 1 発・PB2Y は 4 発と双垂直尾翼・
//   F6F は角ばった翼端とプロペラの円・F4U は逆ガルの折れの線。表（id → 形）が data の機の id を覆い、表に無い id・null は既定の形。
// - source の pin: Boot の 2 行は aircraft-placeholder のときのまま（R14）、MissionWorld が世界を作る時に paintMissionAircraft（任務の機の id）を呼ぶ、
//   描き直しは canvas の clearRect の後に paintTexture（幅・高さを渡す generateTexture）、aircraft-placeholder は無い（aircraft-art が同じ名前を持つ）。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  AIRCRAFT_ART_BY_ID, AIRCRAFT_ART_DEFAULT, AIRCRAFT_ART_LAYOUTS, AIRCRAFT_ART_MIN_SPAN_SHARE, AIRCRAFT_ART_SHAPES,
  FRIENDLY_AIRCRAFT_ART, aircraftArtShape, type AircraftArtShape,
} from '../src/config/aircraft-art-config';
import { gameData } from '../src/config/game-data';
import { reliefAircraft } from '../src/assets/relief-aircraft';
import { aircraftTexSize } from '../src/assets/art-dims';
import { RELIEF_PALETTES } from '../src/config/relief-art-config';
import { fakeArtScene, isAllyLit, isEnemyHue, RENDER_SCALE, shareOf, srcModule, TEXTURE_KEYS, type MadeArt, type PaintFn } from './relief-kit';

const { generateAircraftTexture, paintMissionAircraft } = await srcModule<{ generateAircraftTexture: PaintFn; paintMissionAircraft: PaintFn }>('assets', 'aircraft-art');

const SPAN = 60;
const LEN = 48;
const CX = SPAN / 2;

describe('機の置き方（v0.7.0 S2b。aircraft-art-config）', () => {
  it('8 種がすべて置き方を持つ', () => {
    expect(Object.keys(AIRCRAFT_ART_LAYOUTS).sort()).toEqual([...AIRCRAFT_ART_SHAPES].sort());
    expect(AIRCRAFT_ART_SHAPES).toHaveLength(8);
  });
  it.each(AIRCRAFT_ART_SHAPES)('%s: 主翼（複葉は上翼）の翼幅 ≥ 箱の 0.8・箱の内、胴は機首から機尾まで前 → 後ろの順', (s) => {
    const l = AIRCRAFT_ART_LAYOUTS[s];
    const span = Math.max(l.wing.span, l.upperWing?.span ?? 0);
    expect(span / SPAN).toBeGreaterThanOrEqual(AIRCRAFT_ART_MIN_SPAN_SHARE);
    expect(span).toBeLessThanOrEqual(SPAN);
    for (let i = 1; i < l.fuselage.length; i++) expect(l.fuselage[i]![0]).toBeGreaterThan(l.fuselage[i - 1]![0]);
    expect(l.fuselage[l.fuselage.length - 1]![0]).toBeLessThanOrEqual(1);
  });
  it('種類ごとの見分け（置き方）', () => {
    const L = AIRCRAFT_ART_LAYOUTS;
    expect(L.pete.upperWing).not.toBeNull(); // 複葉
    expect(L.pete.centerFloat).not.toBeNull();
    expect(L.pete.tipFloats).toBe(true);
    expect(L.jake.twinFloats).not.toBeNull(); // 双フロート
    expect(L.jake.centerFloat).toBeNull();
    expect(L.rufe.centerFloat).not.toBeNull();
    expect(L.rufe.tipFloats).toBe(true);
    expect(L.rufe.wing.tipRound).toBeGreaterThan(L.f6f.wing.tipRound); // 丸い翼端 vs 角ばった翼端
    expect(L.sbd.wing.sweep).toBe(0); // 前縁が真っ直ぐ
    expect(L.sbd.nacelles).toHaveLength(0);
    expect(L.pb2y.nacelles).toHaveLength(2); // ±2 ＝ 4 発
    expect(L.pb2y.fins).toBe('twin');
    expect(L.pb2y.tipFloats).toBe(true);
    expect(L.f6f.wing.tipRound).toBe(0);
    expect(L.f6f.propR).toBeGreaterThan(0);
    expect(L.f4u.wing.gull).not.toBeNull(); // 逆ガル
    expect(L.f4u.wing.y).toBeGreaterThan(L.f6f.wing.y); // 長い機首
    for (const s of AIRCRAFT_ART_SHAPES) if (s !== 'pete') expect(L[s].upperWing, s).toBeNull();
    for (const s of AIRCRAFT_ART_SHAPES) if (s !== 'pb2y') expect(L[s].fins, s).toBe('single');
    for (const s of AIRCRAFT_ART_SHAPES) if (s !== 'f4u') expect(L[s].wing.gull, s).toBeNull();
  });
  it('id → 形の表は data の機の id を覆い、表に無い id・null は既定の形、味方機は SBD', () => {
    type Rec = Record<string, unknown>;
    const ids = (gameData.enemies.enemies as unknown as Rec[]).filter((e) => 'strike' in e || 'altitude_m' in e).map((e) => e['id'] as string).sort();
    expect(Object.keys(AIRCRAFT_ART_BY_ID).sort()).toEqual(ids);
    expect(new Set(Object.values(AIRCRAFT_ART_BY_ID)).size).toBe(7); // 7 種が全部違う形
    expect(aircraftArtShape('ijn_f1m2_pete')).toBe('pete');
    expect(aircraftArtShape('us_patrol_bomber')).toBe('pb2y');
    expect(aircraftArtShape('no_such_plane')).toBe(AIRCRAFT_ART_DEFAULT);
    expect(aircraftArtShape(null)).toBe(AIRCRAFT_ART_DEFAULT);
    expect(FRIENDLY_AIRCRAFT_ART).toBe('sbd');
  });
});

describe('機の立体の絵（v0.13.15。焼いた画素）', () => {
  const D = 2;
  /** 形の被り（翼幅 60 × 長さ 48 単位・1 単位 2 画素） */
  const mask = (s: AircraftArtShape): { at: (x: number, y: number) => boolean; n: number } => {
    const [w, h, pad] = [SPAN * D + 16, LEN * D + 16, 8];
    const { F } = reliefAircraft({ lay: AIRCRAFT_ART_LAYOUTS[s], span: SPAN, len: LEN }, RELIEF_PALETTES.enemy, D, w, h, pad);
    const m = F.m.slice(0, w * h); // 作業の配列は使い回される
    let n = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (m[y * w + x] === 0) continue;
      n++;
      expect(x >= pad - 1 && x <= pad + SPAN * D && y >= pad - 1 && y <= pad + LEN * D, `${s} ${x},${y}`).toBe(true); // 箱の内
    }
    return { at: (x, y) => m[Math.floor(y * D + pad) * w + Math.floor(x * D + pad)] !== 0, n };
  };
  it.each(AIRCRAFT_ART_SHAPES)('%s: 絵は箱の内・左右対称・翼幅は箱の 0.8 より広い', (s) => {
    const m = mask(s);
    let [lo, hi, odd] = [SPAN, 0, 0];
    for (let y = 0.25; y < LEN; y += 0.5) for (let x = 0.25; x < CX; x += 0.5) {
      if (m.at(x, y) !== m.at(SPAN - x, y)) odd++;
      if (m.at(x, y)) { lo = Math.min(lo, x); hi = Math.max(hi, SPAN - x); }
    }
    expect(odd).toBeLessThan(m.n / D / D * 0.06); // 縁の画素の丸めだけ
    expect((hi - lo) / SPAN).toBeGreaterThan(AIRCRAFT_ART_MIN_SPAN_SHARE);
  });
  it('種類は形で見分けられる: 双フロートの Jake だけ胴の両脇に浮舟・PB2Y の双尾翼・F4U の折れた前縁・複葉の Pete は翼が 2 枚ぶん厚い', () => {
    expect(mask('jake').at(CX + 7, LEN * 0.18)).toBe(true);
    for (const s of ['rufe', 'sbd', 'f6f'] as const) expect(mask(s).at(CX + 7, LEN * 0.18), s).toBe(false);
    expect(mask('pb2y').at(CX + 12, LEN * 0.97)).toBe(true);
    const chord = (s: AircraftArtShape, x: number): number => { const m = mask(s); let n = 0; for (let y = 0.25; y < LEN * 0.8; y += 0.5) if (m.at(x, y)) n++; return n / 2; };
    expect(chord('pete', 12)).toBeGreaterThan(chord('sbd', 12) * 1.4);
    // 逆ガル: 折れの所の前縁が、付け根と翼端のどちらよりも後ろ
    const lead = (x: number): number => { const m = mask('f4u'); for (let y = 0.25; y < LEN; y += 0.25) if (m.at(x, y)) return y; return LEN; };
    expect(lead(CX + 9)).toBeGreaterThan(lead(CX + 22) + 0.9);
  });
  it('敵機は赤の系統・味方機は青の系統・純白なし。影の絵を 1 枚ずつ添える', () => {
    const made: MadeArt[] = [];
    const scene = fakeArtScene(made, []) as never;
    generateAircraftTexture(scene);
    generateAircraftTexture(scene, TEXTURE_KEYS.enemyAircraft, 0xff7a7a);
    expect(made.map((m) => m.key)).toEqual(['tex-aircraft', 'tex-aircraft-shadow', 'tex-aircraft-enemy', 'tex-aircraft-enemy-shadow']);
    const { w, h } = aircraftTexSize(SPAN, LEN, RENDER_SCALE);
    for (const m of [made[0]!, made[2]!]) expect([m.w, m.h]).toEqual([w, h]);
    expect(shareOf(made[0]!.img!, isAllyLit)).toBeGreaterThan(0.98);
    expect(shareOf(made[2]!.img!, isEnemyHue)).toBeGreaterThan(0.98);
    for (const m of [made[0]!, made[2]!]) expect(shareOf(m.img!, (c) => c.v < 0.995 || c.s > 0.02)).toBe(1);
  });
});

describe('機の絵の source の pin（v0.7.0 S2b。R14・D4）', () => {
  const boot = readFileSync('src/scenes/boot-scene.ts', 'utf8');
  const world = readFileSync('src/systems/mission-world.ts', 'utf8');
  const art = readFileSync('src/assets/aircraft-art.ts', 'utf8');
  it('Boot の 2 行は同じ（味方機・敵機の既定）。import の行だけ aircraft-art', () => {
    expect(boot).toMatch(/^\s*generateAircraftTexture\(this\);$/m);
    expect(boot).toMatch(/^\s*generateAircraftTexture\(this, TEXTURE_KEYS\.enemyAircraft, TARGET_MARKER_COLOR\);/m);
    expect(boot).toMatch(/import \{ generateAircraftTexture \} from '\.\.\/assets\/aircraft-art';/);
    expect(boot).not.toMatch(/aircraft-placeholder/);
  });
  it('MissionWorld は世界を作る時に paintMissionAircraft（任務の機の id）を 1 回呼ぶ（setup の後・敵と危険の生成の前）', () => {
    const at = world.indexOf('paintMissionAircraft(scene, missionAircraftId(mission))');
    expect(at).toBeGreaterThan(0);
    expect(at).toBeGreaterThan(world.indexOf('this.setup = s;'));
    expect(at).toBeLessThan(world.indexOf('buildEnemies(scene, s,'));
    expect(world.match(/paintMissionAircraft\(/g)).toHaveLength(1);
  });
  it('描き直しは同じ鍵の同じ canvas の画素を全部書き換える（寸法は art-dims のまま）。鍵は TEXTURE_KEYS.enemyAircraft のまま', () => {
    expect(art).toMatch(/aircraftTexSize\(span, len, RENDER_SCALE\)/);
    expect(art).toMatch(/const \[span, len\] = \[AIRCRAFT_SPAN_UNITS, AIRCRAFT_LENGTH_UNITS\];/);
    expect(art).toMatch(/paintAircraftTexture\(scene, TEXTURE_KEYS\.enemyAircraft, aircraftArtShape\(aircraftId\), false\)/);
    const made: MadeArt[] = [];
    const scene = fakeArtScene(made, []) as never;
    generateAircraftTexture(scene, TEXTURE_KEYS.enemyAircraft, 0xff7a7a);
    const before = made[0]!.img;
    paintMissionAircraft(scene, 'us_patrol_bomber');
    expect(made.map((m) => m.key)).toEqual(['tex-aircraft-enemy', 'tex-aircraft-enemy-shadow']); // 新しい鍵を作らない
    expect(made[0]!.img).not.toEqual(before);
    expect(art).toMatch(/missionAircraftId\(mission: PrototypeMission\)/);
    expect(art).toMatch(/mission\.dawnStrike\?\.aircraft_id \?\? mission\.enemyAircraft\?\.enemyId \?\? null/);
  });
});
