// v0.7.0 S2a（アートと音①：コードで描く絵。spec-v0700 §4.2・§7.4）: 艦（駆逐艦 3 種・輸送船）・大発・米PT・魚雷の絵の形の決まり（ship-art-config の置き方と、assets/relief-* が焼いた画素）。
// - 輪郭はテクスチャの矩形 [0, B] × [0, L] の内・艦首の先が上の中央 (B/2, 0)・長さの 0.19〜0.86 は幅いっぱい（R22: 当たりのカプセルを細らせない）・艦尾は L まで。
// - 部品（砲・艦橋・煙突など）の置き場は駆逐艦が tests/destroyer-art・大きい艦が capital-art と raid-capital-art。ここは輸送船の置き方だけ。
// - 大発の輪郭は placeholder のまま（道板 0.76B・道板 0.08L・艇尾は角）。駆逐艦の鍵の表（D3）が data の駆逐艦の id を覆い、値は TEXTURE_KEYS にある。
// - 魚雷の先端・尾は黄の系統（黄の面積 100%）。パレットの色相は敵 330〜20°・味方 190〜220°。source の pin: Boot・DestroyerGroup・world-enemies・placeholders ≤ 300 行。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ART_RIM_UNITS, ART_SIDE_BAND_MIN_BEAM_UNITS, PALETTE_ALLY, PALETTE_ENEMY, PALETTE_TRANSPORT, TORPEDO_ART, TORPEDO_TAIL_UNITS, TORPEDO_TIP_UNITS } from '../src/config/boat-art-config';
import { BARGE_RAMP_BEAM_SHARE, BARGE_RAMP_LEN_SHARE, SHIP_ART_KEY_BY_ENEMY, SHIP_ART_KIND_BY_KEY, SHIP_ART_LAYOUTS, SHIP_FULL_BEAM_FROM, SHIP_FULL_BEAM_SHARE, SHIP_FULL_BEAM_TO, shipArtKey, shipArtKind, type ShipArtKind, SHIP_TRUE_FORM_KINDS, SHIP_TRUE_FORM_MID, SHIP_TRUE_FORM_MIN_SHARE } from '../src/config/ship-art-config';
import { hullHalfWidthAt, hullOutline } from '../src/assets/boat-shape';
import { reliefBarge } from '../src/assets/relief-barge';
import { RELIEF_PALETTES } from '../src/config/relief-art-config';
import { gameData, getBargeParams, getEnemyRecord, getPrototypeMission } from '../src/config/game-data';
import { validateLandingMissions } from '../src/config/landing-mission-data';
import { validateAllyDestroyerMissions } from '../src/config/ally-destroyer-mission-data';

const SS = gameData.hitRateModel.world.sprite_scale as number;
const TS = gameData.hitRateModel.world.time_scale as number;
const HS = gameData.hitRateModel.world.hit_scale as number;
const dims = (id: string): { L: number; B: number } => { const r = getEnemyRecord(gameData, id); return { L: r.length_m * SS, B: r.beam_m * SS }; };
const landing = validateLandingMissions(gameData, TS)!;
const ally = validateAllyDestroyerMissions(gameData, TS, getEnemyRecord(gameData, 'ijn_destroyer').searchlight!.cone_deg)!;
/** Boot と同じ寸法の 10 枚（鍵・形・世界単位。v0.8.1 S2 で us_06 の敵の卯月＝睦月型の形の敵の色の 1 枚、S2b でハードの駆潜艇の 1 枚、v0.8.2 S2b で us_05 の戦艦・重巡の 2 枚を足した）と、
 * v0.10.4 S1 の殴り込みの 4 枚（assets/raid-ship-art が戦闘の始めに同じ寸法＝記録 × sprite_scale で作る） */
