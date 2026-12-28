// 艦と艇の絵の色の決まり（v0.7.0 の U8「単系統のまま」・ユーザーの決め＝敵は赤・味方は青・自艇は白）を、焼いた画素で見る: 陣営の色相の内・自艇の灰は彩度 ≤ 0.12（ESCORT_TINT・EVAC_HIDDEN_TINT の
// 掛け算が効く）・純白なし・絵は船体の輪郭の内だけ。明るさの組み立て（甲板が暗く主砲塔が一番明るい）は素材の表で見る。
import { describe, expect, it } from 'vitest';
import { hullHalfWidthAt } from '../src/assets/boat-shape';
import { BOAT_ART_KIND_BY_ID, BOAT_ART_LAYOUTS } from '../src/config/boat-art-config';
import { gameData, getBoatRecord, getEnemyRecord } from '../src/config/game-data';
import { RELIEF_PALETTES } from '../src/config/relief-art-config';
import { SHIP_ART_LAYOUTS, shipArtKey, shipArtKind } from '../src/config/ship-art-config';
import { ALLY_TIER_TEX } from '../src/config/ally-tier-art-config';
import { MAT } from '../src/assets/relief-field';
import { fakeArtScene, hsvOf, isAllyHue, isAllyLit, isEnemyHue, meanOf, shareOf, texPixels, type MadeArt, boatTextureKey, TEXTURE_KEYS, srcModule, type PaintFn } from './relief-kit';

const SS = gameData.hitRateModel.world.sprite_scale as number;
type Scene = never;
const { generatePlayerBoatTexture, paintPtBoatTexture, paintSboatTexture } = await srcModule<Record<'generatePlayerBoatTexture' | 'paintPtBoatTexture' | 'paintSboatTexture', PaintFn>>('assets', 'boat-art');
const { generateDestroyerTexture, paintAllyCapitalTexture, paintAllyDestroyerTexture, paintAllyFletcherTexture } = await srcModule<Record<'generateDestroyerTexture' | 'paintAllyCapitalTexture' | 'paintAllyDestroyerTexture' | 'paintAllyFletcherTexture', PaintFn>>('assets', 'destroyer-art');
const dims = (id: string): { lengthUnits: number; beamUnits: number } => { const r = getEnemyRecord(gameData, id); return { lengthUnits: r.length_m * SS, beamUnits: r.beam_m * SS }; };
const ENEMY = ['ijn_destroyer', 'us_destroyer', 'ijn_destroyer_mutsuki_enemy', 'ijn_subchaser', 'ijn_battleship_fuso', 'ijn_cruiser_mogami', 'ijn_battleship_kongo', 'ijn_battleship_yamato', 'ijn_cruiser_myoko', 'ijn_cruiser_nagara', 'ijn_seaplane_tender_nisshin'];
const ALLY = [['cl', 'us_cruiser_cleveland'], ['ca', 'us_cruiser_baltimore'], ['bb', 'us_battleship_north_carolina'], ['av', 'us_seaplane_tender_curtiss']] as const;
const bake = (f: (s: Scene) => void): MadeArt => { const made: MadeArt[] = []; f(fakeArtScene(made) as Scene); expect(made).toHaveLength(1); expect(made[0]!.img).not.toBeNull(); return made[0]!; };
const noWhite = (m: MadeArt): number => shareOf(m.img!, (c) => c.v < 0.995 || c.s > 0.02);

/** 絵の覆いが船体の輪郭と 1.5 単位の内で合う（当たりのカプセルと同じ寸法の枠いっぱい） */
function hullMatches(m: MadeArt, spec: { lengthUnits: number; beamUnits: number }, hull: readonly (readonly [number, number])[]): void {
  const k = m.h / spec.lengthUnits;
  for (const f of [0.1, 0.25, 0.4, 0.55, 0.7, 0.85, 0.95]) {
    const y = Math.floor(f * m.h);
    let a = m.w; let b = -1;
    for (let x = 0; x < m.w; x++) if (m.img![(y * m.w + x) * 4 + 3]! > 127) { a = Math.min(a, x); b = Math.max(b, x); }
    expect(Math.abs((b - a + 1) / k / 2 - hullHalfWidthAt(hull, f, spec.beamUnits)), `${m.key} ${f}`).toBeLessThan(1.5);
  }
}

