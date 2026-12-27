// v0.7.0 S0（アートと音①：コードで描く絵。spec-v0700 §7.2・D1）: テクスチャの棚卸しを固定する。S1〜S3c は絵を描き直すだけで、遊びに効く物（鍵・寸法・原点）を変えない。
// - TEXTURE_KEYS の v0.6.11 の 36 の値は消さない・変えない。鍵は足すだけ（足した鍵は PLANNED_NEW の分類に入っている）・値は重ならない。
// - 各鍵を「描き直す世界の絵」「変えない（spec §2.2 の変えない物＝R27）」に分ける（新しい鍵は「描き直す（新しい物）」か「演出」）。
// - assets/art-dims の式は v0.6.11 の placeholder の式と k ∈ {1, iPhone SE, iPhone 15, 2} で同じ。iPhone 15 の k で data から作る寸法は f5563ab のヘッドレスの実物と同じ px。
// - 世界の絵の原点（setOrigin）は鍵ごとに今のまま（探照灯は光源 (0.5, 1)・爆撃進路の線は (0, 0.5)・ほかは中央）。
// - IP2b: 艦の 5 つの鍵（駆逐艦 3・輸送船 2）は画素を ART_TEX_DENSITY 倍（2 の冪）で描き、表示を 1/(k·S) にする。論理の寸法（hullTexSize）・displayWidth/Height はビット同一。
// 実物の寸法の A/B（全任務の game.textures）は scripts/headless/tex-ab.mjs が見る（門。IP2b から密度で割った論理の寸法で比べる）。
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { gameData, getBargeParams, getBoatRecord, getEnemyRecord, getPrototypeMission, getTorpedoRecord } from '../src/config/game-data';
import { hasHardVariant } from '../src/config/mission-data';
import { getPtParams } from '../src/config/pt-mission-data';
import { getConvoyParams } from '../src/config/convoy-mission-data';
import { getGunboatParams } from '../src/config/gunboat-mission-data';
import { validateLandingMissions } from '../src/config/landing-mission-data';
import { validateAllyDestroyerMissions } from '../src/config/ally-destroyer-mission-data';
import { EXPLOSION_RING_RADIUS_UNITS, TORPEDO_WIDTH_UNITS, WAKE_DOT_RADIUS_UNITS, aircraftTexSize, discTexSize, hullTexSize, searchlightTexSize, torpedoTexSize, type TexSize } from '../src/assets/art-dims';
import { ART_TEX_DENSITY, SHIP_ART_DEFAULT_KEY, SHIP_ART_KEY_BY_ENEMY, artTexDensity, shipArtKey } from '../src/config/ship-art-config';
import { AIRCRAFT_ART_BY_ID, AIRCRAFT_ART_DEFAULT, AIRCRAFT_ART_SHAPES, FRIENDLY_AIRCRAFT_ART, aircraftArtShape } from '../src/config/aircraft-art-config';
import { SEA_GRID_ON, SEA_LIGHT_ART } from '../src/config/sea-art-config';

type Rec = Record<string, unknown>;

// game-config・ui-config は DOM を引く（tsconfig.node に DOM が無い）ので、鍵の表と寸法の定数は source から読む（menu-config を値で書く tests/arms-lines の先例）
const GAME_CONFIG = readFileSync('src/config/game-config.ts', 'utf8');
const UI_CONFIG = readFileSync('src/config/ui-config.ts', 'utf8');
function readKeys(): Record<string, string> {
  const m = /export const TEXTURE_KEYS = \{([\s\S]*?)\n\} as const;/.exec(GAME_CONFIG);
  if (!m) throw new Error('TEXTURE_KEYS が見つからない');
  const out: Record<string, string> = {};
  for (const x of m[1]!.matchAll(/^\s*(\w+): '([^']+)',/gm)) out[x[1]!] = x[2]!;
  const lines = m[1]!.split('\n').filter((l) => /^\s*\w+:/.test(l)).length;
  if (lines !== Object.keys(out).length) throw new Error(`TEXTURE_KEYS の ${lines} 行のうち ${Object.keys(out).length} 行しか読めない（鍵: '値', の形で書く）`);
  return out;
}
function uiNum(name: string): number {
  const m = new RegExp(`export const ${name} = ([0-9.]+);`).exec(UI_CONFIG);
  if (!m) throw new Error(`ui-config の ${name} が見つからない`);
  return Number(m[1]);
}
const TEXTURE_KEYS = readKeys();
const boatTextureKey = (id: string): string => `tex-boat-${id}`;
const AIRCRAFT_SPAN_UNITS = uiNum('AIRCRAFT_SPAN_UNITS');
const AIRCRAFT_LENGTH_UNITS = uiNum('AIRCRAFT_LENGTH_UNITS');
const SEARCHLIGHT_TEX_LENGTH_UNITS = uiNum('SEARCHLIGHT_TEX_LENGTH_UNITS');
const STARSHELL_TEX_RADIUS_UNITS = uiNum('STARSHELL_TEX_RADIUS_UNITS');
const SMOKE_PUFF_TEX_RADIUS_UNITS = uiNum('SMOKE_PUFF_TEX_RADIUS_UNITS');