const SHIPS: { key: string; kind: ShipArtKind; L: number; B: number }[] = [
  { key: 'tex-destroyer', kind: 'kagero', ...dims('ijn_destroyer') },
  { key: 'tex-destroyer-us', kind: 'fletcher', ...dims('us_destroyer') },
  { key: 'tex-destroyer-mutsuki', kind: 'mutsuki', ...dims('ijn_destroyer_mutsuki_enemy') },
  { key: 'tex-destroyer-friendly', kind: 'mutsuki', L: ally.lengthM * SS, B: ally.beamM * SS },
  { key: 'tex-transport', kind: 'transport', ...dims(getPrototypeMission(gameData, 'us_02').transport!.enemyId) },
  { key: 'tex-transport-friendly', kind: 'transport', L: landing.lengthM * SS, B: landing.beamM * SS },
  { key: 'tex-subchaser', kind: 'subchaser', ...dims('ijn_subchaser') },
  { key: 'tex-battleship-fuso', kind: 'fuso', ...dims('ijn_battleship_fuso') }, // v0.8.2 S2b（D-A1。425.5 × 66.2 単位）
  { key: 'tex-cruiser-mogami', kind: 'mogami', ...dims('ijn_cruiser_mogami') }, // v0.8.2 S2b（D-A2。401.2 × 40.4 単位）
  { key: 'tex-destroyer-ally-us', kind: 'fletcher', ...dims('us_destroyer') }, // v0.8.5 S2（us_07 のフィッチとコリー＝フレッチャー級を味方の色で）
  // v0.10.4 S1（殴り込みの戦艦・重巡・軽巡。記録 × sprite_scale）
  { key: 'tex-battleship-kongo', kind: 'kongo', ...dims('ijn_battleship_kongo') },
  { key: 'tex-battleship-yamato', kind: 'yamato', ...dims('ijn_battleship_yamato') },
  { key: 'tex-cruiser-myoko', kind: 'myoko', ...dims('ijn_cruiser_myoko') },
  { key: 'tex-cruiser-nagara', kind: 'nagara', ...dims('ijn_cruiser_nagara') },
  { key: 'tex-tender-nisshin', kind: 'nisshin', ...dims('ijn_seaplane_tender_nisshin') }, // v0.10.4 S2c（殴り込みの水上機母艦。385 × 39.4 単位）
  // v0.13.1 S2（殴り込みの友軍艦の改装の段。味方の青で assets/ally-tier-art が初めて使う時に 1 回。記録 × sprite_scale）
  { key: 'tex-ally-cruiser-cleveland', kind: 'cleveland', ...dims('us_cruiser_cleveland') },
  { key: 'tex-ally-cruiser-baltimore', kind: 'baltimore', ...dims('us_cruiser_baltimore') },
  { key: 'tex-ally-battleship-north-carolina', kind: 'northcarolina', ...dims('us_battleship_north_carolina') },
  { key: 'tex-ally-tender-curtiss', kind: 'curtiss', ...dims('us_seaplane_tender_curtiss') },
];
const hsv = (c: number): { h: number; s: number } => {
  const r = (c >> 16) & 255; const g = (c >> 8) & 255; const b = c & 255;
  const mx = Math.max(r, g, b); const mn = Math.min(r, g, b); const d = mx - mn;
  let h = 0;
  if (d > 0) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s: mx === 0 ? 0 : d / mx };
};