describe('艦の絵の色と輪郭（焼いた画素）', () => {
  it.each(ENEMY)('%s: 赤の系統だけ・純白なし・絵は船体の輪郭', (id) => {
    const spec = dims(id);
    const key = shipArtKey(id);
    const m = bake((s) => generateDestroyerTexture(s, spec, key));
    expect([m.w, m.h]).toEqual(texPixels(key, spec.lengthUnits, spec.beamUnits));
    expect(shareOf(m.img!, isEnemyHue)).toBeGreaterThan(0.995);
    expect(noWhite(m)).toBe(1);
    hullMatches(m, spec, SHIP_ART_LAYOUTS[shipArtKind(key)].hull);
  });
  it.each(ALLY)('味方の改装の段 %s: 青の系統だけ・純白なし・絵は船体の輪郭', (tier, id) => {
    const spec = dims(id);
    const m = bake((s) => paintAllyCapitalTexture(s, spec, ALLY_TIER_TEX[tier]));
    expect(shareOf(m.img!, isAllyLit)).toBeGreaterThan(0.99);
    expect(noWhite(m)).toBe(1);
    hullMatches(m, spec, SHIP_ART_LAYOUTS[shipArtKind(ALLY_TIER_TEX[tier])].hull);
  });
  it('味方の駆逐艦（卯月・フィッチ）は青の系統・米PT と S ボートは赤の系統', () => {
    const spec = dims('us_destroyer');
    expect(shareOf(bake((s) => paintAllyDestroyerTexture(s, spec)).img!, isAllyLit)).toBeGreaterThan(0.99);
    expect(shareOf(bake((s) => paintAllyFletcherTexture(s, spec, 'tex-destroyer-ally-us')).img!, isAllyLit)).toBeGreaterThan(0.99);
    const pt = { lengthUnits: 48.8, beamUnits: 12.6 };
    for (const f of [paintPtBoatTexture, paintSboatTexture]) expect(shareOf(bake((s) => f(s, pt)).img!, isEnemyHue)).toBeGreaterThan(0.99);
  });
});

describe('自艇の絵の色', () => {
  it.each(Object.entries(BOAT_ART_KIND_BY_ID))('%s: 灰と白だけ（平均の彩度 ≤ 0.12＝tint が効く）・船体は白く、暗い金具がある・絵は船体の輪郭', (id, kind) => {
    const b = getBoatRecord(gameData, id);
    const spec = { lengthUnits: b.length_m * SS, beamUnits: b.beam_m * SS };
    const m = bake((s) => generatePlayerBoatTexture(s, spec, boatTextureKey(id)));
    expect(hsvOf(...meanOf(m.img!)).s).toBeLessThanOrEqual(0.12);
    expect(shareOf(m.img!, (c) => c.s <= 0.12 || (c.v < 0.85 && c.s <= 0.35 && c.h >= 195 && c.h <= 260))).toBeGreaterThan(0.98); // 影だけは空の光で青みを帯びる
    expect(shareOf(m.img!, (c) => c.v > 0.75)).toBeGreaterThan(0.25);
    expect(shareOf(m.img!, (c) => c.v < 0.45)).toBeGreaterThan(0.02); // 機銃・風防・金具
    expect(hsvOf(...meanOf(m.img!)).v).toBeGreaterThan(0.72); // 船体の平均の明るさ 185 / 255 から＝白い艇（鼠色に見えない）
    hullMatches(m, spec, BOAT_ART_LAYOUTS[kind].hull);
  });
});

describe('素材の表（明るさの組み立て）', () => {
  const lum = (f: 'enemy' | 'ally' | 'own', m: number): number => { const c = RELIEF_PALETTES[f][m]!; return 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]; };
  it('敵と味方の艦: 甲板 ＜ 舷 ＜ 構造物 ＜ 副砲 ＜ 主砲塔。主砲塔は甲板の 2.5 倍より明るい（引いた画面で数えられる）', () => {
    for (const f of ['enemy', 'ally'] as const) {
      const seq = [MAT.steelDeck, MAT.house, MAT.mount, MAT.turret].map((m) => lum(f, m));
      for (let i = 1; i < seq.length; i++) expect(seq[i], `${f} ${i}`).toBeGreaterThan(seq[i - 1]!);
      expect(lum(f, MAT.turret) / lum(f, MAT.steelDeck), f).toBeGreaterThan(2.5);
      expect(lum(f, MAT.turret) / lum(f, MAT.wood), f).toBeGreaterThan(2.4);
    }
  });
  it('自艇: 舷と操舵室は白・甲板も白（舷より少し暗い）・発射管は甲板より 1 段暗い・機銃の砲身は暗い（連装の機銃が見分けられる）。色相は陣営の系統', () => {
    expect(lum('own', MAT.hull)).toBeGreaterThan(230);
    expect(lum('own', MAT.house)).toBeGreaterThan(210);
    // 発射管は白い船室とも白い甲板とも溶けない
    expect(lum('own', MAT.tube)).toBeLessThan(lum('own', MAT.house) * 0.85);
    expect(lum('own', MAT.tube)).toBeLessThan(lum('own', MAT.wood) * 0.9);
    expect(lum('own', MAT.barrel)).toBeLessThan(60);
    for (const m of [MAT.steelDeck, MAT.wood]) { expect(lum('own', m)).toBeGreaterThan(205); expect(lum('own', m)).toBeLessThan(lum('own', MAT.hull) * 0.95); }
    for (const [f, ok] of [['enemy', isEnemyHue], ['cargo', isEnemyHue], ['ally', isAllyHue]] as const) for (const c of RELIEF_PALETTES[f]) expect(ok(hsvOf(c[0], c[1], c[2])), `${f} ${c}`).toBe(true);
    for (const c of RELIEF_PALETTES.own) if (c[0] > 60) expect(hsvOf(c[0], c[1], c[2]).s).toBeLessThanOrEqual(0.12);
  });
  it('Boot の鍵の表にある艦の鍵は形の表にある', () => {
    for (const k of ['destroyer', 'destroyerUs', 'destroyerFriendly'] as const) expect(TEXTURE_KEYS[k]).toMatch(/^tex-destroyer/);
  });
});