/** v0.6.11（main f5563ab）の TEXTURE_KEYS の 36 の値 */
const V0611_KEYS: Readonly<Record<string, string>> = {
  destroyer: 'tex-destroyer', transport: 'tex-transport', transportFriendly: 'tex-transport-friendly', destroyerFriendly: 'tex-destroyer-friendly', allyFan: 'tex-ally-fan',
  torpedo: 'tex-torpedo', wakeDot: 'tex-wake-dot', torpedoButton: 'tex-torpedo-button', gunButton: 'tex-gun-button', explosionRing: 'tex-explosion-ring',
  targetMarker: 'tex-target-marker', homeMarker: 'tex-home-marker', returnRing: 'tex-return-ring', impactRing: 'tex-impact-ring', evacRing: 'tex-evac-ring',
  debugRing: 'tex-debug-ring', shell: 'tex-shell', tracer: 'tex-tracer', searchlight: 'tex-searchlight', starshell: 'tex-starshell',
  hpBarBg: 'tex-hp-bar-bg', hpBarFill: 'tex-hp-bar-fill', roundButton: 'tex-round-button', smokePuff: 'tex-smoke-puff', aircraft: 'tex-aircraft',
  enemyAircraft: 'tex-aircraft-enemy', rainStreak: 'tex-rain-streak', stickBase: 'tex-stick-base', stickKnob: 'tex-stick-knob', rudderBar: 'tex-rudder-bar',
  rudderMarker: 'tex-rudder-marker', barge: 'tex-barge', bargeFriendly: 'tex-barge-friendly', gunTracer: 'tex-gun-tracer', coastMarker: 'tex-coast-marker', ptBoat: 'tex-pt-boat',
};
/** 描き直す世界の絵（S1 艇は boatTextureKey・S2a 艦と大発と米PT と魚雷・S2b 機・S3c 探照灯と星弾と煙幕。鍵・寸法・原点はそのまま） */
const REDRAW = ['destroyer', 'transport', 'transportFriendly', 'destroyerFriendly', 'torpedo', 'barge', 'bargeFriendly', 'ptBoat', 'aircraft', 'enemyAircraft', 'searchlight', 'starshell', 'smokePuff'];
/** 変えない（spec §2.2 の「変えない物」＝R27）: HUD・輪・扇・印・砲弾と曳光弾（爆撃進路の線にも伸ばす）・雨筋・HP バー（暴風の帯にも伸ばす）・雷跡の点（R8）・爆発の輪（見越し点・目標の輪・爆弾にも使う＝D2） */
const KEEP = [
  'allyFan', 'wakeDot', 'torpedoButton', 'gunButton', 'explosionRing', 'targetMarker', 'homeMarker', 'returnRing', 'impactRing', 'evacRing', 'debugRing',
  'shell', 'tracer', 'hpBarBg', 'hpBarFill', 'roundButton', 'rainStreak', 'stickBase', 'stickKnob', 'rudderBar', 'rudderMarker', 'gunTracer', 'coastMarker',
];
/** v0.7.0 で足す予定の鍵（spec D2）と分類。TEXTURE_KEYS に足した鍵はここに無ければならない（無い鍵を足すならここにも足す） */
const PLANNED_NEW: Readonly<Record<string, 'redraw-new' | 'fx'>> = {
  'tex-destroyer-us': 'redraw-new',
  'tex-destroyer-mutsuki': 'redraw-new', // v0.8.1 S2（spec-v0810 D-A1。v0.7.0 の予定の外）: us_06 の敵の卯月（睦月型の形を敵の色で）。鍵は ship-art-config の表だけ（TEXTURE_KEYS には足さない）
  'tex-subchaser': 'redraw-new', // v0.8.1 S2b（D-A2）: us_06 のハードの駆潜艇（新しい形 'subchaser' を敵の色で）。鍵は ship-art-config の表だけ
  'tex-battleship-fuso': 'redraw-new', 'tex-cruiser-mogami': 'redraw-new', // v0.8.2 S2b（D-A1・D-A2）: us_05 の戦艦・重巡（Boot の generateColumnTextures）。鍵は ship-art-config の表だけ
  // v0.10.4 S1: 殴り込みの戦艦 金剛型・大和型・重巡 妙高型・軽巡 長良型（assets/raid-ship-art が戦闘の始めに 1 回ずつ＝Boot は作らない）。鍵は ship-art-config の表だけ
  'tex-battleship-kongo': 'redraw-new', 'tex-battleship-yamato': 'redraw-new', 'tex-cruiser-myoko': 'redraw-new', 'tex-cruiser-nagara': 'redraw-new',
  'tex-tender-nisshin': 'redraw-new', // v0.10.4 S2c: 殴り込みの 10 面の水上機母艦 日進（新しい形 'nisshin'）。鍵は ship-art-config の表だけ
  'tex-splash': 'fx', 'tex-muzzle-flash': 'fx', 'tex-fireball': 'fx', 'tex-flame': 'fx', 'tex-wake-boat': 'fx', 'tex-wake-ship': 'fx', 'tex-wake-puff': 'fx',
  'tex-sea-tile': 'fx', 'tex-dawn-glow': 'fx', 'tex-glint': 'fx', 'tex-coast-strip': 'fx',
  'tex-oil-slick': 'fx', // S4（spec の D2 の外。沈没の油の輪が水柱の絵の流用で星形に見えた＝独立の見え方の検査の指摘）
  'tex-spark': 'fx', 'tex-shockwave': 'fx', // IP1b（U3「もっと派手な演出」: 火花・水滴と水面の衝撃波）
  'tex-shore-battery': 'redraw-new', 'tex-shore-gun': 'redraw-new', // IP1b（U4「沿岸砲もリメイク」: 平らな赤い四角＝Graphics の塗りを絵に。鍵は新しい＝v0.6.11 は Graphics で鍵なし）
};
/** 艇の絵の鍵（Boot が遊べる任務の自艇・僚艇・隼艇から作る 5 枚） */
const BOAT_IDS = ['jp_h38_hayabusa', 'jp_t14', 'jp_t38', 'us_elco77', 'us_elco80', 'us_higgins78']; // v0.8.5 S0: us_07 の自艇 Higgins（形は表に無い艇の既定＝elco80 の形。Higgins の形は S2）
const KEY_VALUES = Object.values(TEXTURE_KEYS) as string[];