describe('艦の絵の形（v0.7.0 S2a）', () => {
  it('鍵 → 形の表は 19 枚を覆い（v0.10.4 S2c で日進・v0.13.1 S2 で米の友軍艦 4）、2 枚の輸送船は同じ形、表に無い鍵は陽炎型', () => {
    expect(Object.keys(SHIP_ART_KIND_BY_KEY).sort()).toEqual(SHIPS.map((s) => s.key).sort());
    for (const s of SHIPS) expect(shipArtKind(s.key)).toBe(s.kind);
    expect(shipArtKind('tex-boat-jp_t38')).toBe('kagero');
    for (const s of SHIPS) expect(s.B, s.key).toBeGreaterThanOrEqual(ART_SIDE_BAND_MIN_BEAM_UNITS); // 艦はみな側の暗い帯あり
  });
  it.each(SHIPS)('$key: 輪郭は矩形の内・艦首の先が上の中央・0.19〜0.86 は幅いっぱい（R22。v0.10.4 IP1 から戦艦 3 形は実艦の平面形＝中央部だけ幅いっぱい）・艦尾は L', ({ kind, L, B }) => {
    const layout = SHIP_ART_LAYOUTS[kind];
    const outline = hullOutline(layout.hull, L, B);
    for (const p of outline) {
      expect(p.x).toBeGreaterThanOrEqual(0); expect(p.x).toBeLessThanOrEqual(B + 1e-9);
      expect(p.y).toBeGreaterThanOrEqual(0); expect(p.y).toBeLessThanOrEqual(L + 1e-9);
    }
    expect(outline[0]).toEqual({ x: B / 2, y: 0 });
    expect(layout.hull[layout.hull.length - 1]![0]).toBe(1);
    expect(hullHalfWidthAt(layout.hull, 1, B)).toBeGreaterThan(0); // 艦尾は丸いか角（尖らない）
    if (SHIP_TRUE_FORM_KINDS.includes(kind)) {
      // 大きい艦の例外（戦艦 3 形は v0.10.4 IP1・重巡 2 形と軽巡 1 形は IP2）: 中央部は船幅いっぱい（当たりのカプセルと同じ）・0.19〜0.86 は船幅の SHIP_TRUE_FORM_MIN_SHARE 以上・艦首から中央部までと中央部から艦尾まで細らない（凸の平面形）
      const [m0, m1] = SHIP_TRUE_FORM_MID;
      for (let f = m0; f <= m1 + 1e-9; f += 0.01) expect(hullHalfWidthAt(layout.hull, f, B), `${kind} ${f.toFixed(2)}`).toBeCloseTo(B / 2, 9);
      for (let f = SHIP_FULL_BEAM_FROM - 0.01; f <= SHIP_FULL_BEAM_TO + 0.01; f += 0.01) expect(hullHalfWidthAt(layout.hull, f, B), `${kind} ${f.toFixed(2)}`).toBeGreaterThanOrEqual((SHIP_TRUE_FORM_MIN_SHARE * B) / 2);
      for (let i = 1; i < layout.hull.length; i++) {
        const [[f0, w0], [f1, w1]] = [layout.hull[i - 1]!, layout.hull[i]!];
        if (f1 <= m0) expect(w1, `${kind} 艦首 ${f1}`).toBeGreaterThanOrEqual(w0);
        if (f0 >= m1) expect(w1, `${kind} 艦尾 ${f1}`).toBeLessThanOrEqual(w0);
      }
      return;
    }
    expect(layout.deckEdge).toBeUndefined(); // 甲板の縁は大きい艦の例外だけ
    for (let f = SHIP_FULL_BEAM_FROM - 0.01; f <= SHIP_FULL_BEAM_TO + 0.01; f += 0.01) expect(hullHalfWidthAt(layout.hull, f, B), `${kind} ${f.toFixed(2)}`).toBeGreaterThanOrEqual((SHIP_FULL_BEAM_SHARE * B) / 2);
    expect(hullHalfWidthAt(layout.hull, 0.19, B)).toBeCloseTo(B / 2, 9);
    expect(hullHalfWidthAt(layout.hull, 0.86, B)).toBeCloseTo(B / 2, 9);
  });
  it('輸送船: 船倉口・艦橋・煙突は船体の内（縁から 1 単位）・2 単位以上で、船倉口どうしと艦橋は長さの向きに重ならない・荷役の腕は船倉口の間から船倉口へ届く', () => {
    const lay = SHIP_ART_LAYOUTS.transport;
    const { L, B } = SHIPS.find((s) => s.key === 'tex-transport')!;
    const half = (f: number): number => hullHalfWidthAt(lay.hull, f, B);
    const boxes = [...lay.hatches, lay.bridge].map(([f0, f1, w]) => ({ f0, f1, w })).sort((a, b) => a.f0 - b.f0);
    for (const b of boxes) {
      for (const f of [b.f0, b.f1]) expect((b.w * B) / 2).toBeLessThanOrEqual(half(f) - 1);
      expect(Math.min(b.w * B, (b.f1 - b.f0) * L)).toBeGreaterThanOrEqual(2);
    }
    for (let i = 1; i < boxes.length; i++) expect(boxes[i]!.f0).toBeGreaterThan(boxes[i - 1]!.f1);
    const [f, w, l] = lay.funnels[0]!;
    expect(f - l / 2).toBeGreaterThan(lay.bridge[1]);
    expect((w * B) / 2).toBeLessThan(half(f) - 1);
    for (const [d0, d1] of lay.derricks) expect(lay.hatches.some(([h0, h1]) => d0 < h1 && d1 > h0)).toBe(true);
  });
  it('形で見分ける（spec §3.3「違いは色でなく形」）: 陽炎型は連装 3 と船首楼の段、フレッチャー級は単装 5 と平甲板と角のある艦尾、睦月型は単装 4 と切れ込み、輸送船は砲なし・ハッチ 4・丸い艦首', () => {
    const l = SHIP_ART_LAYOUTS;
    expect(l.kagero.mounts).toHaveLength(3);
    expect(l.kagero.mounts.every(([, w]) => w >= 0.4)).toBe(true);
    expect(l.kagero.forecastle?.[1]).toBe('line');
    expect(l.fletcher.mounts).toHaveLength(5);
    expect(l.fletcher.mounts.every(([, w]) => w < 0.4)).toBe(true);
    expect(l.fletcher.forecastle).toBeNull();
    expect(l.fletcher.hull[l.fletcher.hull.length - 1]![1]).toBeGreaterThan(l.kagero.hull[l.kagero.hull.length - 1]![1]);
    expect(l.mutsuki.mounts).toHaveLength(4);
    expect(l.mutsuki.forecastle?.[1]).toBe('notch');
    expect(l.transport.mounts).toHaveLength(0);
    expect(l.transport.hatches).toHaveLength(4);
    expect(hullHalfWidthAt(l.transport.hull, 0.04, 1)).toBeGreaterThan(hullHalfWidthAt(l.kagero.hull, 0.04, 1) * 1.5);
    for (const k of ['kagero', 'fletcher', 'mutsuki'] as const) { expect(l[k].funnels).toHaveLength(2); expect(l[k].tubes).toHaveLength(2); }
    // v0.8.1 S2b（D-A2）: 駆潜艇は前に単装の砲 1・煙突 1・発射管なし・船首楼の段・艦尾の中心線に爆雷の投射機の台（砲より後ろ）
    expect([l.subchaser.mounts.length, l.subchaser.mounts[0]![2], l.subchaser.mounts[0]![1] < 0.4, l.subchaser.funnels.length, l.subchaser.tubes.length, l.subchaser.forecastle?.[1]]).toEqual([1, 1, true, 1, 0, 'line']);
    expect(l.subchaser.mounts[0]![0]).toBeLessThan(l.subchaser.bridge[0]);
    expect(l.subchaser.tubs.filter(([f, x]) => x === 0 && f > 0.7)).toHaveLength(1);
  });
  it('駆逐艦の鍵の表（D3）: data の駆逐艦の id → TEXTURE_KEYS にある鍵（us_destroyer は tex-destroyer-us）。v0.8.1 S2 の敵の卯月の鍵は ship-art-config の表だけ（TEXTURE_KEYS には足さない＝tests/sfx-inventory）', () => {
    const g = readFileSync('src/config/game-config.ts', 'utf8');
    const tableOnly = ['tex-destroyer-mutsuki', 'tex-subchaser', 'tex-battleship-fuso', 'tex-cruiser-mogami', 'tex-battleship-kongo', 'tex-battleship-yamato', 'tex-cruiser-myoko', 'tex-cruiser-nagara', 'tex-tender-nisshin']; // v0.8.2 S2b で直した: 戦艦・重巡の鍵も ship-art-config の表だけ（D-A1・D-A2）。v0.10.4 S1 の殴り込みの 4 艦も
    for (const v of Object.values(SHIP_ART_KEY_BY_ENEMY)) if (!tableOnly.includes(v)) expect(g).toContain(`'${v}'`);
    for (const v of tableOnly) expect(g).not.toContain(`'${v}'`); // v0.8.1 S2b（D-A2）: 駆潜艇の鍵も ship-art-config の表だけ
    expect(shipArtKey('us_destroyer')).toBe('tex-destroyer-us');
    expect(shipArtKey('ijn_destroyer')).toBe('tex-destroyer');
    expect(dims('us_destroyer')).toEqual({ L: 229.6, B: 24 });
    expect(shipArtKey('ijn_destroyer_mutsuki_enemy')).toBe('tex-destroyer-mutsuki'); // v0.8.1 S2（D-A1）: 敵の卯月は味方の卯月の絵と同じ大きさ（記録 × sprite_scale）
    expect(dims('ijn_destroyer_mutsuki_enemy')).toEqual({ L: 205.4, B: 18.32 });
    expect(shipArtKey('ijn_subchaser')).toBe('tex-subchaser'); // v0.8.1 S2b（D-A2）: ハードの駆潜艇（記録 × sprite_scale）
    expect(dims('ijn_subchaser')).toEqual({ L: 102, B: 13.4 });
  });
});