describe('TEXTURE_KEYS の棚卸し（v0.7.0 S0）', () => {
  it('v0.6.11 の 36 の鍵は消えず、値も同じ', () => {
    expect(Object.keys(V0611_KEYS).length).toBe(36);
    for (const [name, value] of Object.entries(V0611_KEYS)) expect(TEXTURE_KEYS[name], name).toBe(value);
  });
  it('v0.6.11 の 36 は「描き直す」か「変えない」のどちらか 1 つ', () => {
    expect([...REDRAW, ...KEEP].sort()).toEqual(Object.keys(V0611_KEYS).sort());
    expect(new Set([...REDRAW, ...KEEP]).size).toBe(36);
  });
  it('足した鍵は v0.7.0 の予定の分類（PLANNED_NEW）にあり、値は重ならず、艇・陰・壕の絵の鍵とも重ならない', () => {
    for (const [name, value] of Object.entries(TEXTURE_KEYS)) if (!(name in V0611_KEYS)) expect(PLANNED_NEW[value], `${name}: ${value}`).toBeDefined();
    expect(new Set(KEY_VALUES).size).toBe(KEY_VALUES.length);
    for (const v of KEY_VALUES) expect(v.startsWith('tex-boat-') || v.startsWith('tex-evac-cover-art-') || v === 'tex-evac-cave-art').toBe(false);
    for (const v of Object.keys(PLANNED_NEW)) expect(v.startsWith('tex-boat-') || v.startsWith('tex-evac-')).toBe(false);
  });
  it('艇の絵の鍵は tex-boat-<艇の id>（v0.6.0）で、Boot が作るのは 6 枚（自艇・僚艇・ハードの隼艇。v0.8.5 S0 から us_07 の Higgins）', () => {
    expect(GAME_CONFIG).toContain('export function boatTextureKey(boatId: string): string {\n  return `tex-boat-${boatId}`;\n}');
    expect(bootBoatIds()).toEqual(BOAT_IDS);
  });
});

/** boot-scene の艇の輪（for (const id of boatIds) の前）と同じ集め方 */
function bootBoatIds(): string[] {
  const ids = new Set<string>();
  for (const m of gameData.missionsSeed.missions as unknown as Rec[]) {
    if (!m['v0_1_prototype'] || typeof m['id'] !== 'string') continue;
    const pm = getPrototypeMission(gameData, m['id']);
    ids.add(pm.playerBoatId);
    if (pm.escort) ids.add(pm.escort.boat);
    const hm = hasHardVariant(gameData, m['id']) ? getPrototypeMission(gameData, m['id'], true) : null;
    const gb = hm ? getGunboatParams(gameData, hm) : null;
    if (gb) ids.add(gb.boatId);
  }
  return [...ids].sort();
}

// v0.6.11 の placeholder の式（assets/placeholders.ts・*-placeholder.ts の行を写した）
const OLD = {
  hull: (L: number, B: number, k: number): TexSize => { const l = L * k; const b = B * k; return { w: Math.ceil(b), h: Math.ceil(l) }; },
  torpedo: (L: number, k: number): TexSize => ({ w: Math.ceil(3 * k), h: Math.ceil(L * k) }),
  wakeDot: (k: number): TexSize => { const d = Math.ceil(2.5 * 2 * k) + 2; return { w: d, h: d }; },
  ring: (k: number): TexSize => { const d = Math.ceil(40 * 2 * k) + 8; return { w: d, h: d }; },
  aircraft: (k: number): TexSize => ({ w: Math.ceil(AIRCRAFT_SPAN_UNITS * k), h: Math.ceil(AIRCRAFT_LENGTH_UNITS * k) }),
  disc: (r: number, k: number): TexSize => { const d = Math.ceil(r * 2 * k) + 2; return { w: d, h: d }; },
  searchlight: (cone: number, k: number): TexSize => {
    const L = SEARCHLIGHT_TEX_LENGTH_UNITS * k;
    const halfW = Math.tan(((cone / 2) * Math.PI) / 180) * L;
    return { w: Math.ceil(halfW * 2) + 2, h: Math.ceil(L) };
  },
};

/** Boot と同じ道で作る各鍵の入力（世界単位） */
function bootSpecs(): { hulls: Record<string, [number, number]>; torpedoL: number; coneDeg: number } {
  const ss = gameData.hitRateModel.world.sprite_scale;
  const hs = gameData.hitRateModel.world.hit_scale;
  const ts = gameData.hitRateModel.world.time_scale;
  const hulls: Record<string, [number, number]> = {};
  for (const id of BOAT_IDS) { const b = getBoatRecord(gameData, id); hulls[boatTextureKey(id)] = [b.length_m * ss, b.beam_m * ss]; }
  const proto = getPrototypeMission(gameData, 'us_02');
  const enemy = getEnemyRecord(gameData, proto.enemyId);
  hulls['tex-destroyer'] = [enemy.length_m * ss, enemy.beam_m * ss];
  const tr = getEnemyRecord(gameData, proto.transport!.enemyId);
  hulls['tex-transport'] = [tr.length_m * ss, tr.beam_m * ss];
  const barge = getBargeParams(gameData, getPrototypeMission(gameData, 'us_03'))!;
  hulls['tex-barge'] = [barge.boundsMarginM * 2, (barge.halfBeamM * 2 * ss) / hs];
  const convoy = getConvoyParams(gameData, getPrototypeMission(gameData, 'jp_01'))!;
  hulls['tex-barge-friendly'] = [convoy.params.boundsMarginM * 2, (convoy.params.halfBeamM * 2 * ss) / hs];
  const pt = getPtParams(gameData, getPrototypeMission(gameData, 'jp_01'), ts)!;
  hulls['tex-pt-boat'] = [pt.spriteLengthUnits, pt.spriteBeamUnits];
  const landing = validateLandingMissions(gameData, ts)!;
  hulls['tex-transport-friendly'] = [landing.lengthM * ss, landing.beamM * ss];
  const coneDeg = enemy.searchlight ? enemy.searchlight.cone_deg : 0;
  const ally = validateAllyDestroyerMissions(gameData, ts, coneDeg)!;
  hulls['tex-destroyer-friendly'] = [ally.lengthM * ss, ally.beamM * ss];
  return { hulls, torpedoL: getTorpedoRecord(gameData, proto.torpedoId).length_m * ss, coneDeg };
}