describe('大発・米PT・魚雷の絵（v0.7.0 S2a）', () => {
  const barge = getBargeParams(gameData, getPrototypeMission(gameData, 'us_03'))!;
  const L = barge.boundsMarginM * 2;
  const B = (barge.halfBeamM * 2 * SS) / HS;
  it('大発: 平たい艇首の道板（0.76B）から船幅いっぱいへ広がり、艇尾は角（焼いた画素で確かめる＝見分けの鍵）・幅 10 単位未満', () => {
    expect(B).toBeLessThan(ART_SIDE_BAND_MIN_BEAM_UNITS);
    expect(BARGE_RAMP_BEAM_SHARE).toBe(0.76);
    expect(BARGE_RAMP_LEN_SHARE).toBe(0.08);
    const [D, pad] = [4, 8];
    const w = Math.ceil(B * D) + pad * 2;
    const { F } = reliefBarge(L, B, RELIEF_PALETTES.enemy, D, w, Math.ceil(L * D) + pad * 2, pad);
    const width = (y: number): number => { let n = 0; for (let x = 0; x < w; x++) if (F.m[Math.floor(y * D + pad) * w + x] !== 0) n++; return n / D; };
    expect(width(0.6) / B).toBeGreaterThan(0.66); // 道板の縁の丸みで 0.76 より少し細い
    expect(width(0.6) / B).toBeLessThan(0.8);
    expect(width(L * 0.4)).toBeGreaterThan(B - 0.8);
    expect(width(L - 1.2)).toBeGreaterThan(B - 0.8);
    expect(width(-1)).toBe(0);
    expect(width(L + 1)).toBe(0);
  });
  it('魚雷: 先端 1.5・尾 1 単位、どちらも黄の系統（色相 38〜62°・彩度 ≥ 0.35＝黄の面積 100%）・先端は胴より明るい', () => {
    expect(TORPEDO_TIP_UNITS).toBe(1.5);
    expect(TORPEDO_TAIL_UNITS).toBe(1);
    for (const c of [TORPEDO_ART.body, TORPEDO_ART.tip, TORPEDO_ART.tail]) { const { h, s } = hsv(c); expect(h).toBeGreaterThanOrEqual(38); expect(h).toBeLessThanOrEqual(62); expect(s).toBeGreaterThanOrEqual(0.35); }
    expect(TORPEDO_ART.tip & 255).toBeGreaterThan(TORPEDO_ART.body & 255);
  });
  it('パレットの色相: 敵と敵の輸送船は 330〜20°、味方は 190〜220°（地・縁・側・上部構造）', () => {
    for (const pal of [PALETTE_ENEMY, PALETTE_TRANSPORT]) for (const c of [pal.deck, pal.rim, pal.side, pal.superstructure]) { const h = hsv(c).h; expect(h >= 330 || h <= 20, c.toString(16)).toBe(true); }
    for (const c of [PALETTE_ALLY.deck, PALETTE_ALLY.rim, PALETTE_ALLY.side, PALETTE_ALLY.superstructure]) { const h = hsv(c).h; expect(h).toBeGreaterThanOrEqual(190); expect(h).toBeLessThanOrEqual(220); }
    expect(ART_RIM_UNITS).toBe(1.5);
  });
  it('source の pin: Boot は駆逐艦の絵の後に米駆逐艦の 1 行と駆潜艇の 1 行、world-enemies が shipArtKey(mission.enemyId) を DestroyerGroup の絵の鍵の引数で渡す（setup には足さない＝R15。v0.8.1 S2b から最後の引数はハードの駆潜艇）、placeholders.ts は 300 行以下', () => {
    const boot = readFileSync('src/scenes/boot-scene.ts', 'utf8');
    const i = boot.indexOf('generateDestroyerTexture(this, { lengthUnits: enemy.length_m * spriteScale, beamUnits: enemy.beam_m * spriteScale });');
    const j = boot.indexOf('generateExtraDestroyerTextures(this, gameData, spriteScale);');
    expect(i).toBeGreaterThan(0);
    expect(j).toBeGreaterThan(i);
    expect(boot.split('generateExtraDestroyerTextures(').length).toBe(2);
    const k = boot.indexOf('generatePicketTextures(this, gameData, spriteScale);'); // v0.8.1 S2b（D-A2）: 駆潜艇の絵は駆逐艦の絵の直後に 1 回
    expect(k).toBeGreaterThan(j);
    expect(boot.split('generatePicketTextures(').length).toBe(2);
    const we = readFileSync('src/systems/world-enemies.ts', 'utf8');
    expect(we).toContain('splashes, shipArtKey(mission.enemyId), s.pickets ?? null) : null;'); // v0.8.1 S2b（L41）: 駆潜艇は新しい最後の引数（絵の鍵は隊が記録の id から）
    const dg = readFileSync('src/systems/destroyer-group.ts', 'utf8');
    expect(dg).toContain('destroyerTextureKey: string = TEXTURE_KEYS.destroyer,');
    expect(dg).toContain('new Destroyer(scene, st, ds.spec, ds.shipAi, bounds, lookoutRng, destroyerTextureKey)');
    expect(dg).toContain('new Destroyer(scene, start, pickets.spec, pickets.shipAi, bounds, lookoutRng, shipArtKey(pickets.enemyId))');
    expect(readFileSync('src/systems/destroyer-setup.ts', 'utf8')).not.toMatch(/textureKey|artKey|shipArt/); // setup には絵の鍵を足さない（snapshot が変わる）
    expect(readFileSync('src/assets/placeholders.ts', 'utf8').split('\n').length).toBeLessThanOrEqual(301);
    expect(readFileSync('src/assets/relief-texture.ts', 'utf8')).toContain('hullTexSize(spec.lengthUnits, spec.beamUnits, RENDER_SCALE)');
    expect(readFileSync('src/assets/torpedo-art.ts', 'utf8')).toContain('torpedoTexSize(lengthUnits, RENDER_SCALE)');
  });
});