/** RENDER_SCALE（k）: 1・iPhone SE（667×375 の横持ち、論理幅 1280）・iPhone 15（852×393、1560）・iPad／PC の上限 2 */
const K_SE = Math.min(667 / 1280, 375 / 720) * 2;
const K_15 = Math.min(852 / 1560, 393 / 720) * 2;
const KS = [1, K_SE, K_15, 2];

describe('assets/art-dims の式（v0.6.11 の placeholder の式と同じ）', () => {
  const s = bootSpecs();
  it.each(KS)('k %f: 船形・魚雷・雷跡の点・爆発の輪・機・星弾・煙幕・探照灯', (k) => {
    for (const [key, [L, B]] of Object.entries(s.hulls)) expect(hullTexSize(L, B, k), key).toEqual(OLD.hull(L, B, k));
    expect(torpedoTexSize(s.torpedoL, k)).toEqual(OLD.torpedo(s.torpedoL, k));
    expect(discTexSize(WAKE_DOT_RADIUS_UNITS, k, 2)).toEqual(OLD.wakeDot(k));
    expect(discTexSize(EXPLOSION_RING_RADIUS_UNITS, k, 8)).toEqual(OLD.ring(k));
    expect(aircraftTexSize(AIRCRAFT_SPAN_UNITS, AIRCRAFT_LENGTH_UNITS, k)).toEqual(OLD.aircraft(k));
    expect(discTexSize(STARSHELL_TEX_RADIUS_UNITS, k, 2)).toEqual(OLD.disc(STARSHELL_TEX_RADIUS_UNITS, k));
    expect(discTexSize(SMOKE_PUFF_TEX_RADIUS_UNITS, k, 2)).toEqual(OLD.disc(SMOKE_PUFF_TEX_RADIUS_UNITS, k));
    expect(searchlightTexSize(s.coneDeg, SEARCHLIGHT_TEX_LENGTH_UNITS, k)).toEqual(OLD.searchlight(s.coneDeg, k));
  });
  it('iPhone 15 の k で data から作る寸法は f5563ab のヘッドレスの実物（W 1560・dpr 2）と同じ px', () => {
    const px = (t: TexSize): string => `${t.w}x${t.h}`;
    const got: Record<string, string> = {};
    for (const [key, [L, B]] of Object.entries(s.hulls)) got[key] = px(hullTexSize(L, B, K_15));
    got['tex-torpedo'] = px(torpedoTexSize(s.torpedoL, K_15));
    got['tex-wake-dot'] = px(discTexSize(WAKE_DOT_RADIUS_UNITS, K_15, 2));
    got['tex-explosion-ring'] = px(discTexSize(EXPLOSION_RING_RADIUS_UNITS, K_15, 8));
    got['tex-aircraft'] = px(aircraftTexSize(AIRCRAFT_SPAN_UNITS, AIRCRAFT_LENGTH_UNITS, K_15));
    got['tex-starshell'] = px(discTexSize(STARSHELL_TEX_RADIUS_UNITS, K_15, 2));
    got['tex-smoke-puff'] = px(discTexSize(SMOKE_PUFF_TEX_RADIUS_UNITS, K_15, 2));
    got['tex-searchlight'] = px(searchlightTexSize(s.coneDeg, SEARCHLIGHT_TEX_LENGTH_UNITS, K_15));
    expect(got).toEqual({
      'tex-boat-jp_h38_hayabusa': '10x40', 'tex-boat-jp_t14': '8x33', 'tex-boat-jp_t38': '10x40', 'tex-boat-us_elco77': '14x52', 'tex-boat-us_elco80': '14x54',
      'tex-boat-us_higgins78': '14x52', // v0.8.5 S0 の新しい鍵（us_07 の Higgins 23.8 × 6.1 m。f5563ab に無い＝式の値。実物は tex-ab の「新しい鍵」）
      'tex-destroyer': '24x258', 'tex-transport': '35x262', 'tex-barge': '8x33', 'tex-barge-friendly': '8x33', 'tex-pt-boat': '14x54',
      'tex-transport-friendly': '35x262', 'tex-destroyer-friendly': '20x225', 'tex-torpedo': '4x14', 'tex-wake-dot': '8x8', 'tex-explosion-ring': '96x96',
      'tex-aircraft': '66x53', 'tex-starshell': '282x282', 'tex-smoke-puff': '142x142', 'tex-searchlight': '61x280',
    });
  });
  it('IP2b・IP3 の密度: 艦の 5 つの鍵（IP2b）と艇 5・米PT・大発 2 の 8 つの鍵（IP3 の U10）・2 の冪。画素は論理の寸法の S 倍、displayWidth/Height（scaleX × 画素）は S = 1 とビット同一（沈む tween の倍率も。k は U9 の上限 3 まで）', () => {
    expect(Object.keys(ART_TEX_DENSITY).sort()).toEqual([
      'tex-barge', 'tex-barge-friendly', 'tex-battleship-fuso', 'tex-boat-jp_h38_hayabusa', 'tex-boat-jp_t14', 'tex-boat-jp_t38', 'tex-boat-us_elco77', 'tex-boat-us_elco80',
      'tex-cruiser-mogami', 'tex-destroyer', 'tex-destroyer-friendly', 'tex-destroyer-mutsuki', 'tex-destroyer-us', 'tex-pt-boat', 'tex-subchaser', 'tex-transport', 'tex-transport-friendly',
      'tex-boat-us_higgins78', 'tex-destroyer-ally-us', 'tex-sboat', // v0.8.5 S2: us_07 の Higgins・味方のフレッチャー級（フィッチとコリー）・S ボート
      'tex-battleship-kongo', 'tex-battleship-yamato', 'tex-cruiser-myoko', 'tex-cruiser-nagara', // v0.10.4 S1: 殴り込みの戦艦・重巡・軽巡
      'tex-tender-nisshin', 'tex-ally-cruiser-cleveland', 'tex-ally-cruiser-baltimore', 'tex-ally-battleship-north-carolina', 'tex-ally-tender-curtiss', // v0.10.4 S2c: 殴り込みの水上機母艦・v0.13.1 S2: 友軍艦の改装の段
    ].sort()); // v0.8.1 S2: 敵の卯月の tex-destroyer-mutsuki（D-A1）・S2b: ハードの駆潜艇の tex-subchaser（D-A2）・v0.8.2 S2b: us_05 の戦艦・重巡（D-A1・D-A2）
    for (const [key, S] of Object.entries(ART_TEX_DENSITY)) expect([1, 2, 4], key).toContain(S);
    expect([artTexDensity('tex-aircraft'), artTexDensity('tex-torpedo')]).toEqual([1, 1]);
    const hulls: Record<string, [number, number]> = { ...s.hulls, 'tex-destroyer-us': [229.6, 24], 'tex-destroyer-mutsuki': [205.4, 18.32], 'tex-subchaser': [102, 13.4], 'tex-battleship-fuso': [425.5, 66.2], 'tex-cruiser-mogami': [401.2, 40.4], 'tex-destroyer-ally-us': [229.6, 24], 'tex-sboat': [69.8, 10.6], 'tex-boat-us_higgins78': [47.6, 12.2],
      'tex-battleship-kongo': [444, 62], 'tex-battleship-yamato': [526, 77.8], 'tex-cruiser-myoko': [407.6, 41.4], 'tex-cruiser-nagara': [324.2, 28.4], 'tex-tender-nisshin': [385, 39.4], 'tex-ally-cruiser-cleveland': [371.8, 40.4], 'tex-ally-cruiser-baltimore': [358.4, 37.6], 'tex-ally-battleship-north-carolina': [444.2, 66], 'tex-ally-tender-curtiss': [321.4, 42.2] }; // v0.8.5 S2: フィッチとコリー（us_destroyer の寸法）・S ボート（de_s100）・Higgins。v0.10.4 S1: 殴り込みの 4 艦（記録 × sprite_scale）
    const SINK_SCALE_TO = Number(/export const SINK_SCALE_TO = ([0-9.]+);/.exec(readFileSync('src/config/ui-config.ts', 'utf8'))![1]); // ui-config は DOM の game-config を引くので字で読む
    const ks = [...KS];
    for (let i = 0; i <= 720; i++) ks.push(1 + i / 360); // k 1〜3 を 1/360 刻み（IP3: U9 で dpr の上限 3＝iPhone 15 の dpr 3 は k ≈ 1.64）
    ks.push((393 / 720) * 3, Math.min(852 / 1560, 393 / 720) * 3, Math.min(667 / 1280, 375 / 720) * 3);
    for (const key of Object.keys(ART_TEX_DENSITY)) {
      const [[L, B], S] = [hulls[key]!, artTexDensity(key)];
      for (const k of ks) {
        const [t, a, b] = [hullTexSize(L, B, k), 1 / k, 1 / k / S];
        expect(b * (t.w * S), `${key} k ${k}`).toBe(a * t.w);
        expect(b * (t.h * S), `${key} k ${k}`).toBe(a * t.h);
        expect(b * SINK_SCALE_TO * (t.w * S), `${key} k ${k} sink`).toBe(a * SINK_SCALE_TO * t.w);
      }
    }
  });
  // IP2b・IP3 の密度の通り道（描く所と Image を作る所の source の pin）は tests/boat-paint（このファイルを 300 行に保つ）
  it('placeholders.ts の私的な値（魚雷の幅・雷跡の点・爆発の輪）は art-dims と同じ', () => {
    const src = readFileSync('src/assets/placeholders.ts', 'utf8');
    for (const [name, v] of [['TORPEDO_WIDTH_UNITS', TORPEDO_WIDTH_UNITS], ['WAKE_DOT_RADIUS_UNITS', WAKE_DOT_RADIUS_UNITS], ['EXPLOSION_RING_RADIUS_UNITS', EXPLOSION_RING_RADIUS_UNITS]] as const) {
      const m = new RegExp(`const ${name} = ([0-9.]+);`).exec(src);
      if (m) expect(Number(m[1]), name).toBe(v); // S2a・S3b で placeholders.ts から絵が移れば、art-dims の値を使う（行が無くなってよい）
    }
  });
});

/** src の entities・systems で TEXTURE_KEYS.<名前> を使う文（次の ; まで）の setOrigin の引数。無ければ default（中央） */
function worldOrigins(): Record<string, string[]> {
  const out: Record<string, Set<string>> = {};
  for (const dir of ['src/entities', 'src/systems']) {
    for (const f of readdirSync(dir)) {
      if (!f.endsWith('.ts')) continue;
      const s = readFileSync(join(dir, f), 'utf8');
      const re = /TEXTURE_KEYS\.(\w+)|boatTextureKey\(/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(s))) {
        const rest = s.slice(m.index);
        const end = rest.indexOf(';');
        const o = /\.setOrigin\(([^)]*)\)/.exec(rest.slice(0, end < 0 ? 300 : end));
        (out[m[1] ?? 'boat'] ??= new Set()).add(o ? o[1]!.replace(/\s+/g, ' ') : 'default');
      }
    }
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, [...v].sort()]));
}

describe('世界の絵の原点（setOrigin）は鍵ごとに今のまま', () => {
  const o = worldOrigins();
  it('探照灯は光源 (0.5, 1)（敵の駆逐艦・卯月）、爆撃進路の線（tex-tracer を伸ばす。v0.13.16 から線だけの絵＝曳光弾は光の尾 tex-tracer-glow）は (0, 0.5)、卯月の扇は扇の形の原点', () => {
    expect(o['searchlight']).toEqual(['0.5, 1']);
    expect(o['tracer']).toEqual(['0, 0.5']);
    expect(o['allyFan']).toEqual(['fan.originX, fan.originY']);
  });
  it('描き直すほかの絵（艇・艦・大発・米PT・魚雷・機・星弾・煙幕）は中央（setOrigin なし）', () => {
    for (const name of [...REDRAW.filter((n) => n !== 'searchlight'), 'boat']) if (o[name]) expect(o[name], name).toEqual(['default']);
    for (const name of ['destroyer', 'transport', 'transportFriendly', 'destroyerFriendly', 'torpedo', 'barge', 'bargeFriendly', 'enemyAircraft', 'starshell', 'smokePuff']) expect(o[name], name).toBeDefined(); // ptBoat は v0.8.5 S2 から config/pt-look-data の鍵（pt-squadron は look.texKey。原点なし＝tests/boat-paint の行）
  });
});

describe('art config の表（v0.7.0 S0 の骨組み）', () => {
  it('駆逐艦の絵の鍵の表（D3）: 値は TEXTURE_KEYS か予定の鍵、遊べる任務の駆逐艦の id を覆い（v0.8.1 S2 から us_06 の卯月も）、表に無い id は v0.6.11 の 1 枚', () => {
    for (const v of [SHIP_ART_DEFAULT_KEY, ...Object.values(SHIP_ART_KEY_BY_ENEMY)]) expect(KEY_VALUES.includes(v) || PLANNED_NEW[v] === 'redraw-new', v).toBe(true);
    expect(SHIP_ART_DEFAULT_KEY).toBe(TEXTURE_KEYS['destroyer']);
    const destroyerIds = new Set<string>();
    for (const m of gameData.missionsSeed.missions as unknown as Rec[]) {
      if (!m['v0_1_prototype'] || typeof m['id'] !== 'string') continue;
      for (const hard of hasHardVariant(gameData, m['id']) ? [false, true] : [false]) {
        const pm = getPrototypeMission(gameData, m['id'], hard);
        if (pm.enemyStart && !pm.barges && !pm.ptBoats) destroyerIds.add(pm.enemyId);
      }
    }
    expect([...destroyerIds].sort()).toEqual(['ijn_destroyer', 'ijn_destroyer_mutsuki_enemy', 'us_destroyer']); // v0.8.1 S0: us_06 の敵の卯月（v0_1_prototype は S0 から・遊べるのは S4 から）
    for (const id of destroyerIds) expect(SHIP_ART_KEY_BY_ENEMY[id], id).toBeDefined();
    expect(shipArtKey('ijn_destroyer_mutsuki_enemy')).toBe('tex-destroyer-mutsuki'); // v0.8.1 S2 から敵の色の睦月型の鍵（spec-v0810 §3.6 D-A1。Boot が 1 回作る）
    expect(shipArtKey('ijn_subchaser')).toBe('tex-subchaser'); // v0.8.1 S2b（D-A2）: ハードの駆潜艇（hard の picket_enemy_id。駆逐艦の id ではないので上の一覧には無い）
    expect([shipArtKey('ijn_battleship_fuso'), shipArtKey('ijn_cruiser_mogami')]).toEqual(['tex-battleship-fuso', 'tex-cruiser-mogami']); // v0.8.2 S2b（D-A1・D-A2。us_05 の列＝駆逐艦の id の一覧の外）
    expect(shipArtKey('ijn_light_cruiser')).toBe(SHIP_ART_DEFAULT_KEY);
  });
  it('機の種類の表（D4）: data の全部の機の id（空襲・水上機・哨戒機）を覆い、表に無い id と機の無い任務は既定の形', () => {
    const aircraftIds = (gameData.enemies.enemies as unknown as Rec[]).filter((e) => 'strike' in e || 'altitude_m' in e).map((e) => e['id'] as string).sort();
    expect(Object.keys(AIRCRAFT_ART_BY_ID).sort()).toEqual(aircraftIds);
    for (const v of [...Object.values(AIRCRAFT_ART_BY_ID), AIRCRAFT_ART_DEFAULT, FRIENDLY_AIRCRAFT_ART]) expect(AIRCRAFT_ART_SHAPES).toContain(v);
    expect(aircraftArtShape('no_such_plane')).toBe(AIRCRAFT_ART_DEFAULT);
    expect(aircraftArtShape(null)).toBe(AIRCRAFT_ART_DEFAULT);
  });
  it('海の光の表は data の moon の 4 つ（dark・half・full・day）を覆い、格子の線は既定で残す（R6）', () => {
    const moons = new Set((gameData.missionsSeed.missions as unknown as Rec[]).filter((m) => m['v0_1_prototype']).map((m) => m['moon'] as string));
    for (const m of moons) expect(Object.keys(SEA_LIGHT_ART)).toContain(m);
    expect(Object.keys(SEA_LIGHT_ART).sort()).toEqual(['dark', 'day', 'full', 'half']);
    expect(SEA_GRID_ON).toBe(true);
  });
  it('art config は何も import しない・art-dims は phaser を import しない（evac-art-config の作法）', () => {
    for (const f of ['boat-art-config', 'ship-art-config', 'aircraft-art-config', 'fx-art-config', 'sea-art-config']) expect(readFileSync(`src/config/${f}.ts`, 'utf8'), f).not.toMatch(/^import /m);
    expect(readFileSync('src/assets/art-dims.ts', 'utf8')).not.toMatch(/^import /m);
  });
});
